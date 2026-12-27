/** What comes back from the level below: in every review of the path and in the checkpoints. */
import { LEVELS, type Level } from '../data/schema.ts'
import { readingsOnly, type KanjiTag, type Reader } from './readerPath.ts'
import { shuffle, type Rng } from './rng.ts'
import { byNeed, isDue, type Card } from './srs.ts'

export const levelBelow = (level: Level): Level | undefined => LEVELS[LEVELS.indexOf(level) - 1]

/** About a quarter of a review asks about the level below. */
export const belowShare = (count: number): number => Math.round(count / 4)

/** The words and points without a card that a learner without a history there is asked first: the most common ones. */
const COMMON = { vocab: 40, grammar: 20 }

type Item = { id: string; lesson: number }
export interface BelowItems {
  vocab: readonly Item[]
  grammar: readonly Item[]
  kanji: readonly (Item & { tags?: readonly KanjiTag[] })[]
}

export interface BelowOptions {
  cards: Readonly<Record<string, Card>>
  mistakes: Readonly<Record<string, unknown>>
  reader: Reader
  /** Words this learner is never asked about. */
  gone?: ReadonlySet<string>
  /** Lessons of words that are not in the order of how common they are (the greetings). */
  apart?: (lesson: number) => boolean
  today: number
}

/**
 * The items of the level below in the order in which a review asks about them: words, grammar and kanji in turn. What was
 * wrong or is due comes first, by need; then the most common words and points that have no card yet (somebody who started
 * at a higher level has none; lessons go from the common to the rare), then the other cards, by need. Kanji only come back
 * when they have been studied.
 */
export function belowOrder({ vocab, grammar, kanji }: BelowItems, { cards, mistakes, reader, gone, apart, today }: BelowOptions, rng: Rng): string[] {
  const kinds = [
    { items: vocab.filter((v) => !gone?.has(v.id)), common: COMMON.vocab },
    { items: grammar, common: COMMON.grammar },
    { items: kanji.filter((k) => !readingsOnly(k, reader)), common: 0 },
  ].map(({ items, common }) => {
    const need = (some: readonly Item[]) => byNeed(cards, some.map((x) => x.id), today, rng)
    const urgent = (x: Item) => x.id in mistakes || (!!cards[x.id] && isDue(cards[x.id], today))
    const rest = items.filter((x) => !urgent(x))
    const unmet = rest.filter((x) => !cards[x.id] && !apart?.(x.lesson)).sort((a, b) => a.lesson - b.lesson)
    return { urgent: need(items.filter(urgent)), rest: [...shuffle(unmet.slice(0, common), rng).map((x) => x.id), ...need(rest.filter((x) => cards[x.id]))] }
  })
  return [...inTurn(kinds.map((k) => k.urgent)), ...inTurn(kinds.map((k) => k.rest))]
}

/**
 * Lessons of the level below for the few questions of a checkpoint: any, or for a learner without a history there the first
 * ones, which have the most common words and points.
 */
export function belowLessons({ vocab, grammar }: BelowItems, { cards, apart }: Pick<BelowOptions, 'cards' | 'apart'>, rng: Rng): { vocab: number[]; grammar: number[] } {
  const some = (items: readonly Item[], n: number) => {
    const all = [...new Set(items.map((x) => x.lesson))].sort((a, b) => a - b)
    const met = items.some((x) => cards[x.id])
    return shuffle(met ? all : all.slice(0, Math.max(n, Math.ceil(all.length / 3))), rng).slice(0, n)
  }
  return { vocab: some(vocab.filter((v) => !apart?.(v.lesson)), 3), grammar: some(grammar, 2) }
}

function inTurn(lists: readonly (readonly string[])[]): string[] {
  return Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat()
}
