/**
 * The full lists (單字表) of words, kanji and grammar points: one row model for the three kinds, the
 * filters, the sort orders and which columns a screen or a printed sheet shows. Pure functions: the page
 * (pages/WordList.tsx) only draws what these return.
 */
import { toHiragana } from 'wanakana'
import { LEVELS, type GrammarPoint, type Kanji, type Level, type Localized, type Pos, type VocabItem } from '../data/schema.ts'
import { stripFurigana } from './furigana.ts'
import { romaji } from './kana.ts'
import { meaningText } from './questions.ts'
import { isLearned, type Card } from './srs.ts'

export const LIST_KINDS = ['vocab', 'kanji', 'grammar'] as const
export type ListKind = (typeof LIST_KINDS)[number]
export const isListKind = (s: string | undefined): s is ListKind => (LIST_KINDS as readonly string[]).includes(s ?? '')

export type ColumnId = 'head' | 'reading' | 'on' | 'kun' | 'formation' | 'meaning' | 'pos' | 'class' | 'strokes' | 'lesson' | 'level' | 'done'

/** Every column a kind has, in the order they are drawn. */
export const COLUMNS: Record<ListKind, readonly ColumnId[]> = {
  vocab: ['done', 'head', 'reading', 'meaning', 'pos', 'class', 'lesson', 'level'],
  kanji: ['done', 'head', 'on', 'kun', 'meaning', 'strokes', 'lesson', 'level'],
  grammar: ['done', 'head', 'formation', 'meaning', 'lesson', 'level'],
}

/** What a printed sheet shows to begin with (the learner can change it in the print options). */
export const DEFAULT_PRINT_COLUMNS: Record<ListKind, readonly ColumnId[]> = {
  vocab: ['head', 'reading', 'meaning', 'pos', 'lesson'],
  kanji: ['head', 'on', 'kun', 'meaning', 'strokes', 'lesson'],
  grammar: ['head', 'formation', 'meaning', 'lesson'],
}

/** Columns the learner may switch off for print: the headword always stays. */
export const OPTIONAL_COLUMNS = (kind: ListKind): ColumnId[] => COLUMNS[kind].filter((c) => c !== 'head')

/** The i18n key of a column's heading (the headword column is called word, kanji or pattern). */
export function columnLabelKey(kind: ListKind, col: ColumnId): string {
  return col === 'head' ? `list.col.head.${kind}` : `list.col.${col}`
}

/** Columns that show how a word is read: hidden together by "hide reading". */
const READING_COLUMNS: readonly ColumnId[] = ['reading', 'on', 'kun']

export interface Hide {
  reading: boolean
  meaning: boolean
}

export interface ColumnSpec {
  id: ColumnId
  /** The cells are drawn empty (self-test); the column and its heading stay. */
  blank: boolean
}

/**
 * The columns of a table, in drawing order: the chosen ones the kind has (the headword is always there).
 * A hidden column stays, with empty cells, so the learner can write the answers on paper.
 */
export function listColumns(kind: ListKind, chosen: readonly ColumnId[], hide: Hide): ColumnSpec[] {
  return COLUMNS[kind]
    .filter((c) => c === 'head' || chosen.includes(c))
    .map((id) => ({ id, blank: (hide.reading && READING_COLUMNS.includes(id)) || (hide.meaning && id === 'meaning') }))
}

/** What the screen shows: everything the kind has, the level only when levels are mixed. */
export function screenColumns(kind: ListKind, allLevels: boolean): ColumnId[] {
  return COLUMNS[kind].filter((c) => c !== 'level' || allLevels)
}

export interface ListRow {
  kind: ListKind
  id: string
  level: Level
  lesson: number
  /** The word, the kanji or the pattern, as plain text. */
  head: string
  /** Kana reading (words only). */
  reading: string
  /** On and kun readings joined for display (kanji only). */
  on: string
  kun: string
  formation: string
  meaning: Localized
  pos: readonly Pos[]
  verbGroup?: 1 | 2 | 3
  adjType?: 'i' | 'na'
  strokes?: number
  /** Hiragana to sort by (あいうえお order). */
  sortKey: string
  /** Lower-case text the search box looks in: the headword, readings, romaji and both meanings. */
  hay: string
}

