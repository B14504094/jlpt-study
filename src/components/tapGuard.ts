import { useLayoutEffect, useRef, type RefObject } from 'react'

/** How long a new question does not take taps. */
export const TAP_GUARD_MS = 300

/**
 * A quick second tap on 「下一題」 lands on whatever has come up in its place: an answer of the next question, which then
 * counted as wrong. So what is new on the screen takes no taps for a moment (styles/practice.css, `data-fresh`): nobody has
 * read it yet. Keys work at once.
 *
 * `at` says what is shown: with each new value the moment begins again, and it does with the first one.
 */
export function useTapGuard<E extends HTMLElement = HTMLDivElement>(at: unknown): RefObject<E | null> {
  const ref = useRef<E>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.setAttribute('data-fresh', '')
    const id = setTimeout(() => el.removeAttribute('data-fresh'), TAP_GUARD_MS)
    return () => clearTimeout(id)
  }, [at])
  return ref
}
