/** Pitch-accent helpers: split a kana reading into moras and work out which are high. */

const SMALL = 'ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ'

/** きょう → [きょ, う]; がっこう → [が, っ, こ, う]. */
export function moras(reading: string): string[] {
  const out: string[] = []
  for (const ch of reading) {
    if (SMALL.includes(ch) && out.length) out[out.length - 1] += ch
    else out.push(ch)
  }
  return out
}

/**
 * Tokyo pitch of each mora, plus the particle that follows the word.
 * `accent` is the mora after which the pitch falls: 0 = flat (平板),
 * 1 = high start (頭高), the last mora = falls before the particle (尾高).
 */
export function pitchPattern(reading: string, accent: number): { moras: string[]; high: boolean[]; particleHigh: boolean } {
  const m = moras(reading)
  const high = m.map((_, i) => (accent === 0 ? i > 0 : accent === 1 ? i === 0 : i > 0 && i < accent))
  return { moras: m, high, particleHigh: accent === 0 }
}
