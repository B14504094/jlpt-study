/**
 * The text each study path writes (content/path `sheet`, a line a stage): every step of either reader profile writes at
 * least one character, in order, and what is written follows the state of the steps.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LEVELS, PathFileSchema, type PathFile } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import type { PathInput } from '../src/lib/path.ts'
import { readerPath } from '../src/lib/readerPath.ts'
import { share, sheetLines, writtenText } from '../src/lib/sheet.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'))
const pathOf = (level: string) => PathFileSchema.parse(read(`../src/data/path/${level.toLowerCase()}.json`))
const chars = (line: string) => [...stripFurigana(line)].length
const input = (over: Partial<PathInput> = {}): PathInput => ({ level: 'N5', vocab: [], grammar: [], kanji: [], reading: null, listening: [], cards: {}, done: {}, checkpointPassed: false, ...over })

describe('share: which step writes which character', () => {
  it('gives every step at least one character, in order and evenly', () => {
    for (let n = 1; n <= 30; n++)
      for (let m = n; m <= 60; m++) {
        const steps = share(m, n)
        expect(steps).toHaveLength(m)
        expect(steps).toEqual([...steps].sort((a, b) => a - b))
        const each = Array.from({ length: n }, (_, k) => steps.filter((s) => s === k).length)
        expect(Math.min(...each), `${m} characters, ${n} steps`).toBeGreaterThanOrEqual(1)
        expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(1)
      }
  })
})

describe('the text of each level', () => {
  for (const level of LEVELS)
    for (const reader of ['chinese', 'other'] as const)
      it(`${level}, ${reader === 'chinese' ? 'reads Chinese' : 'does not read Chinese'}: every line is long enough for its stage`, () => {
        for (const s of readerPath(pathOf(level), reader).stages) expect(chars(s.sheet), `${s.id}: ${s.sheet}`).toBeGreaterThanOrEqual(s.steps.length)
      })

  it('has a line for every stage, each its own', () => {
    for (const level of LEVELS) {
      const lines = pathOf(level).stages.map((s) => s.sheet)
      expect(new Set(lines).size, level).toBe(lines.length)
      for (const l of lines) expect(stripFurigana(l), l).toMatch(/^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々、。「」？！…―]+$/u)
    }
  })

  it('a finished path leaves the whole text to read', () => {
    const path = pathOf('N5')
    const all = path.stages.flatMap((s) => s.steps)
    const skipped = Object.fromEntries(all.map((s) => [`N5:${'lesson' in s ? `${s.kind}:${s.lesson}` : 'topic' in s ? `${s.kind}:${s.topic}` : 'format' in s ? `${s.kind}:${s.format}` : 'n' in s ? `${s.kind}:${s.n}` : s.kind}`, 1]))
    const lines = sheetLines(path, input({ skipped }))
    expect(lines.map(writtenText)).toEqual(path.stages.map((s) => stripFurigana(s.sheet)))
  })
})

describe('what is written so far', () => {
  const path: PathFile = {
    level: 'N5',
    stages: [
      {
        id: 'a',
        title: { en: 'A', zhHant: 'A' },
        about: { en: 'A.', zhHant: 'A。' },
        sheet: '{私|わたし}の{毎日|まいにち}',
        steps: [{ kind: 'kana' }, { kind: 'topic', topic: 'pronunciation' }, { kind: 'topic', topic: 'sentence-basics' }, { kind: 'guide' }],
      },
    ],
  }
  it('done is ink, skipped is lighter ink, then the step to do now, and the rest is blank', () => {
    const state = input({ done: { kana: { at: 1 } }, skipped: { 'N5:topic:pronunciation': 1 } })
    const [line] = sheetLines(path, state, { stage: 0, step: 2, index: 2 })
    expect(line.inks).toEqual(['done', 'skipped', 'now', 'todo'])
    expect(writtenText(line)).toBe('私の…')
  })
  it('a step finished ahead of its turn is already written', () => {
    const [line] = sheetLines(path, input({ done: { 'guide:N5': { at: 1 } } }), { stage: 0, step: 0, index: 0 })
    expect(line.inks).toEqual(['now', 'todo', 'todo', 'done'])
    expect(writtenText(line)).toBe('…日')
  })
})
