/**
 * Spaced repetition (SM-2). Pure functions; time is passed in as a local day number.
 */
import { shuffle, type Rng } from './rng.ts'

export interface Card {
  /** Ease factor (>= 1.3). */
  ef: number
  /** Current interval in days. */
  iv: number
  /** Consecutive successful reviews. */
  reps: number
  /** Day number on which the card is next due. */
  due: number
  /** How many times the card was forgotten. */
  lapses: number
}

/** 0–2 = forgot, 3 = hard, 4 = good, 5 = easy. */
export type Grade = 0 | 1 | 2 | 3 | 4 | 5

export const MIN_EASE = 1.3
/** A hand-edited backup may hold any ease; past this it adds nothing (and near 1e308 it overflowed to Infinity / NaN). */
export const MAX_EASE = 10
/** A review is never scheduled more than 100 years ahead. */
export const MAX_INTERVAL = 36_500
export const DAY_MS = 86_400_000

/** Local calendar day as an integer (days since 1970-01-01 in the user's time zone). */
export function dayNumber(date: Date = new Date()): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / DAY_MS)
}

/** `YYYY-MM-DD` in the user's time zone. */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** `YYYY-MM-DD` as a day number, and back; NaN when there is no such day. */
export function dayOf(key: string): number {
  const day = Date.parse(`${key}T00:00:00Z`) / DAY_MS
  return dateOf(day) === key ? day : NaN
}
export const dateOf = (day: number): string => (Number.isFinite(day) ? new Date(day * DAY_MS).toISOString().slice(0, 10) : '')

export function newCard(today: number): Card {
  return { ef: 2.5, iv: 0, reps: 0, due: today, lapses: 0 }
}

/**
 * Apply one review.
 * - grade < 3: the card is forgotten; repetitions restart and it stays due today.
 * - grade >= 3: interval grows 1 → 6 → previous × ease. An answer that comes late counts for the days that really
 *   passed: known after 20 days instead of 6, the next interval is that of 20 days.
 * The ease factor moves with every answer and never drops below 1.3.
 */
export function review(card: Card | undefined, grade: Grade, today: number): Card {
  const c = card ?? newCard(today)
  const ef = Math.max(MIN_EASE, round2(Math.min(c.ef, MAX_EASE) +(0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))))
  if (grade < 3) {
    return { ef, iv: 0, reps: 0, due: today, lapses: c.lapses + 1 }
  }
  const reps = c.reps + 1
  const late = Math.max(0, today - c.due)
  const grown = Math.round((c.iv + late) * (grade === 3 ? 1.2 : ef))
  let iv: number
  if (reps === 1) iv = Math.max(1, late)
  else if (reps === 2) iv = late ? Math.max(6, grown) : 6
  else iv = Math.max(c.iv + 1, grown)
  iv = Math.min(iv, MAX_INTERVAL)
  return { ef, iv, reps, due: today + iv, lapses: c.lapses }
}

export function gradeFromAnswer(correct: boolean): Grade {
  return correct ? 4 : 1
}

export function isDue(card: Card, today: number): boolean {
  return card.due <= today
}

/** Answered correctly at least once and not currently forgotten. */
export function isLearned(card: Card | undefined): boolean {
  return !!card && card.reps >= 1
}

/** The ids without those of the words in `gone` (and of their verb forms). */
export function asked(ids: readonly string[], gone?: ReadonlySet<string>): string[] {
  return ids.filter((id) => !gone?.has(id.split('#')[0]))
}

/** Ids of due cards, most overdue first. Cards of the words in `gone` are kept, but never due. */
export function dueIds(cards: Record<string, Card>, today: number, gone?: ReadonlySet<string>): string[] {
  return asked(Object.keys(cards), gone)
    .filter((id) => isDue(cards[id], today))
    .sort((a, b) => cards[a].due - cards[b].due || a.localeCompare(b))
}

/**
 * Due cards in the order they need a review: forgotten ones first, then those most likely to be forgotten soon, which is
 * how late they are compared with their interval. (With a few days added to the interval: a card of one day that is two
 * days late is not in more danger than one of twenty days that is thirty late.) Among equals it is chance, so that the
 * levels mix.
 */
export function byNeed(cards: Readonly<Record<string, Card>>, ids: readonly string[], today: number, rng: Rng): string[] {
  // (A mistake of a test has no card: as good as forgotten.)
  const need = (c: Card | undefined) => (c ? (c.reps === 0 ? 1e6 : 0) + (today - c.due) / (c.iv + 3) : 1e6)
  return shuffle(ids, rng).sort((a, b) => need(cards[b]) - need(cards[a]))
}

/** The learner's daily round of reviews: how many cards were answered in it on which day, and whether it was finished. */
export interface DailyRound {
  day: string
  n: number
  done?: boolean
}
/** Cards in a daily round (Settings). */
export const ROUND_SIZES = ['20', '30', '40'] as const
export type RoundSize = (typeof ROUND_SIZES)[number]

/** Has today's round been done? One round a day is enough. */
export const roundDone = (r: DailyRound | undefined, day: string, size: number): boolean => r?.day === day && (!!r.done || r.n >= size)
/** How many cards today's round still has: after a part of it, the rest; after all of it, another round. */
export const roundLeft = (r: DailyRound | undefined, day: string, size: number): number => (r?.day === day && !roundDone(r, day, size) ? size - r.n : size)

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
