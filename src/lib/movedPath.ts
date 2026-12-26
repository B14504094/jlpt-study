/**
 * Lessons, topic pages and reviews changed their places on the study path. Nobody is sent back for it: what now stands
 * behind a learner's place counts as done, and what is new to them there is marked 「新」 (lib/path.ts NEW_BEHIND).
 *
 * The paths as they were (content/path/before.json) are kept under the version of the saved progress that knew them; this
 * file, and they with it, is only loaded for a learner who needs it (store/movedPath.ts). A save of that version carries a marker per level (data/movedIds.ts), and the first time the level is looked at the
 * learner's place on the old path is carried over to the new one (store/movedPath.ts):
 *
 * - The place is behind the last step they had finished: up to there at least 4 of 5 steps are. Steps left out before it
 *   stay to do, and so does the step that was next, wherever it stands now.
 * - It is found again on the new path by the steps that kept their order.
 * - A lesson whose points were divided otherwise stays finished. When a point came to it that the learner has not learned
 *   yet, it is marked as new.
 * - A topic page they have finished that got new sections stays finished, and is marked too.
 * - The reviews have new numbers. Each takes over the result of the old one that asked most of its steps.
 */
import { CARRY_REVIEWS_KEY, movedMarker } from '../data/movedIds.ts'
import paths from '../data/formerPaths.json' with { type: 'json' }
import type { FormerPaths, PathFile, PathStep } from '../data/schema.ts'
import type { ProgressState } from '../store/progress.ts'
import { NEW_BEHIND, NEW_PARTS, PASS_SHARE, STILL_DONE, doneKey, pathInput, pathStepKey, reviewsToCarry, skipKey, skipKeys, stepDoneKey, stepState, type PathInput } from './path.ts'
import { readerPath, type Reader } from './readerPath.ts'
import { isLearned } from './srs.ts'

type Outline = Pick<PathInput, 'level' | 'vocab' | 'grammar' | 'kanji' | 'reading' | 'listening'> & { path: PathFile | null }
type Saved = Pick<ProgressState, 'cards' | 'done' | 'skipped' | 'checkpoints' | 'stepDays'>

const PATHS = paths as FormerPaths

/** The path of a former version, from the steps of today; undefined when this level had the same one. */
export function formerPath(path: PathFile, version: number): PathFile | undefined {
  const was = PATHS[path.level]?.[String(version)]
  if (!was) return undefined
  const steps = new Map(path.stages.flatMap((s) => s.steps).map((s) => [pathStepKey(s), s]))
  const review = (key: string): PathStep | undefined => (key.startsWith('review:') ? { kind: 'review', n: Number(key.slice(7)) } : undefined)
  return { ...path, stages: [{ ...path.stages[0], steps: was.steps.split(' ').flatMap((key) => review(key) ?? steps.get(key) ?? []) }] }
}

/** The longest run of old steps that still follow each other, as places on the new path (`undefined`: not in it). */
export function sameOrder(places: readonly (number | undefined)[]): boolean[] {
  const best = places.map(() => 1)
  const from = places.map(() => -1)
  let end = -1
  places.forEach((p, i) => {
    if (p === undefined) return
    for (let j = 0; j < i; j++) if (places[j] !== undefined && places[j]! < p && best[j] + 1 > best[i]) [best[i], from[i]] = [best[j] + 1, j]
    if (end < 0 || best[i] > best[end]) end = i
  })
  const out = places.map(() => false)
  for (let i = end; i >= 0; i = from[i]) out[i] = true
  return out
}

/** Steps this near to the learner's place were just about to be done. */
const SOON = 5

/** The steps each review asks about: those since the one before it. */
function covers(steps: readonly PathStep[]): Map<number, string[]> {
  const out = new Map<number, string[]>()
  let since: string[] = []
  for (const s of steps) {
    if (s.kind !== 'review') since.push(pathStepKey(s))
    else {
      out.set(s.n, since)
      since = []
    }
  }
  return out
}

