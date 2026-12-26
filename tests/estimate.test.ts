import { describe, expect, test } from 'vitest'
import { levelInfo } from '../src/data/index.ts'
import type { Level } from '../src/data/schema.ts'
import { beforeExam, estimate, when, type Estimate } from '../src/lib/estimate.ts'
import { nextExam } from '../src/lib/exams.ts'
import type { Reader } from '../src/lib/readerPath.ts'
import { dayOf } from '../src/lib/srs.ts'
import { EMPTY_PROGRESS, type ProgressState } from '../src/store/progress.ts'
import { mulberry32, noon, plus, savedOn, stepKeys, study, withoutDays } from './learners.ts'

// Every example is on this day, unless it says otherwise.
const TODAY = '2026-12-26'
const at = (p: ProgressState, reader: Reader = 'other', day = TODAY) => estimate(p, reader, {}, noon(day))
/** Finishes `n` steps on each of these days, as many as there are. */
const plan = (days: string[], n: number, total: number) => ({ days, finished: days.flatMap((d) => Array<string>(n).fill(d)).slice(0, total) })
const daysBack = (from: number, to = 0, step = 1) => Array.from({ length: Math.floor((from - to) / step) + 1 }, (_, i) => plus(TODAY, -from + i * step))
const months = (e: Estimate, level: Level, day = TODAY) => when(e.finish[level]!, noon(day))

