/** The study path: one ordered list of steps per level that mixes every module. */
import type {
  GrammarPoint,
  Kanji,
  Level,
  ListeningItem,
  PathFile,
  PathStep,
  ReadingFile,
  VocabItem,
} from '../data/schema.ts'
import { isLearned, type Card } from './srs.ts'

/** Stable key of a step, unique within a level (`vocab:3`, `topic:particles`, `reading:short`, `mock`). */
export function pathStepKey(step: PathStep): string {
  switch (step.kind) {
    case 'topic':
      return `topic:${step.topic}`
    case 'vocab':
    case 'grammar':
    case 'kanji':
      return `${step.kind}:${step.lesson}`
    case 'reading':
    case 'listening':
      return `${step.kind}:${step.format}`
    default:
      return step.kind
  }
}

/** Share of a lesson's items that must be learned, or of a drill that must be right, to finish a step. */
export const PASS_SHARE = 0.8

/** Keys of finished activities in the progress store (`done`). */
export const doneKey = {
  kana: () => 'kana',
  topic: (topic: string, level: Level) => `topic:${topic}:${level}`,
  conj: (level: Level) => `conj:${level}`,
  guide: (level: Level) => `guide:${level}`,
  mock: (level: Level) => `mock:${level}`,
}

export interface PathInput {
  level: Level
  // ids and lessons are enough (the level outline)
  vocab: readonly Pick<VocabItem, 'id' | 'lesson'>[]
  grammar: readonly Pick<GrammarPoint, 'id' | 'lesson'>[]
  kanji: readonly Pick<Kanji, 'id' | 'lesson'>[]
  reading: { passages: readonly Pick<ReadingFile['passages'][number], 'id' | 'format'>[]; cloze: readonly Pick<ReadingFile['cloze'][number], 'id'>[] } | null
  listening: readonly Pick<ListeningItem, 'id' | 'format'>[]
  cards: Readonly<Record<string, Card>>
  done: Readonly<Record<string, unknown>>
  checkpointPassed: boolean
  /** Skipped steps (progress store `skipped`), keyed as in skipKey. */
  skipped?: Readonly<Record<string, unknown>>
}

/** Key of a skipped step in the progress store: `N5:vocab:3`. */
export function skipKey(level: Level, step: PathStep): string {
  return `${level}:${pathStepKey(step)}`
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
      return learned(input.kanji.filter((k) => k.lesson === step.lesson).map((k) => k.id), cards)
    case 'kana':
      return flag(doneKey.kana() in done)
    case 'topic':
      return flag(doneKey.topic(step.topic, level) in done)
    case 'conjugation':
      return flag(doneKey.conj(level) in done)
    case 'reading':
    case 'listening':
      return finished(stepItemIds(step, input), done)
    case 'guide':
      return flag(doneKey.guide(level) in done)
    case 'mock':
      return flag(doneKey.mock(level) in done)
    case 'checkpoint':
      return flag(input.checkpointPassed)
  }
}

export interface StepState extends StepProgress {
  /** Skipped and not finished for real: it counts as complete but was not studied. */
  skipped: boolean
}

/** A step's progress as the path counts it: a skipped step is complete. */
export function stepState(step: PathStep, input: PathInput): StepState {
  const p = stepProgress(step, input)
  const skipped = !p.complete && !!input.skipped && skipKey(input.level, step) in input.skipped
  return { ...p, complete: p.complete || skipped, skipped }
}

/** Steps that are skipped and not yet finished for real, in path order. */
export function skippedSteps(path: PathFile, input: PathInput): PathStep[] {
  return path.stages.flatMap((s) => s.steps).filter((step) => stepState(step, input).skipped)
}

/** Skip entries of steps the learner has since finished for real: they can be forgotten. */
export function finishedSkips(path: PathFile, input: PathInput): string[] {
  if (!input.skipped) return []
  return path.stages
    .flatMap((s) => s.steps)
    .filter((step) => skipKey(input.level, step) in input.skipped! && stepProgress(step, input).complete)
    .map((step) => skipKey(input.level, step))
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
    case 'kanji':
      return `/level/${level}/${step.kind}/${step.lesson}`
    case 'conjugation':
      // The drill with this level ticked, so that passing it finishes this step (not N5's).
      return `/conjugation/drill?level=${level}`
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

export interface PathPosition {
  stage: number
  step: number
  /** Position in the whole path (0-based). */
  index: number
}

/** The first step that is not complete (a skipped step is), or undefined when the whole path is done. */
export function nextStep(path: PathFile, input: PathInput): PathPosition | undefined {
  let index = 0
  for (const [si, stage] of path.stages.entries()) {
    for (const [ti, step] of stage.steps.entries()) {
      if (!stepState(step, input).complete) return { stage: si, step: ti, index }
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
