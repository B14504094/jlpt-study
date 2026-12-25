// Regression tests for the storage findings (M-062, M-063, M-064, M-065, M-077).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
let failWrites = false
const fakeStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (failWrites) throw new DOMException('quota', 'QuotaExceededError')
    store.set(k, v)
  },
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
}
const win = Object.assign(new EventTarget(), { localStorage: fakeStorage })

beforeEach(() => {
  store.clear()
  failWrites = false
  vi.resetModules()
  vi.stubGlobal('localStorage', fakeStorage)
  vi.stubGlobal('window', win)
})

const KEY = 'jlpt.progress.v1'
const load = async () => (await import('../src/store/progress.ts')).useProgress
const backups = () => [...store.keys()].filter((k) => k.startsWith(`${KEY}.backup-`))
const save = (state: unknown) => store.set(KEY, JSON.stringify({ state, version: 1 }))

describe('progress store persistence', () => {
  it('answer() records cards and mistakes (M-065)', async () => {
    const p = await load()
    p.getState().answer(['a'], 1)
    p.getState().answer(['b'], 4)
    expect(Object.keys(p.getState().cards).sort()).toEqual(['a', 'b'])
    expect(p.getState().mistakes.a?.n).toBe(1)
    expect(p.getState().mistakes.b).toBeUndefined()
    p.getState().recordCheckpoint('N5', 90, true)
    expect(p.getState().checkpoints.N5?.passed).toBe(true)
    expect(p.getState().unlocked).toContain('N4')
    expect(JSON.parse(store.get(KEY)!).state.cards.a).toBeDefined()
  })

  it('answer() does not throw when storage is full, keeps state and raises the warning flag (M-077/M-062)', async () => {
    const p = await load()
    const { useStorageStatus } = await import('../src/store/safeStorage.ts')
    failWrites = true
    expect(() => p.getState().answer(['a'], 3)).not.toThrow()
    expect(() => p.getState().markDone('kana', 80)).not.toThrow()
    expect(p.getState().cards.a).toBeDefined()
    expect(p.getState().done.kana?.score).toBe(80)
    expect(useStorageStatus.getState().failing).toBe(true)
  })

  it('answers that could not be saved are not replaced when the older save is read again', async () => {
    const p = await load()
    p.getState().answer(['a'], 3)
    failWrites = true
    p.getState().answer(['b'], 3)
    await p.persist.rehydrate()
    expect(Object.keys(p.getState().cards).sort()).toEqual(['a', 'b'])
    // There is room again: everything is saved, and from then on what another tab saves counts.
    failWrites = false
    p.getState().answer(['c'], 3)
    const saved = JSON.parse(store.get(KEY)!)
    expect(Object.keys(saved.state.cards).sort()).toEqual(['a', 'b', 'c'])
    saved.state.cards.d = saved.state.cards.a
    store.set(KEY, JSON.stringify(saved))
    await p.persist.rehydrate()
    expect(Object.keys(p.getState().cards).sort()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('a wrong-shape save loads as empty progress and keeps a backup (M-063)', async () => {
    save({ cards: null })
    const p = await load()
    await p.persist.rehydrate()
    expect(p.getState().cards).toEqual({})
    expect(() => Object.keys(p.getState().cards)).not.toThrow()
    expect(backups().length).toBe(1)
    expect(store.get(backups()[0])).toContain('"cards":null')
  })

  it('a card with a high ease and one broken card do not wipe the other cards (M-079)', async () => {
    const card = (ef: number) => ({ ef, iv: 10, reps: 5, due: 100, lapses: 0 })
    save({ cards: { a: card(2.5), b: card(5.3), c: { ef: 'x' } }, unlocked: ['N5', 'N4', 'N9'] })
    const p = await load()
    await p.persist.rehydrate()
    expect(Object.keys(p.getState().cards).sort()).toEqual(['a', 'b'])
    expect(p.getState().unlocked).toEqual(['N5', 'N4'])
  })

  it('a corrupt save is backed up, not silently overwritten (M-063)', async () => {
    const raw = '{"state":{"cards":{"a":'
    store.set(KEY, raw)
    const p = await load()
    await p.persist.rehydrate()
    p.getState().answer(['x'], 3)
    expect(backups().length).toBe(1)
    expect(store.get(backups()[0])).toBe(raw)
  })

  it('a storage event from another tab is picked up (M-064)', async () => {
    const p = await load()
    expect(p.getState().cards).toEqual({})
    save({
      cards: { z: { ef: 2.5, iv: 1, reps: 1, due: 5, lapses: 0 } },
      mistakes: {},
      days: {},
      checkpoints: {},
      unlocked: ['N5'],
      conj: {},
      done: {},
    })
    const ev = Object.assign(new Event('storage'), { key: KEY })
    win.dispatchEvent(ev)
    await new Promise((r) => setTimeout(r, 10))
    expect(p.getState().cards.z).toBeDefined()
  })
})
