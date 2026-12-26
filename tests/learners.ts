/**
 * Made-up learners for the estimate of when a level is finished (lib/estimate.ts): they work through the real study
 * paths with uneven days, and what they save is what the site would have saved.
 */
import { readFileSync } from 'node:fs'
import { LEVELS, type GrammarFile, type KanjiFile, type Level, type ListeningFile, type PathFile, type ReadingFile, type VocabItem } from '../src/data/schema.ts'
import { skipKey, stepDoneKey, stepItemIds } from '../src/lib/path.ts'
import { readerPath, stepKanji, type Reader } from '../src/lib/readerPath.ts'
import { mulberry32, type Rng } from '../src/lib/rng.ts'
import { dateOf, dayOf } from '../src/lib/srs.ts'
import type { ProgressState } from '../src/store/progress.ts'

/** (The store itself does not load in the browser tests.) */
const nothing = (): ProgressState => ({ cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: ['N5'], conj: {}, done: {}, skipped: {}, speed: {} })

export const pathFile = (level: Level): PathFile => JSON.parse(readFileSync(new URL(`../src/data/path/${level.toLowerCase()}.json`, import.meta.url), 'utf8'))
/** The keys of a level's steps as this reader sees them, in order. */
export const stepKeys = (level: Level, reader: Reader): string[] =>
  readerPath(pathFile(level), reader)
    .stages.flatMap((s) => s.steps)
    .map((s) => skipKey(level, s))

/** Noon of a day (`YYYY-MM-DD`) on this device. */
export const noon = (day: string): Date => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const plus = (day: string, n: number): string => dateOf(dayOf(day) + n)

/** What one learner is like. */
export interface Habit {
  /** Chance to study on each day of the week, from Sunday. */
  week: number[]
  /** Steps on a day of study, on average, and how uneven: 0 is always the same. */
  steps: number
  uneven: number
  /** How much the mood changes from one week to the next, as a share (0.3: often a third more or less). */
  mood: number
  /** Chance on any day that a pause begins, and how long pauses last. */
  pause: number
  pauseDays: [number, number]
}

const gauss = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
const between = (rng: Rng, a: number, b: number) => a + rng() * (b - a)

/** One of 200 different people: every day a little, only weekends, in bursts; quick or slow; with or without pauses. */
export function anyHabit(rng: Rng): Habit {
  const kind = Math.floor(rng() * 4)
  const daily = between(rng, 0.5, 0.95)
  const week = [
    Array(7).fill(daily),
    // Working days less than weekends.
    [0.85, 0.35, 0.35, 0.35, 0.35, 0.3, 0.85].map((x) => x * between(rng, 0.8, 1.1)),
    // Only weekends.
    [0.9, 0.03, 0.03, 0.03, 0.03, 0.05, 0.9],
    // Now and then.
    Array(7).fill(between(rng, 0.25, 0.5)),
  ][kind] as number[]
  return {
    week,
    steps: (kind === 2 ? between(rng, 2, 5) : between(rng, 0.8, 3)),
    uneven: between(rng, 0.3, 0.8),
    mood: between(rng, 0.1, 0.35),
    pause: rng() < 0.6 ? between(rng, 1 / 120, 1 / 40) : 0,
    pauseDays: rng() < 0.25 ? [10, 35] : [3, 10],
  }
}

/**
 * The days on which a learner finishes each of `work` steps, and their days of study, from `from` on. Steps are not the
 * same size, and the mood of a week carries over to the next.
 */
