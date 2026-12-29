/** The study path: one ordered list of steps per level that mixes every module. */
import type {
  ConjLessonId,
  GrammarPoint,
  Kanji,
  Level,
  ListeningItem,
  PathFile,
  PathStep,
  ReadingFile,
  VocabItem,
} from '../data/schema.ts'
import { isSplitPart } from '../data/topicSplits.ts'
import { kanjiLessons, stepKanji, type KanjiTag } from './readerPath.ts'
import { isLearned, type Card } from './srs.ts'

/**
 * Stable key of a step, unique within a level (`vocab:3`, `topic:particles`, `reading:short`, `conjugation:te`,
 * `review:2`, `mock`). Saved progress is kept by these keys, so a step can move without losing it.
 */
export function pathStepKey(step: PathStep): string {
  switch (step.kind) {
    case 'topic':
      return `topic:${step.topic}`
    case 'vocab':
    case 'grammar':
      return `${step.kind}:${step.lesson}`
    case 'kanji':
      // A step of several lessons for readers of Chinese (lib/readerPath.ts): `kanji:3-5`.
      return step.to && step.to !== step.lesson ? `kanji:${step.lesson}-${step.to}` : `kanji:${step.lesson}`
    case 'reading':
    case 'listening':
      return `${step.kind}:${step.format}`
    case 'conjugation':
      return step.lesson ? `conjugation:${step.lesson}` : 'conjugation'
    case 'review':
      return `review:${step.n}`
    default:
      return step.kind
  }
}

/** Share of a lesson's items that must be learned, or of a drill that must be right, to finish a step. */
export const PASS_SHARE = 0.8

/** How many of the answered questions were right. */
export interface Tally {
  correct: number
  total: number
}
/** A few answers say nothing in percent. */
export const MIN_ANSWERED = 5
export const percent = (t: Tally) => (t.total ? Math.round((t.correct / t.total) * 100) : 0)
/** A result as it is shown: 80%, or no percentage when too few were answered. */
export const shownPercent = (t: Tally): string | undefined => (t.total >= MIN_ANSWERED ? `${percent(t)}%` : undefined)
/** `total`: what was answered; what was skipped counts for nothing else. */
export interface Score extends Tally {
  skipped: number
}
/** A round of practice: only what was answered counts, and what was skipped (null) stands next to it. */
export function scoreOf(results: readonly (boolean | null)[]): Score {
  const skipped = results.filter((r) => r === null).length
  return { correct: results.filter((r) => r === true).length, total: results.length - skipped, skipped }
}

/** Keys of finished activities in the progress store (`done`). */
export const doneKey = {
  kana: () => 'kana',
  topic: (topic: string, level: Level) => `topic:${topic}:${level}`,
  /** The conjugation drill of a level (N3–N1's path step; N5 and N4 have lessons instead). */
  conj: (level: Level) => `conj:${level}`,
  conjLesson: (level: Level, lesson: ConjLessonId) => `conj:${level}:${lesson}`,
  review: (level: Level, n: number) => `review:${level}:${n}`,
  guide: (level: Level) => `guide:${level}`,
  mock: (level: Level) => `mock:${level}`,
}

export interface PathInput {
  level: Level
  // ids and lessons are enough (the level outline)
  vocab: readonly Pick<VocabItem, 'id' | 'lesson'>[]
  grammar: readonly Pick<GrammarPoint, 'id' | 'lesson'>[]
  kanji: readonly (Pick<Kanji, 'id' | 'lesson'> & { tags?: readonly KanjiTag[] })[]
  reading: { passages: readonly Pick<ReadingFile['passages'][number], 'id' | 'format'>[]; cloze: readonly Pick<ReadingFile['cloze'][number], 'id'>[] } | null
  listening: readonly Pick<ListeningItem, 'id' | 'format'>[]
  cards: Readonly<Record<string, Card>>
  done: Readonly<Record<string, unknown>>
  checkpointPassed: boolean
  /** Skipped steps (progress store `skipped`), keyed as in skipKey. */
  skipped?: Readonly<Record<string, unknown>>
  /** The days on which steps were finished (progress store `stepDays`), keyed as in skipKey: they stay finished. */
  stepDays?: Readonly<Record<string, string>>
}

/** The same from a level's outline and the saved progress. */
export const pathInput = (
  { level, vocab, grammar, kanji, reading, listening }: Omit<PathInput, 'cards' | 'done' | 'checkpointPassed' | 'skipped' | 'stepDays'>,
  { cards, done, passed, skipped, stepDays }: Pick<PathInput, 'cards' | 'done' | 'skipped' | 'stepDays'> & { passed: boolean },
): PathInput => ({ level, vocab, grammar, kanji, reading, listening, cards, done, checkpointPassed: passed, skipped, stepDays })

/** Key of a skipped step in the progress store: `N5:vocab:3`. */
export function skipKey(level: Level, step: PathStep): string {
  return `${level}:${pathStepKey(step)}`
}

