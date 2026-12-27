import { goneIds } from '../data/index.ts'
import { dayKey, dayNumber, dueIds, roundDone, roundLeft } from '../lib/srs.ts'
import { useProgress } from './progress.ts'
import { useSettings } from './settings.ts'

/** The daily round of reviews: whether anything is due, whether today's round is done, and how many cards the next one has. */
export function useRound(): { due: readonly string[]; done: boolean; size: number } {
  const cards = useProgress((s) => s.cards)
  const round = useProgress((s) => s.round)
  const gone = goneIds(useSettings((s) => s.reader))
  const size = Number(useSettings((s) => s.roundSize))
  const today = dayKey()
  return { due: dueIds(cards, dayNumber(), gone), done: roundDone(round, today, size), size: roundLeft(round, today, size) }
}
