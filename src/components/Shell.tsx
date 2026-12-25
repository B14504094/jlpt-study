/**
 * The page frame around the routes: focus mode, which hides the navigation while a practice session or a test runs,
 * and the sidebar in which a long page puts its contents on a computer (from 1024 px), which one button collapses to a
 * strip (store/layout.ts). Everything else is one column.
 */
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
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
          className={`-mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-soft hover:bg-wash ${collapsed ? 'self-center' : '-mr-1 self-end'}`}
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

/** Below the header (3.5rem) and a little air: where reading starts on a scrolled page. */
const READING_LINE = 64

/** What is being read: the first part of the page that starts below the header, or the long one that is under it, and how far into it. */
function readingAt(main: HTMLElement) {
  const parts = [...main.querySelectorAll('h1, h2, h3, p, li, tr, div, summary')].map((part) => ({ part, box: part.getBoundingClientRect() })).filter(({ box }) => box.height > 0)
  const next = parts.find(({ box }) => box.top >= READING_LINE && box.top < innerHeight / 2)
  if (next) return { part: next.part, share: 0 }
  const under = parts.findLast(({ box }) => box.top < READING_LINE && box.bottom > READING_LINE)
  return under && { part: under.part, share: (READING_LINE - under.box.top) / under.box.height }
}

/** The last one, and where the page was scrolled to then: closing and opening again without a scroll in between comes back to the same place. */
let held: { at: ReturnType<typeof readingAt>; scrolled: number } | undefined

/** Runs `change`, which gives the page another width, and scrolls so that what is being read stays at its height on the screen. */
export function keepPlace(main: HTMLElement | null, change: () => void) {
  const at = main && scrollY > 0 ? (held?.at?.part.isConnected && Math.abs(held.scrolled - scrollY) < 1 ? held.at : readingAt(main)) : undefined
  const height = () => {
    const box = at?.part.getBoundingClientRect()
    return box && at ? box.top + at.share * box.height : 0
  }
  const before = height()
  // The browser keeps its own place in some cases, and in some browsers: not both.
  const root = document.documentElement.style
  root.setProperty('overflow-anchor', 'none')
  flushSync(change)
  window.scrollBy({ top: height() - before, behavior: 'instant' })
  held = { at, scrolled: scrollY }
  requestAnimationFrame(() => requestAnimationFrame(() => root.removeProperty('overflow-anchor')))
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
