/** The word, kanji and grammar lists: filters, sort orders and the columns of the screen and the printed sheet. */
import { describe, expect, it } from 'vitest'
import type { GrammarPoint, Kanji, Level, Pos, VocabItem } from '../src/data/schema.ts'
import { searchDocs } from '../src/lib/search.ts'
import { newCard } from '../src/lib/srs.ts'
import {
  COLUMNS,
  DEFAULT_PRINT_COLUMNS,
  NO_FILTER,
  columnLabelKey,
  filterRows,
  listColumns,
  listRows,
  maxLesson,
  pairRows,
  posGroups,
  screenColumns,
  sortRows,
  toggleColumn,
  type ListFilter,
  type ListRow,
} from '../src/lib/wordList.ts'
import { dataFile, n5 } from './helpers.ts'

// The page makes its rows from the search index, so the tests do too.
const vocabRow = (v: VocabItem) => listRows('vocab', searchDocs({ vocab: [v] }))[0]
const kanjiRow = (k: Kanji) => listRows('kanji', searchDocs({ kanji: [k] }))[0]
const grammarRow = (g: GrammarPoint) => listRows('grammar', searchDocs({ grammar: [g] }))[0]

let seq = 0
function word(word: string, reading: string, over: Partial<VocabItem> = {}): VocabItem {
  seq++
  const level: Level = over.level ?? 'N5'
  return {
    id: `${level.toLowerCase()}-v-${String(seq).padStart(4, '0')}`,
    level,
    lesson: 1,
    word,
    reading,
    pos: ['n'],
    meanings: { en: [`meaning of ${word}`], zhHant: [`${word}的意思`] },
    example: { ja: word, furigana: word, en: 'e', zhHant: 'z', target: word },
    tags: ['basic'],
    ...over,
  }
}

const items = [
  word('犬', 'いぬ', { lesson: 2, meanings: { en: ['dog'], zhHant: ['狗'] } }),
  word('食べる', 'たべる', { lesson: 1, pos: ['v1', 'vt'], verbGroup: 2, meanings: { en: ['to eat'], zhHant: ['吃'] } }),
  word('書く', 'かく', { lesson: 3, pos: ['v5', 'vt'], verbGroup: 1, meanings: { en: ['to write'], zhHant: ['寫'] } }),
  word('大きい', 'おおきい', { lesson: 2, pos: ['adj-i'], adjType: 'i', meanings: { en: ['big'], zhHant: ['大的'] } }),
  word('静か', 'しずか', { lesson: 3, pos: ['adj-na'], adjType: 'na', meanings: { en: ['quiet'], zhHant: ['安靜'] } }),
  word('勉強', 'べんきょう', { lesson: 1, pos: ['n', 'vs'], verbGroup: 3, meanings: { en: ['study'], zhHant: ['讀書'] } }),
  word('とても', 'とても', { lesson: 1, pos: ['adv'], meanings: { en: ['very'], zhHant: ['非常'] } }),
  word('が', 'が', { lesson: 2, pos: ['prt'], meanings: { en: ['subject marker'], zhHant: ['主詞標記'] } }),
  word('経済', 'けいざい', { level: 'N3', lesson: 1, meanings: { en: ['economy'], zhHant: ['經濟'] } }),
  word('愛', 'あい', { level: 'N3', lesson: 4, meanings: { en: ['love'], zhHant: ['愛'] } }),
]
const rows = items.map(vocabRow)
const idOf = (w: string) => items.find((i) => i.word === w)!.id
const heads = (rs: ListRow[]) => rs.map((r) => r.head)
const none = { cards: {}, mistakes: {} }
const f = (over: Partial<ListFilter>): ListFilter => ({ ...NO_FILTER, ...over })

