/**
 * How good the estimate is: 200 made-up learners with uneven days work through real study paths, and what the site says
 * at 25%, 50% and 75% of a level is compared with when they really finish it. (The numbers in lib/estimate.ts were set
 * with other learners than these.)
 */
import { expect, test } from 'vitest'
import type { Level } from '../src/data/schema.ts'
import { beforeExam, estimate, when, type Estimate } from '../src/lib/estimate.ts'
import { nextExam } from '../src/lib/exams.ts'
import { dayOf } from '../src/lib/srs.ts'
import { anyHabit, mulberry32, noon, plus, savedOn, stepKeys, study, withoutDays } from './learners.ts'

const LEARNERS = 200
const SHARES = [0.25, 0.5, 0.75]

/** Whether what the page says of this level is true: the month it is finished, or the number of years to within a half. */
function says(e: Estimate, level: Level, at: string, real: string): { right: boolean; months: number } | undefined {
  const finish = e.finish[level]
  if (!finish) return undefined
  const w = when(finish, noon(at))
  const [y, m] = real.split('-').map(Number)
  if (w.kind === 'months') {
    const n = ([year, month]: [number, number]) => year * 12 + month
    return { right: n([y, m]) >= n(w.from) && n([y, m]) <= n(w.to), months: n(w.to) - n(w.from) + 1 }
  }
  return { right: w.kind === 'years' && Math.abs((dayOf(real) - dayOf(at)) / 182.6 - w.halves) <= 1, months: NaN }
}

const tally: Record<string, { right: number; all: number; months: number[] }> = {}
const count = (name: string, x: { right: boolean; months: number } | undefined) => {
  const t = (tally[name] ??= { right: 0, all: 0, months: [] })
  if (!x) return
  t.all++
  if (x.right) t.right++
  if (!Number.isNaN(x.months)) t.months.push(x.months)
}
for (let i = 0; i < LEARNERS; i++) {
  const rng = mulberry32(2_027_000 + i)
  const reader = i % 2 ? 'chinese' : 'other'
  // Half of them have finished a level before the one that is looked at, and some look at a long level.
  const levels = [['N5', 'N4'], ['N4', 'N3'], ['N3', 'N2'], ['N5', 'N4']][i % 4] as Level[]
  const sizes = levels.map((l) => stepKeys(l, reader).length)
  const life = study(rng, anyHabit(rng), sizes[0] + sizes[1], '2026-02-01')
  const second = i % 4 > 1
  const start = second ? sizes[0] : 0
  const size = sizes[second ? 1 : 0]
  const real = life.finished[start + size - 1]
  for (const share of SHARES) {
    const at = life.finished[start + Math.round(size * share) - 1]
    const saved = savedOn(at, reader, levels, life)
    count(`${share * 100}%`, says(estimate(saved, reader, {}, noon(at)), levels[second ? 1 : 0], at, real))
    count(`old save ${share * 100}%`, says(estimate(withoutDays(saved, at), reader, {}, noon(at)), levels[second ? 1 : 0], at, real))
  }
}
const part = (names: string[]) => names.reduce((n, k) => n + tally[k].right, 0) / names.reduce((n, k) => n + tally[k].all, 0)
const parts = SHARES.map((s) => `${s * 100}%`)

test('the real month is in the range at least 8 times of 10: at 25%, 50% and 75% of a level', () => {
  const lines = Object.entries(tally).map(([k, t]) => `${k}: ${Math.round((100 * t.right) / t.all)}% of ${t.all}, ${(t.months.reduce((a, b) => a + b, 0) / t.months.length).toFixed(1)} months wide`)
  if (process.env.SHOW) process.stdout.write(`\n${lines.join('\n')}\nall: ${(100 * part(parts)).toFixed(1)}%\n`)
  for (const k of parts) {
    expect(tally[k].all, k).toBeGreaterThan(LEARNERS * 0.95)
    expect(part([k]), k).toBeGreaterThanOrEqual(0.8)
  }
  expect(part(parts)).toBeGreaterThanOrEqual(0.8)
})

test('the same for learners whose lessons have no day yet', () => {
  for (const k of parts) expect(part([`old save ${k}`]), k).toBeGreaterThanOrEqual(0.8)
})

test('a range is not so wide that it says nothing', () => {
  for (const k of parts) expect(tally[k].months.reduce((a, b) => a + b, 0) / tally[k].months.length, k).toBeLessThan(6)
})

test('a level that is called sure is finished before the exam at least 9 times of 10', () => {
  const kept = { sure: [0, 0], possible: [0, 0] }
  for (let i = 0; i < LEARNERS; i++) {
    const rng = mulberry32(2_027_000 + i)
    const reader = i % 2 ? 'chinese' : 'other'
    const levels = [['N5', 'N4', 'N3'], ['N4', 'N3', 'N2']][Math.floor(i / 2) % 2] as Level[]
    const life = study(rng, anyHabit(rng), levels.reduce((n, l) => n + stepKeys(l, reader).length, 0), '2026-02-01')
    const end = (level: Level) => life.finished[levels.slice(0, levels.indexOf(level) + 1).reduce((n, l) => n + stepKeys(l, reader).length, 0) - 1]
    // Every three weeks, until the first level is finished.
    for (let at = plus('2026-02-01', 21); at < end(levels[0]) && at < '2027-07-04'; at = plus(at, 21)) {
      const saved = savedOn(at, reader, levels, life)
      const exam = nextExam('hongkong', noon(at).getTime(), []).date
      for (const p of [saved, withoutDays(saved, at)])
        for (const [k, level] of Object.entries(beforeExam(estimate(p, reader, {}, noon(at)), exam, noon(at))) as ['sure' | 'possible', Level][]) {
          if (!levels.includes(level)) continue
          kept[k][1]++
          if (end(level) < exam) kept[k][0]++
        }
    }
  }
  if (process.env.SHOW) process.stdout.write(`\nfinished before the exam: sure ${kept.sure.join(' of ')}, possible ${kept.possible.join(' of ')}\n`)
  expect(kept.sure[1]).toBeGreaterThan(100)
  expect(kept.sure[0] / kept.sure[1]).toBeGreaterThanOrEqual(0.9)
  // Neither a promise nor empty words.
  expect(kept.possible[0] / kept.possible[1]).toBeGreaterThan(0.4)
  expect(kept.possible[0] / kept.possible[1]).toBeLessThan(0.9)
})
