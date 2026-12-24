/**
 * Which questions the learner has been asked, when, and how it went (store/asked.ts keeps it): practice asks new ones
 * first, then those asked longest ago (lib/freshPick.ts).
 *
 * It is small: a question is a short hash of its signature (lib/practiceMix.ts: the item, the kind and the sentence;
 * other wrong options do not make a new question), and one number has the rest. Only the newest `MAX_ASKED` are kept: a
 * question that fell out was asked so long ago that it is as good as new.
 */
import { fnv } from './fnv.ts'
import { signature } from './practiceMix.ts'
import type { Question } from './types.ts'

export type AskedResult = 'wrong' | 'right' | 'skipped'
const RESULTS: readonly AskedResult[] = ['wrong', 'right', 'skipped']

/** Question → 4 × the minute its round began + how it went. */
export type AskedMap = Readonly<Record<string, number>>

export const MAX_ASKED = 8000

export interface Asked {
  /** The minute the round began: the same for every question of a round, and later for a later round. */
  round: number
  result: AskedResult
}

export const askedKey = (sig: string): string => fnv(sig).toString(36)

export const packAsked = ({ round, result }: Asked): number => round * 4 + RESULTS.indexOf(result)
export const unpackAsked = (n: number): Asked => ({ round: Math.floor(n / 4), result: RESULTS[n % 4] ?? 'skipped' })

/** What a session builder asks about the past. */
export interface Memory {
  of: (sig: string) => Asked | undefined
}
export const NO_MEMORY: Memory = { of: () => undefined }

export const memoryOf = (map: AskedMap): Memory => ({
  of: (sig) => {
    const n = map[askedKey(sig)]
    return n === undefined ? undefined : unpackAsked(n)
  },
})

/** The time of a new round: now, but never that of an earlier one. */
export function newRound(map: AskedMap, now = Date.now()): number {
  let last = 0
  for (const k in map) if (map[k] > last) last = map[k]
  return Math.max(Math.floor(now / 60_000), Math.floor(last / 4) + 1)
}

/** What a question leaves behind: itself, and for a game each of its pairs (`pairKey`), so that the next one has other words. */
export const pairKey = (itemId: string) => `pair|${itemId}`
export function askedSigs(q: Question): string[] {
  return q.kind === 'match' || q.kind === 'memory' ? [signature(q), ...q.itemIds.map(pairKey)] : [signature(q)]
}

/** The map with a question added; the oldest go when there are too many. */
export function withAsked(map: AskedMap, sigs: readonly string[], asked: Asked, max = MAX_ASKED): AskedMap {
  const out: Record<string, number> = { ...map }
  for (const s of sigs) out[askedKey(s)] = packAsked(asked)
  const n = Object.keys(out).length
  if (n <= max) return out
  // A tenth at a time: sorting them for every answer would be a waste.
  const kept = Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, Math.floor(max * 0.9))
  return Object.fromEntries(kept)
}

/** A saved map, without what is not one (an old or hand-edited save must not break practice). */
export function cleanAsked(x: unknown): AskedMap {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {}
  return Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => /^[0-9a-z]{1,7}$/.test(e[0]) && Number.isSafeInteger(e[1]) && (e[1] as number) >= 0).slice(0, MAX_ASKED))
}

// ---------- the last rounds of a lesson ----------

/** So many of a lesson's questions at a time are a round of it (a review asks one or two). */
const ROUND_MIN = 5

/** Since when a sentence counts as just used: the start of the second to last round among these questions. */
export function recentSince(sigs: Iterable<string>, memory: Memory): number {
  const n = new Map<number, number>()
  for (const s of new Set(sigs)) {
    const a = memory.of(s)
    if (a) n.set(a.round, (n.get(a.round) ?? 0) + 1)
  }
  const rounds = [...n].filter(([, k]) => k >= ROUND_MIN).map(([r]) => r).sort((a, b) => b - a)
  return rounds[1] ?? 0
}

// ---------- drills and quizzes that are drawn at random ----------

/** How well a question is remembered: 0 never asked (or missed), then the later the more. */
export const freshness = (sig: string, memory: Memory): number => {
  const a = memory.of(sig)
  return !a ? 0 : a.result === 'right' ? a.round : 1
}

/**
 * A drawn session with fewer questions the learner knows: each that was asked before gives way to one of the same shape
 * from another draw, if that was never asked or longer ago. `clash`: two questions that may not be in one session.
 */
export function freshen<Q extends Question>(draw: () => Q[], memory: Memory, shape: (q: Q) => string, clash: (a: Q, b: Q) => boolean, draws = 8): Q[] {
  const out = draw()
  const rank = (q: Q) => freshness(signature(q), memory)
  if (out.every((q) => rank(q) === 0)) return out
  const spare: Q[] = []
  const seen = new Set(out.map(signature))
  for (let i = 0; i < draws; i++)
    for (const q of draw()) {
      const s = signature(q)
      if (!seen.has(s)) spare.push(q)
      seen.add(s)
    }
  // The one asked last goes first.
  for (const i of out.map((_, k) => k).sort((a, b) => rank(out[b]) - rank(out[a]))) {
    const mine = rank(out[i])
    if (mine === 0) break
    let best = -1
    spare.forEach((q, k) => {
      if (rank(q) < (best < 0 ? mine : rank(spare[best])) && shape(q) === shape(out[i]) && out.every((x, j) => j === i || !clash(x, q))) best = k
    })
    if (best >= 0) [out[i]] = spare.splice(best, 1, out[i])
  }
  return out
}

/** The same questions, the ones to ask first at the front: never asked or missed, then those asked longest ago. */
export const oldestFirst = <Q extends Question>(qs: readonly Q[], memory: Memory): Q[] =>
  qs.map((q) => [q, freshness(signature(q), memory)] as const).sort((a, b) => a[1] - b[1]).map(([q]) => q)

/** Of several whole draws, the one with the fewest questions asked before (and those asked longest ago). */
export function freshestOf<T>(draw: (i: number) => T, questions: (x: T) => readonly Question[], memory: Memory, draws = 16): T {
  let best = draw(0)
  const cost = (x: T) => questions(x).reduce((n, q) => n + (freshness(signature(q), memory) ? 1 : 0), 0)
  let least = cost(best)
  for (let i = 1; i < draws && least > 0; i++) {
    const x = draw(i)
    const c = cost(x)
    if (c < least) [best, least] = [x, c]
  }
  return best
}
