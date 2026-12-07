/**
 * Whole seconds left until `deadline` (a time in milliseconds), never below 0.
 * A countdown that reads the clock on every tick stays right when the browser throttles or suspends
 * its timers (a hidden tab, a locked phone); one that subtracts a second per tick does not.
 */
export function secondsLeft(deadline: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000))
}
