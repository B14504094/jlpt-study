/**
 * Sentence basics was split: its polite-vs-plain part is now the "Polite and plain style" topic, later in
 * the N5 path. A learner who finished (or skipped) Sentence basics before the split keeps both steps done.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'

const OLD = 'topic:sentence-basics:N5'
const NEW = 'topic:polite-plain:N5'
const empty = { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [], conj: {}, done: {}, skipped: {} }

describe('the Sentence basics split keeps saved progress', () => {
  const store = new Map<string, string>()
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
  beforeEach(() => {
    store.clear()
    vi.resetModules()
    vi.stubGlobal('localStorage', fake)
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: fake }))
  })

  it('a save from before the split marks the new topic done too', async () => {
    const save = { version: 1, state: { done: { [OLD]: { at: 5, score: 90 } }, skipped: { 'N5:topic:sentence-basics': 6 } } }
    store.set('jlpt.progress.v1', JSON.stringify(save))
    const { useProgress } = await import('../src/store/progress.ts')
    const s = useProgress.getState()
    expect(s.done[NEW]).toEqual({ at: 5, score: 90 })
    expect(s.done[OLD]).toEqual({ at: 5, score: 90 })
    expect(s.skipped['N5:topic:polite-plain']).toBe(6)
  })

  it('a save made after the split is left alone', async () => {
    store.set('jlpt.progress.v1', JSON.stringify({ version: 2, state: { done: { [OLD]: { at: 5 } } } }))
    const { useProgress } = await import('../src/store/progress.ts')
    expect(useProgress.getState().done[NEW]).toBeUndefined()
  })

  it('an old backup gets the new topic; a new backup round-trips unchanged', () => {
    const old = { app: 'jlpt-study', version: 1, exportedAt: 'x', progress: { ...empty, done: { [OLD]: { at: 3 } } } }
    expect(parseExport(JSON.stringify(old))?.progress.done[NEW]).toEqual({ at: 3 })
    const fresh = buildExport({ ...empty, done: { [OLD]: { at: 3 } } } as never, DEFAULT_SETTINGS)
    expect(fresh.version).toBe(10)
    expect(parseExport(JSON.stringify(fresh))?.progress.done[NEW]).toBeUndefined()
  })
})
