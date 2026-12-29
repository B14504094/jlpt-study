/**
 * How an exercise opens: with a question of its own that no exercise began with lately. The due cards of other lessons
 * come later, one here and one there, and each of them in one lesson's exercise a day. (store/opened.ts remembers what
 * came first, and what the lessons showed today.)
 */
import { askedKey } from './asked.ts'
import { mixOf, signature } from './practiceMix.ts'
import { isGame, longRuns } from './practiceTypes.ts'
import type { Rng } from './rng.ts'
import { byNeed, type Card } from './srs.ts'
import type { Question } from './types.ts'

/** So many first questions are remembered. */
export const MAX_STARTS = 100
/** So many questions of the lesson itself come before the first due card of another one. */
export const OWN_FIRST = 4

/** What is remembered of a first question: a hash of it, and its item. */
export const startKey = (q: Question): string => `${askedKey(signature(q))} ${q.itemIds[0] ?? ''}`

/**
 * 0 when none of the last exercises began with this question or its item; else the more, the shorter ago it was. The same
 * question again weighs more than another one on the same item.
 */
export function startCost(q: Question, starts: readonly string[]): number {
  const [sig, item] = startKey(q).split(' ')
  let same = 0
  let about = 0
  starts.forEach((s, i) => {
    const [a, b] = s.split(' ')
    if (a === sig) same = i + 1
    if (item && b === item) about = i + 1
  })
  return same * (MAX_STARTS + 1) + about
}

const isTalk = (q: Question) => mixOf(q).group === 'talk'

/**
 * The same questions, but the first one is not what another exercise began with, or this one the last time: another
 * comes to the front, if there is one. Never a question with a label (a due card, the level below), nor the game of the
 * end or one half of a talk.
 */
export function freshStart<T>(list: readonly T[], starts: readonly string[], of: (x: T) => Question = (x) => x as Question): T[] {
  let best: { list: T[]; cost: number; runs: number } | undefined
  for (let i = 0; i < list.length; i++) {
    const q = of(list[i])
    if (q.label || (i > 0 && (isGame(q) || isTalk(q)))) continue
    const cost = startCost(q, starts)
    if (best && cost > best.cost) continue
    const moved = [list[i], ...list.slice(0, i), ...list.slice(i + 1)]
    const runs = longRuns(moved.map(of))
    if (!best || cost < best.cost || runs < best.runs) best = { list: moved, cost, runs }
    if (i === 0 && cost === 0) break
  }
  return best?.list ?? [...list]
}

/**
 * The due cards of other lessons among a lesson's own questions: after the first `OWN_FIRST` of them, spread over the
 * rest, never two in a row, never last, and not inside a talk. A short lesson has a place for fewer of them, or for none.
 */
export function spreadCards(own: readonly Question[], cards: readonly Question[]): Question[] {
  // A place is the number of own questions before it.
  const places = own.map((_, i) => i).filter((i) => i >= OWN_FIRST && !(isTalk(own[i - 1]) && isTalk(own[i])))
  const n = Math.min(cards.length, places.length)
  const at = new Map<number, Question>()
  let from = 0
  for (let k = 0; k < n; k++) {
    const ideal = Math.floor(((k + 0.5) * places.length) / n)
    // The nearest place that does not make a row of one kind; the cards after it need places too.
    const free = places.map((_, i) => i).slice(from, places.length - (n - 1 - k)).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))
    const fits = (i: number) => longRuns([...own.slice(places[i] - 2, places[i]), cards[k], ...own.slice(places[i], places[i] + 2)]) === 0
    const i = free.find(fits) ?? free[0]
    at.set(places[i], cards[k])
    from = i + 1
  }
  return own.flatMap((q, i) => (at.has(i) ? [at.get(i)!, q] : [q]))
}

/** Due cards for the exercise of a lesson, the most needed first: none of its own, and none that a lesson showed today. */
export const cardsForLesson = (cards: Readonly<Record<string, Card>>, due: readonly string[], own: ReadonlySet<string>, shown: ReadonlySet<string>, today: number, rng: Rng): string[] =>
  byNeed(cards, due.filter((id) => !shown.has(id) && !own.has(id.split('#')[0])), today, rng)
