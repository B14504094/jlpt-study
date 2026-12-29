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
import { LEVELS, type GrammarPoint, type Kanji, type Level, type Localized, type Pos, type VocabItem } from '../data/schema.ts'
import PARTICLES from '../data/particles.json'
import { findForm, type FoundForm } from './findForm.ts'
import { hasKanji, readingOf, stripFurigana } from './furigana.ts'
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
  /** The lists that have something, the one with the best match first. */
  order: SearchList[]
  /** The words that were found by a form of them (食べました), by id. */
  forms: ReadonlyMap<string, FoundForm>
  /** True when more matches exist than were returned. */
  more: boolean
}
export type SearchList = 'vocab' | 'grammar' | 'kanji' | 'topics'

/** The matching forms of the index entries (in the browser: cheap, no romaji to work out). */
export function prepareIndex(docs: Iterable<SearchDoc>): SearchIndex {
  const index: SearchIndex = { vocab: [], grammar: [], kanji: [], topic: [] }
  for (const doc of docs) {
    // A grammar pattern is found by each of its forms, with and without what is in brackets: 〜ゆえ（に）／〜がゆえに, 〜から（理由）.
    const patterns = doc.type === 'grammar' ? doc.text.split('／').flatMap((p) => [p, p.replace(/（[^（）]*）/g, '')]) : []
    const forms = uniq([doc.text, ...patterns, ...(doc.alt ?? [])].map(strip)).filter(Boolean)
    index[doc.type].push({
      doc,
      forms,
      // A grammar pattern is matched in kana too (〜てください by てください).
      kana: doc.type === 'grammar' ? uniq(forms.map(hira)) : readingsOf(doc).map(hira),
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

/** How well something matches: 3 = exact, 2 = starts with (English: a whole word), 1 = contains, 0 = no match. */
type Quality = 0 | 1 | 2 | 3
/**
 * `place` tells matches of one quality apart: the word as it is written, in kanji (3); its reading or, when it is exact, its
 * first meaning (2); a form of it, or a part of its first meaning (1); a later meaning (0).
 */
interface Match {
  quality: Quality
  place: 0 | 1 | 2 | 3
  /** Found by its reading in romaji: "go" is 行く before it is 五. */
  romaji?: boolean
}
const NONE: Match = { quality: 0, place: 0 }

const compare = (a: Match, b: Match) => b.quality - a.quality || b.place - a.place
const best = (all: Match[]): Match => all.reduce((m, x) => (compare(x, m) < 0 ? x : m), NONE)

function rank(field: string, q: string): Quality {
  if (!q || !field) return 0
  if (field === q) return 3
  if (field.startsWith(q)) return 2
  return field.includes(q) ? 1 : 0
}

/** The meanings a gloss lists, without notes and gaps: 因為…；由於…（正式） is 因為 and 由於. */
const partsOf = (gloss: string) =>
  gloss
    .replace(/（[^（）]*）|\([^()]*\)/g, '')
    .split(/[、；，／,;/]/)
    .map((p) => p.replace(/[…～〜~.]+/g, ' ').trim())

/**
 * English glosses match best on whole words ("eat" should beat "weather").
 * 3 = a meaning of the gloss is the query, 2 = whole word, 1 = part of a word.
 */
function englishRanker(q: string): (gloss: string) => Quality {
  // Compiled once per search, not once per gloss (tens of thousands of glosses).
  const word = new RegExp(`(^|[^a-z])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`)
  return (gloss) => {
    if (!gloss.includes(q)) return 0
    return word.test(gloss) ? 2 : q.length >= 3 ? 1 : 0
  }
}

/** The best meaning: exact when one of those listed is the query. */
function meaning(glosses: string[], q: string, rankOf: (gloss: string) => Quality): Match {
  return best(
    glosses.map((g, i) => {
      const quality = rankOf(g)
      // (Taken apart only where the query is in it.)
      const at = quality ? partsOf(g).indexOf(q) : -1
      return at >= 0 ? { quality: 3, place: i === 0 && at === 0 ? 2 : 0 } : { quality: Math.min(quality, 2) as Quality, place: i === 0 ? 1 : 0 }
    }),
  )
}

export const MAX_QUERY = 100

interface Query {
  q: string
  /** As typed, for the meanings: without the "to " of a verb. */
  gloss: string
  english: (gloss: string) => Quality
  ascii: boolean
  kanaQuery: string
  romajiQuery: string
}

function matchOf(e: Entry, { q, gloss, english, ascii, kanaQuery, romajiQuery }: Query): Match {
  const direct = (fields: string[], by: string): Match => ({ quality: Math.max(0, ...fields.map((f) => rank(f, by))) as Quality, place: 2, romaji: ascii })
  return best([
    ascii ? meaning(e.en, gloss, english) : meaning(e.zh, q, (z) => rank(z, q)),
    e.doc.text === q && hasKanji(q) ? { quality: 3, place: 3 } : direct(e.forms, q),
    direct(e.kana, kanaQuery),
    ascii ? direct(e.romaji, romajiQuery) : NONE,
  ])
}

/** A form is only looked for from two kana on: one is the beginning of too many. */
const formOf = (d: SearchDoc, q: string, kana: string): FoundForm | undefined => {
  if (!d.verbGroup && !d.adjType) return undefined
  for (const word of [d.text, ...(d.alt ?? [])]) {
    const found = findForm({ word, reading: d.reading?.[0] ?? word, verbGroup: d.verbGroup, adjType: d.adjType }, q, kana)
    if (found) return found
  }
  return undefined
}

interface Found {
  doc: SearchDoc
  match: Match
  form?: FoundForm
}

/** Words people no longer say (lesson 0) come after those of every level. */
const levelOf = (d: SearchDoc) => (d.lesson === 0 ? LEVELS.length : LEVELS.indexOf(d.level))

/** The best match first, then the easier level; a word before a part of words (人, 〜人), a meaning before romaji; then the lesson. */
const byBest = (a: Found, b: Found) =>
  compare(a.match, b.match) ||
  levelOf(a.doc) - levelOf(b.doc) ||
  Number(a.doc.text.includes('〜')) - Number(b.doc.text.includes('〜')) ||
  Number(!!a.match.romaji) - Number(!!b.match.romaji) ||
  (a.doc.lesson ?? 0) - (b.doc.lesson ?? 0) ||
  a.doc.id.localeCompare(b.doc.id)

export function search(index: SearchIndex, query: string, limit = 50): SearchResult {
  // No entry is anywhere near this long, and converting thousands of letters to kana overflowed the stack.
  const raw = lower(query.slice(0, MAX_QUERY)).replace(/[。！？!?]+$/, '')
  if (!raw) return { vocab: [], grammar: [], kanji: [], topics: [], order: [], forms: new Map(), more: false }
  const q = strip(raw)
  const ascii = /^[\x20-\x7e]+$/.test(raw)
  const asKana = toHiragana(q, KANA_OPTS)
  // Dictionary style: "to eat" finds 食べる, whose glosses are indexed without the leading "to ".
  const gloss = raw.replace(/^to\s+/, '') || raw
  const query_: Query = {
    q,
    gloss,
    english: englishRanker(gloss),
    ascii,
    kanaQuery: isKana(asKana) ? asKana : '',
    romajiQuery: ascii ? q.replace(/[^a-z]/g, '') : '',
  }
  const find = (entries: Entry[], forms = false): Found[] => {
    const out: Found[] = []
    for (const e of entries) {
      const match = matchOf(e, query_)
      const form = forms && match.quality < 3 && q.length > 1 ? formOf(e.doc, q, query_.kanaQuery) : undefined
      if (form) out.push({ doc: e.doc, match: { quality: 3, place: form.as.length ? 1 : 2 }, form })
      else if (match.quality) out.push({ doc: e.doc, match })
    }
    return out.sort(byBest)
  }
  const lists: Record<SearchList, Found[]> = { vocab: find(index.vocab, true), grammar: find(index.grammar), kanji: find(index.kanji), topics: find(index.topic) }
  const docs = (list: SearchList) => lists[list].slice(0, limit).map((r) => r.doc)
  // An exact match comes before a part of a longer one here as well; grammar and words as good as each other: the easier level.
  const order = (Object.keys(lists) as SearchList[]).filter((l) => lists[l].length)
  const top = (l: SearchList) => lists[l][0]
  const words = (l: SearchList) => l === 'vocab' || l === 'grammar'
  order.sort((a, b) => top(b).match.quality - top(a).match.quality || (words(a) && words(b) ? levelOf(top(a).doc) - levelOf(top(b).doc) || compare(top(a).match, top(b).match) : 0))
  return {
    vocab: docs('vocab'),
    grammar: docs('grammar'),
    kanji: docs('kanji'),
    topics: docs('topics'),
    order,
    forms: new Map(lists.vocab.slice(0, limit).flatMap((r) => (r.form ? [[r.doc.id, r.form] as const] : []))),
    more: Object.values(lists).some((list) => list.length > limit),
  }
}
