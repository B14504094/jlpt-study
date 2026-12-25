/**
 * When the learner will finish each level, at their own speed: steps of the study path finished for real per week, with
 * the days of rest. Everything here comes from the saved progress and the manifest, so Home can say it without a file.
 *
 * - The level being studied: the speed of the last 28 days. With fewer than 10 of its steps done, the speed of the
 *   levels already finished.
 * - The levels after it: the speed since the first day, without breaks of more than 14 days.
 * - The work left is steps on the learner's own path: levels differ a lot in size, so days are never carried over.
 *
 * Steps finished before their days were kept (lib/stepDays.ts) are spread evenly from the first day of study until then.
 */
import { levelInfo } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import type { ProgressState } from '../store/progress.ts'
import { homeLevel } from './homeLevel.ts'
import type { Reader } from './readerPath.ts'
import { dateOf, dayKey, dayNumber, dayOf, isLearned } from './srs.ts'
import { BEFORE, keptSince, keptSteps, studyDays } from './stepDays.ts'

/** The speed of the level being studied: this many days back. Nothing finished in them: no estimate until the next step. */
export const WINDOW = 28
/** Too early to say anything. */
export const MIN_DAYS = 7
export const MIN_STEPS = 5
/** With fewer steps of a level done, the speed of the levels before it says more. */
const OWN_STEPS = 10
/** A longer pause is a break: it says nothing about how fast the learner is. */
export const BREAK = 14

export interface LevelWork {
  level: Level
  /** Steps on the learner's path; how many of them are finished or skipped. */
  total: number
  done: number
  /** Its checkpoint test was passed, or nothing is left of it. (A level the placement test opened is not.) */
  passed: boolean
  /** Before the level being studied and not finished: the learner started after it. */
  jumped: boolean
  /** A finished level: from the first day to the last, when it was studied here. */
  took?: number
}

/** A time to come, in days from today: the likely one, and between which two it is. */
export interface Finish {
  days: number
  from: number
  to: number
}

export interface Estimate {
  /** `soon`: too early; `paused`: nothing finished for 28 days; `done`: no level is left. */
  state: 'soon' | 'paused' | 'ready' | 'done'
  levels: LevelWork[]
  current?: Level
  /** When each level still to be finished will be, with `ready`. */
  finish: Partial<Record<Level, Finish>>
  /** Steps a day, for the level being studied and for those after it, with `ready`. */
  speed: number
  later: number
  /** What `speed` is from: the last 28 days, the levels before this one, or every day so far. */
  basis: 'recent' | 'levels' | 'all'
  /** Steps finished for real so far, and since which day. */
  steps: number
  since?: string
}

export type Progress = Pick<ProgressState, 'cards' | 'days' | 'checkpoints' | 'unlocked' | 'skipped' | 'last' | 'stepDays'>

/** How far a level is, from its path (lib/path.ts pathTotals), where the page has loaded it. */
export type Counted = Partial<Record<Level, { done: number; total: number }>>

/** Steps of a level that were finished before anything looked at them: by the share of its words and grammar that is learned. */
function unseenSteps({ cards }: Progress, level: Level, total: number): number {
  const { vocab, grammar } = levelInfo(level)
  const ids = new RegExp(`^${level.toLowerCase()}-[vg]-\\d+$`)
  const learned = Object.keys(cards).filter((id) => ids.test(id) && isLearned(cards[id])).length
  return vocab + grammar ? Math.round(Math.min(1, learned / (vocab + grammar)) * total) : 0
}

/** Skipped steps with no entry of their own; the kanji lessons skipped together are one step for readers of Chinese. */
function skippedSteps(skipped: Progress['skipped'], level: Level, reader: Reader, finished: ReadonlySet<string>): number {
  const keys = Object.keys(skipped).filter((k) => k.startsWith(`${level}:`) && !finished.has(k))
  if (reader !== 'chinese') return keys.length
  const kanji = keys.map((k) => Number(/:kanji:(\d+)$/.exec(k)?.[1] ?? NaN)).filter((n) => !Number.isNaN(n))
  return keys.length - kanji.filter((n) => kanji.includes(n - 1)).length
}

/** The active days in order, and the days a break takes out between two of them. */
function withoutBreaks(active: readonly number[], from: number, to: number): number {
  let days = to - from + 1
  const inside = active.filter((d) => d >= from && d <= to)
  inside.forEach((d, i) => {
    const next = inside[i + 1] ?? to
    if (next - d > BREAK) days -= next - d - 1
  })
  return Math.max(1, days)
}

