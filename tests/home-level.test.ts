import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Level } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { homeLevel } from '../src/lib/homeLevel.ts'
import { studiedLast } from '../src/lib/lastLevel.ts'
import { DAY_MS, dayNumber, review, type Card } from '../src/lib/srs.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'

// Home shows the level studied last. It used to be the hardest open level, which the setting that opens all levels made N1.

const TODAY = dayNumber()
/** Cards of a lesson met `ago` days ago, and reviewed when they were due since then, `reviews` times. */
const lesson = (level: string, from: number, ago: number, reviews = 0): Record<string, Card> =>
  Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => {
      let c = review(undefined, 4, TODAY - ago)
      for (let n = 0; n < reviews; n++) c = review(c, 4, c.due)
      return [`${level}-v-${String(from + i).padStart(4, '0')}`, c]
    }),
  )
const done = (key: string, ago: number) => ({ [key]: { at: Date.now() - ago * DAY_MS, score: 90 } })

describe('the level Home shows', () => {
  it('is the one studied last; before that the highest one a test opened; otherwise N5', () => {
    expect(homeLevel({ unlocked: ['N5'] })).toBe('N5')
    expect(homeLevel({ unlocked: [] })).toBe('N5')
    expect(homeLevel({ unlocked: ['N5', 'N4', 'N3'] })).toBe('N3')
    expect(homeLevel({ unlocked: ['N5', 'N4', 'N3'], last: 'N4' })).toBe('N4')
    expect(homeLevel({ unlocked: ['N5'], last: 'N2' })).toBe('N2')
  })
})

describe('what is studied is kept', () => {
  let useProgress: typeof import('../src/store/progress.ts').useProgress
  beforeEach(async () => {
    vi.resetModules()
    ;({ useProgress } = await import('../src/store/progress.ts'))
    useProgress.getState().reset()
  })
  const home = () => homeLevel(useProgress.getState())

  it('an answer in a lesson moves Home there; one in a review or a quiz does not', () => {
    const { answer } = useProgress.getState()
    answer(['n1-v-0001'], 4)
    expect(home()).toBe('N5')
    answer(['n5-v-0001'], 4, { level: 'N5' })
    answer(['n3-v-0001'], 1, { level: 'N3' })
    expect(home()).toBe('N3')
    answer(['n5-v-0001'], 4)
    expect(home()).toBe('N3')
    useProgress.getState().studied('N4')
    expect(home()).toBe('N4')
  })

  it('a checkpoint passed moves Home to the level it opens, never back; one that is not passed changes nothing', () => {
    const s = useProgress.getState()
    s.studied('N5')
    s.recordCheckpoint('N5', 40, false)
    expect(home()).toBe('N5')
    s.recordCheckpoint('N5', 90, true)
    expect(home()).toBe('N4')
    // Back to an N5 lesson, and the test once more: it opens nothing new.
    s.studied('N5')
    s.recordCheckpoint('N5', 95, true)
    expect(home()).toBe('N5')
    // Studying N2 with every level open: passing N4's test does not take them back to N3.
    s.studied('N2')
    s.recordCheckpoint('N4', 90, true)
    expect(useProgress.getState().unlocked).toEqual(['N5', 'N4', 'N3'])
    expect(home()).toBe('N2')
  })

  it('so does the placement test', () => {
    const s = useProgress.getState()
    s.unlock(['N5', 'N4', 'N3'])
    expect(home()).toBe('N3')
    s.reset()
    s.studied('N5')
    s.unlock(['N5', 'N4', 'N3'])
    expect(home()).toBe('N3')
    s.studied('N5')
    s.unlock(['N5', 'N4'])
    expect(home()).toBe('N5')
  })

  it('reset and an import without it forget it; an export keeps it', () => {
    const s = useProgress.getState()
    s.studied('N3')
    const file = parseExport(JSON.stringify(buildExport(useProgress.getState(), DEFAULT_SETTINGS)))!
    expect(file.progress.last).toBe('N3')
    s.reset()
    expect(home()).toBe('N5')
    s.replace(file.progress as never)
    expect(home()).toBe('N3')
    const { last: _, ...without } = file.progress
    s.replace(without as never)
    expect(home()).toBe('N5')
  })
})

