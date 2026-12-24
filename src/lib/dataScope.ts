import { LEVELS, TOPICS, type Level, type TopicId } from '../data/schema.ts'

/** The topic of a topic question, from its id (`n5-q-particles-place-03` → particles-place, not particles). */
export function topicOfQuizId(id: string): TopicId | undefined {
  const topic = /^n[1-5]-q-(.+)-\d+$/.exec(id)?.[1]
  return topic && (TOPICS as readonly string[]).includes(topic) ? (topic as TopicId) : undefined
}

/** What a set of progress ids needs: the items by level, the levels whose listening items are among them, and the topics. */
export interface ItemScope {
  /** Words, grammar points and kanji (the word, for a conjugation of it). */
  items: Map<Level, Set<string>>
  listening: Set<Level>
  topics: TopicId[]
}

/**
 * Progress ids (words, grammar, kanji, conjugations, listening and topic questions) by where they come from, so that a
 * page about those items loads their lessons and nothing else.
 */
export function itemsByLevel(ids: Iterable<string>): ItemScope {
  const items = new Map<Level, Set<string>>()
  const listening = new Set<Level>()
  const topics = new Set<TopicId>()
  for (const id of ids) {
    const m = /^n([1-5])-([a-z]+)-/.exec(id)
    if (!m) continue
    const level = `N${m[1]}` as Level
    if (m[2] === 'v' || m[2] === 'g' || m[2] === 'k') items.set(level, (items.get(level) ?? new Set()).add(id.split('#')[0]))
    else if (m[2] === 'ls') listening.add(level)
    else if (m[2] === 'q') {
      const topic = topicOfQuizId(id)
      if (topic) topics.add(topic)
    }
  }
  return { items: new Map(LEVELS.flatMap((l) => (items.has(l) ? [[l, items.get(l)!] as const] : []))), listening, topics: TOPICS.filter((t) => topics.has(t)) }
}
