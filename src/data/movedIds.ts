/**
 * Vocabulary ids that changed when an item moved to another level. The everyday greetings were filed as
 * N3/N2 words and now sit in N5 (M-101). Saved progress and imported backups may still hold the old ids.
 */
import { studiedLast } from '../lib/lastLevel.ts'
import type { Card } from '../lib/srs.ts'
import { KANJI_LESSON_MOVES, REVIEW_MOVES } from './kanjiLessonMoves.ts'
import { MOVED_QUIZ_IDS, TOPIC_SPLITS } from './topicSplits.ts'

export const MOVED_IDS: Readonly<Record<string, string>> = {
  'n2-v-0284': 'n5-v-0713', // おはよう
  'n3-v-0947': 'n5-v-0714', // こんにちは
  'n2-v-0629': 'n5-v-0715', // こんばんは
  'n2-v-0670': 'n5-v-0716', // さようなら
  'n3-v-0346': 'n5-v-0717', // ありがとう
  'n3-v-0246': 'n5-v-0718', // すみません
  'n3-v-0936': 'n5-v-0719', // ごめんなさい
  'n2-v-1302': 'n5-v-0720', // はじめまして
  'n3-v-1146': 'n5-v-0721', // よろしく
  'n3-v-1567': 'n5-v-0722', // どうぞよろしく
  'n3-v-0382': 'n5-v-0723', // いただきます
  'n2-v-0602': 'n5-v-0724', // ごちそうさま
  'n2-v-0180': 'n5-v-0725', // いってきます
  'n2-v-0179': 'n5-v-0726', // いってらっしゃい
  'n2-v-1017': 'n5-v-0727', // ただいま
  'n2-v-0254': 'n5-v-0728', // お帰り
  'n2-v-1168': 'n5-v-0729', // どういたしまして
}

export const movedId = (id: string): string => MOVED_IDS[id] ?? MOVED_QUIZ_IDS[id] ?? id

/** The more advanced of two records for the same item: more repetitions, then the later due date. */
function betterCard(a: Card, b: Card): Card {
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b
  return a.due >= b.due ? a : b
}

interface IdKeyed {
  cards?: Record<string, Card>
  mistakes?: Record<string, { n: number; at: number; t?: string }>
}

/**
 * Rename moved ids in cards and mistakes. Idempotent; when both the old and the new id exist the better
 * card is kept and the mistake counts are added up (the later time wins). Other fields pass through.
 */
export function migrateMovedIds<T extends IdKeyed>(state: T): T {
  const out: T = { ...state }
  if (state.cards) {
    const cards: Record<string, Card> = {}
    for (const [id, c] of Object.entries(state.cards)) {
      const to = movedId(id)
      const prev = cards[to]
      cards[to] = prev ? betterCard(prev, c) : c
    }
    out.cards = cards
  }
  if (state.mistakes) {
    const mistakes: Record<string, { n: number; at: number; t?: string }> = {}
    for (const [id, m] of Object.entries(state.mistakes)) {
      const to = movedId(id)
      const prev = mistakes[to]
      if (prev) {
        const t = prev.at >= m.at ? (prev.t ?? m.t) : (m.t ?? prev.t)
        mistakes[to] = { n: prev.n + m.n, at: Math.max(prev.at, m.at), ...(t && { t }) }
      } else {
        mistakes[to] = m
      }
    }
    out.mistakes = mistakes
  }
  return out
}

/**
 * Path steps that were split in two: a save or backup made before the split that finished (or skipped) the
 * first step also gets the new one, so a finished path stays finished. Sentence basics kept word order,
 * particles and the polite style; its plain-form part became "Polite and plain style" (M-120).
 */
export const SPLIT_STEPS: Readonly<Record<string, readonly string[]>> = {
  'topic:sentence-basics:N5': ['topic:polite-plain:N5'],
}
/** The same, for the keys of skipped steps (`N5:topic:…`). */
export const SPLIT_SKIPS: Readonly<Record<string, readonly string[]>> = {
  'N5:topic:sentence-basics': ['N5:topic:polite-plain'],
}

interface StepKeyed {
  done?: unknown
  skipped?: unknown
  speed?: unknown
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function copySplit(from: unknown, splits: Readonly<Record<string, readonly string[]>>): unknown {
  if (!isRecord(from)) return from
  const out = { ...from }
  for (const [old, added] of Object.entries(splits)) if (old in from) for (const k of added) if (!(k in out)) out[k] = from[old]
  return out
}

/** Run once on saves and backups made before the split (store version 1, export version 1). */
export function migrateSplitSteps<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  return { ...state, done: copySplit(state.done, SPLIT_STEPS), skipped: copySplit(state.skipped, SPLIT_SKIPS) } as T
}

/**
 * Version 3: the one conjugation step of N5 and of N4 became seven lessons each, and every path got review
 * steps. A drill that finished (or skipped) the old step finishes (or skips) each lesson that replaced it.
 */
