/** Drills for the topic pages (particles, counters, keigo …): the authored quiz questions. */
import type { Level, Localized, TopicFile, TopicId, TopicQuiz, TopicSection } from '../data/schema.ts'
import { stripFurigana } from './furigana.ts'
import { shuffle, type Rng } from './rng.ts'
import { ja, loc, type McQuestion } from './types.ts'

export interface QuizRef {
  topic: TopicId
  level: Level
  section: TopicSection
  quiz: TopicQuiz
}

export function quizRefs(file: TopicFile, level?: Level): QuizRef[] {
  return file.levels
    .filter((l) => !level || l.level === level)
    .flatMap((l) => l.sections.flatMap((section) => section.quiz.map((quiz) => ({ topic: file.id, level: l.level, section, quiz }))))
}

export function quizQuestion(ref: QuizRef, rng: Rng): McQuestion {
  const { quiz } = ref
  const order = shuffle(quiz.options.map((_, i) => i), rng)
  const options = order.map((i) => {
    const o = quiz.options[i]
    return typeof o === 'string' ? ja(o) : loc(o as Localized)
  })
  const q: McQuestion = {
    kind: 'mc',
    qid: quiz.id,
    key: `topic:${quiz.id}`,
    variant: 'topic',
    itemIds: [quiz.id],
    options,
    answer: order.indexOf(quiz.answer),
    explain: quiz.explain,
  }
  if (quiz.ja) {
    // The part whose reading is asked stands underlined, without its furigana.
    const at = quiz.read ? stripFurigana(quiz.ja).indexOf(quiz.read) : -1
    q.prompt = at < 0 ? ja(quiz.ja) : ja(quiz.ja, { start: at, end: at + quiz.read!.length, mode: 'nofuri' })
  }
  if (quiz.hear) q.audio = quiz.hear
  if (quiz.ask) q.ask = quiz.ask
  if (quiz.translation) q.translation = quiz.translation
  if (quiz.gloss) q.gloss = quiz.gloss
  return q
}

/** Every quiz question of a topic at one level, in random order; what is heard needs a Japanese voice. */
export function buildTopicSession(file: TopicFile, level: Level, rng: Rng, voice = true): McQuestion[] {
  return shuffle(quizRefs(file, level).filter((r) => voice || !r.quiz.hear), rng).map((r) => quizQuestion(r, rng))
}
