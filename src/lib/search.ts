/** Search over vocabulary and grammar by kanji, kana, romaji, English or Chinese. */
import { isKana, toHiragana, toRomaji } from 'wanakana'
import type { GrammarPoint, VocabItem } from '../data/schema.ts'
import PARTICLES from '../data/particles.json'
import { romaji } from './kana.ts'

interface VocabEntry {
  item: VocabItem
  /** Written forms (headword and alternatives), without the 〜 affix marker. */
  forms: string[]
  kana: string
  /** As spelled (konnichiha, typed with a Japanese keyboard) and, for a particle は / へ / を, as said (konnichiwa, shown on the site). */
  romaji: string[]
  en: string[]
  zh: string[]
}

interface GrammarEntry {
  point: GrammarPoint
  pattern: string
  kana: string
  romaji: string
  en: string
  zh: string
}

export interface SearchIndex {
  vocab: VocabEntry[]
  grammar: GrammarEntry[]
}

export interface SearchResult {
  vocab: VocabItem[]
  grammar: GrammarPoint[]
  /** True when more matches exist than were returned. */
  more: boolean
}

const KANA_OPTS = { convertLongVowelMark: false } as const
const strip = (s: string) => s.replace(/[〜～\s・（）()]/g, '')
const hira = (s: string) => toHiragana(strip(s), KANA_OPTS)
const lower = (s: string) => s.normalize('NFKC').toLowerCase().trim()

export function buildSearchIndex(vocab: Iterable<VocabItem>, grammar: Iterable<GrammarPoint>): SearchIndex {
  const index: SearchIndex = { vocab: [], grammar: [] }
  for (const item of vocab) {
    index.vocab.push({
      item,
      forms: [item.word, ...(item.alt ?? [])].map(strip),
      kana: hira(item.reading),
      romaji: [...new Set([toRomaji(strip(item.reading)), romaji(item.reading, (PARTICLES as Record<string, number[]>)[item.id])].map((r) => r.toLowerCase()))],
      en: item.meanings.en.map((g) => lower(g).replace(/^to /, '')),
      zh: item.meanings.zhHant,
    })
  }
  for (const point of grammar) {
    const pattern = strip(point.pattern)
    index.grammar.push({
      point,
      pattern,
      kana: hira(point.pattern),
      romaji: toRomaji(pattern).toLowerCase(),
      en: lower(point.meaning.en),
      zh: point.meaning.zhHant,
    })
  }
  return index
}

/** 3 = exact, 2 = starts with, 1 = contains, 0 = no match. */
function rank(field: string, q: string): number {
  if (!q || !field) return 0
  if (field === q) return 3
  if (field.startsWith(q)) return 2
  return field.includes(q) ? 1 : 0
}

/**
 * English glosses match best on whole words ("eat" should beat "weather").
 * 3 = the gloss is the query (ignoring a bracketed note), 2 = whole word, 1 = part of a word.
 */
function rankEnglish(gloss: string, q: string): number {
  if (gloss === q || gloss.replace(/\s*\([^)]*\)/g, '').trim() === q) return 3
  if (new RegExp(`(^|[^a-z])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(gloss)) return 2
  return q.length >= 3 && gloss.includes(q) ? 1 : 0
}

const best = (scores: number[]) => scores.reduce((m, s) => Math.max(m, s), 0)

/** Best gloss match; a hit on a word's first meaning outranks the same hit on a later one. */
function bestGloss(glosses: string[], q: string, rankOf: (gloss: string, q: string) => number): number {
  return best(glosses.map((g, i) => (rankOf(g, q) > 0 ? rankOf(g, q) * 100 + 9 - Math.min(i, 9) : 0)))
}

export const MAX_QUERY = 100

export function search(index: SearchIndex, query: string, limit = 50): SearchResult {
  // No entry is anywhere near this long, and converting thousands of letters to kana overflowed the stack.
  const raw = lower(query.slice(0, MAX_QUERY))
  if (!raw) return { vocab: [], grammar: [], more: false }
  const q = strip(raw)
  // Dictionary style: "to eat" finds 食べる, whose glosses are indexed without the leading "to ".
  const rawEn = raw.replace(/^to\s+/, '') || raw
  const ascii = /^[\x20-\x7e]+$/.test(raw)
  const asKana = toHiragana(q, KANA_OPTS)
  const kanaQuery = isKana(asKana) ? asKana : ''
  const romajiQuery = ascii ? q.replace(/[^a-z]/g, '') : ''

  // 100 per match quality, plus a small bonus per field: a match on the written word
  // outranks the same quality of match on a meaning.
  const vocab = index.vocab
    .map((e) => {
      const score = Math.max(
        best(e.forms.map((f) => rank(f, q))) * 100 + 40,
        rank(e.kana, kanaQuery) * 100 + 30,
        ascii ? bestGloss(e.en, rawEn, rankEnglish) + 10 : 0,
        ascii ? best(e.romaji.map((r) => rank(r, romajiQuery))) * 100 : 0,
        ascii ? 0 : bestGloss(e.zh, q, rank) + 10,
      )
      return { item: e.item, score }
    })
    .filter((r) => r.score >= 100)
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))

  const grammar = index.grammar
    .map((e) => {
      const score = Math.max(
        rank(e.pattern, q) * 100 + 40,
        rank(e.kana, kanaQuery) * 100 + 30,
        ascii ? rankEnglish(e.en, rawEn) * 100 + 10 : 0,
        ascii ? rank(e.romaji, romajiQuery) * 100 : 0,
        ascii ? 0 : rank(e.zh, q) * 100 + 10,
      )
      return { point: e.point, score }
    })
    .filter((r) => r.score >= 100)
    .sort((a, b) => b.score - a.score || a.point.id.localeCompare(b.point.id))

  return {
    vocab: vocab.slice(0, limit).map((r) => r.item),
    grammar: grammar.slice(0, limit).map((r) => r.point),
    more: vocab.length > limit || grammar.length > limit,
  }
}