const LESSONS_V3: Readonly<Record<'N5' | 'N4', readonly string[]>> = {
  N5: ['groups', 'masu', 'adj', 'te', 'nai', 'dict', 'ta'],
  N4: ['potential', 'volitional', 'ba', 'imperative', 'passive', 'causative', 'causativePassive'],
}
export const SPLIT_STEPS_V3: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(LESSONS_V3).map(([level, ids]) => [`conj:${level}`, ids.map((id) => `conj:${level}:${id}`)]),
)
export const SPLIT_SKIPS_V3: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(LESSONS_V3).map(([level, ids]) => [`${level}:conjugation`, ids.map((id) => `${level}:conjugation:${id}`)]),
)
/** Levels whose reviews are carried over (lib/path.ts reviewsToCarry) the next time their path is opened. */
export const CARRY_REVIEWS_KEY = (level: string) => `carry-reviews:${level}`
const LEVEL_IDS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const

/**
 * Markers for the levels whose reviews before the learner's furthest step are still to be carried over
 * (lib/movedPath.ts); a save with nothing done or skipped has nothing to carry.
 */
function pendingReviews(state: StepKeyed): Record<string, { at: number }> {
  const active = [state.done, state.skipped].some((m) => isRecord(m) && Object.keys(m).length > 0)
  return active ? Object.fromEntries(LEVEL_IDS.map((l) => [CARRY_REVIEWS_KEY(l), { at: 0 }])) : {}
}

/** Run once on saves and backups made before version 3. */
export function migrateConjLessons<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const done = copySplit(state.done, SPLIT_STEPS_V3)
  const pending = pendingReviews(state)
  return { ...state, done: isRecord(done) ? { ...done, ...pending } : pending, skipped: copySplit(state.skipped, SPLIT_SKIPS_V3) } as T
}

/**
 * Version 4: the long topic pages were split in two or three (topicSplits.ts). Who finished or skipped the old
 * page has finished or skipped every part. The reviews moved along, so they are carried over again.
 */
const groupSplits = (key: (topic: string, level: string) => string): Record<string, string[]> => {
  const out: Record<string, string[]> = {}
  for (const [level, from, to] of TOPIC_SPLITS) (out[key(from, level)] ??= []).push(key(to, level))
  return out
}
export const SPLIT_STEPS_V4: Readonly<Record<string, readonly string[]>> = groupSplits((t, l) => `topic:${t}:${l}`)
export const SPLIT_SKIPS_V4: Readonly<Record<string, readonly string[]>> = groupSplits((t, l) => `${l}:topic:${t}`)

/** Run once on saves and backups made before version 4. */
export function migrateTopicSplits<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const done = copySplit(state.done, SPLIT_STEPS_V4)
  return { ...state, done: isRecord(done) ? { ...done, ...pendingReviews(state) } : pendingReviews(state), skipped: copySplit(state.skipped, SPLIT_SKIPS_V4) } as T
}

/**
 * Version 5: the kanji that no word uses left the numbered N2 and N1 kanji lessons, so the others moved up, and the
 * reviews of the shorter N1 path were placed again (kanjiLessonMoves.ts). A new lesson or review is skipped, done or
 * keeps its speed-round best (the lowest of them) when every old one it was made from was. Learned kanji are saved by
 * kanji and need nothing.
 */
function moveNumbers<V>(from: unknown, prefix: (level: string) => string, moves: Readonly<Record<string, readonly (readonly number[])[]>>, pick: (values: V[]) => V): unknown {
  if (!isRecord(from)) return from
  const out = { ...from }
  for (const [level, now] of Object.entries(moves)) {
    const p = prefix(level)
    for (const k of Object.keys(from)) if (k.startsWith(p)) delete out[k]
    now.forEach((old, i) => {
      const keys = old.map((n) => p + n)
      if (keys.every((k) => k in from)) out[p + (i + 1)] = pick(keys.map((k) => from[k] as V))
    })
  }
  return out
}

/** Run once on saves and backups made before version 5. */
export function migrateKanjiLessons<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const out: StepKeyed = { ...state }
  const latest = (v: number[]) => Math.max(...v)
  const kanji = (l: string) => `${l}:kanji:`
  if ('skipped' in state) out.skipped = moveNumbers(moveNumbers(state.skipped, kanji, KANJI_LESSON_MOVES, latest), (l) => `${l}:review:`, REVIEW_MOVES, latest)
  if ('speed' in state) out.speed = moveNumbers<number>(state.speed, kanji, KANJI_LESSON_MOVES, (v) => Math.min(...v))
  if ('done' in state) out.done = moveNumbers<{ score?: number }>(state.done, (l) => `review:${l}:`, REVIEW_MOVES, (v) => v.reduce((a, b) => ((b.score ?? 0) < (a.score ?? 0) ? b : a)))
  return out as T
}

/** The new lessons with the kanji of an old one (a saved quiz on it). */
export const newKanjiLessons = (level: string, old: number): number[] =>
  KANJI_LESSON_MOVES[level]?.flatMap((from, i) => (from.includes(old) ? [i + 1] : [])) ?? [old]

/** Version 6: the level studied last, which Home shows, is saved; before, Home showed the hardest open level. */
function withLastLevel<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const last = studiedLast(state)
  return last ? { ...state, last } : state
}