describe('filters', () => {
  it('keeps everything with no filter', () => {
    expect(filterRows(rows, NO_FILTER, none)).toHaveLength(rows.length)
  })

  it('filters by level', () => {
    expect(heads(filterRows(rows, f({ level: 'N3' }), none)).sort()).toEqual(['愛', '経済'].sort())
    expect(filterRows(rows, f({ level: 'N5' }), none)).toHaveLength(8)
    expect(filterRows(rows, f({ level: 'N1' }), none)).toHaveLength(0)
  })

  it('filters by an inclusive lesson range, open at either end', () => {
    const n5Rows = f({ level: 'N5' })
    expect(heads(filterRows(rows, { ...n5Rows, from: 2, to: 2 }, none)).sort()).toEqual(['が', '大きい', '犬'].sort())
    expect(filterRows(rows, { ...n5Rows, from: 2 }, none).every((r) => r.lesson >= 2)).toBe(true)
    expect(filterRows(rows, { ...n5Rows, to: 1 }, none).every((r) => r.lesson <= 1)).toBe(true)
    expect(filterRows(rows, { ...n5Rows, from: 3, to: 2 }, none)).toHaveLength(0)
  })

  it('filters by part of speech; a する-noun counts as a noun and as a verb', () => {
    const pick = (pos: ListFilter['pos']) => heads(filterRows(rows, f({ pos }), none)).sort()
    expect(pick('verb')).toEqual(['書く', '食べる', '勉強'].sort())
    expect(pick('noun')).toEqual(['犬', '勉強', '愛', '経済'].sort())
    expect(pick('adj-i')).toEqual(['大きい'])
    expect(pick('adj-na')).toEqual(['静か'])
    expect(pick('adv')).toEqual(['とても'])
    expect(pick('other')).toEqual(['が'])
  })

  it('classifies parts of speech', () => {
    const p = (...x: Pos[]) => posGroups(x)
    expect(p('v5', 'vi')).toEqual(['verb'])
    expect(p('adj-no')).toEqual(['other'])
    expect(p('n', 'adj-no')).toEqual(['noun', 'other'])
    expect(p('ctr')).toEqual(['noun'])
  })

  it('filters by learned, not learned and in Mistakes, with the same meaning of learned as the lessons', () => {
    const cards = {
      [idOf('犬')]: { ...newCard(0), reps: 2 },
      // Seen but never answered right: not learned.
      [idOf('書く')]: { ...newCard(0), reps: 0 },
    }
    const mistakes = { [idOf('書く')]: { n: 1, at: 0 }, [idOf('愛')]: { n: 3, at: 0 } }
    const progress = { cards, mistakes }
    expect(heads(filterRows(rows, f({ status: 'learned' }), progress))).toEqual(['犬'])
    expect(filterRows(rows, f({ status: 'notLearned' }), progress)).toHaveLength(rows.length - 1)
    expect(heads(filterRows(rows, f({ status: 'mistakes' }), progress)).sort()).toEqual(['書く', '愛'].sort())
    expect(filterRows(rows, f({ status: 'learned', level: 'N3' }), progress)).toHaveLength(0)
  })

  it('searches the word, the reading in hiragana or katakana, the romaji and either meaning', () => {
    const q = (query: string) => heads(filterRows(rows, f({ query }), none))
    expect(q('犬')).toEqual(['犬'])
    expect(q('たべ')).toEqual(['食べる'])
    expect(q('タベ')).toEqual(['食べる'])
    expect(q('taberu')).toEqual(['食べる'])
    expect(q('BEN')).toEqual(['勉強'])
    expect(q('to write')).toEqual(['書く'])
    expect(q('安靜')).toEqual(['静か'])
    expect(q('  quiet ')).toEqual(['静か'])
    expect(q('zzzz')).toEqual([])
  })

  it('combines the filters', () => {
    expect(heads(filterRows(rows, f({ level: 'N5', pos: 'verb', from: 2 }), none))).toEqual(['書く'])
  })

  it('finds the largest lesson of a level', () => {
    expect(maxLesson(rows, 'N5')).toBe(3)
    expect(maxLesson(rows, 'N3')).toBe(4)
    expect(maxLesson(rows, 'all')).toBe(4)
    expect(maxLesson(rows, 'N1')).toBe(0)
  })
})

