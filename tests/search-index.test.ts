import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { lessonData } from '../scripts/vite-lesson-data.ts'
import type { GrammarPoint, Kanji, Level, VocabItem } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { meaningText } from '../src/lib/meaning.ts'
import { prepareIndex, search, type SearchDoc } from '../src/lib/search.ts'
import { NO_FILTER, filterRows, listRows, sortRows, type ListFilter, type ListKind } from '../src/lib/wordList.ts'
import { dataFile } from './helpers.ts'

// The Search page loads a compact index per level (five files, about 0.7 MB gzipped), not every lesson of every
// level (738 files, 15 MB): what a search matches on, and the full items only for the results shown. The word,
// kanji and grammar lists are made from the same files, so the index also holds the columns they show.

const plugin = lessonData(fileURLToPath(new URL('..', import.meta.url)))
const LEVELS: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']

/** The module the plugin serves for a level's index, and the entries in it. */
function indexFile(level: Level): { code: string; docs: SearchDoc[] } {
  const load = plugin.load as (this: unknown, id: string) => string
  const code = load.call({ addWatchFile() {} }, `\0virtual:lesson-data/search/${level.toLowerCase()}`)
  const json = JSON.parse(code.slice('export default JSON.parse('.length, code.lastIndexOf(')'))) as string
  return { code, docs: (JSON.parse(json) as Omit<SearchDoc, 'level'>[]).map((d) => ({ ...d, level })) }
}

const files = new Map(LEVELS.map((l) => [l, indexFile(l)]))
const index = prepareIndex([...files.values()].flatMap((f) => f.docs))
const ids = (docs: SearchDoc[]) => docs.map((d) => d.id)
const texts = (docs: SearchDoc[]) => docs.map((d) => d.text)

describe('the search index files', () => {
  it('hold only what a search matches on and what the lists show', () => {
    const common = ['id', 'type', 'level', 'lesson', 'text', 'romaji', 'en', 'zh']
    const allowed = {
      vocab: new Set([...common, 'alt', 'reading', 'pos', 'verbGroup', 'adjType', 'tags']),
      kanji: new Set([...common, 'on', 'kun', 'tw', 'strokes', 'tags']),
      grammar: new Set([...common, 'formation']),
      topic: new Set([...common, 'reading']),
    }
    for (const [level, f] of files) {
      expect(f.docs.length, level).toBeGreaterThan(100)
      for (const d of f.docs) for (const key of Object.keys(d)) expect(allowed[d.type].has(key), `${d.id}.${key}`).toBe(true)
      expect(new Set(f.docs.map((d) => d.type)), level).toEqual(new Set(['vocab', 'grammar', 'kanji', 'topic']))
    }
  })

  it('are under 1 MB gzipped for every level together', () => {
    const sizes = LEVELS.map((l) => gzipSync(files.get(l)!.code).length)
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(1_000_000)
  })

  it('of one level are under 300 kB gzipped (a list of one level loads nothing else)', () => {
    for (const l of LEVELS) expect(gzipSync(files.get(l)!.code).length, l).toBeLessThan(300_000)
  })

  it('give every word, grammar point and kanji its lesson (to load the full item)', () => {
    for (const f of files.values()) for (const d of f.docs) if (d.type !== 'topic') expect(Number.isInteger(d.lesson), d.id).toBe(true)
  })
})

describe('search over every level', () => {
  it('finds a word by kanji, kana, katakana, romaji, English, "to …" and Chinese', () => {
    for (const q of ['食べる', 'たべる', 'タベル', 'taberu', 'eat', 'to eat', '吃']) expect(texts(search(index, q).vocab), q).toContain('食べる')
  })

  it('finds a word by either romaji of a particle は', () => {
    for (const q of ['konnichiwa', 'konnichiha']) expect(search(index, q).vocab.map((d) => d.reading?.[0]), q).toContain('こんにちは')
  })

  it('finds grammar by pattern and meaning', () => {
    expect(texts(search(index, 'てください').grammar)[0]).toContain('てください')
    expect(search(index, 'please').grammar.length).toBeGreaterThan(0)
  })

  it('finds a kanji by itself, its readings (kana or romaji) and its meanings', () => {
    const kanji = (q: string) => texts(search(index, q).kanji)
    expect(kanji('食')[0]).toBe('食')
    for (const q of ['しょく', 'ショク', 'shoku', 'たべる', 'eat', '吃']) expect(kanji(q), q).toContain('食')
    // A kun reading is matched without its okurigana dot (た.べる).
    expect(search(index, 'た.べる').kanji).toEqual([])
  })

  it('finds a topic page by its name in English, Chinese or Japanese, and its sections by their titles', () => {
    for (const q of ['particles', '助詞', 'じょし', 'joshi']) expect(ids(search(index, q).topics), q).toContain('topic:particles')
    expect(ids(search(index, 'the topic').topics)).toContain('topic:particles#wa-topic')
    // The topic page is listed once, at its first level.
    expect(search(index, 'particles').topics.filter((d) => d.id === 'topic:particles').map((d) => d.level)).toEqual(['N5'])
  })

  it('searches every level', () => {
    for (const level of LEVELS) expect(search(index, files.get(level)!.docs.find((d) => d.type === 'vocab')!.text).vocab.some((d) => d.level === level), level).toBe(true)
  })

  it('answers within a fraction of a second', () => {
    const start = performance.now()
    for (const q of ['taberu', 'eat', '食', 'の', 'to go', 'particles', 'たべる', 'a']) search(index, q)
    // Eight searches over every level; on a phone the page answers well within a second.
    expect(performance.now() - start).toBeLessThan(2000)
  })
})

