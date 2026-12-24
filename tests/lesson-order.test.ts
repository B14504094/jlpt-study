/**
 * The study path shows lessons in number order. N5's greetings words are one extra lesson, numbered after
 * the others (37) so that their numbers and saved progress stay stable, but it is studied first, so it is
 * shown by its name ("Vocabulary · Greetings"), never as "Lesson 37". Words added later are in named lessons
 * after it, which stand on the path where their words are useful.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LEVELS, ManifestSchema, PathFileSchema, type PathFile, type VocabItem } from '../src/data/schema.ts'
import { lessonOrderProblems } from '../scripts/lib/checks.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'))
const manifest = ManifestSchema.parse(read('../src/data/manifest.json'))
const pinned = read('../content/vocab/pinned.json') as Record<string, { title: { en: string; zhHant: string }; ids: string[] }[]>
const pathOf = (code: string) => PathFileSchema.parse(read(`../src/data/path/${code}.json`))
const namedOf = (level: (typeof LEVELS)[number]) =>
  Object.keys(manifest.levels.find((l) => l.level === level)?.vocabNames ?? {}).map(Number)

describe('the greetings lesson', () => {
  it('is N5 vocabulary lesson 37, named Greetings / 打招呼, and holds exactly the pinned words', () => {
    const n5 = manifest.levels.find((l) => l.level === 'N5')!
    expect(n5.vocabNames?.['37']).toEqual({ en: 'Greetings', zhHant: '打招呼' })
    const vocab = (read('../src/data/vocab/n5.json') as VocabItem[]).filter((v) => v.lesson === 37)
    expect(vocab.map((v) => v.id).sort()).toEqual([...pinned.n5[0].ids].sort())
  })

  it('is the first vocabulary step of the N5 path', () => {
    const steps = pathOf('n5').stages.flatMap((s) => s.steps)
    expect(steps.find((s) => s.kind === 'vocab')).toEqual({ kind: 'vocab', lesson: 37 })
  })

  it('every named lesson is numbered after the numbered ones, in the order of pinned.json, and the first opens the path', () => {
    for (const l of manifest.levels) {
      const lessons = pinned[l.level.toLowerCase()] ?? []
      const names = Object.entries(l.vocabNames ?? {})
      expect(names.map(([, title]) => title), l.level).toEqual(lessons.map((p) => p.title))
      expect(names.map(([n]) => Number(n)), l.level).toEqual(lessons.map((_, i) => l.vocabLessons - lessons.length + 1 + i))
      if (!names.length) continue
      // It is the first vocabulary step of its path, so every later step may use its words.
      const steps = pathOf(l.level.toLowerCase()).stages.flatMap((s) => s.steps)
      expect(steps.find((s) => s.kind === 'vocab'), l.level).toEqual({ kind: 'vocab', lesson: Number(names[0][0]) })
    }
  })
})

describe('lesson order on the study path', () => {
  it('every level keeps its numbered vocabulary, grammar and kanji lessons in number order', () => {
    for (const level of LEVELS) expect(lessonOrderProblems(pathOf(level.toLowerCase()), namedOf(level)), level).toEqual([])
  })

  it('without its name, the greetings lesson would be "Lesson 37" before "Lesson 1"', () => {
    expect(lessonOrderProblems(pathOf('n5'), [])[0]).toBe('step vocab:1 comes after vocab:37; keep vocab lessons in number order')
  })

  it('flags a swapped lesson and a named lesson that is not first', () => {
    const path: PathFile = {
      level: 'N4',
      stages: [
        {
          id: 'a',
          title: { en: 'A', zhHant: 'A' },
          about: { en: 'A.', zhHant: 'A。' },
          sheet: 'あいうえお',
          steps: [
            { kind: 'vocab', lesson: 1 },
            { kind: 'vocab', lesson: 3 },
            { kind: 'grammar', lesson: 2 },
            { kind: 'grammar', lesson: 1 },
            { kind: 'vocab', lesson: 2 },
          ],
        },
      ],
    }
    const steps = path.stages[0].steps
    const named = (order: number[]) => ({ ...path, stages: [{ ...path.stages[0], steps: order.map((lesson) => ({ kind: 'vocab' as const, lesson })) }] })
    expect(steps.length).toBe(5)
    // The first named lesson opens the path; the others stand anywhere after it, in their own order.
    expect(lessonOrderProblems(named([3, 1, 4, 2, 5]), [3, 4, 5])).toEqual([])
    expect(lessonOrderProblems(named([3, 1, 5, 2, 4]), [3, 4, 5])).toEqual(['step vocab:4 comes after vocab:5; keep the named lessons in order'])
    expect(lessonOrderProblems(path, [3])).toEqual(['step vocab:3 is a named lesson and must come before vocab:1', 'step grammar:1 comes after grammar:2; keep grammar lessons in number order'])
  })
})
