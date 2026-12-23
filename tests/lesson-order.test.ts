/**
 * The study path shows lessons in number order. N5's greetings words are one extra lesson that is
 * numbered last (37) so that the other lesson numbers and saved progress stay stable, but it is
 * studied first, so it is shown by its name ("Vocabulary · Greetings"), never as "Lesson 37".
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LEVELS, ManifestSchema, PathFileSchema, type PathFile, type VocabItem } from '../src/data/schema.ts'
import { lessonOrderProblems } from '../scripts/lib/checks.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'))
const manifest = ManifestSchema.parse(read('../src/data/manifest.json'))
const pinned = read('../content/vocab/pinned.json') as Record<string, { title: { en: string; zhHant: string }; ids: string[] }>
const pathOf = (code: string) => PathFileSchema.parse(read(`../src/data/path/${code}.json`))
const namedOf = (level: (typeof LEVELS)[number]) =>
  Object.keys(manifest.levels.find((l) => l.level === level)?.vocabNames ?? {}).map(Number)

describe('the greetings lesson', () => {
  it('is N5 vocabulary lesson 37, named Greetings / 打招呼, and holds exactly the pinned words', () => {
    const n5 = manifest.levels.find((l) => l.level === 'N5')!
    expect(n5.vocabNames).toEqual({ '37': { en: 'Greetings', zhHant: '打招呼' } })
    const vocab = (read('../src/data/vocab/n5.json') as VocabItem[]).filter((v) => v.lesson === 37)
    expect(vocab.map((v) => v.id).sort()).toEqual([...pinned.n5.ids].sort())
    expect(n5.vocabLessons).toBe(37)
  })

  it('is the first vocabulary step of the N5 path', () => {
    const steps = pathOf('n5').stages.flatMap((s) => s.steps)
    expect(steps.find((s) => s.kind === 'vocab')).toEqual({ kind: 'vocab', lesson: 37 })
  })

  it('N4 and N3 name one extra lesson of everyday words; no other level has a named lesson yet', () => {
    for (const l of manifest.levels) {
      if (l.level === 'N5') continue
      if (!['N4', 'N3', 'N2', 'N1'].includes(l.level) || !l.vocabNames) {
        expect(l.vocabNames).toBeUndefined()
        continue
      }
      expect(Object.keys(l.vocabNames)).toEqual([String(l.vocabLessons)])
      expect(l.vocabNames[String(l.vocabLessons)].en).toBe('Extra everyday words')
      // It is the first vocabulary step of its path, so every later step may use its words.
      const steps = pathOf(l.level.toLowerCase()).stages.flatMap((s) => s.steps)
      expect(steps.find((s) => s.kind === 'vocab')).toEqual({ kind: 'vocab', lesson: l.vocabLessons })
    }
  })
})

describe('lesson order on the study path', () => {
  it('every level keeps its numbered vocabulary, grammar and kanji lessons in number order', () => {
    for (const level of LEVELS) expect(lessonOrderProblems(pathOf(level.toLowerCase()), namedOf(level)), level).toEqual([])
  })

  it('without its name, the greetings lesson would be "Lesson 37" before "Lesson 1"', () => {
    expect(lessonOrderProblems(pathOf('n5'), [])).toEqual(['step vocab:1 comes after vocab:37; keep vocab lessons in number order'])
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
    expect(lessonOrderProblems(path, [3])).toEqual(['step vocab:3 is a named lesson and must come before vocab:1', 'step grammar:1 comes after grammar:2; keep grammar lessons in number order'])
  })
})
