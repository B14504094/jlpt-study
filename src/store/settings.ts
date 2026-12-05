import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type FuriganaMode = 'always' | 'hidden' | 'tap'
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
  const { lang, showBoth, furigana, romaji, theme, unlockAll, timer, listenRate } = s
  return { lang, showBoth, furigana, romaji, theme, unlockAll, timer, listenRate: listenRate ?? '0.85' }
}
