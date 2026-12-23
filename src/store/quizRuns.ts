import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

// Custom quizzes that were started and not finished, saved after every answer so they can be left and picked up
// later, on this device. The list (what Home shows) is small and has one entry per quiz; the answers of each quiz
// are under a key of their own, so an answer does not write the other quizzes again. The questions are not saved:
// the quiz's link makes the same ones (lib/quizDeck.ts). Home imports this file, so it must not import the quiz code.

export interface QuizRun {
  id: string
  /** The quiz's address in the app (`/quiz/take/…?…`): its selection and seed. */
  path: string
  mode: 'practice' | 'test'
  /** null: left while there was still an endless mode; known again once it is picked up. */
  total: number | null
  answered: number
  at: number
  /** The wrong ones of a quiz, asked again. */
  retry?: boolean
  /** Its entry in Recent quizzes, which gets the score. */
  recentId?: string
  /** Test mode: seconds left on the clock, and the question on the screen. */
  left?: number
  current?: string
}

/** Item, type and answer: right (true), wrong (false) or skipped (null) in Practice, what was chosen or typed in a test. */
export interface SavedAnswer {
  id: string
  type: string
  a: boolean | number | string | null
  /** Test mode: tells whether the question is still the one that was answered. */
  fp?: string
}

export interface SavedAnswers {
  answers: SavedAnswer[]
  /** The questions of a retry. */
  only?: { id: string; type: string; source: string }[]
}

/** Unfinished quizzes kept; starting one more forgets the oldest. */
export const MAX_RUNS = 5
export const RUNS_KEY = 'jlpt.quizRuns.v1'
const RUNS_VERSION = 1
const answersKey = (id: string) => `jlpt.quizRun:${id}`

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isCount = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0

/** The address a quiz is kept under: an old link to endless mode is the same quiz as one that goes through all. */
export const runPath = (path: string) => path.replace(/([?&]n=)endless(?=&|$)/, '$1all')

/** Keep the entries that make sense (an old or hand-edited save must not break Home). */
export function cleanRuns(saved: unknown): QuizRun[] {
  const list = isObject(saved) && Array.isArray(saved.runs) ? (saved.runs as unknown[]) : []
  return list
    .filter(
      (r): r is QuizRun & Record<string, unknown> =>
        isObject(r) &&
        typeof r.id === 'string' &&
        typeof r.path === 'string' &&
        r.path.startsWith('/quiz/take/') &&
        (r.mode === 'practice' || r.mode === 'test') &&
        (r.total === null || isCount(r.total)) &&
        isCount(r.answered) &&
        typeof r.at === 'number',
    )
    .map((r) => ({
      id: r.id,
      path: runPath(r.path),
      mode: r.mode,
      total: r.total,
      answered: r.answered,
      at: r.at,
      ...(r.retry === true && { retry: true }),
      ...(typeof r.recentId === 'string' && { recentId: r.recentId }),
      ...(isCount(r.left) && { left: r.left }),
      ...(typeof r.current === 'string' && { current: r.current }),
    }))
    .slice(0, MAX_RUNS)
}

/**
 * Endless mode asked everything again and again; a later round marked its items `~1`, `~2` … Now a quiz goes through
 * everything once, so one that is past its first round is over: its score is that of the first round. (Of a retry,
 * each item counts once too.) One still in its first round goes on as it is.
 */
export function endRounds(run: QuizRun, saved: SavedAnswers): { run: QuizRun; saved: SavedAnswers } | undefined {
  const later = (x: { id: string }) => /~\d+$/.test(x.id)
  if (!saved.answers.some(later) && !saved.only?.some(later)) return undefined
  if (!saved.only) {
    const answers = saved.answers.filter((x) => !later(x))
    return { run: { ...run, total: answers.length, answered: answers.length }, saved: { answers } }
  }
  const once = <T extends { id: string }>(list: T[]): T[] => {
    const seen = new Set<string>()
    return list.map((x) => ({ ...x, id: x.id.replace(/~\d+$/, '') })).filter((x) => !seen.has(x.id) && seen.add(x.id))
  }
  const only = once(saved.only)
  const answers = once(saved.answers)
  return { run: { ...run, total: only.length, answered: answers.length }, saved: { answers, only } }
}

/** The saved list, with the endless quizzes that are past their first round ended (and saved so). */
function loadRuns(saved: unknown): QuizRun[] {
  const ended: { id: string; saved: SavedAnswers }[] = []
  const runs = cleanRuns(saved).map((run) => {
    // Most saves have no such mark, and need not be read here.
    if (!safeStorage.getItem(answersKey(run.id))?.includes('~')) return run
    const end = endRounds(run, readAnswers(run.id))
    if (!end) return run
    ended.push({ id: run.id, saved: end.saved })
    return end.run
  })
  if (ended.length) {
    // The list first: the marks in the answers go last, so a save cut short is done again the next time.
    safeStorage.setItem(RUNS_KEY, JSON.stringify({ state: { runs }, version: RUNS_VERSION }))
    for (const x of ended) safeStorage.setItem(answersKey(x.id), JSON.stringify(x.saved))
  }
  return runs
}

interface QuizRunsStore {
  /** The latest first. */
  runs: QuizRun[]
  /** Save where a quiz is; it becomes the latest. */
  save: (run: Omit<QuizRun, 'at'>, answers?: SavedAnswers) => void
  /** A quiz that was finished or given up. */
  remove: (id: string) => void
}

export const useQuizRuns = create<QuizRunsStore>()(
  persist(
    (set, get) => ({
      runs: [],
      save: (run, answers) => {
        if (answers) safeStorage.setItem(answersKey(run.id), JSON.stringify(answers))
        // One per quiz: starting it over replaces it.
        const others = get().runs.filter((r) => r.id !== run.id)
        const kept = others.filter((r) => r.path !== run.path).slice(0, MAX_RUNS - 1)
        for (const r of others) if (!kept.includes(r)) safeStorage.removeItem(answersKey(r.id))
        set({ runs: [{ ...run, at: Date.now() }, ...kept] })
      },
      remove: (id) => {
        safeStorage.removeItem(answersKey(id))
        if (get().runs.some((r) => r.id === id)) set((s) => ({ runs: s.runs.filter((r) => r.id !== id) }))
      },
    }),
    {
      name: RUNS_KEY,
      version: RUNS_VERSION,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ runs: s.runs }),
      merge: (saved, current) => ({ ...current, runs: loadRuns(saved) }),
    },
  ),
)

syncAcrossTabs(RUNS_KEY, () => useQuizRuns.persist.rehydrate())

export const newRunId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`

/** The answers of an unfinished quiz; none when they are missing or damaged. */
export function readAnswers(id: string): SavedAnswers {
  try {
    const saved: unknown = JSON.parse(safeStorage.getItem(answersKey(id)) ?? 'null')
    if (!isObject(saved) || !Array.isArray(saved.answers)) return { answers: [] }
    const named = (x: unknown): x is { id: string; type: string } & Record<string, unknown> => isObject(x) && typeof x.id === 'string' && typeof x.type === 'string'
    const answers = (saved.answers as unknown[]).filter(named).filter((x) => x.a === null || ['boolean', 'number', 'string'].includes(typeof x.a)) as unknown as SavedAnswer[]
    const only = Array.isArray(saved.only) ? ((saved.only as unknown[]).filter(named).filter((x) => typeof x.source === 'string') as unknown as SavedAnswers['only']) : undefined
    return { answers, ...(only?.length && { only }) }
  } catch {
    return { answers: [] }
  }
}
