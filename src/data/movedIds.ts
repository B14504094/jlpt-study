/**
 * Vocabulary ids that changed when an item moved to another level. The everyday greetings were filed as
 * N3/N2 words and now sit in N5 (M-101). Saved progress and imported backups may still hold the old ids.
 */
import type { Card } from '../lib/srs.ts'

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

export const movedId = (id: string): string => MOVED_IDS[id] ?? id

/** The more advanced of two records for the same item: more repetitions, then the later due date. */
function betterCard(a: Card, b: Card): Card {
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b
  return a.due >= b.due ? a : b
}

interface IdKeyed {
  cards?: Record<string, Card>
  mistakes?: Record<string, { n: number; at: number }>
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
    const mistakes: Record<string, { n: number; at: number }> = {}
    for (const [id, m] of Object.entries(state.mistakes)) {
      const to = movedId(id)
      const prev = mistakes[to]
      mistakes[to] = prev ? { n: prev.n + m.n, at: Math.max(prev.at, m.at) } : m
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
