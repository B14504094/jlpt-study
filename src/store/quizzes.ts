import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { z } from 'zod'
import { MAX_COUNT, MAX_MINUTES, MAX_SECONDS, PERSONAL, QTYPES, isPick, asCount, encodeQuiz, type QuizConfig } from '../lib/customQuiz.ts'
import { movedId, newGrammarLessons, newKanjiLessons } from '../data/movedIds.ts'
import { splitParts } from '../data/topicSplits.ts'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

/** A custom quiz saved under a name. `mistakes` and `due` stay live: they use the lists at the time it is run. */
export interface QuizPreset {
  id: string
  name: string
  config: QuizConfig
  at: number
}

/** A quiz the learner took: the same seed gives the same questions again. */
export interface RecentQuiz {
  id: string
  config: QuizConfig
  seed: number
  at: number
  /** Set when it was finished. */
  score?: { correct: number; total: number }
}

export interface QuizzesState {
  presets: QuizPreset[]
  recent: RecentQuiz[]
}

export const MAX_PRESETS = 30
export const MAX_RECENT = 10

const ConfigSchema = z.object({
  sources: z.array(z.string().max(80)).max(2000),
  lists: z.partialRecord(z.enum(PERSONAL), z.array(z.string().max(80)).max(5000)).optional(),
  types: z.array(z.enum(QTYPES)).min(1),
  count: z.preprocess(asCount, z.union([z.number().int().min(1).max(MAX_COUNT), z.literal('all')])),
  order: z.enum(['mixed', 'grouped']),
  mode: z.enum(['practice', 'test']),
  minutes: z.number().int().min(1).max(MAX_MINUTES).optional(),
  perQuestion: z.number().int().min(1).max(MAX_SECONDS).optional(),
  v: z.union([z.literal(2), z.literal(3)]).optional(),
  allVerbs: z.boolean().optional(),
  personalLater: z.boolean().optional(),
  reader: z.enum(['chinese', 'other']).optional(),
  pick: z.string().refine(isPick).optional(),
})

const PresetSchema = z.object({ id: z.string(), name: z.string().max(60), config: ConfigSchema, at: z.number() })
const RecentSchema = z.object({
  id: z.string(),
  config: ConfigSchema,
  seed: z.number().int().min(0),
  at: z.number(),
  score: z.object({ correct: z.number().int().min(0), total: z.number().int().min(0) }).optional(),
})

/** Keep the saved entries that still make sense (an old or hand-edited save must not break the page). */
export function cleanQuizzes(saved: unknown): QuizzesState {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>
  const list = <T>(value: unknown, schema: z.ZodType<T>, max: number): T[] =>
    (Array.isArray(value) ? value : []).flatMap((x) => {
      const r = schema.safeParse(x)
      return r.success ? [r.data] : []
    }).slice(0, max)
  return { presets: list(s.presets, PresetSchema, MAX_PRESETS) as QuizPreset[], recent: list(s.recent, RecentSchema, MAX_RECENT) as RecentQuiz[] }
}

/**
 * Version 2: the long topics were split. A saved quiz on an old topic asks every part of it, as it did before.
 * Version 3: N2 and N1 kanji lessons were renumbered; a quiz on an old one asks the lessons its kanji are in now.
 * Version 4: the same for the N4 grammar lessons from 8.
 */
export function migrateQuizzes(saved: unknown, version: number): QuizzesState {
  const s = cleanQuizzes(saved)
  if (version >= 4) return s
  const config = (c: QuizConfig): QuizConfig => ({
    ...c,
    sources: [...new Set(c.sources.flatMap((key) => {
      const [kind, level, topic] = key.split(':')
      if (kind === 'grammar') return newGrammarLessons(level, Number(topic)).map((n) => `grammar:${level}:${n}`)
      if (kind === 'kanji' && version < 3) return newKanjiLessons(level, Number(topic)).map((n) => `kanji:${level}:${n}`)
      return kind === 'topic' && version < 2 ? [key, ...splitParts(topic, level).map((t) => `topic:${level}:${t}`)] : [key]
    }))],
    ...(c.lists && { lists: Object.fromEntries(Object.entries(c.lists).map(([k, ids]) => [k, ids.map(movedId)])) }),
  })
  return { presets: s.presets.map((p) => ({ ...p, config: config(p.config) })), recent: s.recent.map((r) => ({ ...r, config: config(r.config) })) }
}

interface QuizzesActions {
  savePreset: (name: string, config: QuizConfig) => void
  deletePreset: (id: string) => void
  /** Note a quiz that was started; returns its id (to record the score later). */
  addRecent: (config: QuizConfig, seed: number) => string
  finishRecent: (id: string, score: { correct: number; total: number }) => void
  clearRecent: () => void
}

export const QUIZZES_KEY = 'jlpt.quizzes.v1'

const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`
const sameQuiz = (a: RecentQuiz, config: QuizConfig, seed: number) => a.seed === seed && encodeQuiz({ config: a.config, seed }) === encodeQuiz({ config, seed })

export const useQuizzes = create<QuizzesState & QuizzesActions>()(
  persist(
    (set, get) => ({
      presets: [],
      recent: [],
      savePreset: (name, config) =>
        set((s) => {
          const clean = name.trim().slice(0, 60)
          // Saving under a name that exists replaces that preset. The lists and the reader are not kept: a preset uses the live ones.
          const { lists: _lists, reader: _reader, pick: _pick, ...live } = config
          const preset: QuizPreset = { id: newId(), name: clean, config: live, at: Date.now() }
          return { presets: [preset, ...s.presets.filter((p) => p.name !== clean)].slice(0, MAX_PRESETS) }
        }),
      deletePreset: (id) => set((s) => ({ presets: s.presets.filter((p) => p.id !== id) })),
      addRecent: (config, seed) => {
        const existing = get().recent.find((r) => sameQuiz(r, config, seed))
        const id = existing?.id ?? newId()
        set((s) => ({
          recent: [{ id, config, seed, at: Date.now(), ...(existing?.score && { score: existing.score }) }, ...s.recent.filter((r) => r.id !== id)].slice(0, MAX_RECENT),
        }))
        return id
      },
      finishRecent: (id, score) => set((s) => ({ recent: s.recent.map((r) => (r.id === id ? { ...r, score } : r)) })),
      clearRecent: () => set({ recent: [] }),
    }),
    {
      name: QUIZZES_KEY,
      version: 4,
      migrate: migrateQuizzes,
      storage: createJSONStorage(() => safeStorage),
      merge: (saved, current) => ({ ...current, ...cleanQuizzes(saved) }),
    },
  ),
)

syncAcrossTabs(QUIZZES_KEY, () => useQuizzes.persist.rehydrate())