/**
 * The skip entries a step sets: a kanji step of several lessons skips each lesson, so that both
 * profiles' paths (lib/readerPath.ts) see the same skips.
 */
export function skipKeys(level: Level, step: PathStep): string[] {
  return step.kind === 'kanji' ? kanjiLessons(step).map((lesson) => skipKey(level, { kind: 'kanji', lesson })) : [skipKey(level, step)]
}

export interface StepProgress {
  done: number
  total: number
  complete: boolean
}

function learned(ids: readonly string[], cards: PathInput['cards']): StepProgress {
  const done = ids.filter((id) => isLearned(cards[id])).length
  return { done, total: ids.length, complete: ids.length > 0 && done >= Math.ceil(ids.length * PASS_SHARE) }
}

/** What is left of a lesson: the items never learned (or forgotten again), and whether any of them was asked before. */
export function lessonLeft(ids: readonly string[], cards: PathInput['cards']): { left: number; missed: boolean } {
  const left = ids.filter((id) => !isLearned(cards[id]))
  return { left: left.length, missed: left.some((id) => cards[id]) }
}

/** A reading or listening item counts for the path once its best score reached the pass share (no score: finished). */
export function itemPassed(record: unknown): boolean {
  if (!record || typeof record !== 'object') return false
  const score = (record as { score?: unknown }).score
  return typeof score !== 'number' || score >= PASS_SHARE * 100
}

function finished(ids: readonly string[], doneMap: PathInput['done']): StepProgress {
  const done = ids.filter((id) => itemPassed(doneMap[id])).length
  return { done, total: ids.length, complete: ids.length > 0 && done === ids.length }
}

const flag = (on: boolean): StepProgress => ({ done: on ? 1 : 0, total: 1, complete: on })

/** The key in `done` that finishes a step, for the steps with one: a lesson is finished by its cards, a skill step by its items. */
export function stepDoneKey(step: PathStep, level: Level): string | undefined {
  switch (step.kind) {
    case 'kana':
      return doneKey.kana()
    case 'topic':
      return doneKey.topic(step.topic, level)
    case 'conjugation':
      return step.lesson ? doneKey.conjLesson(level, step.lesson) : doneKey.conj(level)
    case 'review':
      return doneKey.review(level, step.n)
    case 'guide':
    case 'mock':
      return doneKey[step.kind](level)
  }
}

/** Ids of the reading or listening items a step covers. */
export function stepItemIds(step: PathStep, input: Pick<PathInput, 'reading' | 'listening'>): string[] {
  if (step.kind === 'reading') {
    if (step.format === 'cloze') return input.reading?.cloze.map((c) => c.id) ?? []
    return input.reading?.passages.filter((p) => p.format === step.format).map((p) => p.id) ?? []
  }
  if (step.kind === 'listening') return input.listening.filter((i) => i.format === step.format).map((i) => i.id)
  return []
}

export function stepProgress(step: PathStep, input: PathInput): StepProgress {
  const { level, cards, done } = input
  switch (step.kind) {
    case 'vocab':
      return learned(input.vocab.filter((v) => v.lesson === step.lesson).map((v) => v.id), cards)
    case 'grammar':
      return learned(input.grammar.filter((g) => g.lesson === step.lesson).map((g) => g.id), cards)
    case 'kanji':
      return learned(stepKanji(step, input.kanji).map((k) => k.id), cards)
    case 'reading':
    case 'listening':
      return finished(stepItemIds(step, input), done)
    case 'checkpoint':
      return flag(input.checkpointPassed)
    default:
      return flag(stepDoneKey(step, level)! in done)
  }
}

/**
 * In `skipped`, instead of the time: the learner skipped nothing, but the path changed behind them (lib/movedPath.ts).
 * The step counts as done. `NEW_BEHIND`: it is new to them, and the path says so. `NEW_PARTS`: they have finished the topic
 * page, and it got new sections; until they do its practice again (store/progress.ts markDone).
 */
export const NEW_BEHIND = 0
export const STILL_DONE = -1
export const NEW_PARTS = -2
const MOVED: readonly unknown[] = [NEW_BEHIND, STILL_DONE, NEW_PARTS]

export interface StepState extends StepProgress {
  /** Skipped and not finished for real: it counts as complete but was not studied. */
  skipped: boolean
  /** It counts as complete, and it is (or has something) new that came after the learner had passed it. */
  fresh: boolean
}

/** A step's progress as the path counts it: a skipped step is complete, and one that was finished once stays so when some of it is forgotten. */
export function stepState(step: PathStep, input: PathInput): StepState {
  const p = stepProgress(step, input)
  const marks = skipKeys(input.level, step).map((k) => input.skipped?.[k])
  const counts = marks.every((m) => m !== undefined)
  const moved = counts && marks.every((m) => MOVED.includes(m))
  const complete = p.complete || input.stepDays?.[skipKey(input.level, step)] !== undefined
  return { ...p, complete: complete || counts, skipped: !complete && counts && !moved, fresh: moved && marks.some((m) => m !== STILL_DONE) }
}

