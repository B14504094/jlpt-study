/**
 * What a level's study path must contain, and what it is missing: every lesson, topic, reading and
 * listening set, the conjugation lessons (or drill), the guide, the review steps, the checkpoint and the
 * mock exam. Used by `npm run validate` (which fails on any problem) and `npm run coverage:path`.
 */
import { CONJ_LESSONS, type ConjLessonId, type Level, type PathFile, type PathStep } from '../../src/data/schema.ts'
import { lessonsAt } from '../../src/lib/conjLessons.ts'
import { pathStepKey } from '../../src/lib/path.ts'

export interface PathNeeds {
  vocabLessons: number
  grammarLessons: number
  kanjiLessons: number
  topics: readonly string[]
  reading: readonly string[]
  listening: readonly string[]
  kana: boolean
  /** Vocabulary lessons shown by name (content/vocab/pinned.json): studied first, numbered last. */
  namedVocab?: readonly number[]
}

/** Levels whose path has the conjugation lessons, the review steps and the mock exam as the last step. */
export const PATH_V2: ReadonlySet<Level> = new Set<Level>(['N5', 'N4', 'N3', 'N2'])

/** Most steps in a row without a review (the path asks for one every 8–10 steps), and the fewest a review covers. */
export const REVIEW_GAP = { max: 10, min: 3 }

/**
 * The grammar lesson each conjugation lesson must come before: the first one that uses its forms
 * (ます / ません at N5 grammar 3, adjective + です at 5, 〜てください at 7, 〜ないでください at 8, plain forms at 9;
 * at N4 potential at 1, volitional at 2, 〜ば at 3, commands at 4, passive and causative at 8).
 */
export const LESSON_BEFORE_GRAMMAR: Partial<Record<ConjLessonId, number>> = {
  groups: 3,
  masu: 3,
  adj: 5,
  te: 7,
  nai: 8,
  dict: 9,
  ta: 9,
  potential: 1,
  volitional: 2,
  ba: 3,
  imperative: 4,
  passive: 8,
  causative: 8,
  causativePassive: 8,
}

const range = (n: number, kind: string) => Array.from({ length: n }, (_, i) => `${kind}:${i + 1}`)

/** Every step key the level's content asks for, except the reviews. */
export function requiredSteps(level: Level, needs: PathNeeds): string[] {
  const lessons = PATH_V2.has(level) ? lessonsAt(level) : []
  return [
    ...(needs.kana ? ['kana'] : []),
    'guide',
    ...range(needs.vocabLessons, 'vocab'),
    ...range(needs.grammarLessons, 'grammar'),
    ...range(needs.kanjiLessons, 'kanji'),
    ...needs.topics.map((t) => `topic:${t}`),
    ...(lessons.length ? lessons.map((l) => `conjugation:${l}`) : ['conjugation']),
    ...needs.reading.map((f) => `reading:${f}`),
    ...needs.listening.map((f) => `listening:${f}`),
    'checkpoint',
    'mock',
  ]
}

/** Steps a review can quiz on (the custom quiz has sources for them). */
export const quizzable = (s: PathStep) => !['kana', 'guide', 'mock', 'checkpoint', 'review'].includes(s.kind)

export interface PathCoverage {
  steps: number
  reviews: number
  /** Content of the level that no step reaches. */
  missing: string[]
  /** Steps that appear more than once. */
  duplicate: string[]
  /** Steps for content the level does not have. */
  unknown: string[]
  /** Order and spacing: conjugation lessons, reviews, the last steps. */
  order: string[]
}

export function pathCoverage(path: PathFile, needs: PathNeeds): PathCoverage {
  const level = path.level
  const v2 = PATH_V2.has(level)
  const steps = path.stages.flatMap((s) => s.steps)
  const keys = steps.map(pathStepKey)
  const counts = new Map<string, number>()
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
  const required = requiredSteps(level, needs)
  const known = new Set(required)
  const reviews = steps.filter((s): s is Extract<PathStep, { kind: 'review' }> => s.kind === 'review')
  const order: string[] = []

  // Conjugation lessons in teaching order.
  const lessons = steps.flatMap((s) => (s.kind === 'conjugation' && s.lesson ? [s.lesson] : []))
  for (let i = 1; i < lessons.length; i++) {
    if (CONJ_LESSONS.indexOf(lessons[i]) < CONJ_LESSONS.indexOf(lessons[i - 1])) order.push(`step conjugation:${lessons[i]} comes after conjugation:${lessons[i - 1]}; keep the conjugation lessons in teaching order`)
  }

  if (v2) {
    // Each conjugation lesson comes before the grammar that first uses its forms.
    steps.forEach((s, i) => {
      if (s.kind !== 'conjugation' || !s.lesson) return
      const g = LESSON_BEFORE_GRAMMAR[s.lesson]
      const at = keys.indexOf(`grammar:${g}`)
      if (g && at >= 0 && at < i) order.push(`step conjugation:${s.lesson} comes after grammar:${g}, which uses its forms; move it before`)
    })
    // Reviews: numbered 1, 2, 3 … in path order, one every 8–10 steps, each on something it can quiz.
    reviews.forEach((r, i) => {
      if (r.n !== i + 1) order.push(`review:${r.n} is review number ${i + 1} on the path; number the reviews 1, 2, 3 … in order`)
    })
    let run: PathStep[] = []
    const end = steps.findIndex((s) => s.kind === 'checkpoint')
    steps.slice(0, end < 0 ? steps.length : end).forEach((s) => {
      if (s.kind !== 'review') {
        run.push(s)
        if (run.length === REVIEW_GAP.max + 1) order.push(`${run.length} steps in a row up to ${pathStepKey(s)} without a review (at most ${REVIEW_GAP.max})`)
        return
      }
      if (run.length < REVIEW_GAP.min) order.push(`review:${s.n} covers ${run.length} steps (at least ${REVIEW_GAP.min})`)
      if (!run.some(quizzable)) order.push(`review:${s.n} covers no step it can quiz on`)
      run = []
    })
    if (run.length > REVIEW_GAP.max) order.push(`the last ${run.length} steps before the checkpoint have no review`)
    if (keys[keys.length - 1] !== 'mock' || keys[keys.length - 2] !== 'checkpoint') order.push('the checkpoint and then the mock exam must be the last two steps')
  } else if (keys[keys.length - 1] !== 'checkpoint') {
    order.push('the checkpoint must be the last step')
  }

  return {
    steps: steps.length,
    reviews: reviews.length,
    missing: required.filter((k) => !counts.has(k)),
    duplicate: [...counts].filter(([, n]) => n > 1).map(([k]) => k),
    unknown: [...counts.keys()].filter((k) => !known.has(k) && !(v2 && k.startsWith('review:'))),
    order,
  }
}

/** Every coverage problem as a message. */
export function coverageProblems(c: PathCoverage, level: Level): string[] {
  return [
    ...c.missing.map((k) => `step ${k}: not on the path (every lesson, topic, set and test of the level must be)`),
    ...c.duplicate.map((k) => `step ${k}: appears more than once`),
    ...c.unknown.map((k) => `step ${k}: nothing like that exists at ${level}`),
    ...c.order,
  ]
}
