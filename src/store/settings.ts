import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { TypeScope } from '../lib/jlptFormat.ts'
import type { Reader } from '../lib/readerPath.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

/** `unlearned`: readings only over kanji not yet learned in a kanji lesson (components/knownKanji.ts). */
export type FuriganaMode = 'always' | 'hidden' | 'tap' | 'unlearned'
export type Theme = 'system' | 'light' | 'dark'
export type LangCode = 'en' | 'zh-Hant'
export const LISTEN_RATES = ['0.7', '0.85', '1'] as const
export type ListenRate = (typeof LISTEN_RATES)[number]

export interface SettingsState {
  /** null until the learner has picked a language on the first visit. */
  lang: LangCode | null
  showBoth: boolean
  furigana: FuriganaMode
  romaji: boolean
  theme: Theme
  unlockAll: boolean
  timer: boolean
  /** Speed of the listening recordings. */
  listenRate: ListenRate
  /** Practice question kinds switched off (`SWITCHABLE` in lib/practiceTypes.ts). */
  offTypes: string[]
  /**
   * Lesson practice and path reviews: only the exam's question types, or all. Choosing one sets the switches
   * (`switchesFor`); the kinds without a switch (meaning cards …) follow it (`effectiveOff`).
   */
  typeScope: TypeScope
  /**
   * Whether the learner reads Chinese characters (lib/readerPath.ts): shorter kanji lessons and path. Separate
   * from the language of the explanations. Saves from before it existed are `other`: nothing changes for them.
   */
  reader: Reader
}

export const DEFAULT_SETTINGS: SettingsState = {
  lang: null,
  showBoth: false,
  furigana: 'always',
  romaji: false,
  theme: 'system',
  unlockAll: false,
  timer: false,
  listenRate: '0.85',
  offTypes: [],
  typeScope: 'all',
  reader: 'other',
}

interface SettingsActions {
  set: (patch: Partial<SettingsState>) => void
}

export const SETTINGS_KEY = 'jlpt.settings.v1'

/** Loads saved settings; a saved language we do not have (an old or edited save) counts as not chosen, so the picker shows again. */
export function mergeSaved<S extends SettingsState>(saved: unknown, current: S): S {
  const s = (saved ?? {}) as Partial<SettingsState>
  const offTypes = Array.isArray(s.offTypes) ? s.offTypes.filter((x): x is string => typeof x === 'string') : []
  const typeScope: TypeScope = s.typeScope === 'jlpt' ? 'jlpt' : 'all'
  const reader = s.reader === 'chinese' ? 'chinese' : 'other'
  return { ...current, ...s, lang: s.lang === 'en' || s.lang === 'zh-Hant' ? s.lang : null, offTypes, typeScope, reader }
}

export const useSettings = create<SettingsState & SettingsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
    }),
    { name: SETTINGS_KEY, version: 1, merge: mergeSaved, storage: createJSONStorage(() => safeStorage) },
  ),
)

syncAcrossTabs(SETTINGS_KEY, () => useSettings.persist.rehydrate())

export function pickSettings(s: SettingsState): SettingsState {
  const { lang, showBoth, furigana, romaji, theme, unlockAll, timer, listenRate, offTypes, typeScope, reader } = s
  return {
    lang,
    showBoth,
    furigana,
    romaji,
    theme,
    unlockAll,
    timer,
    listenRate: listenRate ?? '0.85',
    offTypes: offTypes ?? [],
    typeScope: typeScope === 'jlpt' ? 'jlpt' : 'all',
    reader: reader === 'chinese' ? 'chinese' : 'other',
  }
}