describe('learners', () => {
  test('brand new: nothing to say yet, and nothing breaks', () => {
    for (const reader of ['chinese', 'other'] as const) {
      const e = at(EMPTY_PROGRESS, reader)
      expect(e).toMatchObject({ state: 'soon', current: 'N5', steps: 0, finish: {} })
      expect(e.since).toBeUndefined()
      expect(e.levels.map((x) => [x.level, x.total, x.done])).toEqual((['N5', 'N4', 'N3', 'N2', 'N1'] as const).map((l) => [l, levelInfo(l).steps[reader], 0]))
    }
  })

  test('3 days in: too early, however much was done', () => {
    expect(at(savedOn(TODAY, 'other', ['N5'], plan(daysBack(2), 6, 123))).state).toBe('soon')
    // A week, but hardly a step.
    expect(at(savedOn(TODAY, 'other', ['N5'], plan(daysBack(9, 0, 3), 1, 4))).state).toBe('soon')
    expect(at(savedOn(TODAY, 'other', ['N5'], plan(daysBack(8, 0, 2), 1, 5))).state).toBe('ready')
  })

  test('steady: one step a day is seven a week, and the work left divides by it', () => {
    const e = at(savedOn(TODAY, 'other', ['N5', 'N4'], plan(daysBack(39), 1, 40)))
    expect(e).toMatchObject({ state: 'ready', current: 'N5', basis: 'recent', steps: 40, since: '2026-11-17' })
    expect(e.speed).toBeCloseTo(1)
    expect(e.finish.N5!.days).toBeCloseTo(123 - 40)
    // The next level by its own size, not by the days of this one.
    expect(e.finish.N4!.days - e.finish.N5!.days).toBeCloseTo(119)
    expect(e.finish.N3!.days - e.finish.N4!.days).toBeCloseTo(220)
    expect(months(e, 'N5')).toEqual({ kind: 'months', from: [2027, 3], to: [2027, 4] })
  })

  test('the range is wider the further away it is', () => {
    const e = at(savedOn(TODAY, 'other', ['N5'], plan(daysBack(39), 1, 40)))
    const widths = (['N5', 'N4', 'N3', 'N2', 'N1'] as const).map((l) => e.finish[l]!.to - e.finish[l]!.from)
    expect(widths).toEqual([...widths].sort((a, b) => a - b))
    // And wider for a learner whose weeks differ more.
    const uneven = at(savedOn(TODAY, 'other', ['N5'], { days: daysBack(39), finished: [...Array<string>(20).fill(plus(TODAY, -39)), ...Array<string>(20).fill(plus(TODAY, -2))].sort() }))
    expect(uneven.finish.N5!.to / uneven.finish.N5!.days).toBeGreaterThan(e.finish.N5!.to / e.finish.N5!.days)
  })

  test('only weekends: the days of rest count', () => {
    // 2026-12-26 is a Saturday.
    const weekends = daysBack(48).filter((d) => [6, 0].includes(noon(d).getDay()))
    const e = at(savedOn(TODAY, 'other', ['N5'], plan(weekends, 3, 121)))
    expect(e.state).toBe('ready')
    // 6 steps a weekend: 6 a week, not 21.
    expect(e.speed * 7).toBeGreaterThan(5)
    expect(e.speed * 7).toBeLessThan(7)
  })

  test('a break of a month: no estimate while it lasts, a fair one after the first steps', () => {
    const before = daysBack(75, 46)
    const life = plan(before, 1, 30)
    expect(at(savedOn(TODAY, 'other', ['N5'], life)).state).toBe('paused')
    // 27 days after the last step it still says something; the day after it does not.
    const last = before.at(-1)!
    expect(at(savedOn(plus(last, 27), 'other', ['N5'], life), 'other', plus(last, 27)).state).toBe('ready')
    expect(at(savedOn(plus(last, 28), 'other', ['N5'], life), 'other', plus(last, 28)).state).toBe('paused')
    // Back for one step: the speed of before, not one step in 28 days.
    const back = { days: [...before, TODAY], finished: [...life.finished, TODAY] }
    const e = at(savedOn(TODAY, 'other', ['N5'], back))
    expect(e).toMatchObject({ state: 'ready', basis: 'all' })
    expect(e.speed * 7).toBeGreaterThan(6)
    expect(e.finish.N5!.days).toBeLessThan(110)
    // The late end allows for another break.
    expect(e.finish.N5!.to).toBeGreaterThan(200)
    // Ten days back: the speed since then.
    const later = plus(TODAY, 10)
    const again = { days: [...before, ...daysBack(0), ...Array.from({ length: 10 }, (_, i) => plus(TODAY, i + 1))], finished: [...life.finished, ...Array.from({ length: 22 }, (_, i) => plus(TODAY, Math.floor(i / 2)))] }
    const e2 = at(savedOn(later, 'other', ['N5'], again), 'other', later)
    expect(e2.basis).toBe('recent')
    expect(e2.speed).toBeCloseTo(2)
  })

  test('N5 finished and N4 begun: the speed of N5 until 10 steps of N4, then the last 28 days', () => {
    const days = daysBack(100)
    // Two steps a day in N5 (its checkpoint on day 61, the mock exam after it), then a slower start in N4.
    const n5 = days.slice(0, 62).flatMap((d) => [d, d]).slice(0, 123)
    const few = at(savedOn(TODAY, 'other', ['N5', 'N4'], { days, finished: [...n5, ...days.slice(-6)] }))
    expect(few).toMatchObject({ state: 'ready', current: 'N4', basis: 'levels' })
    expect(few.speed).toBeCloseTo(123 / 62, 1)
    expect(few.levels[0]).toMatchObject({ passed: true, took: 61 })
    expect(few.finish.N5).toBeUndefined()
    const more = at(savedOn(TODAY, 'other', ['N5', 'N4'], { days, finished: [...n5, ...days.slice(-20)] }))
    expect(more.basis).toBe('recent')
    expect(more.speed).toBeCloseTo(20 / 28)
    // After it: the whole way, N5 and N4.
    expect(more.later).toBeCloseTo(143 / 101)
  })

  test('placed into N3: the levels before it are neither finished nor work to do', () => {
    const p: ProgressState = { ...savedOn(TODAY, 'chinese', ['N3'], plan(daysBack(29), 1, 30)), unlocked: ['N5', 'N4', 'N3'] }
    const e = at(p, 'chinese')
    expect(e).toMatchObject({ state: 'ready', current: 'N3', steps: 30 })
    expect(e.levels.slice(0, 2).map((x) => [x.passed, x.jumped, x.took])).toEqual([
      [false, true, undefined],
      [false, true, undefined],
    ])
    expect(e.finish.N5).toBeUndefined()
    expect(e.finish.N3!.days).toBeCloseTo(190 - 30)
    // The placement test alone is no speed.
    const placed = at({ ...EMPTY_PROGRESS, unlocked: ['N5', 'N4', 'N3'], days: { [plus(TODAY, -20)]: 60, [TODAY]: 5 } })
    expect(placed).toMatchObject({ state: 'soon', current: 'N3', steps: 0 })
  })

  test('many skipped steps: less work, no speed', () => {
    const p = savedOn(TODAY, 'other', ['N5'], plan(daysBack(19), 1, 20))
    const skipped = Object.fromEntries(stepKeys('N5', 'other').slice(20, 80).map((k) => [k, noon(TODAY).getTime()]))
    const e = at({ ...p, skipped })
    const plain = at(p)
    expect(e.speed).toBeCloseTo(plain.speed)
    expect(e.steps).toBe(20)
    expect(e.levels[0].done).toBe(80)
    expect(e.finish.N5!.days).toBeCloseTo(43 / e.speed)
    expect(plain.finish.N5!.days).toBeCloseTo(103 / e.speed)
    // Everything skipped: the level is behind the learner, but it did not take any time.
    const all = at({ ...EMPTY_PROGRESS, days: { [TODAY]: 1 }, skipped: Object.fromEntries(stepKeys('N5', 'other').map((k) => [k, 1])) })
    expect(all.levels[0]).toMatchObject({ passed: true })
    expect(all.levels[0].took).toBeUndefined()
    expect(all).toMatchObject({ state: 'soon', current: 'N4', steps: 0 })
  })

  test('everything finished: nothing left to estimate', () => {
    const levels: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']
    const total = levels.reduce((n, l) => n + stepKeys(l, 'chinese').length, 0)
    const e = at(savedOn(TODAY, 'chinese', levels, plan(daysBack(Math.ceil(total / 4)), 4, total)), 'chinese')
    expect(e).toMatchObject({ state: 'done', finish: {}, steps: total })
    expect(e.current).toBeUndefined()
    expect(e.levels.every((x) => x.passed && x.took! > 20 && x.took! < 80)).toBe(true)
    expect(beforeExam(e, '2027-07-04', noon(TODAY))).toEqual({})
  })

  test('both versions of the path: each reader has their own amount of work', () => {
    for (const reader of ['chinese', 'other'] as const)
      for (const level of ['N5', 'N4', 'N3', 'N2', 'N1'] as const) expect(levelInfo(level).steps[reader], `${level} ${reader}`).toBe(stepKeys(level, reader).length)
    const life = plan(daysBack(29), 1, 30)
    expect(at(savedOn(TODAY, 'chinese', ['N5'], life), 'chinese').finish.N5!.days).toBeCloseTo(117 - 30)
    expect(at(savedOn(TODAY, 'other', ['N5'], life), 'other').finish.N5!.days).toBeCloseTo(123 - 30)
  })

  test('a learner from before the days were kept: steps by days since the first day, then real days take over', () => {
    const days = daysBack(59)
    const p = savedOn(TODAY, 'other', ['N5'], plan(days, 1, 60))
    const old = { ...p, stepDays: Object.fromEntries(Object.entries(p.stepDays!).map(([k]) => [k, k.includes(':') ? '' : TODAY])) }
    const e = at(old)
    expect(e.state).toBe('ready')
    expect(e.speed).toBeCloseTo(1)
    expect(e.finish.N5!.days).toBeCloseTo(63)
    // Two weeks later, three steps a day: half of the window is real days by then.
    const later = plus(TODAY, 14)
    const more = Object.fromEntries(stepKeys('N5', 'other').slice(60, 102).map((k, i) => [k, plus(TODAY, 1 + Math.floor(i / 3))]))
    const e2 = at({ ...old, stepDays: { ...old.stepDays, ...more }, days: { ...old.days, ...Object.fromEntries(Object.values(more).map((d) => [d, 9])) } }, 'other', later)
    expect(e2.speed).toBeCloseTo((14 * 1 + 14 * 3) / 28)
    // Gone for a month since: the undated steps are no reason to go on.
    expect(at(old, 'other', plus(TODAY, 30)).state).toBe('paused')
  })

  test('an old save in N4 whose N5 nothing has looked at: its words say how much of it was studied', () => {
    const { vocab, grammar } = levelInfo('N5')
    const card = { ef: 2.5, iv: 6, reps: 2, due: dayOf(TODAY), lapses: 0 }
    const id = (n: number, kind: string, width: number) => `n5-${kind}-${String(n + 1).padStart(width, '0')}`
    const cards = Object.fromEntries([...Array.from({ length: vocab }, (_, i) => id(i, 'v', 4)), ...Array.from({ length: grammar }, (_, i) => id(i, 'g', 3))].map((k) => [k, card]))
    const p: ProgressState = {
      ...EMPTY_PROGRESS,
      cards,
      last: 'N4',
      unlocked: ['N5', 'N4'],
      days: Object.fromEntries(daysBack(99).map((d) => [d, 30])),
      checkpoints: { N5: { best: 90, passed: true, attempts: 1, at: noon(plus(TODAY, -10)).getTime() } },
      stepDays: { N4: TODAY, 'N4:guide': plus(TODAY, -9), 'N4:vocab:1': '' },
    }
    const e = at(p)
    expect(e).toMatchObject({ state: 'ready', current: 'N4', basis: 'levels', steps: 125 })
    expect(e.speed).toBeCloseTo(123 / 90, 1)
    expect(e.levels[0].took).toBe(90)
    // Passing the test of N5 without studying it says nothing about speed.
    expect(at({ ...p, cards: {} })).toMatchObject({ state: 'soon', steps: 2 })
  })
})

