import { LEVELS, TOPICS, type Level, type TopicId } from '../data/schema.ts'

/** Which levels and topics a set of progress ids needs. */
export interface DataScope {
  levels: Level[]
  topics: TopicId[]
}

/** The topic of a topic question, from its id (`n5-q-particles-place-03` → particles-place, not particles). */
export function topicOfQuizId(id: string): TopicId | undefined {
  const topic = /^n[1-5]-q-(.+)-\d+$/.exec(id)?.[1]
  return topic && (TOPICS as readonly string[]).includes(topic) ? (topic as TopicId) : undefined
}

/**
 * The levels and topics behind progress ids (words, grammar, kanji, conjugations, listening and topic questions), so
 * that a page about those items loads them and not every level. A kanji also needs the easier levels: its questions
 * use the words written with it, which may be from an easier level.
 */
export function scopeOfIds(ids: Iterable<string>): DataScope {
  const levels = new Set<Level>()
  const topics = new Set<TopicId>()
  for (const id of ids) {
    const m = /^n([1-5])-([a-z]+)-/.exec(id)
    if (!m) continue
    const level = `N${m[1]}` as Level
    levels.add(level)
    if (m[2] === 'k') for (const l of LEVELS.slice(0, LEVELS.indexOf(level) + 1)) levels.add(l)
    if (m[2] === 'q') {
      const topic = topicOfQuizId(id)
      if (topic) topics.add(topic)
    }
  }
  return { levels: LEVELS.filter((l) => levels.has(l)), topics: TOPICS.filter((t) => topics.has(t)) }
}
