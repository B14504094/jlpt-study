import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { MAX_STARTS, freshStart, startKey } from '../lib/opening.ts'
import { dayNumber } from '../lib/srs.ts'
import type { Question } from '../lib/types.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

export const OPENED_KEY = 'jlpt.opened.v1'

/** What the exercises of the last time showed (lib/opening.ts). Beside the progress, not in it: losing it loses nothing learned. */
interface Opened {
  /** The first question of the last exercises, the latest at the end. */
  starts: string[]
  /** The words, points and kanji that a lesson's exercise showed on `day`: due or not (a wrong answer makes them due), answered or not. */
  day: number
  cards: string[]
}
interface OpenedState extends Opened {
  began: (q: Question) => void
  showed: (q: Question) => void
  forget: () => void
}

const NONE: Opened = { starts: [], day: 0, cards: [] }
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && s.length < 100) : [])
/** A saved state, without what is not one (a hand-edited save must not break an exercise). */
export function cleanOpened(x: unknown): Opened {
  const { starts, day, cards } = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Opened, unknown>>
  return { starts: strings(starts).slice(-MAX_STARTS), day: Number.isSafeInteger(day) ? (day as number) : 0, cards: strings(cards) }
}

export const useOpened = create<OpenedState>()(
  persist(
    (set, get) => ({
      ...NONE,
      began: (q) => {
        const key = startKey(q)
        if (get().starts.at(-1) !== key) set((s) => ({ starts: [...s.starts, key].slice(-MAX_STARTS) }))
      },
      showed: (q) => {
        const before = shownToday()
        const more = q.itemIds.filter((id) => !before.has(id))
        if (more.length) set({ day: dayNumber(), cards: [...before, ...more] })
      },
      forget: () => set(NONE),
    }),
    {
      name: OPENED_KEY,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ starts, day, cards }) => ({ starts, day, cards }),
      merge: (saved, now) => ({ ...now, ...cleanOpened(saved) }),
    },
  ),
)
syncAcrossTabs(OPENED_KEY, () => useOpened.persist.rehydrate())

/** What a lesson's exercise has shown today: it is not put into another one as a due card. */
export const shownToday = (): ReadonlySet<string> => {
  const { day, cards } = useOpened.getState()
  return new Set(day === dayNumber() ? cards : [])
}

/** The questions of a new exercise, beginning with one that no exercise began with lately. */
export const newStart = (questions: readonly Question[]): Question[] => freshStart(questions, useOpened.getState().starts)