describe('what is said about a time to come', () => {
  const say = (days: number, from = days * 0.9, to = days * 1.2) => when({ days, from, to }, noon(TODAY))
  test('months, across New Year too, and never one exact day', () => {
    expect(say(3)).toEqual({ kind: 'months', from: [2026, 12], to: [2026, 12] })
    expect(say(5, 4, 8)).toEqual({ kind: 'months', from: [2026, 12], to: [2027, 1] })
    expect(say(60)).toEqual({ kind: 'months', from: [2027, 2], to: [2027, 3] })
    expect(say(300)).toEqual({ kind: 'months', from: [2027, 9], to: [2027, 12] })
  })
  test('more than two years, or any time of a year: how many years', () => {
    expect(say(900)).toEqual({ kind: 'years', halves: 5 })
    expect(say(731, 650, 800)).toEqual({ kind: 'years', halves: 4 })
    expect(say(729, 650, 800).kind).toBe('months')
    expect(say(500, 300, 900)).toEqual({ kind: 'years', halves: 3 })
    expect(say(3700, 3000, 5000)).toEqual({ kind: 'far' })
    expect(say(1e9, 1e8, 1e12)).toEqual({ kind: 'far' })
  })
})

describe('by the exam', () => {
  const EXAM = '2027-07-04'
  const ready = at(savedOn(TODAY, 'other', ['N5'], plan(daysBack(39), 1, 40)))
  /** Levels with these ranges: the first day, the likely one and the last. */
  const said = (finish: Partial<Record<Level, [string, string, string]>>, exam = EXAM, day = TODAY) => {
    const days = (d: string) => dayOf(d) - dayOf(day)
    return beforeExam({ ...ready, finish: Object.fromEntries(Object.entries(finish).map(([l, [from, likely, to]]) => [l, { from: days(from), days: days(likely), to: days(to) }])) }, exam, noon(day))
  }

  test('half of N5 after three weeks: N4 for sure, N3 with some luck, and not a word about N2', () => {
    for (const first of [20, 21]) {
      const days = daysBack(first)
      const life = { days, finished: Array.from({ length: 57 }, (_, i) => days[Math.floor((i * days.length) / 57)]) }
      const p = savedOn(TODAY, 'chinese', ['N5'], life)
      // On that day the site has only just begun to keep the days of steps: lessons have none.
      const e = at(withoutDays(p, TODAY), 'chinese')
      expect(e.levels[0]).toMatchObject({ done: 57, total: 117 })
      expect(months(e, 'N3')).toEqual({ kind: 'months', from: [2027, 4], to: [2027, 7] })
      expect(beforeExam(e, EXAM, noon(TODAY))).toEqual({ sure: 'N4', possible: 'N3' })
      // With a day for each of them the range is narrower: a day more or less in the past decides if N3 is sure.
      const known = at(p, 'chinese')
      const [from, to] = first === 20 ? [4, 6] : [4, 7]
      expect(months(known, 'N3')).toEqual({ kind: 'months', from: [2027, from], to: [2027, to] })
      expect(beforeExam(known, EXAM, noon(TODAY)).sure).toBe(first === 20 ? 'N3' : 'N4')
    }
  })

  test('sure: the whole range is before the month of the exam', () => {
    expect(said({ N5: ['2027-05-01', '2027-05-20', '2027-06-30'] })).toEqual({ sure: 'N5' })
    // The list says 5–7 月, and the exam is in July.
    expect(said({ N5: ['2027-05-01', '2027-05-20', '2027-07-01'] })).toEqual({ possible: 'N5' })
    expect(said({ N5: ['2027-10-01', '2027-11-01', '2027-11-30'] }, '2027-12-05', '2027-09-01')).toEqual({ sure: 'N5' })
    expect(said({ N5: ['2027-10-01', '2027-11-01', '2027-12-01'] }, '2027-12-05', '2027-09-01')).toEqual({ possible: 'N5' })
  })
  test('possible: the likely day is before the exam', () => {
    expect(said({ N5: ['2027-06-01', '2027-07-03', '2027-08-20'] })).toEqual({ possible: 'N5' })
    expect(said({ N5: ['2027-06-01', '2027-07-04', '2027-08-20'] })).toEqual({})
    expect(said({ N5: ['2027-08-01', '2027-09-04', '2027-10-20'] })).toEqual({})
  })
  test('only the last sure level is named, and at most the one after it', () => {
    const sure: [string, string, string] = ['2027-02-01', '2027-03-01', '2027-04-01']
    const possible: [string, string, string] = ['2027-05-01', '2027-06-01', '2027-08-01']
    const late: [string, string, string] = ['2027-08-01', '2027-09-01', '2027-11-01']
    expect(said({ N5: sure, N4: sure, N3: possible, N2: possible, N1: late })).toEqual({ sure: 'N4', possible: 'N3' })
    expect(said({ N5: sure, N4: sure, N3: late, N2: late, N1: late })).toEqual({ sure: 'N4' })
    expect(said({ N3: possible, N2: possible, N1: late })).toEqual({ possible: 'N3' })
    expect(said({ N3: late, N2: late, N1: late })).toEqual({})
    expect(said({ N1: sure })).toEqual({ sure: 'N1' })
  })
  test('nothing on the day itself, or without an estimate', () => {
    expect(beforeExam(at(savedOn(TODAY, 'other', ['N5'], plan(daysBack(39), 3, 120))), TODAY, noon(TODAY))).toEqual({})
    expect(beforeExam(at(EMPTY_PROGRESS), EXAM, noon(TODAY))).toEqual({})
  })
})

