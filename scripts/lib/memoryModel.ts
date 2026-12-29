/**
 * What a learner still remembers after some months of the site, for comparing two ways to review (npm run
 * simulate:reviews). The memory is that of the open FSRS-5 model with its published default parameters: every item fades
 * with its own speed, and an answer after a longer gap makes it last longer. The scheduling under test never sees it.
 */
import { cardsForLesson } from '../../src/lib/opening.ts'
import { byNeed, review, type Card, type Grade } from '../../src/lib/srs.ts'
import { mulberry32, type Rng } from '../../src/lib/rng.ts'

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621]

interface Item {
  /** Days until it is remembered 9 times in 10. */
  s: number
  difficulty: number
  last: number
}

/** The chance that it is remembered after `days`. */
const recall = (days: number, s: number) => (1 + ((19 / 81) * days) / s) ** -0.5
const firstDifficulty = (grade: number) => W[4] - Math.exp(W[5] * (grade - 1)) + 1
const harder = (d: number, grade: number) => Math.min(10, Math.max(1, W[7] * firstDifficulty(4) + (1 - W[7]) * (d - (W[6] * (grade - 3) * (10 - d)) / 9)))

function learn(m: Item, day: number, knew: boolean) {
  const r = recall(day - m.last, m.s)
  if (!knew) m.s = Math.min(m.s, W[11] * m.difficulty ** -W[12] * ((m.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)))
  else if (day === m.last) m.s *= Math.exp(W[17] * W[18])
  else m.s *= 1 + Math.exp(W[8]) * (11 - m.difficulty) * m.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1)
  m.difficulty = harder(m.difficulty, knew ? 3 : 1)
  m.last = day
}

export interface Plan {
  /** Cards by how soon they are asked. */
  order: (cards: Record<string, Card>, due: readonly string[], today: number, rng: Rng) => string[]
  next: (card: Card | undefined, grade: Grade, today: number) => Card
  /** Due cards in each lesson, in questions to choose from. */
  inLesson: number
  /** The same card in every lesson of a day until it is known (until 2026-12-29). */
  repeats?: boolean
  round: number
}

/** Before 2026-12-28: the oldest cards first, and a late answer counted as if it had come on its day. */
export const BEFORE: Plan = {
  order: (cards, due) => [...due].sort((a, b) => cards[a].due - cards[b].due || a.localeCompare(b)),
  next: (card, grade, today) => review(card && { ...card, due: Math.max(card.due, today) }, grade, today),
  inLesson: 0,
  round: 20,
}
export const NOW: Plan = { order: byNeed, next: review, inLesson: 3, round: 20 }
/** Until 2026-12-29: a card that was wrong in one lesson came again in the next one of the day. */
export const REPEATS: Plan = { ...NOW, repeats: true }

export interface Learner {
  days: number
  lessons: number
  perLesson: number
}

/** The share of all cards learned that is remembered on the day after the last one, and how many cards that is of. */
export function remembered(plan: Plan, { days, lessons, perLesson }: Learner, seed: number): { share: number; cards: number } {
  const rng = mulberry32(seed)
  const cards: Record<string, Card> = {}
  const mind = new Map<string, Item>()
  const ask = (id: string, day: number, guess: number) => {
    const m = mind.get(id)!
    const knew = rng() < recall(day - m.last, m.s)
    // A right guess looks like knowing to the site, not to the memory.
    cards[id] = plan.next(cards[id], knew || rng() < guess ? 4 : 1, day)
    learn(m, day, knew)
  }
  const due = (day: number) => plan.order(cards, Object.keys(cards).filter((id) => cards[id].due <= day), day, rng)
  let n = 0
  for (let day = 1; day <= days; day++) {
    const shown = new Set<string>()
    for (let l = 0; l < lessons; l++) {
      const today = Object.keys(cards).filter((id) => cards[id].due <= day)
      if (plan.inLesson)
        for (const id of cardsForLesson(cards, today, new Set(), plan.repeats ? new Set() : shown, day, rng).slice(0, plan.inLesson)) {
          shown.add(id)
          ask(id, day, 0.25)
        }
      for (let k = 0; k < perLesson; k++) {
        // Some words stick better than others.
        const id = String(n++).padStart(5, '0')
        mind.set(id, { s: W[2] * Math.exp((rng() + rng() + rng() - 1.5) * 0.9), difficulty: Math.min(9.5, Math.max(1.5, firstDifficulty(3) + (rng() + rng() - 1) * 3)), last: day })
        cards[id] = plan.next(undefined, 4, day)
      }
    }
    for (const id of due(day).slice(0, plan.round)) ask(id, day, 0.05)
  }
  let sum = 0
  for (const m of mind.values()) sum += recall(days + 1 - m.last, m.s)
  return { share: sum / n, cards: n }
}

export function compare(who: Learner, seeds: number): { before: number; repeats: number; now: number; cards: number } {
  const mean = (plan: Plan) => Array.from({ length: seeds }, (_, i) => remembered(plan, who, i + 1).share).reduce((a, b) => a + b, 0) / seeds
  return { before: mean(BEFORE), repeats: mean(REPEATS), now: mean(NOW), cards: who.days * who.lessons * who.perLesson }
}
