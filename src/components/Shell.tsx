/**
 * The page frame around the routes: focus mode, which hides the navigation while a practice session or a test runs,
 * and the sidebar in which a long page puts its contents on a computer (from 1024 px), which one button collapses to a
 * strip (store/layout.ts). Everything else is one column.
 */
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { useT } from '../i18n/index.ts'
import { SidebarIcon } from './icons.tsx'

/** Running practice sessions and tests (focus mode while above 0). */
export const useShell = create<{ focus: number }>(() => ({ focus: 0 }))

/** Hide the navigation and extras while a practice session or a test runs. */
export function useFocusMode(on = true) {
  useEffect(() => {
    if (!on) return
    useShell.setState((s) => ({ focus: s.focus + 1 }))
    return () => useShell.setState((s) => ({ focus: s.focus - 1 }))
  }, [on])
}

export const useFocus = () => useShell((s) => s.focus > 0)

/** Whether the screen is at least `px` wide (false until known, and on the server). */
export function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export const DESKTOP = 1024

export const SideSlots = createContext<HTMLElement | null>(null)

/**
 * Content for the sidebar (computers only). Rendered only when the sidebar shows, so nothing is duplicated on a phone;
 * the page keeps its own copy for phones (`lg:hidden`).
 */
export function SideSlot({ children }: { children: ReactNode }) {
  const side = useContext(SideSlots)
  const desktop = useMinWidth(DESKTOP)
  return desktop && side ? createPortal(children, side) : null
}

/** The element a slot renders into, kept in state so the slots re-render once it exists. */
export function useSlotElement() {
  return useState<HTMLElement | null>(null)
}

/**
 * The sidebar: a button at the top that collapses it to a strip, and its content, which scrolls by itself. The content
 * stays mounted while collapsed (the page's slot keeps its state) but is hidden from everyone.
 */
export function SideColumn({ label, collapsed, onToggle, inert, children }: { label: string; collapsed: boolean; onToggle: () => void; inert: boolean; children: ReactNode }) {
  const t = useT()
  const name = t(collapsed ? 'shell.side.show' : 'shell.side.hide')
  return (
    <aside inert={inert} aria-label={label} className="hidden lg:block" data-testid="column-left" data-collapsed={collapsed}>
      <div className="sticky top-20 mt-5 flex max-h-[calc(100dvh-6rem)] flex-col">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls="column-left"
          aria-label={name}
          aria-keyshortcuts="["
          title={`${name} [`}
          data-testid="toggle-left"
          className={`flex h-9 w-9 shrink-0 items-center justify-center text-soft hover:bg-wash ${collapsed ? 'self-center' : 'mb-1 self-end'}`}
        >
          <SidebarIcon side="left" open={!collapsed} />
        </button>
        <div id="column-left" hidden={collapsed} className={collapsed ? undefined : 'min-h-0 overflow-y-auto pb-6'}>
          {children}
        </div>
      </div>
    </aside>
  )
}

/** Runs `action` on the `[` key: not while typing, with a modifier, or behind a dialog. */
export function useBracketKey(on: boolean, action: () => void) {
  useEffect(() => {
    if (!on) return
    const listener = (e: KeyboardEvent) => {
      // Where `[` is typed with AltGr (German, French …), Ctrl and Alt count as pressed.
      const altGr = e.getModifierState('AltGraph')
      if (e.key !== '[' || e.repeat || e.isComposing || e.metaKey || (!altGr && (e.ctrlKey || e.altKey))) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]') || document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      action()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [on, action])
}
