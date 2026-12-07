import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'

// Offline support. A new version is never applied by itself: reloading in the middle of a checkpoint,
// mock exam or practice session used to restart it. Instead the app shows an "Update available" button;
// the page reloads only when the learner presses it, and in-progress tests resume after the reload
// (see resume.ts).

let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined
let available = false
const listeners = new Set<() => void>()

export function startServiceWorker(): void {
  updateSW = registerSW({
    immediate: true,
    // A tab left open for days still looks for a new version once an hour.
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update().catch(() => {}), 60 * 60 * 1000)
    },
    onNeedRefresh() {
      available = true
      for (const l of listeners) l()
    },
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useUpdateAvailable(): boolean {
  return useSyncExternalStore(subscribe, () => available, () => false)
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
