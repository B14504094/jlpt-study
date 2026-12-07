import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useLocation } from 'react-router'

// In-progress tests and sessions are kept in sessionStorage, so a reload (for example to apply an update)
// resumes them in the same tab. Leaving the page inside the app unmounts it and forgets the state, as before;
// a reload does not unmount, so the state survives it. Everything here is best effort: when storage fails,
// nothing is resumed.

const PREFIX = 'jlpt.resume:'

export function readResume<T>(key: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(PREFIX + key)
    return raw === null ? undefined : (JSON.parse(raw) as T)
  } catch {
    return undefined
  }
}

export function writeResume(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) sessionStorage.removeItem(PREFIX + key)
    else sessionStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Storage full or disabled: the test still works, it just cannot be resumed after a reload.
  }
}

/** The current route, used to keep the saved state of different pages apart. */
export function useRouteKey(name: string): string {
  return `${useLocation().pathname}:${name}`
}

/** Forget the saved state when the component unmounts (the learner left the page inside the app). */
export function useForgetOnUnmount(key: string): void {
  const latest = useRef(key)
  latest.current = key
  useEffect(() => () => writeResume(latest.current, null), [])
}

/** Forget everything saved for the current route (the learner quit the test or session). */
export function useForgetRoute(): () => void {
  const route = `${PREFIX}${useLocation().pathname}:`
  return () => {
    try {
      for (const k of Object.keys(sessionStorage)) if (k.startsWith(route)) sessionStorage.removeItem(k)
    } catch {
      // Nothing was saved.
    }
  }
}

/** Forget every saved test and session in this tab; returns how many there were. Used after a crash, which saved state may have caused. */
export function forgetAllResume(): number {
  try {
    const keys = Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX))
    for (const k of keys) sessionStorage.removeItem(k)
    return keys.length
  } catch {
    return 0
  }
}

export interface Codec<T> {
  save: (value: T) => unknown
  load: (raw: unknown) => T
}

/**
 * useState that survives a reload of this tab. The value is stored per route under `name`;
 * setting it to null or undefined forgets it.
 */
export function useResumable<T>(name: string, initial: T, codec?: Codec<T>): [T, Dispatch<SetStateAction<T>>] {
  const key = useRouteKey(name)
  const [value, setValue] = useState<T>(() => {
    const raw = readResume<unknown>(key)
    if (raw === undefined) return initial
    try {
      return codec ? codec.load(raw) : (raw as T)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    writeResume(key, value === null || value === undefined ? null : codec ? codec.save(value) : value)
  }, [key, value]) // eslint-disable-line react-hooks/exhaustive-deps
  useForgetOnUnmount(key)
  return [value, setValue]
}