describe('a save from before: worked out from what is in it', () => {
  const all: Level[] = ['N5']
  it('the level with the newest lesson, not of the newest reviews', () => {
    expect(studiedLast({ cards: {}, done: {}, unlocked: all })).toBeUndefined()
    expect(studiedLast({ cards: lesson('n5', 1, 3), unlocked: all })).toBe('N5')
    // N5 long ago and reviewed since, up to today; N3 last week.
    expect(studiedLast({ cards: { ...lesson('n5', 1, 60, 4), ...lesson('n5', 20, 30, 2), ...lesson('n3', 1, 7) }, unlocked: all })).toBe('N3')
    expect(studiedLast({ cards: { ...lesson('n3', 1, 20, 2), ...lesson('n5', 1, 1) }, unlocked: all })).toBe('N5')
    // A word of N5 forgotten today is a review.
    const forgotten = { 'n5-v-0001': review(lesson('n5', 1, 30, 2)['n5-v-0001'], 1, TODAY) }
    expect(studiedLast({ cards: { ...lesson('n3', 1, 9), ...forgotten }, unlocked: all })).toBe('N3')
  })

  it('topics, readings, mock exams and reviews of the path count by their time', () => {
    const cards = lesson('n5', 1, 10)
    for (const [key, level] of [['topic:particles:N4', 'N4'], ['conj:N4:ba', 'N4'], ['n2-r-short-01', 'N2'], ['mock:N3', 'N3'], ['review:N1:4', 'N1']])
      expect(studiedLast({ cards, done: done(key, 2), unlocked: all }), key).toBe(level)
    expect(studiedLast({ cards, done: done('mock:N3', 20), unlocked: all })).toBe('N5')
    expect(studiedLast({ done: done('kana', 0), unlocked: all })).toBe('N5')
    // Opened only (the guide), or carried over by an older conversion.
    expect(studiedLast({ cards, done: { 'guide:N1': { at: Date.now() }, 'carry-reviews:N1': { at: 0 }, 'review:N2:1': { at: Date.now() } }, unlocked: all })).toBe('N5')
  })

  it('a level that a test opened and that was not started yet stays on Home', () => {
    expect(studiedLast({ cards: lesson('n5', 1, 1), unlocked: ['N5', 'N4'] })).toBeUndefined()
    expect(studiedLast({ cards: { ...lesson('n5', 1, 1), ...lesson('n4', 1, 5) }, unlocked: ['N5', 'N4'] })).toBe('N5')
    // Further than what is open, with the setting.
    expect(studiedLast({ cards: { ...lesson('n5', 1, 9), ...lesson('n2', 1, 2) }, unlocked: ['N5', 'N4'] })).toBe('N2')
  })

  it('is done once, for saves and for backups, and nothing else in them changes', async () => {
    const progress = { cards: { ...lesson('n5', 1, 9), ...lesson('n3', 1, 2) }, mistakes: {}, days: { '2026-12-20': 3 }, checkpoints: {}, unlocked: ['N5'], conj: {}, done: done('kana', 12), skipped: { 'N5:vocab:3': 5 }, speed: {} }
    const back = parseExport(JSON.stringify({ app: 'jlpt-study', version: 5, exportedAt: 'x', progress }))!
    // (The two levels also wait for the places of their chapters: tests/moved-path.test.ts.)
    const moved = { ...progress, done: { ...progress.done, 'moved-path:6:N5': { at: 0 }, 'moved-path:6:N3': { at: 0 } } }
    expect(back.progress).toEqual({ ...moved, last: 'N3' })
    // One without it is a learner who has studied nothing yet: a quiz since then must not be taken for a lesson.
    const now = parseExport(JSON.stringify({ app: 'jlpt-study', version: 6, exportedAt: 'x', progress }))!
    expect(now.progress).toEqual(moved)
    expect(now.progress.last).toBeUndefined()
  })

  it('a damaged save does not stop it', () => {
    expect(studiedLast({ cards: { 'n5-v-0001': null, 'n5-v-0002': {}, x: 3 }, done: 'no', unlocked: 7 } as never)).toBeUndefined()
    expect(studiedLast({ cards: undefined, done: null, unlocked: undefined })).toBeUndefined()
  })
})
