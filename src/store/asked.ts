import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { askedSigs, cleanAsked, newRound, withAsked, type AskedMap, type AskedResult } from '../lib/asked.ts'
import type { Question } from '../lib/types.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

export const ASKED_KEY = 'jlpt.asked.v1'

interface AskedState {
  /** The questions the learner was asked (lib/asked.ts). Beside the progress, not in it: losing it loses nothing learned. */
  map: AskedMap
  add: (q: Question, result: AskedResult, round: number) => void
  replace: (map: unknown) => void
}

export const useAsked = create<AskedState>()(
  persist(
    (set) => ({
      map: {},
      add: (q, result, round) => set((s) => ({ map: withAsked(s.map, askedSigs(q), { round, result }) })),
      replace: (map) => set({ map: cleanAsked(map) }),
    }),
    {
      name: ASKED_KEY,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ map }) => ({ map }),
      merge: (saved, now) => ({ ...now, map: cleanAsked((saved as { map?: unknown } | undefined)?.map) }),
    },
  ),
)
syncAcrossTabs(ASKED_KEY, () => useAsked.persist.rehydrate())

/** The time of a round that begins now. */
export const beginRound = () => newRound(useAsked.getState().map)