export function study(rng: Rng, habit: Habit, work: number, from: string): { finished: string[]; days: string[] } {
  const finished: string[] = []
  const days: string[] = []
  let day = dayOf(from)
  let mood = gauss(rng) * habit.mood
  let effort = 0
  let next = Math.exp(gauss(rng) * 0.4)
  let away = 0
  for (let i = 0; finished.length < work && i < 5000; i++, day++) {
    if (i % 7 === 6) mood = 0.7 * mood + 0.7 * gauss(rng) * habit.mood
    if (away > 0) {
      away--
      continue
    }
    if (i > 0 && rng() < habit.pause) {
      away = Math.round(between(rng, ...habit.pauseDays))
      continue
    }
    // Day 3 (1970-01-04) was a Sunday.
    if (i > 0 && rng() >= habit.week[(day + 4) % 7]) continue
    days.push(dateOf(day))
    effort += habit.steps * Math.exp(mood + gauss(rng) * habit.uneven - habit.uneven ** 2 / 2)
    while (effort >= next && finished.length < work) {
      effort -= next
      next = Math.exp(gauss(rng) * 0.4)
      finished.push(dateOf(day))
    }
  }
  return { finished, days }
}

/** What is saved of a learner on a day: the steps of `levels` finished one after the other on the days of `finished`. */
export function savedOn(day: string, reader: Reader, levels: readonly Level[], { finished, days }: { finished: string[]; days: string[] }): ProgressState {
  const keys = levels.flatMap((l) => stepKeys(l, reader))
  const stepDays: Record<string, string> = Object.fromEntries(levels.map((l) => [l, days[0]]))
  const p: ProgressState = nothing()
  finished.forEach((d, i) => {
    if (d > day) return
    stepDays[keys[i]] = d
    const level = keys[i].slice(0, 2) as Level
    p.last ??= level
    if (keys[i].endsWith(':checkpoint')) {
      p.checkpoints[level] = { best: 90, passed: true, attempts: 1, at: noon(d).getTime() }
      p.last = levels[levels.indexOf(level) + 1] ?? level
    }
  })
  for (const d of days) if (d <= day) p.days[d] = 20
  return { ...p, last: p.last ?? levels[0], stepDays }
}

/** The save of a learner from before the days of steps were kept, looked at on `day`: lessons have no day. */
export const withoutDays = (p: ProgressState, day: string): ProgressState => ({
  ...p,
  stepDays: Object.fromEntries(Object.entries(p.stepDays!).map(([k, d]) => [k, !k.includes(':') ? day : /:(vocab|grammar|kanji):/.test(k) ? '' : d])),
})

/** The outline of a level as the pages get it (enough of it for the path). */
export function outlineOf(level: Level) {
  const file = <T>(kind: string): T => JSON.parse(readFileSync(new URL(`../src/data/${kind}/${level.toLowerCase()}.json`, import.meta.url), 'utf8'))
  return {
    level,
    vocab: file<VocabItem[]>('vocab'),
    grammar: file<GrammarFile>('grammar').points,
    kanji: file<KanjiFile>('kanji').kanji,
    reading: file<ReadingFile>('reading'),
    listening: file<ListeningFile>('listening').items,
    path: pathFile(level),
  }
}

/** Adds the cards and results that finish the steps of `stepDays` with a day, as if the learner had really done them. */
export function withResults(p: ProgressState, reader: Reader): ProgressState {
  const cards = { ...p.cards }
  const done = { ...p.done }
  for (const level of LEVELS) {
    if (!p.stepDays?.[level]) continue
    const outline = outlineOf(level)
    for (const step of readerPath(outline.path, reader).stages.flatMap((s) => s.steps)) {
      const day = p.stepDays[skipKey(level, step)]
      if (!day || day.length < 2) continue
      const items =
        step.kind === 'vocab' || step.kind === 'grammar' ? outline[step.kind].filter((x) => x.lesson === step.lesson) : step.kind === 'kanji' ? stepKanji(step, outline.kanji) : []
      for (const { id } of items) cards[id] = { ef: 2.5, iv: 6, reps: 2, due: dayOf(day) + 6, lapses: 0 }
      const key = stepDoneKey(step, level)
      for (const id of key ? [key] : stepItemIds(step, outline)) done[id] = { at: noon(day).getTime(), score: 90 }
    }
  }
  return { ...p, cards, done }
}

export { mulberry32 }