export function estimate(p: Progress, reader: Reader, counted: Counted = {}, now = new Date()): Estimate {
  const today = dayNumber(now)
  const start = homeLevel(p)
  const kept = Object.fromEntries(LEVELS.map((l) => [l, keptSteps(p.stepDays, l, reader)])) as Record<Level, [string, string][]>
  const total = (l: Level) => counted[l]?.total ?? levelInfo(l).steps[reader]
  // Steps finished for real: on which day, or before days were kept.
  const dated = (l: Level) => kept[l].map(([, d]) => dayOf(d)).filter((d) => d <= today)
  const undated = (l: Level) => (p.stepDays?.[l] ? kept[l].filter(([, d]) => d === BEFORE).length : unseenSteps(p, l, total(l)))

  const levels = LEVELS.map((level): LevelWork => {
    const done = counted[level]?.done ?? Math.min(total(level), (p.stepDays?.[level] ? kept[level].length : undated(level)) + skippedSteps(p.skipped, level, reader, new Set(kept[level].map(([k]) => k))))
    const passed = (p.checkpoints[level]?.passed ?? false) || (total(level) > 0 && done >= total(level))
    return { level, total: total(level), done, passed, jumped: !passed && !!start && LEVELS.indexOf(level) < LEVELS.indexOf(start) }
  }).filter((x) => x.total > 0)
  const todo = levels.filter((x) => !x.passed && !x.jumped)
  const current = todo[0]?.level

  const studied = studyDays(p.days).map(dayOf).filter((d) => d <= today)
  const finishedOn = LEVELS.flatMap(dated)
  const before = LEVELS.reduce((n, l) => n + undated(l), 0)
  const active = [...new Set([...studied, ...finishedOn])].sort((a, b) => a - b)
  const first = active[0] ?? today
  const steps = finishedOn.length + before
  // How long the finished levels took, one after the other: undated steps of one began when the level before it ended.
  let ended = first
  for (const x of levels.filter((l) => l.passed)) {
    const days = dated(x.level)
    const test = p.checkpoints[x.level]
    const end = kept[x.level].find(([k, d]) => k.endsWith(':checkpoint') && d.length > 1)?.[1]
    const last = end ? dayOf(end) : test?.passed ? dayNumber(new Date(test.at)) : days.length ? Math.max(...days) : NaN
    const begin = undated(x.level) ? ended : days.length ? Math.min(...days) : NaN
    if (days.length + undated(x.level) >= MIN_STEPS && last >= begin && last <= today) x.took = last - begin + 1
    if (last > ended && last <= today) ended = last
  }
  const out: Estimate = { state: 'done', levels, current, finish: {}, speed: 0, later: 0, basis: 'recent', steps, since: active.length ? dateOf(first) : undefined }
  if (!current) return out
  if (today - first < MIN_DAYS || steps < MIN_STEPS) return { ...out, state: 'soon' }

  // Undated steps are spread evenly over the days until days were kept; the last of them was finished on a day of study.
  const until = Math.min(today, dayOf(keptSince(p.stepDays) ?? dayKey(now)))
  const share = (from: number, to: number) => (before * Math.max(0, Math.min(to, until) - Math.max(from, first) + 1)) / (until - first + 1)
  const stepsIn = (from: number, to: number) => finishedOn.filter((d) => d >= from && d <= to).length + share(from, to)
  const lastStep = Math.max(...finishedOn, before ? (active.findLast((d) => d <= until) ?? first) : first)
  if (today - lastStep >= WINDOW) return { ...out, state: 'paused' }

  const later = steps / withoutBreaks(active, first, today)
  const [speed, basis] = currentSpeed()
  const withBreaks = steps / (today - first + 1)
  const uneven = unevenWeeks()
  const finish: Estimate['finish'] = {}
  let days = 0
  let quick = 0
  let slow = 0
  for (const x of todo) {
    const work = x.total - x.done
    const own = x.level === current ? speed : later
    days += work / own
    // The learner's own speeds, of late, since the first day and with every break, say how much it can change.
    quick += work / Math.max(own, later)
    slow += work / Math.min(own, later, withBreaks)
    finish[x.level] = around(days, quick, slow, uneven)
  }
  return { ...out, state: 'ready', finish, speed, later, basis }

  function currentSpeed(): [number, Estimate['basis']] {
    const own = dated(current!).length + undated(current!)
    const passed = levels.filter((x) => x.passed).map((x) => x.level)
    if (own < OWN_STEPS) {
      const real = passed.reduce((n, l) => n + dated(l).length + undated(l), 0)
      const ends = passed.flatMap((l) => (dated(l).length ? Math.max(...dated(l)) : p.checkpoints[l] ? dayNumber(new Date(p.checkpoints[l].at)) : []))
      if (real >= MIN_STEPS && ends.length) return [real / withoutBreaks(active, first, Math.min(today, Math.max(first, ...ends))), 'levels']
    }
    // A break is no speed: after it the days count again from the day the learner came back.
    const back = active.findLast((d, i) => i > 0 && d - active[i - 1] > BREAK) ?? first
    const from = Math.max(first, back, today - WINDOW + 1)
    return today - from + 1 >= MIN_DAYS && stepsIn(from, today) >= MIN_STEPS ? [stepsIn(from, today) / (today - from + 1), 'recent'] : [later, 'all']
  }
  /** How much the learner's weeks differ: 0.5 is half as many or half as many again. */
  function unevenWeeks(): { share: number; weeks: number } {
    const weeks: number[] = []
    for (let end = today; end - 6 >= first; end -= 7) weeks.push(stepsIn(end - 6, end))
    const mean = weeks.reduce((n, w) => n + w, 0) / weeks.length
    // (All steps may be from the days before the first whole week.)
    const share = mean ? Math.sqrt(weeks.reduce((n, w) => n + (w - mean) ** 2, 0) / Math.max(1, weeks.length - 1)) / mean : 1
    // Few weeks can look even by chance, and steps without a day always do.
    return { share: Math.max(before ? 0.6 : 0.3, share), weeks: weeks.length }
  }
}

