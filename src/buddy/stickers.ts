/** Which picture goes in which square of the sticker book, and how it lies there: always the same for the same square. */

/**
 * The n-th square's picture out of `count`: each in turn, and every round begins a little further on. So the same picture is
 * never beside itself, nor under itself where five squares make a row (a phone); 3 and 7 need another step for that.
 */
export function whichSticker(n: number, count: number): number {
  if (count < 2) return 0
  // (With two they simply take turns.)
  if (count === 2) return n % 2
  return (n + Math.floor(n / count) * (count === 3 || count === 7 ? 1 : 2)) % count
}

const TURNS = [-7, 4, -3, 8, -5, 2, 6, -8, 3]
const SIZES = [88, 80, 90, 76, 84, 90, 78]
/** A small turn and a slightly different size, as if stuck in by hand. */
export const turnOf = (n: number) => ({ rotate: `${TURNS[n % TURNS.length]}deg`, width: `${SIZES[n % SIZES.length]}%`, height: `${SIZES[n % SIZES.length]}%` })
