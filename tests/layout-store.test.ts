import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, pickSettings } from '../src/store/settings.ts'
import { mergeLayout, toggleRail, toggleSide, useLayout } from '../src/store/layout.ts'

describe('collapsed side columns', () => {
  it('start open, and each toggle changes only its own column', () => {
    expect(useLayout.getState()).toMatchObject({ sideCollapsed: false, railCollapsed: false })
    toggleSide()
    expect(useLayout.getState()).toMatchObject({ sideCollapsed: true, railCollapsed: false })
    toggleRail()
    toggleSide()
    expect(useLayout.getState()).toMatchObject({ sideCollapsed: false, railCollapsed: true })
    toggleRail()
  })
  it('a damaged save means open', () => {
    const open = { sideCollapsed: false, railCollapsed: false }
    for (const saved of [null, undefined, 'x', {}, { sideCollapsed: 'yes', railCollapsed: 1 }]) expect(mergeLayout(saved, open)).toEqual(open)
    expect(mergeLayout({ sideCollapsed: true }, open)).toEqual({ sideCollapsed: true, railCollapsed: false })
  })
  it('belong to this browser: an exported file does not carry them', () => {
    expect(Object.keys(pickSettings(DEFAULT_SETTINGS)).filter((k) => /collapsed/i.test(k))).toEqual([])
  })
})
