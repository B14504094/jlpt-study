import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { packs } from 'virtual:lesson-data'
import { LESSONS_PER_FILE, packRanges, type PackKind } from '../scripts/vite-lesson-data.ts'
import { lessonsOf, loadLesson, packRangesOf } from '../src/data/packs.ts'
import { loadConjVocab } from '../src/data/index.ts'
import { LEVELS, type GrammarPoint, type Level } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { putPlainBack, withoutPlain } from '../src/lib/plainExample.ts'

// Lessons come in files of several (GitHub Pages refuses a visitor who asks for hundreds of files in a few seconds).

const read = <T>(path: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8')) as T
const KINDS = Object.keys(LESSONS_PER_FILE) as PackKind[]
type Item = { id: string; lesson: number; words?: unknown; near?: unknown }
const itemsOf = (kind: 'vocab' | 'grammar' | 'kanji', l: Level): Item[] => {
  const c = l.toLowerCase()
  return kind === 'vocab' ? read<Item[]>(`vocab/${c}.json`) : kind === 'grammar' ? read<{ points: Item[] }>(`grammar/${c}.json`).points : read<{ kanji: Item[] }>(`kanji/${c}.json`).kanji
}

describe('packs of lessons', () => {
  it('groups lessons in order, without a tiny last file', () => {
    expect(packRanges(25, 10)).toEqual([[1, 10], [11, 20], [21, 25]])
    expect(packRanges(22, 10)).toEqual([[1, 10], [11, 22]])
    expect(packRanges(3, 10)).toEqual([[1, 3]])
    expect(packRanges(0, 10)).toEqual([])
  })

  it('every lesson of every level is in exactly one file of each kind', () => {
    for (const l of LEVELS)
      for (const kind of KINDS) {
        const what = kind === 'strokes' ? 'kanji' : (kind.split('-')[0] as 'vocab' | 'grammar' | 'kanji')
        const last = Math.max(...itemsOf(what, l).map((x) => x.lesson))
        const inFiles = packRangesOf(kind, l).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))
        expect(inFiles, `${l} ${kind}`).toEqual(Array.from({ length: last }, (_, i) => i + 1))
        expect(lessonsOf(kind, l)).toEqual(inFiles)
      }
  })

  it('a lesson has the same items in the same order as before', async () => {
    for (const l of LEVELS)
      for (const kind of ['vocab', 'grammar', 'kanji'] as const) {
        const got = (await Promise.all(lessonsOf(kind, l).map((n) => loadLesson<Item[]>(kind, l, n, [])))).flat()
        const all = itemsOf(kind, l)
        const want = lessonsOf(kind, l).flatMap((n) => all.filter((x) => x.lesson === n))
        // (A kanji also has the words under it, a grammar point the names of similar ones.)
        expect(got.map(({ words: _w, near: _n, ...x }) => x), `${l} ${kind}`).toEqual(want.map(({ words: _w, ...x }) => x))
      }
  })

  it('a word file leaves out the plain text of its examples, and the loader puts it back', async () => {
    const before = { example: { ja: '水を飲む。', furigana: '{水|みず}を{飲|の}む。', en: 'x' } }
    const lean = withoutPlain(before)
    expect(lean).toEqual({ example: { furigana: '{水|みず}を{飲|の}む。', en: 'x' } })
    putPlainBack([lean])
    expect(lean).toEqual(before)
    // A plain text that is not the one with readings stays, and so does one from an older copy.
    const other = { example: { ja: '別の文', furigana: '{水|みず}' } }
    expect(withoutPlain(other)).toBe(other)
    putPlainBack([other])
    expect(other.example.ja).toBe('別の文')
    for (const l of LEVELS) for (const v of await loadConjVocab(l)) expect(v.example.ja, v.id).toBe(stripFurigana(v.example.furigana))
  })

  it('a level is at most 45 files of lessons (the build has 11 more of other kinds)', () => {
    for (const l of LEVELS) {
      const n = KINDS.reduce((sum, kind) => sum + packs[kind][l.toLowerCase() as 'n5'].length, 0)
      expect(n, l).toBeLessThanOrEqual(45)
    }
  })

  it('a lesson that does not exist is empty, not an error', async () => {
    expect(await loadLesson('vocab', 'N5', 999, [])).toEqual([])
  })
})

it('a grammar lesson brings the names of its similar points of other levels', async () => {
  const names = new Map(LEVELS.flatMap((l) => read<{ points: { id: string; pattern: string }[] }>(`grammar/${l.toLowerCase()}.json`).points.map((p) => [p.id, p.pattern])))
  for (const level of LEVELS)
    for (const lesson of lessonsOf('grammar', level))
      for (const p of await loadLesson<GrammarPoint[]>('grammar', level, lesson, [])) {
        const other = p.similar.filter((id) => !id.startsWith(level.toLowerCase()))
        expect((p.near ?? []).map((n) => [n.id, n.pattern]), p.id).toEqual(other.map((id) => [id, names.get(id)]))
      }
})
