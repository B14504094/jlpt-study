import type { Speaker } from '../data/schema.ts'
import { readingOf, stripFurigana } from './furigana.ts'

/** 53 bits of a text (cyrb53, public domain): 25,000 names do not collide. */
export function hash53(s: string): number {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 4294967296 * (2097151 & b) + (a >>> 0)
}

/** Which recording: who says it, the text, and how the furigana reads it. */
export const recordingKey = (markup: string, speaker: Speaker): string => `${speaker}|${stripFurigana(markup)}|${readingOf(markup)}`

/**
 * The file of a recording under audio/, `7/2k1f0c9x3a7.mp3`. It changes only when the text, its reading or the speaker does.
 * A recording that was corrected after it was published gets a new name, so that nobody keeps the old one: `take` 2, 3 …
 * (src/data/retakes.json).
 */
export function recordingFile(markup: string, speaker: Speaker, take = 1): string {
  const name = hash53(recordingKey(markup, speaker) + (take > 1 ? `|${take}` : '')).toString(36).padStart(11, '0')
  return `${name.at(-1)}/${name}.mp3`
}
