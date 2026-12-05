import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { LEVELS, type Level } from '../data/schema.ts'
import { dayKey, dayNumber, review, type Card, type Grade } from '../lib/srs.ts'

export interface CheckpointRecord {
  best: number
  passed: boolean
  attempts: number
  at: number
}

export interface ProgressState {
  /** Spaced-repetition state per vocabulary / grammar id. */
  cards: Record<string, Card>
  /** Mistakes review list: id → how often it was missed and when. */
  mistakes: Record<string, { n: number; at: number }>
  /** Answers given per local day (`YYYY-MM-DD`), for the streak. */
  days: Record<string, number>
  checkpoints: Partial<Record<Level, CheckpointRecord>>
  /** Levels opened by passing a checkpoint or by the placement test (N5 is always open). */
  unlocked: Level[]
  /** Conjugation answers per form (`te`, `nai` … and `group`), for the accuracy table. */
  conj: Record<string, ConjTally>
  /**
   * Finished activities with their best score (0–100), keyed as in lib/path.ts:
   * `kana`, `topic:<id>:<level>`, `conj:<level>`, `guide:<level>`, `mock:<level>`,
   * and reading / listening item ids.
   */
  done: Record<string, DoneRecord>
}

export interface DoneRecord {
  at: number
  score?: number
}

export interface ConjTally {
  right: number
  wrong: number
}

export const EMPTY_PROGRESS: ProgressState = {
  cards: {},
  mistakes: {},
  days: {},
  checkpoints: {},
  unlocked: ['N5'],
  conj: {},
  done: {},
}

interface ProgressActions {
  /** Record one answer for each item: updates SRS, the streak and the mistakes list. */
  answer: (itemIds: string[], grade: Grade, opts?: { clearMistake?: boolean }) => void
  addMistakes: (itemIds: string[]) => void
  removeMistake: (id: string) => void
  clearMistakes: () => void
  recordCheckpoint: (level: Level, percent: number, passed: boolean) => void
  /** Count one conjugation answer for a form. */
  recordConj: (key: string, correct: boolean) => void
  unlock: (levels: Level[]) => void
  /** Mark an activity finished; keeps the best score. */
  markDone: (key: string, score?: number) => void
  replace: (state: ProgressState) => void
  reset: () => void
}

export const PROGRESS_KEY = 'jlpt.progress.v1'

export const useProgress = create<ProgressState & ProgressActions>()(
  persist(
    (set) => ({
      ...EMPTY_PROGRESS,
      answer: (itemIds, grade, opts) =>
        set((s) => {
          const today = dayNumber()
          const key = dayKey()
          const cards = { ...s.cards }
          const mistakes = { ...s.mistakes }
          for (const id of itemIds) {
            cards[id] = review(cards[id], grade, today)
            if (grade < 3) mistakes[id] = { n: (mistakes[id]?.n ?? 0) + 1, at: Date.now() }
            else if (opts?.clearMistake) delete mistakes[id]
          }
          return { cards, mistakes, days: { ...s.days, [key]: (s.days[key] ?? 0) + 1 } }
        }),
      addMistakes: (itemIds) =>
        set((s) => {
          const mistakes = { ...s.mistakes }
          for (const id of itemIds) mistakes[id] = { n: (mistakes[id]?.n ?? 0) + 1, at: Date.now() }
          return { mistakes }
        }),
      removeMistake: (id) =>
        set((s) => {
          const mistakes = { ...s.mistakes }
          delete mistakes[id]
          return { mistakes }
        }),
      clearMistakes: () => set({ mistakes: {} }),
      recordCheckpoint: (level, percent, passed) =>
        set((s) => {
          const prev = s.checkpoints[level]
          const record: CheckpointRecord = {
            best: Math.max(prev?.best ?? 0, percent),
            passed: (prev?.passed ?? false) || passed,
            attempts: (prev?.attempts ?? 0) + 1,
            at: Date.now(),
          }
          const next = LEVELS[LEVELS.indexOf(level) + 1]
          const unlocked = passed && next && !s.unlocked.includes(next) ? [...s.unlocked, next] : s.unlocked
          return { checkpoints: { ...s.checkpoints, [level]: record }, unlocked }
        }),
      recordConj: (key, correct) =>
        set((s) => {
          const prev = s.conj[key] ?? { right: 0, wrong: 0 }
          return { conj: { ...s.conj, [key]: { right: prev.right + (correct ? 1 : 0), wrong: prev.wrong + (correct ? 0 : 1) } } }
        }),
      unlock: (levels) => set((s) => ({ unlocked: [...new Set([...s.unlocked, ...levels])] })),
      markDone: (key, score) =>
        set((s) => {
          const prev = s.done[key]
          const best = score === undefined ? prev?.score : Math.max(score, prev?.score ?? 0)
          return { done: { ...s.done, [key]: best === undefined ? { at: Date.now() } : { at: Date.now(), score: best } } }
        }),
      replace: (state) => set({ ...EMPTY_PROGRESS, ...state }),
      reset: () => set({ ...EMPTY_PROGRESS }),
    }),
    { name: PROGRESS_KEY, version: 1 },
  ),
)

export function pickProgress(s: ProgressState): ProgressState {
  const { cards, mistakes, days, checkpoints, unlocked, conj, done } = s
  return { cards, mistakes, days, checkpoints, unlocked, conj: conj ?? {}, done: done ?? {} }
}
