/**
 * Whether the learner collapsed the sidebar on a computer. Kept in this browser only: a window layout is not part of
 * the settings that an exported file carries to another device.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { safeStorage, syncAcrossTabs } from './safeStorage.ts'

export interface LayoutState {
  sideCollapsed: boolean
}
export const LAYOUT_KEY = 'jlpt.layout.v1'

/** Anything but a saved `true` (an edited or damaged save) means open. */
export const mergeLayout = <S extends LayoutState>(saved: unknown, current: S): S => {
  const s = (saved ?? {}) as Partial<LayoutState>
  return { ...current, sideCollapsed: s.sideCollapsed === true }
}

export const useLayout = create<LayoutState>()(
  persist((): LayoutState => ({ sideCollapsed: false }), {
    name: LAYOUT_KEY,
    version: 1,
    merge: mergeLayout,
    storage: createJSONStorage(() => safeStorage),
  }),
)
syncAcrossTabs(LAYOUT_KEY, () => useLayout.persist.rehydrate())

export const toggleSide = () => useLayout.setState((s) => ({ sideCollapsed: !s.sideCollapsed }))
