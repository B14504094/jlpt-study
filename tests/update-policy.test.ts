import { describe, expect, it } from 'vitest'
import { QUIET_START_MS, RECHECK_MS, mayApplyUnasked, shouldRecheck } from '../src/lib/updatePolicy.ts'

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
