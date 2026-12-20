import { beforeEach, describe, expect, it } from 'vitest'
import { safeStorage } from '../src/store/safeStorage.ts'
import { MAX_RUNS, RUNS_KEY, cleanRuns, readAnswers, useQuizRuns, type QuizRun } from '../src/store/quizRuns.ts'
import { cleanQuizzes, migrateQuizzes } from '../src/store/quizzes.ts'

// Unfinished quizzes (src/store/quizRuns.ts): saved after every answer, a few at a time, and a damaged save must
// never break Home.

const run = (n: number, patch: Partial<QuizRun> = {}): Omit<QuizRun, 'at'> => ({ id: `r${n}`, path: `/quiz/take/${n}?seed=${n}`, mode: 'practice', total: 1000, answered: 1, ...patch })
const answer = (id: string, a: boolean | null = true) => ({ id, type: 'meaning', a })
const store = () => useQuizRuns.getState()

beforeEach(() => {
  for (const r of store().runs) store().remove(r.id)
})

describe('unfinished quizzes', () => {
  it('keeps the answers with the quiz, the latest quiz first', () => {
    store().save(run(1), { answers: [answer('a')] })
    store().save(run(2), { answers: [answer('b')] })
    store().save(run(1, { answered: 2 }), { answers: [answer('a'), answer('c', null)] })
    expect(store().runs.map((r) => [r.id, r.answered])).toEqual([
      ['r1', 2],
      ['r2', 1],
    ])
    expect(readAnswers('r1').answers).toEqual([answer('a'), answer('c', null)])
    // Saving only the clock leaves the answers as they are.
    store().save(run(1, { answered: 2, left: 30 }))
    expect(readAnswers('r1').answers).toHaveLength(2)
    expect(store().runs[0].left).toBe(30)
  })

  it(`keeps ${MAX_RUNS}: the oldest goes, with its answers`, () => {
    for (let n = 1; n <= MAX_RUNS + 1; n++) store().save(run(n), { answers: [answer(`x${n}`)] })
    expect(store().runs).toHaveLength(MAX_RUNS)
    expect(store().runs.some((r) => r.id === 'r1')).toBe(false)
    expect(safeStorage.getItem('jlpt.quizRun:r1')).toBeNull()
  })

  it('a quiz that is started over replaces its old entry; a finished one is gone', () => {
    store().save(run(1), { answers: [answer('a')] })
    store().save({ ...run(1), id: 'again' }, { answers: [answer('b')] })
    expect(store().runs.map((r) => r.id)).toEqual(['again'])
    expect(safeStorage.getItem('jlpt.quizRun:r1')).toBeNull()
    store().remove('again')
    expect(store().runs).toEqual([])
    expect(safeStorage.getItem('jlpt.quizRun:again')).toBeNull()
    expect(JSON.parse(safeStorage.getItem(RUNS_KEY)!).state).toEqual({ runs: [] })
  })

  it('drops what makes no sense', () => {
    const good = { ...run(1), at: 5 }
    expect(cleanRuns({ runs: [good, null, 'x', { ...good, path: 'https://example.com' }, { ...good, total: 'many' }, { ...good, mode: 'exam' }, { ...good, answered: -1 }] })).toEqual([good])
    expect(cleanRuns({ runs: [{ ...good, left: 'soon', retry: 'yes', extra: 1 }] })).toEqual([good])
    for (const bad of [undefined, null, 7, [], { runs: 'x' }]) expect(cleanRuns(bad)).toEqual([])
    safeStorage.setItem('jlpt.quizRun:bad', '{"answers":[{"id":"a","type":"meaning","a":true},{"id":5},{"id":"b","type":"meaning","a":{}}]')
    expect(readAnswers('bad').answers).toEqual([])
    safeStorage.setItem('jlpt.quizRun:bad', '{"answers":[{"id":"a","type":"meaning","a":true},{"id":5},{"id":"b","type":"meaning","a":{}}],"only":[{"id":"a"}]}')
    expect(readAnswers('bad')).toEqual({ answers: [answer('a')] })
    expect(readAnswers('missing')).toEqual({ answers: [] })
  })
})

it('a damaged list in the storage loads as what is left of it', async () => {
  const good = { ...run(1), at: 5 }
  safeStorage.setItem(RUNS_KEY, JSON.stringify({ state: { runs: [{ id: 3 }, good, null] }, version: 1 }))
  await useQuizRuns.persist.rehydrate()
  expect(store().runs).toEqual([good])
  safeStorage.setItem(RUNS_KEY, JSON.stringify({ state: { runs: 'x' }, version: 1 }))
  await useQuizRuns.persist.rehydrate()
  expect(store().runs).toEqual([])
})

describe('saved and recent quizzes of any size', () => {
  const config = { sources: ['vocab:N5:3'], types: ['meaning'], order: 'mixed', mode: 'practice', count: 50 }
  const preset = (patch: object) => ({ id: 'p', name: 'mine', at: 1, config: { ...config, ...patch } })

  it('keeps all, endless, large numbers and the clock for each question', () => {
    const presets = [preset({ count: 'all', v: 2 }), preset({ count: 'endless', v: 2 }), preset({ count: 5000, v: 2 }), preset({ mode: 'test', perQuestion: 30, v: 2, reader: 'chinese' }), preset({ mode: 'test', minutes: 600 })]
    expect(cleanQuizzes({ presets, recent: [] }).presets).toEqual(presets)
  })

  it('keeps the quizzes saved before, and refuses nonsense', () => {
    const old = preset({ count: 30 })
    expect(migrateQuizzes({ presets: [old], recent: [] }, 3).presets).toEqual([old])
    for (const count of [0, -1, 1.5, 'lots', 1e9]) expect(cleanQuizzes({ presets: [preset({ count })] }).presets, String(count)).toEqual([])
  })
})
