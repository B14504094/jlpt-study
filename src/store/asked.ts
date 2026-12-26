import { useEffect } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { askedSigs, cleanAsked, newRound, withAsked, type AskedMap, type AskedResult } from '../lib/asked.ts'
import { cleanTexts, minuteNow, type TextMap } from '../lib/seenTexts.ts'
import type { Question } from '../lib/types.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

export const ASKED_KEY = 'jlpt.asked.v1'

interface AskedState {
  /** The questions the learner was asked (lib/asked.ts). Beside the progress, not in it: losing it loses nothing learned. */
  map: AskedMap
  add: (q: Question, result: AskedResult, round: number) => void
  /** The reading texts and recordings the learner has met (lib/seenTexts.ts). */
  texts: TextMap
  see: (textId: string) => void
  replace: (map: unknown, texts?: unknown) => void
}

export const useAsked = create<AskedState>()(
  persist(
    (set) => ({
      map: {},
      add: (q, result, round) => set((s) => ({ map: withAsked(s.map, askedSigs(q), { round, result }) })),
      texts: {},
      see: (id) => set((s) => (s.texts[id] === minuteNow() ? s : { texts: { ...s.texts, [id]: minuteNow() } })),
      replace: (map, texts) => set({ map: cleanAsked(map), texts: cleanTexts(texts) }),
    }),
    {
      name: ASKED_KEY,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ map, texts }) => ({ map, texts }),
      merge: (saved, now) => {
        const { map, texts } = (saved ?? {}) as { map?: unknown; texts?: unknown }
        return { ...now, map: cleanAsked(map), texts: cleanTexts(texts) }
      },
    },
  ),
)
syncAcrossTabs(ASKED_KEY, () => useAsked.persist.rehydrate())

/** The time of a round that begins now. */
export const beginRound = () => newRound(useAsked.getState().map)

/** Remembers that a reading text or recording is on the screen. */
export function useSeen(textId: string | undefined) {
  useEffect(() => {
    if (textId) useAsked.getState().see(textId)
  }, [textId])
}
