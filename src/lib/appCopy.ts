/**
 * Is the app itself (and N5, which is saved with it) on this device, and does this page read that copy? The service worker
 * saves them when it installs, on the first visit, and then takes over the page that installed it (vite.config.ts,
 * `clientsClaim`): from then on the page works without a connection. Before 30 December 2026 it did so only after a reload,
 * and a lesson opened offline on the first visit did not load.
 */

/** What a page asks its service worker for when it is not served by it (it was reloaded past the saved copy, with Ctrl+F5). */
export const CLAIM = 'CLAIM'
/** Its answer: a line of the service worker (scripts/vite-offline.ts). */
export const claimWorker = `\nself.addEventListener('message',(e)=>{if(e.data&&e.data.type==='${CLAIM}')e.waitUntil(self.clients.claim())})\n`

/** How long a service worker that is ready may take to take over the page. */
const CLAIM_MS = 10_000

/** The parts of the browser's service worker objects that are used (fakes in the tests). */
export interface Workerish extends EventTarget {
  state: string
  postMessage(message: unknown): void
}
export interface Registrationish {
  installing: Workerish | null
  waiting: Workerish | null
  active: Workerish | null
}
export interface Containerish extends EventTarget {
  controller: unknown
}

/** Resolves to true once this page is served from the saved copy; to false when it could not be saved. */
export function appSaved(sw: Containerish, reg: Registrationish | undefined, ms = CLAIM_MS): Promise<boolean> {
  if (sw.controller) return Promise.resolve(true)
  if (!reg) return Promise.resolve(false)
  return new Promise((ok) => {
    const worker = reg.installing ?? reg.waiting ?? reg.active
    let timer: ReturnType<typeof setTimeout> | undefined
    let asked = false
    const done = (saved: boolean) => {
      clearTimeout(timer)
      sw.removeEventListener('controllerchange', look)
      worker?.removeEventListener('statechange', look)
      ok(saved)
    }
    const look = () => {
      if (sw.controller) return done(true)
      // Not every file came (or there was no room for them).
      if (!worker || worker.state === 'redundant') return done(false)
      if (worker.state === 'activated' && !asked) {
        asked = true
        worker.postMessage({ type: CLAIM })
        timer = setTimeout(() => done(!!sw.controller), ms)
      }
    }
    sw.addEventListener('controllerchange', look)
    worker?.addEventListener('statechange', look)
    look()
  })
}

let settle: (reg: ServiceWorkerRegistration | undefined) => void = () => {}
const first = new Promise<ServiceWorkerRegistration | undefined>((ok) => (settle = ok))
/** Called once by lib/pwa.ts: the browser has accepted the service worker, or not (then without one). */
export const registered = (reg?: ServiceWorkerRegistration): void => settle(reg)

const inBrowser = () => 'caches' in globalThis && !!navigator.serviceWorker
/** Whether this browser keeps an offline copy at all: not in a private window of some, or when it is blocked. */
export const keepsCopies = async (): Promise<boolean> => inBrowser() && (!!navigator.serviceWorker.controller || !!(await first))

/** Is it saved now? */
export const appIsSaved = async (): Promise<boolean> => !!navigator.serviceWorker.controller && (await caches.keys()).some((name) => name.includes('precache'))

/** Waits until it is; begins again when an earlier try was given up. */
export async function saveApp(): Promise<boolean> {
  const reg = await first
  const given = !!reg && !reg.installing && !reg.waiting && !reg.active
  return appSaved(navigator.serviceWorker, given ? await navigator.serviceWorker.register(reg.scope + 'sw.js', { scope: reg.scope }).catch(() => undefined) : reg)
}
