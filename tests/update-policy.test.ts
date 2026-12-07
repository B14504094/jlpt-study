import { describe, expect, it } from 'vitest'
import { QUIET_START_MS, RECHECK_MS, mayApplyUnasked, runUpdateCheck, shouldRecheck, type RegistrationLike, type WorkerLike } from '../src/lib/updatePolicy.ts'
import { BUILD_COMMIT, taipeiTime } from '../src/lib/version.ts'

/** A fake service worker whose state the test moves on. */
function worker(state: string) {
  const listeners = new Set<() => void>()
  const w: WorkerLike & { go(s: string): void } = {
    state,
    addEventListener: (_t, l) => void listeners.add(l),
    removeEventListener: (_t, l) => void listeners.delete(l),
    go(s) {
      w.state = s
      for (const l of [...listeners]) l()
    },
  }
  return w
}
/** A fake registration; `found` is the worker that update() starts installing (none: the site has not changed). */
function registration(opts: { waiting?: WorkerLike; found?: WorkerLike; fail?: boolean } = {}): RegistrationLike {
  const reg: RegistrationLike = {
    installing: null,
    waiting: opts.waiting ?? null,
    update: async () => {
      if (opts.fail) throw new TypeError('Failed to fetch')
      if (opts.found) reg.installing = opts.found
    },
  }
  return reg
}

describe('the "Check for updates" button', () => {
  it('says unsupported without a service worker', async () => {
    expect(await runUpdateCheck(undefined)).toBe('unsupported')
  })
  it('says up to date when the service worker script has not changed', async () => {
    expect(await runUpdateCheck(registration())).toBe('current')
  })
  it('says a new version is available when one is already waiting', async () => {
    expect(await runUpdateCheck(registration({ waiting: worker('installed') }))).toBe('available')
  })
  it('waits for a new version to finish downloading, then says it is available', async () => {
    const sw = worker('installing')
    const pending = runUpdateCheck(registration({ found: sw }))
    await Promise.resolve()
    sw.go('installed')
    expect(await pending).toBe('available')
  })
  it('says it could not check when offline, or when the download failed half-way', async () => {
    expect(await runUpdateCheck(registration({ fail: true }))).toBe('offline')
    const sw = worker('installing')
    const pending = runUpdateCheck(registration({ found: sw }))
    await Promise.resolve()
    sw.go('redundant')
    expect(await pending).toBe('offline')
  })
  it('says it is still downloading when the download takes longer than the wait', async () => {
    expect(await runUpdateCheck(registration({ found: worker('installing') }), 10)).toBe('downloading')
  })
})

describe('the build version', () => {
  it('shows the build time in Taipei time (UTC+8)', () => {
    expect(taipeiTime('2026-12-07T09:30:12.345Z')).toBe('2026-12-07 17:30')
    expect(taipeiTime('2026-12-31T20:05:00Z')).toBe('2027-01-01 04:05')
    expect(taipeiTime('not a date')).toBe('')
  })
  it('is "dev" outside a Vite build', () => {
    expect(BUILD_COMMIT).toBe('dev')
  })
})

// A learner must not be left on an old version for long (second review: the old "1 strokes" page was
// still served from the device hours after the fix), and must not lose a test to a reload either.

describe('applying a new version without asking', () => {
  const fresh = { sinceLoad: 3000, interacted: false, appliedBefore: false }
  it('is done right after the page opened, before the learner did anything', () => {
    expect(mayApplyUnasked(fresh)).toBe(true)
    expect(mayApplyUnasked({ ...fresh, sinceLoad: QUIET_START_MS })).toBe(true)
  })
  it('is not done once the learner has clicked, typed, touched or scrolled', () => {
    expect(mayApplyUnasked({ ...fresh, interacted: true })).toBe(false)
  })
  it('is not done later in the visit', () => {
    expect(mayApplyUnasked({ ...fresh, sinceLoad: QUIET_START_MS + 1 })).toBe(false)
  })
  it('is done at most once per tab, so a failed update cannot reload the page in a loop', () => {
    expect(mayApplyUnasked({ ...fresh, appliedBefore: true })).toBe(false)
  })
})

describe('looking for a new version when the tab is shown again', () => {
  it('looks when the tab becomes visible after a while', () => {
    expect(shouldRecheck(true, RECHECK_MS)).toBe(true)
  })
  it('does not look while hidden or right after the last look', () => {
    expect(shouldRecheck(false, RECHECK_MS * 5)).toBe(false)
    expect(shouldRecheck(true, RECHECK_MS - 1)).toBe(false)
  })
})
