/**
 * Where readers of Chinese meet a kanji that is the same as in Chinese (no tags, lib/readerPath.ts): not in a kanji
 * step, but in the vocabulary lesson, of any level, whose words use it first. The lesson shows its readings and the
 * word. A kanji that no word in the app uses (names: 藤, 浩) goes to the lessons of its own level, spread evenly.
 *
 * Built into one small file per level (scripts/vite-lesson-data.ts), so a lesson need not load the other levels.
 */
import type { Kanji, Level, VocabItem } from '../data/schema.ts'
import { differs } from './readerPath.ts'

export interface FoldedKanji extends Pick<Kanji, 'id' | 'char' | 'on' | 'kun'> {
  /** The first word of the lesson written with it; none for a kanji that no word uses. */
  word?: string
}
/** Folded kanji by vocabulary lesson. */
export type FoldedLevel = Record<number, FoldedKanji[]>

export interface FoldSource {
  level: Level
  vocab: readonly Pick<VocabItem, 'id' | 'lesson' | 'word'>[]
  kanji: readonly Pick<Kanji, 'id' | 'char' | 'on' | 'kun' | 'tags'>[]
  /** The vocabulary lessons in the order the path takes them. */
  lessons: readonly number[]
}

/** Every level's folded kanji; `levels` go from the easiest to the hardest. */
export function foldKanji(levels: readonly FoldSource[]): Map<Level, FoldedLevel> {
  const left = new Map(levels.flatMap((l) => l.kanji.filter((k) => !differs(k)).map((k) => [k.char, k] as const)))
  const out = new Map<Level, FoldedLevel>(levels.map((l) => [l.level, {}]))
  const add = (level: Level, lesson: number, k: FoldSource['kanji'][number], word?: string) => {
    const at = out.get(level)!
    ;(at[lesson] ??= []).push({ id: k.id, char: k.char, on: k.on, kun: k.kun, ...(word ? { word } : {}) })
    left.delete(k.char)
  }
  for (const l of levels)
    for (const lesson of l.lessons)
      for (const v of l.vocab)
        if (v.lesson === lesson)
          for (const c of v.word) {
            const k = left.get(c)
            if (k) add(l.level, lesson, k, v.id)
          }
  for (const l of levels) {
    const rest = l.kanji.filter((k) => left.has(k.char))
    rest.forEach((k, i) => add(l.level, l.lessons[Math.floor((i * l.lessons.length) / rest.length)], k))
  }
  return out
}

/** A level's vocabulary lessons in path order. */
export const vocabOrder = (path: { stages: readonly { steps: readonly { kind: string; lesson?: unknown }[] }[] }): number[] =>
  path.stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'vocab' ? [s.lesson as number] : []))
