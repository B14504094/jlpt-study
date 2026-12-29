import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { registered, saveApp } from './appCopy.ts'
import { mayApplyUnasked, runUpdateCheck, shouldRecheck, type UpdateCheck } from './updatePolicy.ts'

// Offline support. A new version is not applied in the middle of anything: reloading during a checkpoint,
// mock exam or practice session used to restart it. Instead the app shows an "Update" bar under the header;
// the page reloads when the learner presses it, and in-progress tests resume after the reload
// (see resume.ts). The one exception is a new version found right after the page opened, before the learner
// has done anything: it is applied at once (updatePolicy.ts), so a returning learner is not left on the
// version saved on the device.

let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined
let registration: ServiceWorkerRegistration | undefined
let available = false
const listeners = new Set<() => void>()

const loadedAt = performance.now()
let interacted = false
const AUTO_KEY = 'jlpt.autoUpdate'
const appliedBefore = (): boolean => {
  try {
    return sessionStorage.getItem(AUTO_KEY) !== null
  } catch {
    // No session storage: never reload unasked, the bar is shown instead.
    return true
  }
}

export function startServiceWorker(): void {
  const mark = () => {
    interacted = true
  }
  for (const type of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const) {
    window.addEventListener(type, mark, { once: true, passive: true, capture: true })
  }
  updateSW = registerSW({
    immediate: true,
    onRegisterError: () => registered(),
    onRegisteredSW(_url, reg) {
      registered(reg)
      if (!reg) return
      // The first visit, or a page that was reloaded past the saved copy: it is served from the copy as soon as there is one.
      void saveApp()
      registration = reg
      let lastCheck = Date.now()
      const check = () => {
        lastCheck = Date.now()
        void reg.update().catch(() => {})
      }
      // A tab left open for days still looks for a new version once an hour,
      setInterval(check, 60 * 60 * 1000)
      // and when the learner comes back to it from another tab or app.
      document.addEventListener('visibilitychange', () => {
        if (shouldRecheck(!document.hidden, Date.now() - lastCheck)) check()
      })
    },
    onNeedRefresh() {
      if (mayApplyUnasked({ sinceLoad: performance.now() - loadedAt, interacted, appliedBefore: appliedBefore() })) {
        try {
          sessionStorage.setItem(AUTO_KEY, String(Date.now()))
        } catch {
          // appliedBefore() was false, so storage works; nothing to do
        }
        applyUpdate()
        return
      }
      markAvailable()
    },
  })
}

function markAvailable(): void {
  if (available) return
  available = true
  for (const l of listeners) l()
}

/**
 * The "Check for updates" button (Settings, About): looks for a new version now. When one is found and
 * downloaded, the update bar shows, as it does for an update found by the hourly check.
 */
export async function checkForUpdate(): Promise<UpdateCheck> {
  if (available) return 'available'
  const result = await runUpdateCheck(registration)
  if (result === 'available') markAvailable()
  return result
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useUpdateAvailable(): boolean {
  return useSyncExternalStore(subscribe, () => available, () => false)
}

/** A new version is downloaded and waits: the files this version needs may be gone from the server. */
export const updateWaiting = (): boolean => !!registration?.waiting

/** Get a page that did not load by starting anew, with the new version when there is one. */
export function reloadPage(): void {
  if (updateWaiting()) applyUpdate()
  else window.location.reload()
}

let reloading = false
function reloadOnce(): void {
  if (reloading) return
  reloading = true
  window.location.reload()
}

export function applyUpdate(): void {
  // The plugin reloads only for an update it found itself; an update found by the browser or another tab
  // would activate without a reload. So reload as soon as the new version takes control, and in any case
  // after a few seconds (the test resumes either way).
  navigator.serviceWorker?.addEventListener('controllerchange', reloadOnce, { once: true })
  if (updateSW) void updateSW(true)
  setTimeout(reloadOnce, updateSW ? 4000 : 0)
}
