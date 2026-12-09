import type { ItemType, Level, ListeningFormat, Localized, ReadingPassage, Speaker } from '../data/schema.ts'
import type { ConjForm } from './conjugate.ts'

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

/** The polite endings the ます-form lesson drills besides ます itself. */
export const POLITE_ENDINGS = ['masen', 'mashita', 'masendeshita'] as const
export type PoliteEnding = (typeof POLITE_ENDINGS)[number]
export const ENDING_JA: Record<PoliteEnding, string> = { masen: 'ません', mashita: 'ました', masendeshita: 'ませんでした' }

export const ja = (furi: string, mark?: Mark): Txt => ({ t: 'ja', furi, mark })
export const loc = (text: Localized): Txt => ({ t: 'loc', text })

export const SECTIONS = [
  'kanjiReading',
  'kanjiWriting',
  'wordFormation',
  'context',
  'paraphrase',
  'usage',
  'grammar',
  'conjugation',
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
  | 'kanjiOwnReading'
  | 'kanjiWrite'
  | 'context'
  | 'paraphrase'
  /** 用法: which sentence uses the word correctly */
  | 'usage'
  | 'wordFormation'
  | 'reading'
  | 'conj'
  | 'conjGroup'
  /** four conjugations of different words: which one is wrong? */
  | 'conjSpot'
  /** four words: which one is in a different group (or adjective type)? */
  | 'conjOdd'
  /** kana → romaji, romaji → kana, heard kana → kana */
  | 'kanaRead'
  | 'kanaPick'
  | 'kanaListen'
  /** kanji → meaning; a compound with one kanji missing */
  | 'kanjiMeaning'
  | 'kanjiFill'
  /** a question from a topic page */
  | 'topic'
  /** a numbered blank in a text-grammar passage */
  | 'cloze'
  | 'listening'

interface QBase {
  /** Unique within a session. */
  qid: string
  /**
   * Vocabulary or grammar ids this question trains (used for SRS, mistakes and weak-point lists).
   * Conjugation questions use `<vocabulary id>#<form>` (see conjDrill.ts).
   */
  itemIds: string[]
  section?: SectionId
  /** Level the question was drawn from (placement test). */
  level?: Level
  /** Mock exams: the JLPT item type. */
  itemType?: ItemType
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
  /** Conjugation questions: the form asked for. */
  form?: ConjForm
  /** … and, for the ます-form, which polite ending (ません, ました, ませんでした; none: ます). */
  ending?: PoliteEnding
  /** Reading passage shown above the question. */
  passage?: PassageView
  /** Listening item played above the question. */
  clip?: ListeningClip
  /** The question in the learner's language, shown above the Japanese prompt. */
  ask?: Localized
  /** A hint shown under the prompt (e.g. the meaning of a compound). */
  hint?: Localized
  /** Words not taught yet, listed with their meaning above the choices. */
  gloss?: { ja: string; meaning: Localized }[]
}

export interface PassageView {
  id: string
  title: Localized
  paragraphs: string[]
  translation: Localized
  /** Integrated comprehension: the second text. */
  textB?: string[]
  /** Information retrieval: the notice to search. */
  notice?: ReadingPassage['notice']
}

export interface ListeningClip {
  id: string
  format: ListeningFormat
  setup?: string
  question?: string
  script: { speaker: Speaker; ja: string }[]
  /** The choices are spoken after the recording (they are not printed in the real test). */
  spokenOptions: boolean
}

export interface TypeQuestion extends QBase {
  kind: 'type'
  /** The word shown (furigana markup for conjugation questions). */
  word: string
  /** The kana to type. */
  reading: string
  /** Other answers that count as correct. Defaults to the word itself. */
  accept?: string[]
  /** Conjugation questions: the form to produce … */
  form?: ConjForm
  /** … with this polite ending (the ます-form lesson) … */
  ending?: PoliteEnding
  /** … the full answer in furigana markup … */
  answer?: string
  /** … and the rule, shown after answering. */
  explain?: Localized
  /** `romaji`: the learner types romaji for the kana shown (no kana conversion while typing). */
  input?: 'romaji'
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
