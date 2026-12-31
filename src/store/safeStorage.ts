import { create } from 'zustand'

/** True while a write to localStorage is failing (full, disabled, private mode): progress then lives in memory only. */
export const useStorageStatus = create<{ failing: boolean }>()(() => ({ failing: false }))
const setFailing = (failing: boolean) => {
  if (useStorageStatus.getState().failing !== failing) useStorageStatus.setState({ failing })
}

const memory = new Map<string, string>()
/** Names whose newest value could not be written: what is in localStorage is older than what is in memory. */
const unsaved = new Set<string>()

// Reading `localStorage` itself can throw (storage blocked), so every access is guarded.
const ls = (): Storage | undefined => {
  try {
    return globalThis.localStorage ?? (globalThis as { window?: Window }).window?.localStorage
  } catch {
    return undefined
  }
}

/** localStorage that never throws: failures are remembered in memory and raise the warning flag. */
export interface SyncStorage {
  getItem: (name: string) => string | null
  setItem: (name: string, value: string) => void
  removeItem: (name: string) => void
}
export const safeStorage: SyncStorage = {
  getItem: (name) => {
    // Reading a save again (another tab, lib/stepDays.ts) must not bring back the state from before the storage was full.
    if (unsaved.has(name)) return memory.get(name) ?? null
    try {
      const v = ls()?.getItem(name)
      if (v !== undefined) return v ?? memory.get(name) ?? null
    } catch {
      /* fall through to memory */
    }
    setFailing(true)
    return memory.get(name) ?? null
  },
  setItem: (name, value) => {
    memory.set(name, value)
    try {
      const s = ls()
      if (!s) throw new Error('no storage')
      s.setItem(name, value)
      unsaved.delete(name)
      setFailing(unsaved.size > 0)
    } catch {
      unsaved.add(name)
      setFailing(true)
    }
  },
  removeItem: (name) => {
    memory.delete(name)
    unsaved.delete(name)
    try {
      ls()?.removeItem(name)
    } catch {
      setFailing(true)
    }
  },
}

/** Re-read a store when another tab writes its key, or when this tab becomes visible again (two tabs must not overwrite each other). */
export function syncAcrossTabs(key: string, rehydrate: () => unknown, onVisible = false) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
  window.addEventListener('storage', (e) => {
    if ((e as StorageEvent).key === key) void rehydrate()
  })
  if (onVisible && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void rehydrate()
    })
  }
}
