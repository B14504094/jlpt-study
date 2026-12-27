import { stripFurigana } from './furigana.ts'

/**
 * The files of words leave out the plain text of an example: it is the one with readings, without them. That makes the
 * copy for offline use a quarter of a megabyte smaller. scripts/vite-lesson-data.ts takes it out, and what loads the
 * words puts it back (src/data/packs.ts, src/data/index.ts).
 */
type Word = { example: { ja?: string; furigana: string } }

export const withoutPlain = <T extends Word>(word: T): T => {
  const { ja, ...rest } = word.example
  return ja === stripFurigana(rest.furigana) ? { ...word, example: rest } : word
}

/** (What a version before this one saved has it.) */
export function putPlainBack<T extends Word>(words: readonly T[]): void {
  for (const { example } of words) example.ja ??= stripFurigana(example.furigana)
}
