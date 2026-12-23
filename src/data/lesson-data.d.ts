// Types of the per-lesson data modules served by scripts/vite-lesson-data.ts.
declare module 'virtual:lesson-data' {
  import type { LevelOutline } from './index.ts'
  import type { CheckedGrammar, CheckedKanji, CheckedVocab } from '../lib/checked.ts'
  import type { FoldedLevel } from '../lib/foldedKanji.ts'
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
    /** The judged options of one lesson's items, by item id (src/data/options.ts). */
    options: {
      vocab: PerLesson<Record<string, CheckedVocab>>
      grammar: PerLesson<Record<string, CheckedGrammar>>
      kanji: PerLesson<Record<string, CheckedKanji>>
    }
    outline: Record<Code, () => Promise<Omit<LevelOutline, 'level' | 'path'>>>
    /** The names of a level's grammar lessons. */
    titles: Record<Code, () => Promise<LevelOutline['grammarLessons']>>
    /** The verbs and adjectives of a level. */
    conj: Record<Code, () => Promise<VocabItem[]>>
    /** A level's search index, which the lists use too: SearchDoc (src/lib/search.ts) without the level on each entry. */
    search: Record<Code, () => Promise<unknown[]>>
    /** The kanji readers of Chinese meet in a level's vocabulary lessons, by lesson. */
    folded: Record<Code, () => Promise<FoldedLevel>>
  }
}
