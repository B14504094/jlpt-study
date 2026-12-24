/**
 * Search over vocabulary, grammar, kanji and topics by kanji, kana, romaji, English or Chinese.
 *
 * The data plugin (scripts/vite-lesson-data.ts) writes a compact index per level with `searchDocs`: what a search
 * matches on, the romaji worked out once at build time, and what the word, kanji and grammar lists show besides
 * (src/lib/wordList.ts). The Search page loads the five index files (not every lesson) and the full items only for
 * the results it shows; the lists load nothing but the index of their levels.
 */
import { KANJI_TAGS, type KanjiTag } from './readerPath.ts'
import { isKana, toHiragana, toRomaji } from 'wanakana'
import type { GrammarPoint, Kanji, Level, Localized, Pos, VocabItem } from '../data/schema.ts'
import PARTICLES from '../data/particles.json'
import { readingOf, stripFurigana } from './furigana.ts'
import { romaji } from './kana.ts'

export type SearchType = 'vocab' | 'grammar' | 'kanji' | 'topic'

/** One entry of the compact search index. */
export interface SearchDoc {
  /** The item's id; a topic page is `topic:<id>`, a section of one `topic:<id>#<section>`. */
  id: string
  type: SearchType
  level: Level
  /** Where the full item is (vocabulary, grammar and kanji); a word people no longer say is in lesson 0 (`OLD_LESSON`). */
  lesson?: number
  /** The word, pattern or kanji as written; a topic's Japanese name. Empty for a topic section. */
  text: string
  /** Other written forms of a word. */
  alt?: string[]
  /** Readings as written: a word's kana, a topic name's kana. A kanji's are its `on` and `kun` (see `readingsOf`). */
  reading?: string[]
  /** The readings in romaji: as spelled, and for a particle は / へ / を as said (konnichiha, konnichiwa). */
  romaji?: string[]
  en: string[]
  zh: string[]
  // Only for the lists:
  /** A word's parts of speech, verb group and adjective type. */
  pos?: Pos[]
  verbGroup?: 1 | 2 | 3
  adjType?: 'i' | 'na'
  /** A kanji's readings as written (た.べる), its Taiwan form where that differs, and its strokes. */
  on?: string[]
  kun?: string[]
  tw?: string
  strokes?: number
  /** How a grammar point is formed, as plain text. */
  formation?: string
  /**
   * How a kanji, or a word, differs from Chinese (lib/readerPath.ts): the letters of its tags, `b` another form,
   * `c` Japan-only, `d` another meaning; left out when there are none.
   */
  tags?: string
}

/**
 * A word's tags: a false friend has another meaning; a word that means what it means in Chinese differs at most in
 * form; any other word has every tag of its kanji. Undefined for a word without listed kanji.
 */
export function wordTags(v: Pick<VocabItem, 'word' | 'zh'>, kanji: ReadonlyMap<string, readonly KanjiTag[]>): KanjiTag[] | undefined {
  const own = [...v.word].flatMap((c) => (kanji.has(c) ? [kanji.get(c)!] : []))
  if (!own.length) return v.zh === 'false' ? ['meaningDiffers'] : undefined
  const has = (t: KanjiTag) =>
    t === 'formDiffers' || !v.zh ? own.some((tags) => tags.includes(t)) : t === 'meaningDiffers' && v.zh === 'false'
  return KANJI_TAGS.filter(has)
}

/** The letter of each tag in the index and the lists. */
export const TAG_LETTER: Record<KanjiTag, string> = { formDiffers: 'b', japanOnly: 'c', meaningDiffers: 'd' }

/** A topic and the sections it has at one level, for the index. */
export interface TopicSource {
  id: string
  level: Level
  /** The topic page itself is indexed at its first level only. */
  page?: { ja?: string; title: Localized }
  sections: { id: string; title: Localized }[]
}

const KANA_OPTS = { convertLongVowelMark: false } as const
const strip = (s: string) => s.replace(/[〜～\s・（）()]/g, '')
const hira = (s: string) => toHiragana(strip(s), KANA_OPTS)
const lower = (s: string) => s.normalize('NFKC').toLowerCase().trim()
const uniq = <T>(xs: T[]) => [...new Set(xs)]
/** A kanji reading without its okurigana dot and affix dashes: た.べる → たべる. */
const kanjiReading = (r: string) => r.replace(/[.\-－]/g, '')

/** An entry's readings as a search matches and shows them; a kanji's without okurigana dots and dashes. */
export const readingsOf = (d: Pick<SearchDoc, 'reading' | 'on' | 'kun'>): string[] => d.reading ?? uniq([...(d.on ?? []), ...(d.kun ?? [])].map(kanjiReading).filter(Boolean))

