import { expect, it } from 'vitest'
import { turnOf, whichSticker } from '../src/buddy/stickers.ts'

it('with few pictures the same one never lies twice in a row, and each is used', () => {
  for (let count = 1; count <= 12; count++) {
    const all = Array.from({ length: 85 }, (_, n) => whichSticker(n, count))
    expect(new Set(all).size, `${count} pictures`).toBe(count)
    expect(Math.max(...all)).toBeLessThan(count)
    if (count > 1) expect(all.findIndex((x, n) => n > 0 && x === all[n - 1]), `${count} pictures`).toBe(-1)
    // Five in a row on a phone: nor under itself (with two pictures and five squares that comes by itself).
    if (count > 3) expect(all.findIndex((x, n) => n > 4 && x === all[n - 5]), `${count} pictures`).toBe(-1)
  }
})

it('a sticker lies a little turned, in a size of its own that stays inside its square', () => {
  const all = Array.from({ length: 85 }, (_, n) => turnOf(n))
  for (const { rotate, width } of all) {
    const [turn, size] = [Math.abs(parseFloat(rotate)), parseFloat(width)]
    expect(turn).toBeLessThanOrEqual(8)
    expect(size).toBeGreaterThanOrEqual(75)
    expect(size).toBeLessThanOrEqual(90)
  }
  expect(new Set(all.map((x) => x.rotate + x.width)).size).toBeGreaterThan(20)
})
