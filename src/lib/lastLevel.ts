/**
 * The level studied last (`last` in the saved progress), which Home shows. Saves of version 5 and before do not have
 * it: it is worked out from them once.
 */
import { LEVELS, type Level } from '../data/schema.ts'
import { dayNumber, type Card } from './srs.ts'

const harder = (a: Level, b: Level) => LEVELS.indexOf(a) > LEVELS.indexOf(b)

/** A checkpoint or the placement test opened `opened`: the learner goes on there, unless they are further already. */
export function afterOpening(last: Level | undefined, opened: readonly Level[]): Level | undefined {
  // (Nothing studied yet: Home shows the highest open level by itself.)
  return last && opened.reduce((a, b) => (harder(b, a) ? b : a), last)
}

/** `n3-v-0826` → N3; also `topic:particles:N5`, `mock:N2`, `review:N4:3`, `conj:N5:te` and `kana`. */
function levelOfKey(key: string): Level | undefined {
  const level = (/^(n[1-5])-/.exec(key)?.[1] ?? /:(N[1-5])(?::|$)/.exec(key)?.[1])?.toUpperCase() as Level | undefined
  return level ?? (key === 'kana' ? 'N5' : undefined)
}

/**
 * The day an item was met, from its card: the day it was last right less the intervals before that (1 day, 6 days, and then
 * about half of the last one). It is not known of a card that was forgotten since.
 */
function metOn(c: Card): number {
  if (c.lapses > 0 || c.reps < 1) return 0
  return c.due - c.iv - (c.reps === 1 ? 0 : c.reps === 2 ? 1 : Math.round(c.iv / 2))
}

/** The parts of a save this needs; it may be of any age, or edited by hand. */
interface Saved {
  cards?: unknown
  done?: unknown
  unlocked?: unknown
}
const entries = (x: unknown): [string, Record<string, unknown>][] =>
  x && typeof x === 'object' ? Object.entries(x).filter((e): e is [string, Record<string, unknown>] => !!e[1] && typeof e[1] === 'object') : []

/**
 * The level with the newest items: a review of old words does not count, a new lesson does. Undefined when nothing was
 * studied, or when the learner has just arrived at a harder level that a test opened and has done nothing there yet.
 */
export function studiedLast({ cards, done, unlocked }: Saved): Level | undefined {
  // For each level its last day, and how much was new on it.
  const seen = new Map<Level, { day: number; n: number }>()
  const add = (key: string, day: number) => {
    const level = levelOfKey(key)
    if (!level || !Number.isFinite(day)) return
    const s = seen.get(level)
    if (!s || day > s.day) seen.set(level, { day, n: 1 })
    else if (day === s.day) s.n++
  }
  for (const [id, c] of entries(cards)) add(id, metOn(c as unknown as Card))
  // (Without a score: opened, or carried over by a conversion.)
  for (const [key, d] of entries(done)) if (typeof d.at === 'number' && typeof d.score === 'number') add(key, dayNumber(new Date(d.at)))
  const best = [...seen].sort(([a, x], [b, y]) => y.day - x.day || y.n - x.n || LEVELS.indexOf(b) - LEVELS.indexOf(a))[0]?.[0]
  const open = Array.isArray(unlocked) ? unlocked.filter((l): l is Level => (LEVELS as readonly unknown[]).includes(l)) : []
  return best && open.some((l) => harder(l, best) && !seen.has(l)) ? undefined : best
}