/**
 * How early and how late it can be: more for uneven weeks, for few weeks so far and the further away it is, and some days
 * off at the end. The numbers are set so that the real month is in the range for at least 8 of 10 made-up learners
 * (tests/estimate-learners.test.ts).
 */
function around(days: number, quick: number, slow: number, uneven: { share: number; weeks: number }): Finish {
  const off = uneven.share * Math.sqrt(1 / uneven.weeks + 7 / Math.max(7, days))
  return { days, from: (quick * 0.95) / (1 + 0.6 * off), to: slow * 1.1 * (1 + off) + 7 }
}

/** What to say about a time to come: from which month to which, how many years away, or that it is too far to say. */
export type When = { kind: 'months'; from: [year: number, month: number]; to: [year: number, month: number] } | { kind: 'years'; halves: number } | { kind: 'far' }

const YEAR = 365.25
/** Never one exact day. Past two years, or when it can be any time of a year, only the number of years. */
export function when(finish: Finish, now = new Date()): When {
  const today = dayNumber(now)
  const month = (days: number): [number, number] => {
    const [y, m] = dateOf(Math.round(today + days)).split('-').map(Number)
    return [y, m]
  }
  if (finish.days > 10 * YEAR) return { kind: 'far' }
  const from = month(finish.from)
  const to = month(Math.min(finish.to, 20 * YEAR))
  const months = (to[0] - from[0]) * 12 + to[1] - from[1] + 1
  if (finish.days > 2 * YEAR || months > 12) return { kind: 'years', halves: Math.max(1, Math.round((finish.days / YEAR) * 2)) }
  return { kind: 'months', from, to }
}

export interface BeforeExam {
  /** The last level finished by then, and how much of the one after it (or of the level being studied) in per cent. */
  finished?: Level
  next?: { level: Level; percent: number }
  /** The level that is only just not finished by then, and the steps a week that would do it. */
  push?: { level: Level; perWeek: number }
}

/** How much faster the learner would have to be, at most, for the exam to be worth a mention. */
const PUSH = 1.5

/** How far the learner comes by the exam in `days` days at their own speed. */
export function beforeExam(e: Estimate, days: number): BeforeExam | undefined {
  if (e.state !== 'ready' || days <= 0) return undefined
  let left = days
  let work = 0
  const out: BeforeExam = {}
  for (const x of e.levels.filter((l) => !l.passed && !l.jumped)) {
    const own = x.level === e.current ? e.speed : e.later
    const todo = x.total - x.done
    work += todo
    if (todo / own <= left) {
      left -= todo / own
      out.finished = x.level
      continue
    }
    // In tens, and never 100: it is not finished.
    const percent = Math.min(90, Math.round(((x.done + left * own) / x.total) * 10) * 10)
    if (percent > 0) out.next = { level: x.level, percent }
    if (e.finish[x.level]!.days <= PUSH * days) out.push = { level: x.level, perWeek: Math.ceil((work / days) * 7) }
    break
  }
  return out.finished || out.next ? out : undefined
}