test('no learner ever gets a silly answer', () => {
  let said = 0
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed)
    const habit = { week: Array<number>(7).fill(0.05 + rng() * 0.9), steps: 0.2 + rng() * 5, uneven: 0.8, mood: 0.4, pause: 0.03, pauseDays: [3, 60] as [number, number] }
    const life = study(rng, habit, 239, '2026-01-01')
    for (let d = 0; d < 400; d += 9) {
      const day = plus('2026-01-01', d)
      const e = at(savedOn(day, 'other', ['N5', 'N4'], life), 'other', day)
      for (const f of Object.values(e.finish)) {
        expect(f.from).toBeGreaterThanOrEqual(0)
        expect(f.from).toBeLessThanOrEqual(f.days)
        expect(f.to).toBeGreaterThan(f.days)
        expect(Number.isFinite(f.to)).toBe(true)
      }
      expect(e.state === 'ready').toBe(Object.keys(e.finish).length > 0)
      for (const x of e.levels) expect(x.done).toBeLessThanOrEqual(x.total)
      // What is said about the exam never contradicts the list of levels.
      const exam = nextExam('hongkong', noon(day).getTime(), []).date
      const { sure, possible } = beforeExam(e, exam, noon(day))
      if (sure) {
        const w = months(e, sure, day)
        expect(w.kind === 'months' && `${w.to[0]}-${String(w.to[1]).padStart(2, '0')}` < exam.slice(0, 7), `${day} ${sure}`).toBe(true)
        said++
      }
      if (sure && possible) expect(possible.slice(1)).toBe(String(Number(sure.slice(1)) - 1))
    }
  }
  expect(said).toBeGreaterThan(100)
})