/**
 * Version 7: topic pages, lessons and reviews changed their places on every level's path. The learner's place at a level is
 * carried over when the level is looked at next (lib/movedPath.ts); until then this marker says which path they were on.
 */
export const MOVED_PATH_KEY = (version: number, level: string) => `moved-path:${version}:${level}`

/** The marker of a level that is still to be carried over. */
export function movedMarker(done: Readonly<Record<string, unknown>>, level: string): { key: string; version: number } | undefined {
  const key = Object.keys(done).find((k) => k.startsWith('moved-path:') && k.endsWith(`:${level}`))
  return key ? { key, version: Number(key.split(':')[1]) } : undefined
}

/** Marks every level with something studied, unless it still waits to be carried over from an older path. */
function markMovedPath(state: Record<string, unknown>, done: Record<string, unknown>, version: number): Record<string, { at: number }> {
  const keys = [state.cards, done, state.skipped, state.checkpoints].flatMap((m) => (isRecord(m) ? Object.keys(m) : []))
  const studied = (l: string) => keys.some((k) => k === l || k.startsWith(`${l.toLowerCase()}-`) || k.startsWith(`${l}:`) || k.includes(`:${l}`) || (l === 'N5' && k === 'kana'))
  return Object.fromEntries(LEVEL_IDS.filter((l) => studied(l) && !movedMarker(done, l)).map((l) => [MOVED_PATH_KEY(version, l), { at: 0 }]))
}

/**
 * Grammar lesson 8 of N4 (passive, causative and more) was divided: it is the passive, the new lesson 9 is the causative,
 * and the lessons after it moved up by one (〜がる and 〜やすい went to the last one).
 */
export const newGrammarLessons = (level: string, old: number): number[] => (level !== 'N4' || old < 8 ? [old] : old === 8 ? [8, 9] : [old + 1])

/** Run once on saves and backups made before version 7. */
export function migrateMovedPath<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const renumber = (from: unknown, all: boolean): unknown =>
    !isRecord(from)
      ? from
      : Object.fromEntries(
          Object.entries(from).flatMap(([k, v]) => {
            const m = /^(N4):grammar:(\d+)$/.exec(k)
            return m ? newGrammarLessons(m[1], Number(m[2])).slice(0, all ? undefined : 1).map((n) => [`N4:grammar:${n}`, v]) : [[k, v]]
          }),
        )
  const out: Record<string, unknown> = { ...state }
  // Who skipped lesson 8 skipped both; the day it was finished stays with its first half (the other's is found by its cards).
  if ('skipped' in state) out.skipped = renumber(state.skipped, true)
  if ('stepDays' in state) out.stepDays = renumber(state.stepDays, false)
  const done = isRecord(state.done) ? state.done : {}
  const marks = markMovedPath(state, done, 6)
  if (Object.keys(marks).length) out.done = { ...done, ...marks }
  return out as T
}

/**
 * Version 8: new chapters joined the paths of N5 and N4 (a verb or sentence before a noun, 了, 如果 …). Whoever is past
 * their place goes on where they are (lib/movedPath.ts); a level that still waits from an older path keeps that marker.
 */
export function migrateNewChapters<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const done = isRecord(state.done) ? state.done : {}
  const marks = Object.fromEntries(Object.entries(markMovedPath(state, done, 7)).filter(([k]) => k.endsWith(':N5') || k.endsWith(':N4')))
  return Object.keys(marks).length ? ({ ...state, done: { ...done, ...marks } } as T) : state
}

/**
 * Version 9: grammar lessons of N5, N3 and N2 got new points, and the chapter 「どう、どうして」 of N5 got どうやって. A finished
 * lesson stays finished (lib/movedPath.ts) and shows 「新」.
 */
export function migrateNewPoints<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const done = isRecord(state.done) ? state.done : {}
  const marks = Object.fromEntries(Object.entries(markMovedPath(state, done, 8)).filter(([k]) => /:N[532]$/.test(k)))
  return Object.keys(marks).length ? ({ ...state, done: { ...done, ...marks } } as T) : state
}

/** Version 10: the same once more, in lessons of N3, N2 and N1. */
export function migrateMorePoints<T extends StepKeyed>(state: T): T {
  if (!isRecord(state)) return state
  const done = isRecord(state.done) ? state.done : {}
  const marks = Object.fromEntries(Object.entries(markMovedPath(state, done, 9)).filter(([k]) => /:N[321]$/.test(k)))
  return Object.keys(marks).length ? ({ ...state, done: { ...done, ...marks } } as T) : state
}

/** Every migration a save or backup of `version` still needs, in order. */
export function migrateProgress<T extends StepKeyed>(state: T, version: number): T {
  let out = state
  if (version < 2) out = migrateSplitSteps(out)
  if (version < 3) out = migrateConjLessons(out)
  if (version < 4) out = migrateTopicSplits(out)
  if (version < 5) out = migrateKanjiLessons(out)
  if (version < 6) out = withLastLevel(out)
  if (version < 7) out = migrateMovedPath(out)
  if (version < 8) out = migrateNewChapters(out)
  if (version < 9) out = migrateNewPoints(out)
  if (version < 10) out = migrateMorePoints(out)
  return out
}
