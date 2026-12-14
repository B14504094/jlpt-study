/**
 * Which items' judged options (`checked`, src/lib/checked.ts) a page needs before it builds its questions.
 *
 * The options are not part of a lesson's data: they come in their own files, loaded only to practise or test
 * (src/data/options.ts). A generator skips a question whose options are missing, so each page loads the options of
 * everything listed here first. tests/option-scope.test.ts builds the questions with these options only and with all
 * of them, and expects the same questions.
 */
import type { GrammarPoint, Kanji, PathFile, VocabItem } from '../data/schema.ts'
import { parseSource, type QuizConfig, type QuizContent } from './customQuiz.ts'
import { positionIn } from './practiceGen.ts'
import { speedPool } from './speedRound.ts'

/** An item with options: its options file is the one of its kind, level and lesson. */
export type OptionItem = VocabItem | GrammarPoint | Kanji

export const optionKind = (id: string): 'vocab' | 'grammar' | 'kanji' => (id[3] === 'v' ? 'vocab' : id[3] === 'g' ? 'grammar' : 'kanji')

/** Kanji, and the words written with them: a kanji is asked about in a word, with that word's options. */
export function withWordsOf(kanji: readonly Kanji[], words: ReadonlyMap<string, VocabItem>): OptionItem[] {
  return [...kanji, ...kanji.flatMap((k) => k.compounds.flatMap((id) => words.get(id) ?? []))]
}

interface LevelItems {
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  kanji: readonly Kanji[]
}

/** A lesson's practice. */
export function lessonOptionItems(data: LevelItems, kind: 'vocab' | 'grammar' | 'kanji', lesson: number, words: ReadonlyMap<string, VocabItem>): OptionItem[] {
  if (kind === 'kanji') return withWordsOf(data.kanji.filter((k) => k.lesson === lesson), words)
  return (data[kind] as readonly OptionItem[]).filter((x) => x.lesson === lesson)
}

/** A speed round: the lesson's items and the earlier ones that fill it up. */
export function speedItems<T extends { lesson: number }>(all: readonly T[], kind: 'vocab' | 'kanji', lesson: number, path: PathFile | null): T[] {
  return speedPool(all, lesson, (l) => positionIn(path, `${kind}:${l}`))
}

interface Indexed {
  vocab: ReadonlyMap<string, VocabItem>
  grammar: ReadonlyMap<string, GrammarPoint>
  kanji: ReadonlyMap<string, Kanji>
}

/** Missed items, asked about again in any way. */
export function mistakeOptionItems(ids: readonly string[], all: Indexed): OptionItem[] {
  return [...ids.flatMap((id) => all.vocab.get(id) ?? all.grammar.get(id) ?? []), ...reviewOptionItems(ids, all)]
}

/** Due cards: words come back as flashcards and grammar as its written exercises, so only kanji need options. */
export function reviewOptionItems(ids: readonly string[], all: Indexed): OptionItem[] {
  return withWordsOf(ids.flatMap((id) => all.kanji.get(id) ?? []), all.vocab)
}

/** A custom quiz or a path review: the lessons of its sources, and the listed items. */
export function quizOptionItems(config: Pick<QuizConfig, 'sources' | 'lists'>, content: QuizContent): OptionItem[] {
  const out: OptionItem[] = []
  for (const key of config.sources) {
    const s = parseSource(key)
    const data = s && content.levels.get(s.level)
    if (data && (s.kind === 'vocab' || s.kind === 'grammar' || s.kind === 'kanji')) out.push(...lessonOptionItems(data, s.kind, Number(s.id), content.words))
  }
  const ids = new Set(Object.values(config.lists ?? {}).flat())
  if (ids.size)
    for (const data of content.levels.values()) {
      out.push(...data.vocab.filter((v) => ids.has(v.id)), ...data.grammar.filter((p) => ids.has(p.id)))
      out.push(...withWordsOf(data.kanji.filter((k) => ids.has(k.id)), content.words))
    }
  return out
}