describe('the lists made from the index files', () => {
  const docs = [...files.values()].flatMap((f) => f.docs)
  const rows = { vocab: listRows('vocab', docs), kanji: listRows('kanji', docs), grammar: listRows('grammar', docs) }
  const items = <T>(get: (lv: string) => T[]) => LEVELS.flatMap((l) => get(l.toLowerCase()))
  const vocab = items((lv) => dataFile<VocabItem[]>(`vocab/${lv}.json`))
  const kanji = items((lv) => dataFile<{ kanji: Kanji[] }>(`kanji/${lv}.json`).kanji)
  const grammar = items((lv) => dataFile<{ points: GrammarPoint[] }>(`grammar/${lv}.json`).points)
  const none = { cards: {}, mistakes: {} }
  const find = (kind: ListKind, f: Partial<ListFilter>) => filterRows(rows[kind], { ...NO_FILTER, ...f }, none).map((r) => r.head)

  it('show every word as the lesson files have it', () => {
    expect(rows.vocab.map((r) => [r.id, r.level, r.lesson, r.head, r.reading, r.meaning, r.pos, r.verbGroup, r.adjType])).toEqual(
      vocab.map((v) => [v.id, v.level, v.lesson, v.word, v.reading, meaningText(v), v.pos, v.verbGroup, v.adjType]),
    )
  })

  it('show every kanji as the lesson files have it', () => {
    expect(rows.kanji.map((r) => [r.id, r.level, r.lesson, r.head, r.on, r.kun, r.meaning, r.strokes])).toEqual(
      kanji.map((k) => [k.id, k.level, k.lesson, k.char, k.on.join('、'), k.kun.join('、'), { en: k.meanings.en.join(', '), zhHant: k.meanings.zhHant.join('、') }, k.strokes]),
    )
  })

  it('show every grammar point as the lesson files have it', () => {
    expect(rows.grammar.map((r) => [r.id, r.level, r.lesson, r.head, r.formation, r.meaning])).toEqual(
      grammar.map((g) => [g.id, g.level, g.lesson, stripFurigana(g.pattern), stripFurigana(g.formation), g.meaning]),
    )
  })

  it('are searched by word, other spelling, reading, romaji as spelled or said, and both meanings', () => {
    for (const query of ['食べる', 'たべる', 'タベル', 'taberu', 'to eat', '吃']) expect(find('vocab', { query }), query).toContain('食べる')
    for (const query of ['konnichiwa', 'konnichiha']) expect(filterRows(rows.vocab, { ...NO_FILTER, query }, none).map((r) => r.reading), query).toContain('こんにちは')
    const other = vocab.find((v) => v.alt?.length)!
    expect(find('vocab', { query: other.alt![0] })).toContain(other.word)
    // A kanji also by its Taiwan form: 気 by 氣.
    for (const query of ['気', '氣', 'き', 'キ', 'ki']) expect(find('kanji', { query }), query).toContain('気')
    for (const query of ['しょく', 'shoku', 'たべる', 'eat', '吃']) expect(find('kanji', { query }), query).toContain('食')
    for (const query of ['てください', 'please']) expect(find('grammar', { query }).some((h) => h.includes('ください')), query).toBe(true)
    const form = grammar.find((g) => g.id === 'n5-g-001')!
    expect(find('grammar', { query: stripFurigana(form.formation) })).toContain(stripFurigana(form.pattern))
  })

  it('are filtered by part of speech and sorted by reading in every kind', () => {
    expect(find('vocab', { pos: 'verb' })).toContain('食べる')
    expect(find('vocab', { pos: 'noun' })).not.toContain('食べる')
    const collator = new Intl.Collator('ja')
    for (const kind of ['vocab', 'kanji', 'grammar'] as const) {
      const keys = sortRows(rows[kind], 'reading').map((r) => r.sortKey)
      expect(keys.every((k) => k.length > 0), kind).toBe(true)
      expect(keys.every((k, i) => i === 0 || collator.compare(keys[i - 1], k) <= 0), kind).toBe(true)
    }
  })
})