const kana = (s: string) => toHiragana(s.normalize('NFKC').toLowerCase(), { convertLongVowelMark: false })
const compact = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s　'’・]/g, '')

export function vocabRow(v: VocabItem): ListRow {
  const meaning = meaningText(v)
  return {
    kind: 'vocab',
    id: v.id,
    level: v.level,
    lesson: v.lesson,
    head: v.word,
    reading: v.reading,
    on: '',
    kun: '',
    formation: '',
    meaning,
    pos: v.pos,
    verbGroup: v.verbGroup,
    adjType: v.adjType,
    sortKey: kana(v.reading),
    hay: [v.word, ...(v.alt ?? []), kana(v.reading), compact(romaji(v.reading)), ...v.meanings.en, ...v.meanings.zhHant].join('\n').toLowerCase(),
  }
}

export function kanjiRow(k: Kanji): ListRow {
  const first = k.kun[0]?.replace(/[.-]/g, '') ?? (k.on[0] ? toHiragana(k.on[0]) : k.char)
  const readings = [...k.on.map((r) => kana(r)), ...k.kun.map((r) => r.replace(/[.-]/g, ''))]
  return {
    kind: 'kanji',
    id: k.id,
    level: k.level,
    lesson: k.lesson,
    head: k.char,
    reading: '',
    on: k.on.join('、'),
    kun: k.kun.join('、'),
    formation: '',
    meaning: { en: k.meanings.en.join(', '), zhHant: k.meanings.zhHant.join('、') },
    pos: [],
    strokes: k.strokes,
    sortKey: kana(first),
    hay: [k.char, k.tw ?? '', ...readings, ...readings.map((r) => compact(romaji(r))), ...k.meanings.en, ...k.meanings.zhHant].join('\n').toLowerCase(),
  }
}

export function grammarRow(g: GrammarPoint): ListRow {
  const pattern = stripFurigana(g.pattern)
  return {
    kind: 'grammar',
    id: g.id,
    level: g.level,
    lesson: g.lesson,
    head: pattern,
    reading: '',
    on: '',
    kun: '',
    formation: stripFurigana(g.formation),
    meaning: g.meaning,
    pos: [],
    sortKey: kana(pattern.replace(/^[〜~～…]+/, '')),
    hay: [pattern, stripFurigana(g.formation), g.meaning.en, g.meaning.zhHant].join('\n').toLowerCase(),
  }
}

// ---- Filters ----

export const POS_FILTERS = ['all', 'noun', 'verb', 'adj-i', 'adj-na', 'adv', 'other'] as const
export type PosFilter = (typeof POS_FILTERS)[number]

const NOUN_POS: readonly Pos[] = ['n', 'pn', 'num', 'ctr']
const VERB_POS: readonly Pos[] = ['v1', 'v5', 'vk', 'vs', 'vz', 'vi', 'vt']

/** Which groups of the filter a word belongs to (a する-noun is both a noun and a verb). */
export function posGroups(pos: readonly Pos[]): PosFilter[] {
  const out: PosFilter[] = []
  if (pos.some((p) => NOUN_POS.includes(p))) out.push('noun')
  if (pos.some((p) => VERB_POS.includes(p))) out.push('verb')
  if (pos.includes('adj-i')) out.push('adj-i')
  if (pos.includes('adj-na')) out.push('adj-na')
  if (pos.includes('adv')) out.push('adv')
  if (out.length === 0 || pos.some((p) => !NOUN_POS.includes(p) && !VERB_POS.includes(p) && p !== 'adj-i' && p !== 'adj-na' && p !== 'adv')) out.push('other')
  return out
}

export const STATUSES = ['all', 'learned', 'notLearned', 'mistakes'] as const
export type Status = (typeof STATUSES)[number]

