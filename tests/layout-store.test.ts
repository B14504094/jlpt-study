import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, pickSettings } from '../src/store/settings.ts'
import { mergeLayout, toggleSide, useLayout } from '../src/store/layout.ts'

describe('the collapsed sidebar', () => {
  it('starts open, and the toggle closes and opens it', () => {
    expect(useLayout.getState()).toMatchObject({ sideCollapsed: false })
    toggleSide()
    expect(useLayout.getState()).toMatchObject({ sideCollapsed: true })
    toggleSide()
    expect(useLayout.getState()).toMatchObject({ sideCollapsed: false })
  })
  it('a damaged save means open; a save from before, with a second column, still counts', () => {
    const open = { sideCollapsed: false }
    for (const saved of [null, undefined, 'x', {}, { sideCollapsed: 'yes', railCollapsed: 1 }]) expect(mergeLayout(saved, open)).toEqual(open)
    expect(mergeLayout({ sideCollapsed: true, railCollapsed: true }, open)).toEqual({ sideCollapsed: true })
  })
  it('belongs to this browser: an exported file does not carry it', () => {
    expect(Object.keys(pickSettings(DEFAULT_SETTINGS)).filter((k) => /collapsed/i.test(k))).toEqual([])
  })
})
