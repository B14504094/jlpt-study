import type { DrillKind, ItemType, Level, ListeningFormat, Localized, ReadingPassage, Speaker } from '../data/schema.ts'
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
  /** the meaning of a word where it stands in a sentence */
  | 'meaningIn'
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
  /** 哪個不同類: four words, three share a category, word type or verb group */
  | 'odd'
  /** 應答: read a line, choose the natural response */
  | 'reply'
  /** 言い換え: the word closest in meaning */
  | 'synonym'
  /** hear one of two words that differ in one sound (おばさん / おばあさん) */
  | 'minimalPair'
  /** written questions (lib/drills.ts): put the underlined part right, the verb that goes with a word, … */
  | 'mistake'
  | 'partner'
  | 'similar'
  /** … and daily life: heard, read, said */
  | 'lifeHear'
  | 'lifeRead'
  | 'lifeSay'

export interface QBase {
  /** Unique within a session. */
  qid: string
  /**
   * The question's lasting id in the judged list (`fill:n5-g-001:2`): two judges passed it with these options
   * (content/judged.json). Used in reports.
   */
  key?: string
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
  /** A written question of a lesson (lib/drills.ts): its kind. */
  drill?: DrillKind
  /** A small label over the question: a due card of another lesson. */
  label?: 'review' | Level
}

export interface McQuestion extends QBase {
  kind: 'mc'
  variant: McVariant
  prompt?: Txt
  /** Text spoken aloud for listening questions. */
  audio?: string
  /** … the same text (furigana markup), shown once answered. */
  said?: string
  /** … the same word with its kanji, for the voice (`heard` in lib/spoken.ts). */
  say?: string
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

/** What a typed question asks for (none: the reading of the word shown). */
export type TypeVariant =
  /** 聽寫: hear a word or a short sentence, type it in kana */
  | 'dictation'
  /** a blank in a sentence, typed */
  | 'cloze'
  /** rewrite the marked verb of a sentence into another form */
  | 'transform'
  /** hear a number, time, date or price, type the digits */
  | 'number'
  /** type an on or kun reading of the kanji shown (readers of Chinese) */
  | 'kanjiReading'

/** The shape of a number answer: the digits typed, in groups (3:15 → [3, 15]). */
export type NumberKind = 'number' | 'time' | 'date' | 'price'

export interface TypeQuestion extends QBase {
  kind: 'type'
  variant?: TypeVariant
  /** Spoken (dictation, numbers): the word is not shown until answered. */
  audio?: string
  /** A sentence around the answer (cloze: with （　）; transform: the verb marked). */
  sentence?: Txt
  /** Shown under the sentence: its meaning, or the word to use. */
  hint?: Localized
  /** Typed reading: what the word means, shown under it (a kanji lesson asks for words too: the question is the kanji's). */
  meaning?: Localized
  /** Typed reading: readings of the same characters for another word or meaning. Not wrong: the learner tries again. */
  others?: string[]
  /** Transform: the form asked for, in the learner's language. */
  target?: Localized
  /** Typed cloze: the word whose form goes in the blank (furigana markup) … */
  base?: string
  /** … and the grammar pattern to use. */
  pattern?: string
  /** Numbers: the digit groups to type. */
  digits?: number[]
  numberKind?: NumberKind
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
  /** `romaji`: the learner types romaji for the kana shown (no kana conversion while typing); `digits`: numbers. */
  input?: 'romaji' | 'digits'
}

/** Sentence building: tap the tiles into the Japanese of a sentence. */
export interface BuildQuestion extends QBase {
  kind: 'build'
  /** The start of the sentence, shown in place before the tiles. */
  start: string
  /** The tiles in the shuffled order shown (furigana markup). */
  tiles: string[]
  /** Every accepted order, as indexes into `tiles` (the first is the one in the book). */
  orders: number[][]
  /** The end of the sentence, shown in place after the tiles. */
  end: string
  translation: Localized
}

/** Error spotting (找錯): tap the part of the sentence that is wrong, then see the fix. */
export interface SpotQuestion extends QBase {
  kind: 'spot'
  /** The sentence in parts (furigana markup); one of them is wrong. */
  parts: string[]
  answer: number
  /** The right part in place of the wrong one. */
  fix: string
  translation: Localized
  /** What kind of mistake it is (shown after answering), or why it is one. */
  mistake?: 'particle' | 'form' | 'word'
  explain?: Localized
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

/** Trace a kana or kanji stroke by stroke over its outline, in the right order and direction. */
export interface WriteQuestion extends QBase {
  kind: 'write'
  char: string
  /** KanjiVG stroke paths, in writing order (109 × 109 box). */
  strokes: string[]
  /** Kanji: its meaning; kana: none (the romaji is shown). */
  meaning?: Localized
  /** Kanji: readings shown with the meaning; kana: its romaji. */
  readings: string[]
}

/** Build a kanji from its parts: pick every part of the kanji with this meaning and reading. */
export interface PartsQuestion extends QBase {
  kind: 'parts'
  char: string
  meaning: Localized
  readings: string[]
  tiles: string[]
  /** Indexes into `tiles` of the kanji's parts, in writing order. */
  answer: number[]
}

/** Memory pairs: cards face down, turn two at a time to find each pair. */
export interface MemoryQuestion extends QBase {
  kind: 'memory'
  pairs: MatchPair[]
}

export type Question =
  | McQuestion
  | TypeQuestion
  | OrderQuestion
  | FlashQuestion
  | MatchQuestion
  | BuildQuestion
  | SpotQuestion
  | WriteQuestion
  | PartsQuestion
  | MemoryQuestion

/** Questions with a single choice index as the answer (usable in tests). */
export type ChoiceQuestion = McQuestion | OrderQuestion
