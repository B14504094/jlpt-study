/**
 * The page frame around the routes on a computer: a left sidebar (from 1024 px) and a right rail (from
 * 1440 px). A page fills them with <SideSlot> and <RailSlot>; without one the sidebar shows the current
 * level's study path and the rail the learner's day. Practice and tests turn on focus mode, which hides
 * the navigation, the sidebar and the rail. Phones (below 768 px) keep the one-column layout.
 */
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'

interface ShellState {
  /** Running practice sessions and tests (focus mode while above 0). */
  focus: number
  side: number
  rail: number
}

export const useShell = create<ShellState>(() => ({ focus: 0, side: 0, rail: 0 }))

function useCount(key: keyof ShellState, on: boolean) {
  useEffect(() => {
    if (!on) return
    useShell.setState((s) => ({ [key]: s[key] + 1 }))
    return () => useShell.setState((s) => ({ [key]: s[key] - 1 }))
  }, [key, on])
}

/** Hide the navigation and extras while a practice session or a test runs. */
export function useFocusMode(on = true) {
  useCount('focus', on)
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
export const WIDE = 1440

export const ShellSlots = createContext<{ side: HTMLElement | null; rail: HTMLElement | null }>({ side: null, rail: null })

/**
 * Content for the left sidebar (computers only). Rendered only when the sidebar shows, so nothing is
 * duplicated on a phone; the page keeps its own copy for phones (`lg:hidden`).
 */
export function SideSlot({ children }: { children: ReactNode }) {
  const { side } = useContext(ShellSlots)
  const desktop = useMinWidth(DESKTOP)
  useCount('side', desktop)
  return desktop && side ? createPortal(children, side) : null
}

/** Content for the right rail (1440 px and wider). */
export function RailSlot({ children }: { children: ReactNode }) {
  const { rail } = useContext(ShellSlots)
  const wide = useMinWidth(WIDE)
  useCount('rail', wide)
  return wide && rail ? createPortal(children, rail) : null
}

/** The element a slot renders into, kept in state so the slots re-render once it exists. */
export function useSlotElement() {
  return useState<HTMLElement | null>(null)
}

/** A titled box in the sidebar or rail. */
export function SideBox({ title, children, testid }: { title?: ReactNode; children: ReactNode; testid?: string }) {
  return (
    <section className="surface rounded-2xl p-4" data-testid={testid}>
      {title && <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{title}</h2>}
      {children}
    </section>
  )
}
