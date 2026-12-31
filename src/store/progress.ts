import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { migrateMovedIds, migrateProgress } from '../data/movedIds.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { ExportSchema } from '../lib/backup.ts'
import { afterOpening } from '../lib/lastLevel.ts'
import { NEW_PARTS } from '../lib/path.ts'
import { dayKey, dayNumber, review, type Card, type DailyRound, type Grade } from '../lib/srs.ts'
import type { StepDays } from '../lib/stepDays.ts'
import { safeStorage, syncAcrossTabs, type SyncStorage } from './safeStorage.ts'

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
  /** `t`: the kind of question the item was last missed in (practiceTypes.ts), for weighting practice. */
  mistakes: Record<string, { n: number; at: number; t?: string }>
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
  /**
   * Study-path steps the learner skipped, keyed `<level>:<step key>` (lib/path.ts skipKey), with the time.
   * A skipped step counts as complete until the learner unskips it; finishing it for real removes the entry.
   * 0, -1 or -2 instead of a time: the path changed behind the learner (lib/path.ts NEW_BEHIND).
   */
  skipped: Record<string, number>
  /** Best speed-round score per lesson, keyed `<level>:<vocab|kanji>:<lesson>` (lib/speedRound.ts speedKey). */
  speed: Record<string, number>
  /** The level of the lesson or path step studied last: the one Home shows (lib/homeLevel.ts). */
  last?: Level
  /** The day each study-path step was first finished for real (lib/stepDays.ts), for the estimate of when a level is finished. */
  stepDays?: StepDays
  /** Today's round of reviews (or that of the last day with one). */
  round?: DailyRound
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
  skipped: {},
  speed: {},
  last: undefined,
  stepDays: undefined,
  round: undefined,
}

interface ProgressActions {
  /** Record one answer for each item: updates SRS, the streak and the mistakes list. `level`: in a lesson of it; `round`: in the daily round of reviews. */
  answer: (itemIds: string[], grade: Grade, opts?: { clearMistake?: boolean; kind?: string; level?: Level; round?: boolean }) => void
  /** A lesson or path step of this level was studied (not a review or a quiz, which mix levels). */
  studied: (level: Level) => void
  /** Count a day of study without touching the cards (a test, a reading or listening item). */
  touchDay: (n?: number) => void
  addMistakes: (itemIds: string[], kind?: string) => void
  removeMistake: (id: string) => void
  clearMistakes: () => void
  recordCheckpoint: (level: Level, percent: number, passed: boolean) => void
  /** Count one conjugation answer for a form. */
  recordConj: (key: string, correct: boolean) => void
  unlock: (levels: Level[]) => void
  /** Mark an activity finished; keeps the best score. */
  markDone: (key: string, score?: number) => void
  /** Skip a study-path step (it counts as complete), or take the skip back. */
  skipStep: (...keys: string[]) => void
  /** Keeps a speed-round score when it beats the lesson's best. */
  recordSpeed: (key: string, score: number) => void
  unskipStep: (...keys: string[]) => void
  /** Keep the days of steps finished for real. A day that is there stays: it is the first one. */
  keepStepDays: (found: StepDays) => void
  /** The daily round of reviews was finished. */
  finishRound: () => void
  replace: (state: ProgressState) => void
  reset: () => void
}

export const PROGRESS_KEY = 'jlpt.progress.v1'

const FIELDS = ['cards', 'mistakes', 'days', 'checkpoints', 'unlocked', 'conj', 'done', 'skipped', 'speed', 'last', 'stepDays', 'round'] as const
const RECORD_FIELDS = new Set<string>(['cards', 'mistakes', 'days', 'checkpoints', 'conj', 'done', 'skipped', 'speed', 'stepDays'])

/** The fields of a saved state that pass the same checks as an imported file; the rest fall back to empty. */
function validFields(saved: unknown): { good: Partial<ProgressState>; bad: boolean } {
  const src = saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {}
  const shape = ExportSchema.shape.progress.shape
  const good: Record<string, unknown> = {}
  let bad = typeof saved !== 'object' || saved === null
  for (const k of FIELDS) {
    const r = shape[k].safeParse(src[k])
    if (r.success) good[k] = r.data
    else if (src[k] !== undefined) {
      bad = true
      // A record with one bad entry keeps its good entries: one odd card must not wipe all the others.
      const value = src[k]
      if (RECORD_FIELDS.has(k) && value && typeof value === 'object' && !Array.isArray(value)) {
        const kept = Object.entries(value).filter(([id, v]) => shape[k].safeParse({ [id]: v }).success)
        good[k] = Object.fromEntries(kept)
      } else if (k === 'unlocked' && Array.isArray(value)) {
        good[k] = value.filter((l) => (LEVELS as readonly unknown[]).includes(l))
      }
    }
  }
  return { good: good as Partial<ProgressState>, bad }
}

const roundOf = (r: DailyRound | undefined, day: string): DailyRound => (r?.day === day ? r : { day, n: 0 })

const backedUp = new Set<string>()

/** Keep the raw text of a save we cannot use, so it is not lost when the store writes over it. */
function backupRaw(raw: string) {
  // The store reads the save more than once (load, rehydrate): one copy is enough.
  if (backedUp.has(raw)) return
  backedUp.add(raw)
  try {
    const key = `${PROGRESS_KEY}.backup-${new Date().toISOString()}`
    if (safeStorage.getItem(key) === null) safeStorage.setItem(key, raw)
  } catch {
    /* nothing more to do */
  }
}

