/**
 * A topic as one reader sees it. A question that anybody who reads Chinese answers without Japanese (which kanji has a
 * dot, which proverb is 覆水難收) is not asked of a reader of Chinese, and a section can be written for one reader:
 * look-alike kanji for the others, the Japanese readings of the same kanji for a reader of Chinese. So can a paragraph
 * (the comparison with Chinese), and a whole topic (と, ば, たら and なら next to 如果).
 */
import type { TopicBlock, TopicFile, TopicIndex, TopicQuiz, TopicSection } from '../data/schema.ts'
import type { Reader } from './readerPath.ts'

export const sectionFits = (s: Pick<TopicSection, 'for'>, reader: Reader): boolean => !s.for || s.for === reader

export const topicFits = (t: Pick<TopicIndex[number], 'for'>, reader: Reader): boolean => !t.for || t.for === reader

const blockFits = (b: TopicBlock, reader: Reader): boolean => b.type !== 'text' || !b.for || b.for === reader

export const quizFits = (q: Pick<TopicQuiz, 'free'>, reader: Reader): boolean => reader !== 'chinese' || !q.free

/** The sections and questions of a topic for this reader. */
export function topicSections(sections: readonly TopicSection[], reader: Reader): TopicSection[] {
  return sections
    .filter((s) => sectionFits(s, reader))
    .map((s) => (s.quiz.every((q) => quizFits(q, reader)) && s.blocks.every((b) => blockFits(b, reader)) ? s : { ...s, blocks: s.blocks.filter((b) => blockFits(b, reader)), quiz: s.quiz.filter((q) => quizFits(q, reader)) }))
}

export const topicFor = (file: TopicFile, reader: Reader): TopicFile => ({ ...file, levels: file.levels.map((l) => ({ ...l, sections: topicSections(l.sections, reader) })) })

/** The questions of these sections that this reader is never asked. */
export const notAsked = (sections: readonly TopicSection[], reader: Reader): string[] =>
  sections.flatMap((s) => s.quiz.filter((q) => !sectionFits(s, reader) || !quizFits(q, reader)).map((q) => q.id))
