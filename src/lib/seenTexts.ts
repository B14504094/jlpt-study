/**
 * Which reading texts and recordings the learner has met, and when: on their own pages, in quizzes and in mock exams
 * (store/asked.ts keeps it). A mock exam takes those it has never shown, then those met longest ago.
 *
 * Beside the finished steps (`done`), not in them: a text met in an exam is no finished step. What was finished before
 * the app kept this counts, too (`seenTexts`).
 */
import { shuffle, type Rng } from './rng.ts'

/** Id → the minute it was last shown. */
export type TextMap = Readonly<Record<string, number>>

// (`x…`: texts that only mock exams show, content/texts.)
const TEXT_ID = /^n[1-5]-(rd|cz|ls|xr|xc|xl)-\d{3}$/
export const isTextId = (id: string) => TEXT_ID.test(id)

/** The reading text or recording a question is about. */
export const textOf = (q: { itemIds: readonly string[] } | undefined): string | undefined => q?.itemIds.find(isTextId)

export const minuteNow = () => Math.floor(Date.now() / 60_000)

/** A saved map, without what is not one. */
export function cleanTexts(x: unknown): TextMap {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {}
  return Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => isTextId(e[0]) && Number.isSafeInteger(e[1]) && (e[1] as number) > 0))
}

/** When a text was last met, in minutes; 0 never. */
export type SeenAt = (id: string) => number
export const NEVER_SEEN: SeenAt = () => 0

export const seenTexts = (texts: TextMap, done: Readonly<Record<string, { at: number }>>): SeenAt => (id) =>
  Math.max(texts[id] ?? 0, id in done ? Math.max(1, Math.floor(done[id].at / 60_000)) : 0)

/**
 * All of them, in the order to show them: never met first, then longest ago; those met together in any order. `rank`:
 * among those never met the lower ones come first (the exam a text was written for).
 */
export const unseenFirst = <T extends { id: string }>(all: readonly T[], seenAt: SeenAt, rng: Rng, rank: (id: string) => number = () => 0): T[] =>
  shuffle(all, rng).sort((a, b) => seenAt(a.id) - seenAt(b.id) || (seenAt(a.id) ? 0 : rank(a.id) - rank(b.id)))

/** How many texts make a set of extra practice, by format; one, if not said. */
export const SET_SIZE: Record<'reading' | 'listening', Partial<Record<string, number>>> = {
  reading: { short: 2 },
  listening: { task: 3, point: 3, summary: 3, utterance: 4, quick: 5, integrated: 2 },
}

/**
 * A set of extra practice (「再練一組」): texts never met; once none is left, those met longest ago, and among them those of
 * the study path that were met. `last`: the set just finished, which does not come again at once.
 */
export function moreSet(more: readonly { id: string }[], path: readonly { id: string }[], n: number, seenAt: SeenAt, rng: Rng, last: readonly string[] = []): string[] {
  const pool = [...more, ...path.filter((x) => seenAt(x.id) > 0)]
  const just = new Set(last)
  const inOrder = (xs: typeof pool) => unseenFirst(xs, seenAt, rng).map((x) => x.id)
  return [...inOrder(pool.filter((x) => !just.has(x.id))), ...inOrder(pool.filter((x) => just.has(x.id)))].slice(0, n)
}
