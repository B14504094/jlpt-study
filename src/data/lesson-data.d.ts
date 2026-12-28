// Types of the data modules served by scripts/vite-lesson-data.ts and scripts/vite-audio.ts.
declare module 'virtual:retakes' {
  /** The recordings with a new name, by take (src/lib/recordings.ts). */
  export const packed: Readonly<Record<string, string>>
}

declare module 'virtual:lesson-data' {
  import type { LevelOutline } from './index.ts'
  import type { FoldedLevel } from '../lib/foldedKanji.ts'
  import type { VocabItem } from './schema.ts'

  type Code = 'n5' | 'n4' | 'n3' | 'n2' | 'n1'
  type PackKind = 'vocab' | 'grammar' | 'kanji' | 'strokes' | 'vocab-options' | 'grammar-options' | 'kanji-options'
  /** A file of several lessons: the first and last of them, and the hash in its name (in development and tests, a loader). */
  export type Pack = readonly [first: number, last: number, file: string | (() => Promise<unknown>)]

  /** The packs of each kind and level, in lesson order (src/data/packs.ts loads them). */
  export const packs: Record<PackKind, Record<Code, readonly Pack[]>>

  export const lessonData: {
    /** The lessons (`vocab:3`) with written questions about an item, by item id. */
    drillSteps: Record<Code, () => Promise<Record<string, string[]>>>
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