// Unreadable or wrong-shape saves are backed up before the store replaces them.
const guardedStorage: SyncStorage = {
  ...safeStorage,
  getItem: (name) => {
    const raw = safeStorage.getItem(name)
    if (raw === null) return null
    try {
      const parsed = JSON.parse(raw) as { state?: unknown; version?: unknown }
      if (typeof parsed !== 'object' || parsed === null || validFields(parsed.state).bad) backupRaw(raw)
    } catch {
      backupRaw(raw)
      return null
    }
    return raw
  },
}

export const useProgress = create<ProgressState & ProgressActions>()(
  persist(
    (set, get) => ({
      ...EMPTY_PROGRESS,
      answer: (itemIds, grade, opts) =>
        set((s) => {
          const today = dayNumber()
          const key = dayKey()
          const cards = { ...s.cards }
          const mistakes = { ...s.mistakes }
          for (const id of itemIds) {
            // A card moves on at most once per due date: a correct answer to a card that is not due
            // (it was met earlier today, or is not yet due) only counts for the day and the mistakes.
            const card = cards[id]
            if (!(grade >= 3 && card && card.due > today)) cards[id] = review(card, grade, today)
            if (grade < 3) mistakes[id] = { n: (mistakes[id]?.n ?? 0) + 1, at: Date.now(), ...(opts?.kind && { t: opts.kind }) }
            else if (opts?.clearMistake) delete mistakes[id]
          }
          return { cards, mistakes, days: { ...s.days, [key]: (s.days[key] ?? 0) + 1 }, ...(opts?.level && { last: opts.level }), ...(opts?.round && { round: { ...roundOf(s.round, key), n: roundOf(s.round, key).n + 1 } }) }
        }),
      studied: (level) => {
        if (get().last !== level) set({ last: level })
      },
      touchDay: (n = 1) =>
        set((s) => {
          const key = dayKey()
          return { days: { ...s.days, [key]: (s.days[key] ?? 0) + n } }
        }),
      addMistakes: (itemIds, kind) =>
        set((s) => {
          const mistakes = { ...s.mistakes }
          for (const id of itemIds) mistakes[id] = { n: (mistakes[id]?.n ?? 0) + 1, at: Date.now(), ...(kind && { t: kind }) }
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
          const opened = passed && next && !s.unlocked.includes(next) ? [next] : []
          return { checkpoints: { ...s.checkpoints, [level]: record }, unlocked: [...s.unlocked, ...opened], last: afterOpening(s.last, opened) }
        }),
      recordConj: (key, correct) =>
        set((s) => {
          const prev = s.conj[key] ?? { right: 0, wrong: 0 }
          return { conj: { ...s.conj, [key]: { right: prev.right + (correct ? 1 : 0), wrong: prev.wrong + (correct ? 0 : 1) } } }
        }),
      unlock: (levels) =>
        set((s) => ({ unlocked: [...new Set([...s.unlocked, ...levels])], last: afterOpening(s.last, levels.filter((l) => !s.unlocked.includes(l))) })),
      markDone: (key, score) =>
        set((s) => {
          const prev = s.done[key]
          const best = score === undefined ? prev?.score : Math.max(score, prev?.score ?? 0)
          const done = { ...s.done, [key]: best === undefined ? { at: Date.now() } : { at: Date.now(), score: best } }
          // A finished topic page that got new sections is not marked 「新」 any more.
          const step = key.replace(/^(topic:.+):(N\d)$/, '$2:$1')
          if (s.skipped[step] !== NEW_PARTS) return { done }
          const skipped = { ...s.skipped }
          delete skipped[step]
          return { done, skipped }
        }),
      skipStep: (...keys) => set((s) => ({ skipped: { ...s.skipped, ...Object.fromEntries(keys.map((k) => [k, Date.now()])) } })),
      recordSpeed: (key, score) => set((s) => (score > (s.speed?.[key] ?? 0) ? { speed: { ...s.speed, [key]: score } } : {})),
      unskipStep: (...keys) =>
        set((s) => {
          if (!keys.some((k) => k in s.skipped)) return {}
          const skipped = { ...s.skipped }
          for (const k of keys) delete skipped[k]
          return { skipped }
        }),
      keepStepDays: (found) => set((s) => ({ stepDays: { ...found, ...s.stepDays } })),
      finishRound: () => set((s) => ({ round: { ...roundOf(s.round, dayKey()), done: true } })),
      replace: (state) => set({ ...EMPTY_PROGRESS, ...state }),
      reset: () => set({ ...EMPTY_PROGRESS }),
    }),
    {
      name: PROGRESS_KEY,
      // Version 2: the N5 Sentence basics topic was split; version 3: the conjugation lessons and the review
      // steps; version 4: the long topics were split; version 5: the kanji no word uses left the numbered lessons
      // (data/movedIds.ts); version 6: the level studied last; version 7: chapters changed their places on the path;
      // version 8: new chapters joined it; versions 9 and 10: new points in grammar lessons.
      // A later bump must convert here as well instead of dropping the save.
      version: 10,
      storage: createJSONStorage(() => guardedStorage),
      migrate: (state, version) => migrateProgress((state ?? {}) as ProgressState, version) as ProgressState,
      // Ids of items that moved to another level are renamed on load (data/movedIds.ts).
      merge: (saved, current) => ({ ...current, ...migrateMovedIds(validFields((saved as { cards?: unknown } | null) ?? {}).good) }),
    },
  ),
)

syncAcrossTabs(PROGRESS_KEY, () => useProgress.persist.rehydrate(), true)

export function pickProgress(s: ProgressState): ProgressState {
  const { cards, mistakes, days, checkpoints, unlocked, conj, done, skipped, speed, last, stepDays, round } = s
  return { cards, mistakes, days, checkpoints, unlocked, conj: conj ?? {}, done: done ?? {}, skipped: skipped ?? {}, speed: speed ?? {}, last, stepDays, round }
}
