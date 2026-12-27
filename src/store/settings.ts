import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { CITIES, type City } from '../lib/exams.ts'
import type { TypeScope } from '../lib/jlptFormat.ts'
import type { Reader } from '../lib/readerPath.ts'
import { ROUND_SIZES, type RoundSize } from '../lib/srs.ts'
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
  /** Speed of listening before the site had recordings; `playSpeed` reads it. */
  listenRate: ListenRate
  /** Speed of listening, once the learner has chosen one. */
  playRate?: ListenRate
  /** Practice question kinds switched off (`SWITCHABLE` in lib/practiceTypes.ts). */
  offTypes: string[]
  /**
   * Lesson practice and path reviews: only the exam's question types, or all. Choosing one sets the switches
   * (`switchesFor`); the kinds without a switch (meaning cards …) follow it (`effectiveOff`).
   */
  typeScope: TypeScope
  /**
   * Which question kinds the switches above know of: 2 with the written questions of the lessons. A save without it is
   * from before them (`knowKinds`).
   */
  kinds?: number
  /**
   * Whether the learner reads Chinese characters (lib/readerPath.ts): shorter kanji lessons and path. Separate
   * from the language of the explanations. Saves from before it existed are `other`: nothing changes for them.
   */
  reader: Reader
  /** The line on Home that says when the level is finished and when the next JLPT is. */
  estimate: boolean
  /** Where the learner takes the JLPT; not there until they choose (lib/exams.ts guesses). */
  examCity?: City
  /** Cards in the daily round of reviews. */
  roundSize: RoundSize
  /** The voice of this device that reads aloud (its voiceURI; not in exports). Without it: the most natural one. */
  voice?: string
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
  kinds: 2,
  reader: 'other',
  estimate: true,
  roundSize: '20',
}

/** Kinds added since a save: with only the exam's types chosen, the ones that are not the exam's are off. */
const ADDED_KINDS = ['mistake', 'similar', 'partner', 'sameKanji', 'life']
export const knowKinds = (offTypes: readonly string[], typeScope: TypeScope, kinds: number | undefined): string[] =>
  kinds === undefined && typeScope === 'jlpt' ? [...new Set([...offTypes, ...ADDED_KINDS])] : [...offTypes]

interface SettingsActions {
  set: (patch: Partial<SettingsState>) => void
}

/** Recordings are made at a learner's pace: 1× unless the learner chose a speed. (Who had slowed the old voices down wants it slower.) */
export const playSpeed = (s: Pick<SettingsState, 'playRate' | 'listenRate'>): ListenRate => s.playRate ?? (s.listenRate === '0.7' ? '0.85' : '1')

export const SETTINGS_KEY = 'jlpt.settings.v1'

/** Loads saved settings; a saved language we do not have (an old or edited save) counts as not chosen, so the picker shows again. */
export function mergeSaved<S extends SettingsState>(saved: unknown, current: S): S {
  const s = (saved ?? {}) as Partial<SettingsState>
  const offTypes = Array.isArray(s.offTypes) ? s.offTypes.filter((x): x is string => typeof x === 'string') : []
  const typeScope: TypeScope = s.typeScope === 'jlpt' ? 'jlpt' : 'all'
  const reader = s.reader === 'chinese' ? 'chinese' : 'other'
  const examCity = CITIES.find((c) => c === s.examCity)
  return { ...current, ...s, lang: s.lang === 'en' || s.lang === 'zh-Hant' ? s.lang : null, offTypes: knowKinds(offTypes, typeScope, s.kinds), typeScope, kinds: 2, reader, estimate: s.estimate !== false, examCity, roundSize: ROUND_SIZES.find((n) => n === s.roundSize) ?? '20', voice: typeof s.voice === 'string' && s.voice ? s.voice : undefined }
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
  const { lang, showBoth, furigana, romaji, theme, unlockAll, timer, listenRate, playRate, offTypes, typeScope, reader, estimate, examCity, roundSize } = s
  return {
    lang,
    showBoth,
    furigana,
    romaji,
    theme,
    unlockAll,
    timer,
    listenRate: listenRate ?? '0.85',
    ...(playRate && { playRate }),
    offTypes: offTypes ?? [],
    typeScope: typeScope === 'jlpt' ? 'jlpt' : 'all',
    kinds: 2,
    reader: reader === 'chinese' ? 'chinese' : 'other',
    estimate: estimate !== false,
    ...(examCity && { examCity }),
    roundSize: roundSize ?? '20',
  }
}
