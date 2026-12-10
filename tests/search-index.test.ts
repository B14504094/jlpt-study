import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { lessonData } from '../scripts/vite-lesson-data.ts'
import type { Level } from '../src/data/schema.ts'
import { prepareIndex, search, type SearchDoc } from '../src/lib/search.ts'

// The Search page loads a compact index per level (five files, about 0.6 MB gzipped), not every lesson of every
// level (738 files, 15 MB): only what a search matches on, and the full items only for the results shown.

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
  it('hold only what a search matches on', () => {
    const allowed = new Set(['id', 'type', 'level', 'lesson', 'text', 'alt', 'reading', 'romaji', 'en', 'zh'])
    for (const [level, f] of files) {
      expect(f.docs.length, level).toBeGreaterThan(100)
      for (const d of f.docs) for (const key of Object.keys(d)) expect(allowed.has(key), `${d.id}.${key}`).toBe(true)
      expect(new Set(f.docs.map((d) => d.type)), level).toEqual(new Set(['vocab', 'grammar', 'kanji', 'topic']))
    }
  })

  it('are under 1 MB gzipped for every level together', () => {
    const sizes = LEVELS.map((l) => gzipSync(files.get(l)!.code).length)
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(1_000_000)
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
