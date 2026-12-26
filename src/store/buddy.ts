/**
 * The study buddy 「讀書小夥伴」: whether it is on, and how lively. Kept in this browser only and not in the export of the
 * progress, as the pictures are (src/buddy/shelf.ts). Off, nothing of it is loaded or shown.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { LEVELS, type Level } from '../data/schema.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

export const BUDDY_KEY = 'jlpt.buddy.v1'
/** The cache with the buddy's code, for a visit without a connection (vite.config.ts). It is there while the buddy is on. */
export const BUDDY_CACHE = 'jlpt-buddy'

export interface BuddyState {
  on: boolean
  lively: boolean
  /** How many pictures there are: without any, no space is kept for one. */
  pictures: number
  /** The finished stages the buddy knows of, by level: only a new one is celebrated. */
  seen: Partial<Record<Level, string[]>>
  /** Practice rounds in a row, and when the last one ended (ms). */
  rounds: { n: number; at: number }
}
const START: BuddyState = { on: false, lively: false, pictures: 0, seen: {}, rounds: { n: 0, at: 0 } }

const count = (x: unknown) => (Number.isInteger(x) && (x as number) > 0 ? (x as number) : 0)

/** An edited or damaged save must not stop a page: what is not as it should be is as at the start. */
export function mergeBuddy(saved: unknown, current: BuddyState): BuddyState {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<BuddyState>
  const seen = (s.seen && typeof s.seen === 'object' ? s.seen : {}) as Record<string, unknown>
  return {
    ...current,
    on: s.on === true,
    lively: s.lively === true,
    pictures: count(s.pictures),
    seen: Object.fromEntries(LEVELS.flatMap((l) => (Array.isArray(seen[l]) ? [[l, seen[l].filter((x) => typeof x === 'string')]] : []))),
    rounds: { n: count(s.rounds?.n), at: count(s.rounds?.at) },
  }
}

export const useBuddy = create<BuddyState>()(
  persist(() => START, {
    name: BUDDY_KEY,
    // The stages of the paths changed: in all levels with version 2, in N5 with version 3. What is finished on the new ones is
    // no news (as after switching it on).
    version: 3,
    migrate: (saved, version) => {
      const s = saved as BuddyState
      return { ...s, seen: version < 2 ? {} : { ...s?.seen, N5: undefined } }
    },
    merge: mergeBuddy,
    storage: createJSONStorage(() => safeStorage),
  }),
)
syncAcrossTabs(BUDDY_KEY, () => useBuddy.persist.rehydrate())

/** On: what was finished before is not news. Off: right away, and the pictures stay. */
export function setBuddy(on: boolean): void {
  useBuddy.setState({ on, seen: {}, rounds: START.rounds })
  if (!on && 'caches' in globalThis) void caches.delete(BUDDY_CACHE).catch(() => {})
}