/** Steps that are skipped and not yet finished for real, in path order. */
export function skippedSteps(path: PathFile, input: PathInput): PathStep[] {
  return path.stages.flatMap((s) => s.steps).filter((step) => stepState(step, input).skipped)
}

/**
 * Skip entries of steps the learner has since finished for real: they can be forgotten. A kanji lesson's only when
 * the whole lesson is learned: a step of readers of Chinese leaves out the kanji they know, and the lesson would be
 * unfinished again for them on the other path.
 */
export function finishedSkips(path: PathFile, input: PathInput): string[] {
  if (!input.skipped) return []
  return path.stages
    .flatMap((s) => s.steps)
    .flatMap((step): PathStep[] => (step.kind === 'kanji' ? kanjiLessons(step).map((lesson) => ({ kind: 'kanji', lesson })) : [step]))
    .filter((step) => {
      const p = stepProgress(step, input)
      // (New points in a lesson behind the learner: until all of it is learned.)
      if (input.skipped![skipKey(input.level, step)] === NEW_PARTS) return false
      return p.complete && (p.done === p.total || !stepState(step, input).fresh)
    })
    .flatMap((step) => skipKeys(input.level, step).filter((k) => k in input.skipped!))
}

/** Where a step is studied. */
export function stepLink(step: PathStep, level: Level): string {
  switch (step.kind) {
    case 'kana':
      return '/kana'
    case 'topic':
      return `/topic/${step.topic}?level=${level}`
    case 'vocab':
    case 'grammar':
      return `/level/${level}/${step.kind}/${step.lesson}`
    case 'kanji':
      return `/level/${level}/kanji/${step.lesson}${step.to ? `?to=${step.to}` : ''}`
    case 'conjugation':
      // A lesson; or the drill with this level ticked, so that passing it finishes this step (not N5's).
      return step.lesson ? `/level/${level}/conjugation/${step.lesson}` : `/conjugation/drill?level=${level}`
    case 'review':
      return `/level/${level}/review/${step.n}`
    case 'reading':
      return `/level/${level}/reading/${step.format}`
    case 'listening':
      return `/level/${level}/listening/${step.format}`
    case 'guide':
      return `/guide/${level}`
    case 'mock':
      return `/mock/${level}`
    case 'checkpoint':
      return `/checkpoint/${level}`
  }
}

/** The steps before and after the one with this key, across the stages; undefined when it is not on the path. */
export function besideStep(path: PathFile, key: string): { prev?: PathStep; next?: PathStep } | undefined {
  const steps = path.stages.flatMap((s) => s.steps)
  const at = steps.findIndex((s) => pathStepKey(s) === key)
  return at < 0 ? undefined : { prev: steps[at - 1], next: steps[at + 1] }
}

export interface PathPosition {
  stage: number
  step: number
  /** Position in the whole path (0-based). */
  index: number
}

/** The first step (after `after`) that is not complete (a skipped step is), or undefined when there is none. */
export function nextStep(path: PathFile, input: PathInput, after?: PathPosition): PathPosition | undefined {
  let index = 0
  for (const [si, stage] of path.stages.entries()) {
    for (const [ti, step] of stage.steps.entries()) {
      if (index > (after?.index ?? -1) && !stepState(step, input).complete) return { stage: si, step: ti, index }
      index++
    }
  }
  return undefined
}

/** Completed steps (skipped ones included) / all steps. */
export function pathTotals(path: PathFile, input: PathInput): { done: number; total: number } {
  const steps = path.stages.flatMap((s) => s.steps)
  return { done: steps.filter((s) => stepState(s, input).complete).length, total: steps.length }
}

/** The steps a review covers: those since the previous review (or the start of the path). */
export function reviewCovers(path: PathFile, n: number): PathStep[] {
  const steps = path.stages.flatMap((s) => s.steps)
  const at = steps.findIndex((s) => s.kind === 'review' && s.n === n)
  if (at < 0) return []
  let from = at - 1
  while (from >= 0 && steps[from].kind !== 'review') from--
  return steps.slice(from + 1, at)
}

/**
 * Reviews were added to paths that learners had already started. A review that comes before the last step
 * the learner has finished (or skipped) counts as done the first time the path is opened after the update:
 * they had moved past it before it existed. Returns the reviews to mark done.
 */
export function reviewsToCarry(path: PathFile, input: PathInput): number[] {
  const steps = path.stages.flatMap((s) => s.steps)
  let frontier = -1
  steps.forEach((step, i) => {
    // The conjugation lessons are new too (a finished drill finishes all seven, wherever they are).
    // A part split off a topic page is finished wherever it stands, however far the learner has come.
    const isNew = step.kind === 'review' || (step.kind === 'conjugation' && step.lesson) || (step.kind === 'topic' && isSplitPart(step.topic, path.level))
    if (!isNew && stepState(step, input).complete) frontier = i
  })
  return steps.flatMap((step, i) => (step.kind === 'review' && i < frontier && !stepState(step, input).complete ? [step.n] : []))
}

