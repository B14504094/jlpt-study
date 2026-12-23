import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { LEVELS, type Level } from '../data/schema.ts'
import { VERB_FORMS, type AdjForm, type VerbForm } from '../lib/conjugate.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'
import { DRILL_ADJ_FORMS, DRILL_KINDS, N5_VERB_FORMS, type DrillKind } from '../lib/conjDrill.ts'

/** What the learner chose for the conjugation drill; remembered between visits. */
export interface DrillSettings {
  /** Levels whose words are used. */
  levels: Level[]
  verbForms: VerbForm[]
  adjForms: AdjForm[]
  kinds: DrillKind[]
  size: number
  /** Every verb and adjective, instead of a few of each kind. */
  allVerbs: boolean
}

export const DRILL_SIZES = [10, 15, 20] as const

export const DEFAULT_DRILL: DrillSettings = {
  levels: ['N5'],
  verbForms: [...N5_VERB_FORMS],
  adjForms: [],
  kinds: [...DRILL_KINDS],
  size: 10,
  allVerbs: false,
}

/** Keep only values the app knows, in a fixed order (stored settings may come from an older version). */
export function cleanDrill(s: Partial<DrillSettings> | undefined): DrillSettings {
  const keep = <T>(all: readonly T[], chosen: readonly unknown[] | undefined, fallback: readonly T[]): T[] =>
    Array.isArray(chosen) ? all.filter((x) => chosen.includes(x)) : [...fallback]
  return {
    levels: keep(LEVELS, s?.levels, DEFAULT_DRILL.levels),
    verbForms: keep(VERB_FORMS, s?.verbForms, DEFAULT_DRILL.verbForms),
    adjForms: keep(DRILL_ADJ_FORMS, s?.adjForms, DEFAULT_DRILL.adjForms),
    kinds: keep(DRILL_KINDS, s?.kinds, DEFAULT_DRILL.kinds),
    size: (DRILL_SIZES as readonly number[]).includes(s?.size ?? -1) ? s!.size! : DEFAULT_DRILL.size,
    allVerbs: s?.allVerbs === true,
  }
}

export const DRILL_KEY = 'jlpt.drill.v1'

export const useDrill = create<DrillSettings & { set: (patch: Partial<DrillSettings>) => void }>()(
  persist(
    (set) => ({
      ...DEFAULT_DRILL,
      set: (patch) => set(patch),
    }),
    {
      name: DRILL_KEY,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      merge: (stored, current) => ({ ...current, ...cleanDrill(stored as Partial<DrillSettings> | undefined) }),
    },
  ),
)

syncAcrossTabs(DRILL_KEY, () => useDrill.persist.rehydrate())
