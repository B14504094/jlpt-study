/**
 * When each study-path step was first finished for real: cards have no date, so the learner's speed (lib/estimate.ts)
 * could not be known without it. One flat record in the saved progress (`stepDays`):
 *
 * - `N5`: the day the steps of this level were first looked at. From then on their days are kept.
 * - `N5:vocab:3` (lib/path.ts skipKey): the day the step was finished; `''` when it was before days were kept.
 * - `N5:review:1`: `'-'` when it counts as done but nobody did it (reviews added behind the learner, lib/path.ts reviewsToCarry).
 *
 * A skipped step has no entry. An entry stays when some of the lesson is forgotten later: it is the first day.
 */
import type { Level, PathFile, PathStep } from '../data/schema.ts'
import { PASS_SHARE, skipKey, stepDoneKey, stepItemIds, stepProgress, type PathInput } from './path.ts'
import { stepKanji, type Reader } from './readerPath.ts'
import { dateOf, dayKey, dayNumber, isLearned } from './srs.ts'

export type StepDays = Record<string, string>

/** Finished before days were kept / done without studying it. */
export const BEFORE = ''
export const CARRIED = '-'

interface Saved {
  days: Readonly<Record<string, number>>
  checkpointAt?: number
}

/** Days with at least one answer, in order. */
export const studyDays = (days: Readonly<Record<string, number>>): string[] =>
  Object.keys(days)
    .filter((d) => days[d] > 0)
    .sort()

/** The days kept so far: when they began for the first level. */
export function keptSince(kept: StepDays | undefined): string | undefined {
  return Object.keys(kept ?? {})
    .filter((k) => !k.includes(':'))
    .map((k) => kept![k])
    .filter((d) => d.length > 1)
    .sort()[0]
}

/**
 * What to add to `kept` now that the steps of `path` (as this reader sees it) can be looked at; undefined when nothing.
 * The day of a step: the one saved with the activity; for a lesson, the last day of study on which its cards can have
 * finished it, never simply today.
 */
export function newStepDays(path: PathFile, input: PathInput, kept: StepDays | undefined, saved: Saved, now = new Date()): StepDays | undefined {
  const { level } = input
  const studied = studyDays(saved.days)
  // A first visit: nothing to keep, and nothing is saved for it.
  if (!studied.length && !path.stages.some((s) => s.steps.some((step) => stepProgress(step, input).complete))) return undefined
  const today = dayKey(now)
  const first = !kept?.[level]
  // The learner was here before days were kept: a lesson finished by now may be from any day.
  const old = first && !!studied.length && studied[0] < (keptSince(kept) ?? today)
  const found: StepDays = first ? { [level]: today } : {}
  for (const step of path.stages.flatMap((s) => s.steps)) {
    const key = skipKey(level, step)
    if (kept?.[key] !== undefined || !stepProgress(step, input).complete) continue
    const at = finishedAt(step, input, saved.checkpointAt)
    if (at === CARRIED) found[key] = CARRIED
    else if (at !== undefined) found[key] = earlier(dayKey(new Date(at)), today)
    else
      found[key] =
        otherReaders(step, level, kept) ??
        (old ? BEFORE : (studied.findLast((d) => d <= earlier(lastAnswers(step, input), today)) ?? today))
  }
  return Object.keys(found).length ? found : undefined
}

const earlier = (a: string, b: string) => (a < b ? a : b)

/** The time saved with a finished activity (the last time, when it was done again before it was looked at). */
function finishedAt(step: PathStep, input: PathInput, checkpointAt: number | undefined): number | typeof CARRIED | undefined {
  const done = input.done as Readonly<Record<string, { at: number; score?: number } | undefined>>
  if (step.kind === 'checkpoint') return checkpointAt
  if (step.kind === 'reading' || step.kind === 'listening') return Math.max(...stepItemIds(step, input).map((id) => done[id]?.at ?? 0))
  const key = stepDoneKey(step, input.level)
  const record = key === undefined ? undefined : done[key]
  // A review has a score when it was taken.
  return step.kind === 'review' && record?.score === undefined ? CARRIED : record?.at
}

/** The first day on which enough of a lesson's cards had their latest right answer: it was finished by then. */
function lastAnswers(step: PathStep, { vocab, grammar, kanji, cards }: PathInput): string {
  const items: readonly { id: string }[] =
    step.kind === 'vocab' ? vocab.filter((v) => v.lesson === step.lesson) : step.kind === 'grammar' ? grammar.filter((g) => g.lesson === step.lesson) : step.kind === 'kanji' ? stepKanji(step, kanji) : []
  const last = items
    .map(({ id }) => cards[id])
    .filter(isLearned)
    .map((c) => c.due - c.iv)
    .sort((a, b) => a - b)
  return dateOf(last[Math.ceil(items.length * PASS_SHARE) - 1] ?? dayNumber())
}

const lessonsIn = (key: string): [from: number, to: number] | undefined => {
  const m = /:kanji:(\d+)(?:-(\d+))?$/.exec(key)
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : undefined
}
const meet = (a: [number, number], b: [number, number]) => a[0] <= b[1] && b[0] <= a[1]

/** The learner changed whether they read Chinese characters: the same kanji lessons, on the other path. */
function otherReaders(step: PathStep, level: Level, kept: StepDays | undefined): string | undefined {
  const own = lessonsIn(skipKey(level, step))
  if (!own || !kept) return undefined
  return Object.keys(kept)
    .filter((k) => k.startsWith(`${level}:`) && meet(own, lessonsIn(k) ?? [0, -1]))
    .map((k) => kept[k])
    .sort()
    .at(-1)
}

/** The entries of a level, each step once: kanji lessons finished on both readers' paths count as this reader's. */
export function keptSteps(kept: StepDays | undefined, level: Level, reader: Reader): [key: string, day: string][] {
  const all = Object.entries(kept ?? {}).filter(([k]) => k.startsWith(`${level}:`))
  const long = (k: string) => k.includes('-')
  return all.filter(([k]) => {
    const own = lessonsIn(k)
    if (!own || long(k) === (reader === 'chinese')) return true
    return !all.some(([other]) => long(other) !== long(k) && meet(own, lessonsIn(other) ?? [0, -1]))
  })
}
