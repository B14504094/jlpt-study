import { useEffect, useRef } from 'react'
import { useBlocker } from 'react-router'

// Asks before an in-app navigation (a header link, the bottom bar, the browser's Back button) takes the
// learner away from a test or practice session that is under way: leaving the page forgets it.
// A reload is not guarded: it resumes the test where it was (src/lib/resume.ts).

let bypass = false

/** Let the next navigation through without asking: the learner chose to quit (and has confirmed if needed). */
export function allowNextLeave(): void {
  bypass = true
  // A click that does not navigate after all (a modified click opening a new tab) must not leave the guard open.
  setTimeout(() => {
    bypass = false
  }, 0)
}

/** While `active`, ask with `message` before leaving the current page. Only one guard may be mounted at a time. */
export function useLeaveGuard(active: boolean, message: string): void {
  const state = useRef({ active, message })
  state.current = { active, message }
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (bypass) {
      bypass = false
      return false
    }
    return state.current.active && currentLocation.pathname !== nextLocation.pathname
  })
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(state.current.message)) blocker.proceed()
    else blocker.reset()
  }, [blocker])
}

/** The guard as a component, for a page that mounts it only in some uses (useBlocker cannot be conditional). */
export function LeaveGuard({ active, message }: { active: boolean; message: string }): null {
  useLeaveGuard(active, message)
  return null
}
