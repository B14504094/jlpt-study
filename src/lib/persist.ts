// Keeping saved progress: browsers may clear a site's storage (Safari on iPhone and iPad after 7 days
// without a visit, other browsers when space runs low) unless the storage is "persistent" or the site
// was added to the home screen. The app asks for persistent storage once the learner has progress to
// lose (Firefox asks the user, so not on the first visit), and otherwise shows a tip on the home page:
// add the site to the home screen and export a backup.
import { create } from 'zustand'
import { safeStorage } from '../store/safeStorage.ts'

export type Persistence = 'unknown' | 'persisted' | 'not-persisted' | 'unsupported'

export const usePersistence = create<{ status: Persistence }>()(() => ({ status: 'unknown' }))
const set = (status: Persistence): Persistence => {
  usePersistence.setState({ status })
  return status
}

type StorageManagerLike = { persisted?: () => Promise<boolean>; persist?: () => Promise<boolean> }

/** Whether storage is already persistent; never asks the user. */
export async function checkPersistence(storage: StorageManagerLike | undefined = globalThis.navigator?.storage): Promise<Persistence> {
  if (!storage?.persisted) return set('unsupported')
  try {
    return set((await storage.persisted()) ? 'persisted' : 'not-persisted')
  } catch {
    return set('unsupported')
  }
}

let asked = false
/** Ask for persistent storage (once per page load). */
export async function requestPersistence(storage: StorageManagerLike | undefined = globalThis.navigator?.storage): Promise<Persistence> {
  if (!storage?.persist || !storage.persisted) return set('unsupported')
  try {
    if (await storage.persisted()) return set('persisted')
    if (asked) return usePersistence.getState().status
    asked = true
    return set((await storage.persist()) ? 'persisted' : 'not-persisted')
  } catch {
    return set('unsupported')
  }
}

/** Opened from the home screen (an installed web app): Safari does not clear its storage after 7 days. */
export function isStandalone(): boolean {
  try {
    return globalThis.matchMedia?.('(display-mode: standalone)').matches === true || (globalThis.navigator as { standalone?: boolean } | undefined)?.standalone === true
  } catch {
    return false
  }
}

/** iPhone or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIOS(ua = globalThis.navigator?.userAgent ?? '', touchPoints = globalThis.navigator?.maxTouchPoints ?? 0): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && touchPoints > 1)
}

export const TIP_KEY = 'jlpt.persistTip.v1'
/** After "Got it" or an export from the tip, it comes back only after this long. */
export const TIP_QUIET_MS = 30 * 24 * 60 * 60 * 1000

export interface TipMoment {
  status: Persistence
  standalone: boolean
  /** The learner has learned a card or finished something: there is progress to lose. */
  hasProgress: boolean
  /** When the tip was last dismissed (ms), or null. */
  dismissedAt: number | null
  now: number
}

export function showPersistTip(m: TipMoment): boolean {
  if (m.status !== 'not-persisted' && m.status !== 'unsupported') return false
  if (m.standalone || !m.hasProgress) return false
  return m.dismissedAt === null || !(m.now - m.dismissedAt < TIP_QUIET_MS && m.now >= m.dismissedAt)
}

export function tipDismissedAt(): number | null {
  const v = Number(safeStorage.getItem(TIP_KEY))
  return Number.isFinite(v) && v > 0 ? v : null
}

export function dismissTip(now = Date.now()): void {
  safeStorage.setItem(TIP_KEY, String(now))
}
