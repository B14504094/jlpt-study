/**
 * A topic as one reader sees it. A question that anybody who reads Chinese answers without Japanese (which kanji has a
 * dot, which proverb is 覆水難收) is not asked of a reader of Chinese, and a section can be written for one reader:
 * look-alike kanji for the others, the Japanese readings of the same kanji for a reader of Chinese.
 */
import type { TopicFile, TopicQuiz, TopicSection } from '../data/schema.ts'
import type { Reader } from './readerPath.ts'

export const sectionFits = (s: Pick<TopicSection, 'for'>, reader: Reader): boolean => !s.for || s.for === reader

export const quizFits = (q: Pick<TopicQuiz, 'free'>, reader: Reader): boolean => reader !== 'chinese' || !q.free

/** The sections and questions of a topic for this reader. */
export function topicSections(sections: readonly TopicSection[], reader: Reader): TopicSection[] {
  return sections.filter((s) => sectionFits(s, reader)).map((s) => (s.quiz.every((q) => quizFits(q, reader)) ? s : { ...s, quiz: s.quiz.filter((q) => quizFits(q, reader)) }))
}

export const topicFor = (file: TopicFile, reader: Reader): TopicFile => ({ ...file, levels: file.levels.map((l) => ({ ...l, sections: topicSections(l.sections, reader) })) })

/** The questions of these sections that this reader is never asked. */
export const notAsked = (sections: readonly TopicSection[], reader: Reader): string[] =>
  sections.flatMap((s) => s.quiz.filter((q) => !sectionFits(s, reader) || !quizFits(q, reader)).map((q) => q.id))