const romajiOf = (reading: string) => toRomaji(hira(reading)).toLowerCase()

/** The index entries of some items (build time). Empty optional fields are left out to keep the files small. */
export function searchDocs(src: {
  vocab?: Iterable<VocabItem>
  grammar?: Iterable<GrammarPoint>
  kanji?: Iterable<Kanji>
  topics?: Iterable<TopicSource>
  /** The tags of every kanji of every level (a word's kanji can be of any level). */
  kanjiTags?: ReadonlyMap<string, readonly KanjiTag[]>
}): SearchDoc[] {
  const out: SearchDoc[] = []
  const particles = PARTICLES as Record<string, number[]>
  for (const v of src.vocab ?? []) {
    out.push({
      id: v.id,
      type: 'vocab',
      level: v.level,
      lesson: v.lesson,
      text: v.word,
      ...(v.alt?.length ? { alt: v.alt } : {}),
      reading: [v.reading],
      romaji: uniq([toRomaji(strip(v.reading)), romaji(v.reading, particles[v.id])].map((r) => r.toLowerCase())),
      en: v.meanings.en,
      zh: v.meanings.zhHant,
      pos: v.pos,
      ...(v.verbGroup ? { verbGroup: v.verbGroup } : {}),
      ...(v.adjType ? { adjType: v.adjType } : {}),
      ...tagField(src.kanjiTags && wordTags(v, src.kanjiTags)),
    })
  }
  for (const g of src.grammar ?? []) {
    out.push({ id: g.id, type: 'grammar', level: g.level, lesson: g.lesson, text: g.pattern, romaji: [toRomaji(strip(g.pattern)).toLowerCase()], en: [g.meaning.en], zh: [g.meaning.zhHant], formation: stripFurigana(g.formation) })
  }
  for (const k of src.kanji ?? []) {
    out.push({
      id: k.id,
      type: 'kanji',
      level: k.level,
      lesson: k.lesson,
      text: k.char,
      ...(k.on.length ? { on: k.on } : {}),
      ...(k.kun.length ? { kun: k.kun } : {}),
      romaji: uniq(readingsOf(k).map(romajiOf)),
      en: k.meanings.en,
      zh: k.meanings.zhHant,
      ...(k.tw && k.tw !== k.char ? { tw: k.tw } : {}),
      strokes: k.strokes,
      ...tagField(k.tags),
    })
  }
  for (const t of src.topics ?? []) {
    if (t.page) {
      const reading = t.page.ja ? readingOf(t.page.ja) : undefined
      out.push({
        id: `topic:${t.id}`,
        type: 'topic',
        level: t.level,
        text: t.page.ja ? stripFurigana(t.page.ja) : '',
        ...(reading ? { reading: [reading], romaji: [romajiOf(reading)] } : {}),
        en: [t.page.title.en],
        zh: [t.page.title.zhHant],
      })
    }
    for (const s of t.sections) out.push({ id: `topic:${t.id}#${s.id}`, type: 'topic', level: t.level, text: '', en: [s.title.en], zh: [s.title.zhHant] })
  }
  return out
}

const tagField = (tags: readonly KanjiTag[] | undefined) => (tags?.length ? { tags: tags.map((t) => TAG_LETTER[t]).join('') } : {})

interface Entry {
  doc: SearchDoc
  /** Written forms, without the 〜 affix marker. */
  forms: string[]
  kana: string[]
  romaji: string[]
  en: string[]
  zh: string[]
}

export interface SearchIndex {
  vocab: Entry[]
  grammar: Entry[]
  kanji: Entry[]
  topic: Entry[]
}

export interface SearchResult {
  vocab: SearchDoc[]
  grammar: SearchDoc[]
  kanji: SearchDoc[]
  topics: SearchDoc[]
  /** True when more matches exist than were returned. */
  more: boolean
}

/** The matching forms of the index entries (in the browser: cheap, no romaji to work out). */
export function prepareIndex(docs: Iterable<SearchDoc>): SearchIndex {
  const index: SearchIndex = { vocab: [], grammar: [], kanji: [], topic: [] }
  for (const doc of docs) {
    const forms = [doc.text, ...(doc.alt ?? [])].map(strip).filter(Boolean)
    index[doc.type].push({
      doc,
      forms,
      // A grammar pattern is matched in kana too (〜てください by てください).
      kana: doc.type === 'grammar' ? [hira(doc.text)] : readingsOf(doc).map(hira),
      romaji: doc.romaji ?? [],
      // Dictionary style: a word's glosses without a leading "to ", so "to eat" and "eat" find 食べる.
      en: doc.type === 'grammar' || doc.type === 'topic' ? doc.en.map(lower) : doc.en.map((g) => lower(g).replace(/^to /, '')),
      zh: doc.zh,
    })
  }
  return index
}

