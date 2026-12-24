import { useState } from 'react'
import { itemsByLevel } from '../lib/dataScope.ts'
import { hasContent, loadLevel, loadOutline, loadTopic, useLoad, type LevelData, type LevelOutline, type Loadable } from './index.ts'
import { loadKanjiWords } from './options.ts'
import { LEVELS, type GrammarPoint, type Kanji, type Level, type TopicFile, type TopicId, type VocabItem } from './schema.ts'

interface QuizEntry {
  topic: TopicId
  level: Level
  file: TopicFile
}

/** Some items of any levels, by id, and the levels with the lessons they are in. */
export interface ItemData {
  levels: LevelData[]
  /** The words asked for, and the words under the kanji (what a question on a kanji uses of them). */
  vocab: Map<string, VocabItem>
  grammar: Map<string, GrammarPoint>
  kanji: Map<string, Kanji>
  /** Topic quiz question id → its topic file (for review and mistakes). */
  quiz: Map<string, QuizEntry>
  byLevel: Map<Level, LevelData>
  /** Which lesson every item of those levels is in. */
  outlines: Map<Level, LevelOutline>
}

export interface ItemLessons {
  outline: LevelOutline
  vocab: Set<number>
  grammar: Set<number>
  kanji: Set<number>
}

/** The lessons these items are in, from the outlines of their levels; an id that is not there any more is in none. */
export async function lessonsOfItems(byLevel: ReadonlyMap<Level, ReadonlySet<string>>): Promise<Map<Level, ItemLessons>> {
  return new Map(
    await Promise.all(
      [...byLevel]
        .filter(([level]) => hasContent(level))
        .map(async ([level, ids]): Promise<[Level, ItemLessons]> => {
          const outline = await loadOutline(level)
          const of = (items: readonly { id: string; lesson: number }[]) => new Set(items.filter((x) => ids.has(x.id)).map((x) => x.lesson))
          return [level, { outline, vocab: of(outline.vocab), grammar: of(outline.grammar), kanji: of(outline.kanji) }]
        }),
    ),
  )
}

/**
 * The items behind these progress ids (words, grammar, kanji, conjugations, listening and topic questions), for Mistakes
 * and Review: their lessons, not their whole levels. `ask`: also the words that questions on the kanji are made with.
 */
export async function loadItems(ids: readonly string[], ask: boolean): Promise<ItemData> {
  const { items, listening, topics } = itemsByLevel(ids)
  const [lessons, topicFiles] = await Promise.all([lessonsOfItems(items), Promise.all(topics.map(loadTopic))])
  const wanted = LEVELS.filter((l) => lessons.has(l) || (listening.has(l) && hasContent(l)))
  const levels = await Promise.all(
    wanted.map((l) => {
      const { vocab, grammar, kanji } = lessons.get(l) ?? {}
      return loadLevel(l, { vocab, grammar, kanji, listening: listening.has(l), path: true })
    }),
  )
  const kanji = levels.flatMap((l) => l.kanji)
  const asked = kanji.filter((k) => items.get(k.level)?.has(k.id))
  const vocab = ask && asked.length ? await loadKanjiWords(asked) : new Map<string, VocabItem>()
  for (const l of levels) for (const v of l.vocab) if (items.get(l.level)?.has(v.id)) vocab.set(v.id, v)
  const quiz = new Map<string, QuizEntry>()
  for (const file of topicFiles) for (const lv of file?.levels ?? []) for (const s of lv.sections) for (const q of s.quiz) quiz.set(q.id, { topic: file!.id, level: lv.level, file: file! })
  return {
    levels,
    vocab,
    grammar: new Map(levels.flatMap((l) => l.grammar.map((g) => [g.id, g]))),
    kanji: new Map(kanji.map((k) => [k.id, k])),
    quiz,
    byLevel: new Map(levels.map((l) => [l.level, l])),
    outlines: new Map([...lessons].map(([l, x]) => [l, x.outline])),
  }
}

/** Load once per page visit: the ids are fixed when the page opens, so a running session never reloads. */
export function useItems(ids: () => readonly string[], ask: boolean): Loadable<ItemData> {
  const [fixed] = useState(ids)
  return useLoad('items', () => loadItems(fixed, ask))
}
