import type { Level, Localized } from '../data/schema.ts'

/** How a marked range of a Japanese sentence is shown. */
export type MarkMode =
  /** underlined, furigana as usual */
  | 'underline'
  /** underlined, furigana hidden (kanji-reading questions) */
  | 'nofuri'
  /** underlined and shown in kana instead of kanji (kanji-writing questions) */
  | 'kana'
  /** highlighted (grammar pattern / target word) */
  | 'highlight'

export interface Mark {
  start: number
  end: number
  mode: MarkMode
}

/** A piece of text in a question: Japanese (furigana markup) or localized. */
export type Txt = { t: 'ja'; furi: string; mark?: Mark } | { t: 'loc'; text: Localized }

export const ja = (furi: string, mark?: Mark): Txt => ({ t: 'ja', furi, mark })
export const loc = (text: Localized): Txt => ({ t: 'loc', text })

export const SECTIONS = [
  'kanjiReading',
  'kanjiWriting',
  'context',
  'paraphrase',
  'grammar',
  'order',
  'reading',
] as const
export type SectionId = (typeof SECTIONS)[number]

export type McVariant =
  | 'ja2m'
  | 'm2ja'
  | 'listen'
  | 'fill'
  | 'particle'
  | 'pattern'
  | 'kanjiRead'
  | 'kanjiWrite'
  | 'context'
  | 'paraphrase'
  | 'reading'

interface QBase {
  /** Unique within a session. */
  qid: string
  /** Vocabulary or grammar ids this question trains (used for SRS, mistakes and weak-point lists). */
  itemIds: string[]
  section?: SectionId
  /** Level the question was drawn from (placement test). */
  level?: Level
}

export interface McQuestion extends QBase {
  kind: 'mc'
  variant: McVariant
  prompt?: Txt
  /** Text spoken aloud for listening questions. */
  audio?: string
  options: Txt[]
  answer: number
  /** Translation of the sentence, shown after answering. */
  translation?: Localized
  /** Extra explanation shown after answering. */
  explain?: Localized
  /** Reading passage shown above the question. */
  passage?: { id: string; title: Localized; paragraphs: string[]; translation: Localized }
}

export interface TypeQuestion extends QBase {
  kind: 'type'
  word: string
  reading: string
}

export interface OrderQuestion extends QBase {
  kind: 'order'
  prefix: string
  suffix: string
  /** The four pieces in the shuffled order shown to the learner. */
  pieces: string[]
  /** `correct[slot]` = index into `pieces` of the piece that belongs in that slot. */
  correct: number[]
  /** Which of the four slots carries the ★ (0-based). */
  starSlot: number
  /** Index into `pieces` of the piece that belongs in the ★ slot. */
  answer: number
  translation: Localized
}

export interface FlashQuestion extends QBase {
  kind: 'flash'
}

export interface MatchPair {
  itemId: string
  left: Txt
  right: Txt
}

export interface MatchQuestion extends QBase {
  kind: 'match'
  pairs: MatchPair[]
  seconds: number
}

export type Question = McQuestion | TypeQuestion | OrderQuestion | FlashQuestion | MatchQuestion

/** Questions with a single choice index as the answer (usable in tests). */
export type ChoiceQuestion = McQuestion | OrderQuestion
