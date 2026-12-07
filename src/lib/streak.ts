import { dayKey, DAY_MS } from './srs.ts'

/**
 * Current daily streak: consecutive days with at least one answer, counting
 * back from today (or from yesterday if nothing has been done yet today).
 */
export function currentStreak(days: Record<string, number>, now: Date = new Date()): number {
  const active = (d: Date) => (days[dayKey(d)] ?? 0) > 0
  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  if (!active(cursor)) cursor = new Date(cursor.getTime() - DAY_MS)
  let n = 0
  while (active(cursor)) {
    n++
    cursor = new Date(cursor.getTime() - DAY_MS)
  }
  return n
}

export function longestStreak(days: Record<string, number>): number {
  const keys = Object.keys(days)
    .filter((k) => days[k] > 0)
    .sort()
  let best = 0
  let run = 0
  let prev: number | undefined
  for (const k of keys) {
    const [y, m, d] = k.split('-').map(Number)
    // A calendar day number that does not depend on the time zone (local noon is not a whole number of days in UTC).
    const t = Date.UTC(y, m - 1, d) / DAY_MS
    run = prev !== undefined && t - prev === 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = t
  }
  return best
}