describe('sorting', () => {
  it('lesson: level, then lesson, then the order inside the lesson', () => {
    const sorted = sortRows(rows, 'lesson')
    expect(heads(sorted)).toEqual(['食べる', '勉強', 'とても', '犬', '大きい', 'が', '書く', '静か', '経済', '愛'])
  })

  it('reading: あいうえお order across levels', () => {
    expect(sortRows(rows, 'reading').map((r) => r.reading)).toEqual([
      'あい',
      'いぬ',
      'おおきい',
      'が',
      'かく',
      'けいざい',
      'しずか',
      'たべる',
      'とても',
      'べんきょう',
    ])
    expect(heads(sortRows(rows, 'reading')).slice(0, 4)).toEqual(['愛', '犬', '大きい', 'が'])
  })

  it('reading: katakana and long marks sort with hiragana, small kana after the plain ones', () => {
    const mixed = [word('コーヒー', 'コーヒー'), word('いす', 'いす'), word('えき', 'えき'), word('アイス', 'アイス')].map(vocabRow)
    expect(heads(sortRows(mixed, 'reading'))).toEqual(['アイス', 'いす', 'えき', 'コーヒー'])
  })

  it('level: grouped by level, あいうえお order inside each level', () => {
    const sorted = sortRows(rows, 'level')
    expect(sorted.map((r) => r.level)).toEqual(['N5', 'N5', 'N5', 'N5', 'N5', 'N5', 'N5', 'N5', 'N3', 'N3'])
    expect(heads(sorted).slice(8)).toEqual(['愛', '経済'])
    expect(heads(sorted).slice(0, 3)).toEqual(['犬', '大きい', 'が'])
  })

  it('does not change the list it is given', () => {
    const before = heads(rows)
    sortRows(rows, 'reading')
    expect(heads(rows)).toEqual(before)
  })
})

describe('columns', () => {
  const cols = (kind: Parameters<typeof listColumns>[0], chosen: readonly Parameters<typeof listColumns>[1][number][], hide = { reading: false, meaning: false }) =>
    listColumns(kind, chosen, hide).map((c) => (c.blank ? `${c.id}:blank` : c.id))

  it('draws the chosen columns in the kind\'s order and always the headword', () => {
    expect(cols('vocab', DEFAULT_PRINT_COLUMNS.vocab)).toEqual(['head', 'reading', 'meaning', 'pos', 'lesson'])
    expect(cols('vocab', ['lesson', 'meaning'])).toEqual(['head', 'meaning', 'lesson'])
    expect(cols('kanji', DEFAULT_PRINT_COLUMNS.kanji)).toEqual(['head', 'on', 'kun', 'meaning', 'strokes', 'lesson'])
    expect(cols('grammar', DEFAULT_PRINT_COLUMNS.grammar)).toEqual(['head', 'formation', 'meaning', 'lesson'])
  })

  it('ignores columns the kind does not have', () => {
    expect(cols('grammar', ['reading', 'on', 'strokes', 'class', 'meaning'])).toEqual(['head', 'meaning'])
    expect(cols('vocab', ['strokes', 'formation', 'on'])).toEqual(['head'])
  })

  it('hide reading blanks the reading cells but keeps the column (kanji: on and kun)', () => {
    const hide = { reading: true, meaning: false }
    expect(cols('vocab', DEFAULT_PRINT_COLUMNS.vocab, hide)).toEqual(['head', 'reading:blank', 'meaning', 'pos', 'lesson'])
    expect(cols('kanji', DEFAULT_PRINT_COLUMNS.kanji, hide)).toEqual(['head', 'on:blank', 'kun:blank', 'meaning', 'strokes', 'lesson'])
    expect(cols('grammar', DEFAULT_PRINT_COLUMNS.grammar, hide)).toEqual(['head', 'formation', 'meaning', 'lesson'])
  })

  it('hide meanings (a test sheet) blanks the meaning cells in every kind', () => {
    const hide = { reading: false, meaning: true }
    for (const kind of ['vocab', 'kanji', 'grammar'] as const) {
      const out = listColumns(kind, DEFAULT_PRINT_COLUMNS[kind], hide)
      expect(out.filter((c) => c.blank).map((c) => c.id)).toEqual(['meaning'])
      expect(out.map((c) => c.id)).toContain('meaning')
    }
  })

  it('hides both at once', () => {
    expect(cols('vocab', ['reading', 'meaning'], { reading: true, meaning: true })).toEqual(['head', 'reading:blank', 'meaning:blank'])
  })

  it('the screen shows the level column only when levels are mixed', () => {
    expect(screenColumns('vocab', true)).toContain('level')
    expect(screenColumns('vocab', false)).not.toContain('level')
    expect(screenColumns('vocab', false)).toEqual(['done', 'head', 'reading', 'meaning', 'pos', 'class', 'lesson'])
  })

  it('switches a print column on and off, but never the headword', () => {
    expect(toggleColumn('vocab', ['head', 'reading'], 'class')).toEqual(['head', 'reading', 'class'])
    expect(toggleColumn('vocab', ['head', 'reading', 'class'], 'reading')).toEqual(['head', 'class'])
    expect(toggleColumn('vocab', ['head', 'reading'], 'head')).toEqual(['head', 'reading'])
    expect(toggleColumn('vocab', ['head'], 'lesson')).toEqual(['head', 'lesson'])
  })

  it('names the headword column after the kind', () => {
    expect(columnLabelKey('vocab', 'head')).toBe('list.col.head.vocab')
    expect(columnLabelKey('kanji', 'head')).toBe('list.col.head.kanji')
    expect(columnLabelKey('grammar', 'head')).toBe('list.col.head.grammar')
    expect(columnLabelKey('vocab', 'reading')).toBe('list.col.reading')
    for (const kind of ['vocab', 'kanji', 'grammar'] as const) for (const c of COLUMNS[kind]) expect(columnLabelKey(kind, c)).toMatch(/^list\.col\./)
  })

  it('pairs neighbouring rows for the compact sheet', () => {
    expect(pairRows([1, 2, 3, 4, 5])).toEqual([[1, 2], [3, 4], [5, undefined]])
    expect(pairRows([])).toEqual([])
  })
})

