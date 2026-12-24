/**
 * Which question types are in the format of the real JLPT, and which are other practice. JLPT format: 漢字読み,
 * 表記, 文脈規定, 言い換え類義, 用法, 文法形式の判断, ★ 文の組み立て, 文章の文法, the reading formats and the
 * listening formats (課題理解, ポイント理解, 概要理解, 発話表現, 即時応答, 統合理解). Everything else (meaning
 * cards, dictation, error spotting, odd one out, transformation, handwriting, kanji building, memory pairs, minimal
 * pairs, numbers …) is other practice.
 *
 * Checkpoint tests and mock exams are built from the exam's sections only and are not affected by these choices.
 */
import type { QType } from './customQuiz.ts'
import type { PracticeType } from './practiceTypes.ts'

/** The exam section each JLPT-format quiz type stands for (an i18n key under `jlpt.part.`). */
export const JLPT_PART: Partial<Record<QType, string>> = {
  kanjiReading: 'kanjiReading',
  kanjiWriting: 'kanjiWriting',
  context: 'context',
  synonym: 'paraphrase',
  grammarFill: 'grammar',
  order: 'order',
  reading: 'reading',
  listening: 'listening',
  // A quick-response (即時応答) item: its line and the three replies.
  reply: 'quickResponse',
  usage: 'usage',
}

/** Quiz types in the JLPT's own format. */
export const JLPT_QTYPES: ReadonlySet<QType> = new Set(Object.keys(JLPT_PART) as QType[])

export const isJlptType = (t: QType): boolean => JLPT_QTYPES.has(t)

/** Practice kinds in the JLPT's own format (the same types as they come up in lesson practice). */
export const JLPT_PRACTICE: ReadonlySet<PracticeType> = new Set<PracticeType>([
  'kanjiReading',
  'kanjiWriting',
  'context',
  'synonym',
  'fill',
  'order',
  'reading',
  'listening',
  'reply',
  'usage',
])

export const isJlptPractice = (t: PracticeType): boolean => JLPT_PRACTICE.has(t)

/** Which question types lesson practice and path reviews use: only the exam's, or all of them. */
export type TypeScope = 'all' | 'jlpt'
