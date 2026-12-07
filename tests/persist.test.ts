import { describe, expect, it } from 'vitest'
import { TIP_QUIET_MS, checkPersistence, isIOS, requestPersistence, showPersistTip, usePersistence, type TipMoment } from '../src/lib/persist.ts'

// Safari on iPhone may clear a site's storage after 7 days without a visit unless it is on the home screen.
// The app asks for persistent storage and, when it is not granted, shows a tip on the home page.

describe('the home-page tip about keeping progress', () => {
  const base: TipMoment = { status: 'not-persisted', standalone: false, hasProgress: true, dismissedAt: null, now: 1_000_000_000_000 }
  it('shows when storage may be cleared and there is progress to lose', () => {
    expect(showPersistTip(base)).toBe(true)
    expect(showPersistTip({ ...base, status: 'unsupported' })).toBe(true)
  })
  it('does not show when storage is persistent, the site runs from the home screen, or nothing is learned yet', () => {
    expect(showPersistTip({ ...base, status: 'persisted' })).toBe(false)
    expect(showPersistTip({ ...base, status: 'unknown' })).toBe(false)
    expect(showPersistTip({ ...base, standalone: true })).toBe(false)
    expect(showPersistTip({ ...base, hasProgress: false })).toBe(false)
  })
  it('stays away for 30 days after "Got it", and comes back after that or if the clock went backwards', () => {
    expect(showPersistTip({ ...base, dismissedAt: base.now - 1000 })).toBe(false)
    expect(showPersistTip({ ...base, dismissedAt: base.now - TIP_QUIET_MS - 1 })).toBe(true)
    expect(showPersistTip({ ...base, dismissedAt: base.now + 60_000 })).toBe(true)
  })
})

describe('asking for persistent storage', () => {
  const fake = (persisted: boolean, grant: boolean) => {
    const calls = { persist: 0 }
    return {
      calls,
      storage: {
        persisted: async () => persisted,
        persist: async () => {
          calls.persist++
          return grant
        },
      },
    }
  }
  it('only checks, without asking, before there is progress', async () => {
    const f = fake(false, true)
    expect(await checkPersistence(f.storage)).toBe('not-persisted')
    expect(f.calls.persist).toBe(0)
    expect(usePersistence.getState().status).toBe('not-persisted')
  })
  it('asks once, and reports what the browser decided', async () => {
    const f = fake(false, true)
    expect(await requestPersistence(f.storage)).toBe('persisted')
    expect(await requestPersistence(fake(true, false).storage)).toBe('persisted')
    expect(await checkPersistence(undefined)).toBe('unsupported')
    expect(await requestPersistence({})).toBe('unsupported')
    expect(await requestPersistence({ persisted: async () => Promise.reject(new Error('x')), persist: async () => true })).toBe('unsupported')
  })
})

describe('iPhone and iPad', () => {
  it('are told how to add the site to the Home Screen in Safari', () => {
    expect(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 5)).toBe(true)
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5)).toBe(true)
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0)).toBe(false)
    expect(isIOS('Mozilla/5.0 (Linux; Android 14; Pixel 7)', 5)).toBe(false)
  })
})