describe('kanji and grammar rows (real N5 data)', () => {
  const kanji = dataFile<{ kanji: Kanji[] }>('kanji/n5.json').kanji
  const kRows = kanji.map(kanjiRow)
  const gRows = n5.grammar.map(grammarRow)

  it('builds a row for every kanji with its readings, strokes and lesson', () => {
    expect(kRows).toHaveLength(kanji.length)
    const one = kRows.find((r) => r.head === '一')!
    expect(one.on).toBe('イチ、イツ')
    expect(one.kun).toContain('ひと.つ')
    expect(one.strokes).toBe(1)
    expect(one.lesson).toBe(1)
    expect(one.meaning.en).toBe('one')
  })

  it('searches kanji by character, reading (kana or romaji) and meaning', () => {
    const q = (query: string) => heads(filterRows(kRows, f({ query }), none))
    expect(q('一')).toContain('一')
    expect(q('ひと')).toContain('一')
    expect(q('イチ')).toContain('一')
    expect(q('ichi')).toContain('一')
    expect(q('one')).toContain('一')
  })

  it('sorts kanji by reading', () => {
    const sorted = sortRows(kRows, 'reading')
    const keys = sorted.map((r) => r.sortKey)
    expect(keys).toEqual([...keys].sort((a, b) => new Intl.Collator('ja').compare(a, b)))
  })

  it('builds grammar rows with the pattern, formation and both meanings; the part-of-speech filter does not apply', () => {
    expect(gRows).toHaveLength(n5.grammar.length)
    expect(gRows[0].head).toBe('〜は〜です')
    expect(gRows[0].formation).toBe('N1 + は + N2 + です')
    expect(filterRows(gRows, f({ pos: 'verb' }), none)).toHaveLength(gRows.length)
    expect(heads(filterRows(gRows, f({ query: '是' }), none))).toContain('〜は〜です')
    expect(heads(filterRows(gRows, f({ query: 'A is B' }), none))).toContain('〜は〜です')
  })

  it('learned and Mistakes work on kanji and grammar ids too', () => {
    const k = kRows[0]
    const g = gRows[0]
    const progress = { cards: { [k.id]: { ...newCard(0), reps: 1 } }, mistakes: { [g.id]: { n: 1, at: 0 } } }
    expect(filterRows(kRows, f({ status: 'learned' }), progress).map((r) => r.id)).toEqual([k.id])
    expect(filterRows(gRows, f({ status: 'mistakes' }), progress).map((r) => r.id)).toEqual([g.id])
  })
})
