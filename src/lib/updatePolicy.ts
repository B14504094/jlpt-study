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
