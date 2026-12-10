// Types of the per-lesson data modules served by scripts/vite-lesson-data.ts.
declare module 'virtual:lesson-data' {
  import type { LevelOutline } from './index.ts'
  import type { GrammarPoint, Kanji, StrokeFile, VocabItem } from './schema.ts'

  type Code = 'n5' | 'n4' | 'n3' | 'n2' | 'n1'
  /** level → lesson number → loader */
  type PerLesson<T> = Record<Code, Record<number, () => Promise<T>>>

  export const lessonData: {
    vocab: PerLesson<VocabItem[]>
    grammar: PerLesson<GrammarPoint[]>
    kanji: PerLesson<Kanji[]>
    /** Stroke paths of the kanji of one lesson. */
    strokes: PerLesson<StrokeFile>
    outline: Record<Code, () => Promise<Omit<LevelOutline, 'level' | 'path'>>>
    /** The verbs and adjectives of a level. */
    conj: Record<Code, () => Promise<VocabItem[]>>
    /** A level's search index: SearchDoc (src/lib/search.ts) without the level on each entry. */
    search: Record<Code, () => Promise<unknown[]>>
  }
}