export interface ListFilter {
  level: Level | 'all'
  /** Lesson range, inclusive; undefined = no limit on that side. */
  from?: number
  to?: number
  pos: PosFilter
  status: Status
  query: string
}

export const NO_FILTER: ListFilter = { level: 'all', pos: 'all', status: 'all', query: '' }

export interface Progress {
  cards: Record<string, Card>
  mistakes: Record<string, unknown>
}

/** "Learned" is the same as everywhere else: answered right at least once (srs.isLearned). */
export function isRowLearned(row: ListRow, cards: Record<string, Card>): boolean {
  return isLearned(cards[row.id])
}

export function filterRows(rows: readonly ListRow[], f: ListFilter, progress: Progress): ListRow[] {
  const q = f.query.trim().toLowerCase()
  const qKana = q ? kana(q) : ''
  const qCompact = q ? compact(q) : ''
  return rows.filter((r) => {
    if (f.level !== 'all' && r.level !== f.level) return false
    if (f.from !== undefined && r.lesson < f.from) return false
    if (f.to !== undefined && r.lesson > f.to) return false
    if (f.pos !== 'all' && r.kind === 'vocab' && !posGroups(r.pos).includes(f.pos)) return false
    if (f.status !== 'all') {
      const learned = isRowLearned(r, progress.cards)
      if (f.status === 'learned' && !learned) return false
      if (f.status === 'notLearned' && learned) return false
      if (f.status === 'mistakes' && !(r.id in progress.mistakes)) return false
    }
    if (q && !r.hay.includes(q) && !(qKana && r.hay.includes(qKana)) && !(qCompact && r.hay.includes(qCompact))) return false
    return true
  })
}

// ---- Sorting ----

export const SORTS = ['lesson', 'reading', 'level'] as const
export type Sort = (typeof SORTS)[number]

const collator = new Intl.Collator('ja')
const levelIndex = (l: Level) => LEVELS.indexOf(l)
const byOrder = (a: ListRow, b: ListRow) => levelIndex(a.level) - levelIndex(b.level) || a.lesson - b.lesson || a.id.localeCompare(b.id)
const byReading = (a: ListRow, b: ListRow) => collator.compare(a.sortKey, b.sortKey) || collator.compare(a.head, b.head)

/**
 * lesson: the book's order (level, then lesson, then the order inside the lesson).
 * reading: あいうえお order of the reading, across levels.
 * level: grouped by level, あいうえお order inside each level.
 */
export function sortRows(rows: readonly ListRow[], sort: Sort): ListRow[] {
  const cmp =
    sort === 'reading'
      ? (a: ListRow, b: ListRow) => byReading(a, b) || byOrder(a, b)
      : sort === 'level'
        ? (a: ListRow, b: ListRow) => levelIndex(a.level) - levelIndex(b.level) || byReading(a, b) || byOrder(a, b)
        : byOrder
  return [...rows].sort(cmp)
}

/** The highest lesson number among the rows of a level (all levels: of every row). */
export function maxLesson(rows: readonly ListRow[], level: Level | 'all'): number {
  let max = 0
  for (const r of rows) if ((level === 'all' || r.level === level) && r.lesson > max) max = r.lesson
  return max
}

/** Pairs of neighbouring rows for the compact two-column sheet; the last pair may have one row. */
export function pairRows<T>(rows: readonly T[]): [T, T | undefined][] {
  const out: [T, T | undefined][] = []
  for (let i = 0; i < rows.length; i += 2) out.push([rows[i], rows[i + 1]])
  return out
}

/** Switch a column on or off in the print options (the headword cannot be switched off). */
export function toggleColumn(kind: ListKind, chosen: readonly ColumnId[], col: ColumnId): ColumnId[] {
  if (col === 'head') return [...chosen]
  const next = chosen.includes(col) ? chosen.filter((c) => c !== col) : [...chosen, col]
  return COLUMNS[kind].filter((c) => c === 'head' || next.includes(c))
}
