// When a new version of the site may be applied without asking (see pwa.ts).
//
// A learner who comes back to the site is first shown the version saved on the device; the new one is
// downloaded in the background. Applying it reloads the page, so it is done unasked only while the
// learner cannot be in the middle of anything: shortly after the page opened and before the first
// click, key, touch or scroll, and only once per tab (a reload that did not bring the new version must
// not be tried again and again). In every other case the "Update" bar is shown instead.

/** How long after the page opened an update may still be applied unasked. */
export const QUIET_START_MS = 20_000

/** How often a tab that comes back from the background looks for a new version. */
export const RECHECK_MS = 10 * 60 * 1000

export interface UpdateMoment {
  /** Milliseconds since the page opened. */
  sinceLoad: number
  /** The learner has clicked, typed, touched or scrolled since the page opened. */
  interacted: boolean
  /** An update was already applied unasked in this tab. */
  appliedBefore: boolean
}

export function mayApplyUnasked(m: UpdateMoment): boolean {
  return !m.interacted && !m.appliedBefore && m.sinceLoad <= QUIET_START_MS
}

/** A tab that becomes visible again looks for a new version, unless it looked a short while ago. */
export function shouldRecheck(visible: boolean, sinceLastCheck: number): boolean {
  return visible && sinceLastCheck >= RECHECK_MS
}

/**
 * What the "Check for updates" button found:
 * - available: a new version is downloaded and waiting (the update bar shows);
 * - downloading: a new version is still being saved for offline use after `waitMs`;
 * - current: the site has not changed;
 * - offline: the check (or the download) failed, usually no connection;
 * - unsupported: no service worker (the browser does not keep an offline copy, or blocks it).
 */
export type UpdateCheck = 'available' | 'downloading' | 'current' | 'offline' | 'unsupported'

/** The parts of a ServiceWorker / ServiceWorkerRegistration the check uses (fakes in the tests). */
export interface WorkerLike {
  state: string
  addEventListener(type: 'statechange', listener: () => void): void
  removeEventListener(type: 'statechange', listener: () => void): void
}
export interface RegistrationLike {
  installing: WorkerLike | null
  waiting: WorkerLike | null
  update(): Promise<unknown>
}

/** How long the button waits for a new version to finish downloading before saying it is still downloading. */
export const INSTALL_WAIT_MS = 60_000

export async function runUpdateCheck(reg: RegistrationLike | undefined, waitMs = INSTALL_WAIT_MS): Promise<UpdateCheck> {
  if (!reg) return 'unsupported'
  if (reg.waiting) return 'available'
  try {
    // Fetches the service worker script again; a changed script starts installing the new version.
    await reg.update()
  } catch {
    return 'offline'
  }
  if (reg.waiting) return 'available'
  const sw = reg.installing
  if (!sw) return 'current'
  return new Promise<UpdateCheck>((resolve) => {
    const finish = (result: UpdateCheck) => {
      clearTimeout(timer)
      sw.removeEventListener('statechange', onChange)
      resolve(result)
    }
    const onChange = () => {
      if (sw.state === 'installed' || sw.state === 'activating' || sw.state === 'activated') finish('available')
      // A download that failed half-way (connection lost) discards the new version.
      else if (sw.state === 'redundant') finish('offline')
    }
    const timer = setTimeout(() => finish('downloading'), waitMs)
    sw.addEventListener('statechange', onChange)
    onChange()
  })
}
