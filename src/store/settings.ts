import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type FuriganaMode = 'always' | 'hidden' | 'tap'
export type Theme = 'system' | 'light' | 'dark'
export type LangCode = 'en' | 'zh-Hant'

export interface SettingsState {
  /** null until the learner has picked a language on the first visit. */
  lang: LangCode | null
  showBoth: boolean
  furigana: FuriganaMode
  romaji: boolean
  theme: Theme
  unlockAll: boolean
  timer: boolean
}

export const DEFAULT_SETTINGS: SettingsState = {
  lang: null,
  showBoth: false,
  furigana: 'always',
  romaji: false,
  theme: 'system',
  unlockAll: false,
  timer: false,
}

interface SettingsActions {
  set: (patch: Partial<SettingsState>) => void
}

export const SETTINGS_KEY = 'jlpt.settings.v1'

export const useSettings = create<SettingsState & SettingsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
    }),
    { name: SETTINGS_KEY, version: 1 },
  ),
)

export function pickSettings(s: SettingsState): SettingsState {
  const { lang, showBoth, furigana, romaji, theme, unlockAll, timer } = s
  return { lang, showBoth, furigana, romaji, theme, unlockAll, timer }
}
