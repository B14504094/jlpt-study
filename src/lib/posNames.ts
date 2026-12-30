import type { Pos } from '../data/schema.ts'
import type { Key } from '../i18n/index.ts'

/**
 * The names of a word's classes. `adj-no` is told by what it means for the learner: 本当 takes の before a noun, and 別, a
 * な-adjective, takes の as well (content/vocab/labels.json).
 */
export const posNames = (pos: readonly Pos[]): Key[] => pos.map((p) => (p === 'adj-no' && pos.includes('adj-na') ? 'pos.adj-no.too' : (`pos.${p}` as Key)))

/** な-adjectives that stand before a noun as they are, with an example of it: 同じ日, never 同じな日. */
export const NO_NA: Readonly<Record<string, string>> = { 同じ: '{同|おな}じ{日|ひ}' }