/** For tests and scripts: an index of items as they are. */
export function buildSearchIndex(vocab: Iterable<VocabItem>, grammar: Iterable<GrammarPoint>, kanji: Iterable<Kanji> = [], topics: Iterable<TopicSource> = []): SearchIndex {
  return prepareIndex(searchDocs({ vocab, grammar, kanji, topics }))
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
function englishRanker(q: string): (gloss: string) => number {
  // Compiled once per search, not once per gloss (tens of thousands of glosses).
  const word = new RegExp(`(^|[^a-z])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`)
  return (gloss) => {
    if (gloss === q || gloss.replace(/\s*\([^)]*\)/g, '').trim() === q) return 3
    if (gloss.includes(q) && word.test(gloss)) return 2
    return q.length >= 3 && gloss.includes(q) ? 1 : 0
  }
}

const best = (scores: number[]) => scores.reduce((m, s) => Math.max(m, s), 0)

/** Best gloss match; a hit on a word's first meaning outranks the same hit on a later one. */
function bestGloss(glosses: string[], rankOf: (gloss: string) => number): number {
  return best(
    glosses.map((g, i) => {
      const r = rankOf(g)
      return r > 0 ? r * 100 + 9 - Math.min(i, 9) : 0
    }),
  )
}

export const MAX_QUERY = 100

interface Query {
  q: string
  english: (gloss: string) => number
  ascii: boolean
  kanaQuery: string
  romajiQuery: string
}

// 100 per match quality, plus a small bonus per field: a match on the written word outranks the same quality of
// match on a meaning.
function scoreItem(e: Entry, { q, english, ascii, kanaQuery, romajiQuery }: Query): number {
  return Math.max(
    best(e.forms.map((f) => rank(f, q))) * 100 + 40,
    best(e.kana.map((k) => rank(k, kanaQuery))) * 100 + 30,
    ascii ? bestGloss(e.en, english) + 10 : 0,
    ascii ? best(e.romaji.map((r) => rank(r, romajiQuery))) * 100 : 0,
    ascii ? 0 : bestGloss(e.zh, (z) => rank(z, q)) + 10,
  )
}

/** A grammar point has one meaning: no bonus for which gloss matched. */
function scoreGrammar(e: Entry, { q, english, ascii, kanaQuery, romajiQuery }: Query): number {
  return Math.max(
    best(e.forms.map((f) => rank(f, q))) * 100 + 40,
    best(e.kana.map((k) => rank(k, kanaQuery))) * 100 + 30,
    ascii ? best(e.en.map(english)) * 100 + 10 : 0,
    ascii ? best(e.romaji.map((r) => rank(r, romajiQuery))) * 100 : 0,
    ascii ? 0 : best(e.zh.map((z) => rank(z, q))) * 100 + 10,
  )
}

function matches(entries: Entry[], query: Query, score: (e: Entry, q: Query) => number): SearchDoc[] {
  return entries
    .map((e) => ({ doc: e.doc, score: score(e, query) }))
    .filter((r) => r.score >= 100)
    .sort((a, b) => b.score - a.score || a.doc.id.localeCompare(b.doc.id))
    .map((r) => r.doc)
}

export function search(index: SearchIndex, query: string, limit = 50): SearchResult {
  // No entry is anywhere near this long, and converting thousands of letters to kana overflowed the stack.
  const raw = lower(query.slice(0, MAX_QUERY))
  if (!raw) return { vocab: [], grammar: [], kanji: [], topics: [], more: false }
  const q = strip(raw)
  const ascii = /^[\x20-\x7e]+$/.test(raw)
  const asKana = toHiragana(q, KANA_OPTS)
  const query_: Query = {
    q,
    // Dictionary style: "to eat" finds 食べる, whose glosses are indexed without the leading "to ".
    english: englishRanker(raw.replace(/^to\s+/, '') || raw),
    ascii,
    kanaQuery: isKana(asKana) ? asKana : '',
    romajiQuery: ascii ? q.replace(/[^a-z]/g, '') : '',
  }
  const vocab = matches(index.vocab, query_, scoreItem)
  const grammar = matches(index.grammar, query_, scoreGrammar)
  const kanji = matches(index.kanji, query_, scoreItem)
  const topics = matches(index.topic, query_, scoreItem)
  return {
    vocab: vocab.slice(0, limit),
    grammar: grammar.slice(0, limit),
    kanji: kanji.slice(0, limit),
    topics: topics.slice(0, limit),
    more: [vocab, grammar, kanji, topics].some((list) => list.length > limit),
  }
}
