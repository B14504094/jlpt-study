/**
 * The full lists (單字表) of words, kanji and grammar points: one row model for the three kinds, the
 * filters, the sort orders and which columns a screen or a printed sheet shows. Pure functions: the page
 * (pages/WordList.tsx) only draws what these return. The rows are made from the search index (lib/search.ts), so
 * a list loads one small file per level, not the lessons.
 */
import { toHiragana } from 'wanakana'
import { LEVELS, OLD_LESSON, type Level, type Localized, type Pos } from '../data/schema.ts'
import { stripFurigana } from './furigana.ts'
import { meaningText } from './meaning.ts'
import { readingsOf, type SearchDoc } from './search.ts'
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
  /** How it differs from Chinese: letters of the tags as in the index, '' for the same (none for a word in kana). */
  tags?: string
  /** Hiragana to sort by (あいうえお order). */
  sortKey: string
  /** Lower-case text the search box looks in: the headword, readings, romaji and both meanings. */
  hay: string
}

const kana = (s: string) => toHiragana(s.normalize('NFKC').toLowerCase(), { convertLongVowelMark: false })
const compact = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s　'’・]/g, '')

const hay = (parts: readonly string[]) => parts.join('\n').toLowerCase()

function vocabRow(d: SearchDoc): ListRow {
  const reading = d.reading?.[0] ?? ''
  return {
    ...rowBase(d, 'vocab'),
    reading,
    meaning: meaningText({ word: d.text, reading, alt: d.alt, meanings: { en: d.en, zhHant: d.zh } }),
    pos: d.pos ?? [],
    verbGroup: d.verbGroup,
    adjType: d.adjType,
    tags: d.tags ?? (/[\u3400-\u9fff々]/u.test(d.text) ? '' : undefined),
    sortKey: kana(reading),
    hay: hay([d.text, ...(d.alt ?? []), kana(reading), ...(d.romaji ?? []).map(compact), ...d.en, ...d.zh]),
  }
}

function kanjiRow(d: SearchDoc): ListRow {
  const { on = [], kun = [] } = d
  return {
    ...rowBase(d, 'kanji'),
    on: on.join('、'),
    kun: kun.join('、'),
    meaning: { en: d.en.join(', '), zhHant: d.zh.join('、') },
    strokes: d.strokes,
    tags: d.tags ?? '',
    sortKey: kana(kun[0]?.replace(/[.-]/g, '') ?? on[0] ?? d.text),
    hay: hay([d.text, d.tw ?? '', ...readingsOf(d).map(kana), ...(d.romaji ?? []).map(compact), ...d.en, ...d.zh]),
  }
}

function grammarRow(d: SearchDoc): ListRow {
  const head = stripFurigana(d.text)
  const formation = d.formation ?? ''
  return {
    ...rowBase(d, 'grammar'),
    head,
    formation,
    sortKey: kana(head.replace(/^[〜~～…]+/, '')),
    hay: hay([head, formation, ...d.en, ...d.zh]),
  }
}

const rowBase = (d: SearchDoc, kind: ListKind): ListRow => ({
  kind,
  id: d.id,
  level: d.level,
  lesson: d.lesson ?? 0,
  head: d.text,
  reading: '',
  on: '',
  kun: '',
  formation: '',
  meaning: { en: d.en[0], zhHant: d.zh[0] },
  pos: [],
  sortKey: '',
  hay: '',
})

const ROW: Record<ListKind, (d: SearchDoc) => ListRow> = { vocab: vocabRow, kanji: kanjiRow, grammar: grammarRow }

/** The rows of one list, from the index entries of any kind. */
export function listRows(kind: ListKind, docs: readonly SearchDoc[]): ListRow[] {
  // (Words people no longer say are on a page of their own: pages/OldWords.tsx.)
  return docs.filter((d) => d.type === kind && d.lesson !== OLD_LESSON).map(ROW[kind])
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
  /** Words and kanji by how they differ from Chinese; one with two tags is found under both, `differs` is any tag. */
  group?: GroupFilter
  status: Status
  query: string
}

export const GROUP_FILTERS = ['all', 'same', 'form', 'japan', 'meaning', 'differs'] as const
export type GroupFilter = (typeof GROUP_FILTERS)[number]

export const NO_FILTER: ListFilter = { level: 'all', pos: 'all', status: 'all', query: '' }

const GROUP_LETTER = { form: 'b', japan: 'c', meaning: 'd' } as const

/** A row passes the filter on how it differs from Chinese (grammar is never filtered by it). */
export function groupMatches(r: Pick<ListRow, 'kind' | 'tags'>, g: GroupFilter | undefined): boolean {
  if (!g || g === 'all' || r.kind === 'grammar') return true
  if (r.tags === undefined) return false
  if (g === 'same' || g === 'differs') return (r.tags === '') === (g === 'same')
  return r.tags.includes(GROUP_LETTER[g])
}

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
    if (!groupMatches(r, f.group)) return false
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