/** The saved progress of one level on the new path; undefined when it is settled already. */
export function settlePath(data: Outline, reader: Reader, saved: Saved, now = Date.now()): Pick<ProgressState, 'done' | 'skipped' | 'stepDays'> | undefined {
  const { level, path } = data
  const marker = movedMarker(saved.done, level)
  if (!marker || !path) return undefined
  const done = { ...saved.done }
  delete done[marker.key]
  const carry = CARRY_REVIEWS_KEY(level) in done
  delete done[CARRY_REVIEWS_KEY(level)]
  const was = PATHS[level]?.[String(marker.version)]
  const oldFile = readerPath(formerPath(path, marker.version) ?? path, reader)
  const tested = saved.checkpoints[level]?.passed ?? false

  // Which lesson a point was in: most are in the same one.
  const lessonWas = new Map(Object.entries(was?.items ?? {}).flatMap(([key, ids]) => ids.map((id) => [id, Number(key.split(':')[1])] as const)))
  // (A point that its lesson did not have then is a new one.)
  const grammarWas = data.grammar.flatMap((g) => (lessonWas.has(g.id) ? { id: g.id, lesson: lessonWas.get(g.id)! } : was?.items && `grammar:${g.lesson}` in was.items ? [] : g))
  const before = pathInput({ ...data, grammar: grammarWas }, { cards: saved.cards, done, passed: tested, skipped: saved.skipped })
  // Saves from before there were reviews (data/movedIds.ts): those they had passed count as done.
  if (carry) for (const n of reviewsToCarry(oldFile, before)) done[doneKey.review(level, n)] ??= { at: now }
  if (!was) return { done, skipped: saved.skipped, stepDays: saved.stepDays }

  const old = oldFile.stages.flatMap((s) => s.steps)
  const steps = readerPath(path, reader).stages.flatMap((s) => s.steps)
  const finished = old.map((s) => stepState(s, before).complete)
  const oldAt = new Map(old.map((s, i) => [pathStepKey(s), i]))
  const at = new Map(steps.map((s, i) => [pathStepKey(s), i]))
  let place = 0
  finished.reduce((n, done, i) => {
    if (done && n + 1 >= PASS_SHARE * (i + 1)) place = i + 1
    return n + (done ? 1 : 0)
  }, 0)
  const next = old.findIndex((_, i) => i >= place && !finished[i])
  const kept = sameOrder(old.map((s) => (s.kind === 'review' ? undefined : at.get(pathStepKey(s)))))
  /** Where the steps before the learner's place are now, without those that moved themselves; the last one is where they are. */
  const passed = old.flatMap((s, i) => (i < place && kept[i] ? [at.get(pathStepKey(s))!] : []))
  const here = Math.max(-1, ...passed)

  // The reviews first: they have new numbers.
  const doneWas = { ...done }
  const skipped = { ...saved.skipped }
  const stepDays = saved.stepDays && { ...saved.stepDays }
  const reviewKey = (n: number) => skipKey(level, { kind: 'review', n })
  for (const map of [done, skipped, stepDays]) for (const k of Object.keys(map ?? {})) if (k.startsWith(`review:${level}:`) || k.startsWith(`${level}:review:`)) delete map![k]
  const oldCovers = [...covers(old)]
  for (const [n, asks] of covers(steps)) {
    const shared = ([, keys]: [number, string[]]) => keys.filter((k) => asks.includes(k)).length
    const [m] = oldCovers.reduce((a, b) => (shared(b) > shared(a) ? b : a), [0, []] as [number, string[]])
    const [from, to] = [doneKey.review(level, m), doneKey.review(level, n)]
    if (doneWas[from]) done[to] = doneWas[from]
    if (reviewKey(m) in saved.skipped) skipped[reviewKey(n)] = saved.skipped[reviewKey(m)]
    if (stepDays && saved.stepDays![reviewKey(m)] !== undefined) stepDays[reviewKey(n)] = saved.stepDays![reviewKey(m)]
    const left = oldAt.get(`review:${m}`)
    const open = left !== undefined && !finished[left] && left < place
    if (at.get(`review:${n}`)! < here && !open && !(to in done) && !(reviewKey(n) in skipped)) done[to] = { at: now }
  }

  const input = pathInput(data, { cards: saved.cards, done, passed: tested, skipped })
  const oldLesson = new Map(old.flatMap((s, i) => (s.kind === 'grammar' ? [[s.lesson, finished[i]] as const] : [])))
  /** A point the learner has finished with the lesson it was in. */
  const known = (g: { id: string }) => oldLesson.get(grammarWas.find((w) => w.id === g.id)?.lesson ?? 0) ?? false
  /** What the learner had left out before their place, and the step that was next, are still to do. */
  const behind = (i: number, i0: number | undefined) => {
    if (i0 === undefined) return true
    if (i0 < place || i0 === next) return false
    // Two neighbours changed places: what was to come soon still is, if only a step or two of it stand before it now.
    return i0 > place + SOON || passed.filter((p) => p > i).length > 2
  }
  steps.forEach((step, i) => {
    if (step.kind === 'review' || skipKeys(level, step).every((k) => k in skipped)) return
    const key = pathStepKey(step)
    const i0 = oldAt.get(key)
    const had = i0 !== undefined && finished[i0]
    const complete = stepState(step, input).complete
    const points = step.kind === 'grammar' && was.items ? data.grammar.filter((g) => g.lesson === step.lesson) : []
    const mark = (value: number) => skipKeys(level, step).forEach((k) => (skipped[k] = value))
    const added = points.some((g) => !known(g) && !isLearned(saved.cards[g.id]))
    const grown = was.grown?.[key]
    if (complete || had) {
      if (had && added) mark(NEW_BEHIND)
      else if (doneWas[stepDoneKey(step, level) ?? ''] && (grown === 'all' || grown === reader)) mark(NEW_PARTS)
      else if (!complete) mark(STILL_DONE)
    } else if (points.length && points.every(known)) mark(STILL_DONE)
    else if (i < here && behind(i, i0)) mark(NEW_BEHIND)
  })
  return { done, skipped, stepDays }
}
