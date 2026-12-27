/**
 * Loading a file of the site, and again when it does not come.
 *
 * GitHub Pages answers 429 ("too many requests") to a visitor who asked for hundreds of files, and a phone loses its
 * connection for a moment. So a file that does not come is asked for again up to three times, after a longer wait each
 * time, and not before the server says (Retry-After). Only then does the page say that it could not be loaded.
 * A 429 is about the visitor and not the file: every other file waits as well.
 */

/** The waits before the second, third and fourth request, in milliseconds. */
export const WAITS = [1000, 3000, 8000] as const
/** A learner looks at a spinner for this long at most: when the server asks for more, the page says so at once. */
export const LONGEST_WAIT = 30_000

/**
 * `status`: the server's answer; none when there was none (no connection, or it broke off). `stuck`: the file came, but
 * the browser goes on saying that the script failed (Safari does, for a script that another one imports).
 */
export class FileError extends Error {
  readonly url: string
  readonly status?: number
  readonly stuck: boolean
  constructor(url: string, status?: number, stuck = false) {
    super(`${url}: ${status ?? 'no answer'}`)
    this.url = url
    this.status = status
    this.stuck = stuck
  }
}

/** Asking again is no use, a new page is: the file is not on the server any more (an update replaced it), or `stuck`. */
export const needsNewPage = (e: unknown): boolean => e instanceof FileError && (e.status === 404 || e.status === 410 || e.stuck)

/** The browser, or what stands in for it in the tests. */
export interface LoadEnv {
  fetch(url: string, init?: RequestInit): Promise<Response>
  now(): number
  wait(ms: number): Promise<void>
  online(): boolean
}

export const browser: LoadEnv = {
  fetch: (url, init) => fetch(url, init),
  now: () => Date.now(),
  online: () => navigator.onLine !== false,
  // A connection that comes back ends the wait.
  wait: (ms) =>
    new Promise((ok) => {
      const done = () => {
        clearTimeout(timer)
        globalThis.removeEventListener?.('online', done)
        ok()
      }
      const timer = setTimeout(done, ms)
      globalThis.addEventListener?.('online', done)
    }),
}

/** Retry-After in milliseconds: seconds, or a date. An hour at most: then it does no harm to ask once more. */
export function retryAfter(header: string | null, now: number): number {
  if (!header) return 0
  const seconds = Number(header)
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now
  return Number.isFinite(ms) ? Math.min(Math.max(0, ms), 60 * 60_000) : 0
}

/** Until when the server wants no more requests from this visitor. */
let quietUntil = 0
/** Tell every other file to wait too. */
export function beQuiet(until: number): void {
  quietUntil = Math.max(quietUntil, until)
}
/** May files be asked for now? */
export const mayAsk = (): boolean => Date.now() >= quietUntil
/** Resolves once files may be asked for again. */
export async function untilAllowed(env: Pick<LoadEnv, 'now' | 'wait'> = browser): Promise<void> {
  for (let left = quietUntil - env.now(); left > 0; left = quietUntil - env.now()) await env.wait(left)
}

// ---------- files that are being asked for again ----------

let waiting = 0
const listeners = new Set<() => void>()
const setWaiting = (n: number) => {
  waiting += n
  for (const l of listeners) l()
}
/** For the spinner: whether a file did not come and is asked for again. */
export const retrying = {
  subscribe: (l: () => void) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  },
  now: () => waiting > 0,
}

// ---------- asking ----------

type Answer<T> = { value: T } | { error: FileError; after?: number }

/** 429, a server error or no answer at all may pass; any other answer stays the same. */
const mayPass = (status: number | undefined) => status === undefined || status === 429 || status === 408 || status >= 500

export interface LoadOptions<T> {
  /** A copy to use when the file does not come, or takes long. */
  saved?: () => Promise<T | undefined>
  /** Without a connection: do not wait for one. For a file that a page can do without. */
  optional?: boolean
}

/** How long the new file may take before the saved copy is used, with a connection and without one. */
const TOO_LONG = { online: 3000, offline: 300 }
/** Without a connection, how long to wait for a file that a page can do without. */
const GIVE_UP = 2000

/**
 * The first request. A dead connection can take many seconds to say so (a weak signal; Firefox also without one), so
 * nobody waits for that when there is a saved copy, or when the page can do without the file.
 */
async function first<T>(ask: (n: number) => Promise<Answer<T>>, { saved, optional }: LoadOptions<T>, env: LoadEnv): Promise<Answer<T>> {
  const asked = ask(0)
  const late = (ms: number) => env.wait(ms).then(() => undefined)
  const offline = !env.online()
  if (saved) {
    const a = await Promise.race([asked, late(offline ? TOO_LONG.offline : TOO_LONG.online)])
    if (a && 'value' in a) return a
    const old = await saved().catch(() => undefined)
    if (old !== undefined) return { value: old }
  }
  if (optional && offline) return (await Promise.race([asked, late(GIVE_UP)])) ?? { error: new FileError('a file that can be left out') }
  return asked
}

async function again<T>(ask: (n: number) => Promise<Answer<T>>, options: LoadOptions<T>, env: LoadEnv): Promise<T> {
  let noted = false
  try {
    for (let n = 0; ; n++) {
      const quiet = quietUntil - env.now()
      if (quiet > 0 && quiet <= LONGEST_WAIT) {
        if (!noted) setWaiting(1)
        noted = true
        await untilAllowed(env)
      }
      const a = await (n === 0 ? first(ask, options, env) : ask(n))
      if ('value' in a) return a.value
      if (n === 0 && options.optional && !env.online()) throw a.error
      const { status } = a.error
      // Not all files that were stopped together ask again together.
      const ms = n < WAITS.length ? Math.max(a.after ?? 0, WAITS[n] * (1 + Math.random() * 0.4)) : 0
      if (status === 429) beQuiet(env.now() + ms)
      if (n >= WAITS.length || !mayPass(status) || ms > LONGEST_WAIT) throw a.error
      if (!noted) setWaiting(1)
      noted = true
      await env.wait(ms)
    }
  } finally {
    if (noted) setWaiting(-1)
  }
}

/** The request that index.html made for the first page's lesson (scripts/vite-lesson-data.ts), once. */
function early(url: string): Promise<Response> | undefined {
  const all = (globalThis as { early?: Record<string, Promise<Response>> }).early
  const r = all?.[url]
  if (r) delete all[url]
  return r
}

/** One request; past the browser's own cache when the file is asked for again. */
async function askFor(url: string, fresh: boolean, env: LoadEnv): Promise<Answer<Response>> {
  const r = await (early(url) ?? env.fetch(url, fresh ? { cache: 'reload' } : undefined)).catch(() => undefined)
  if (r?.ok) return { value: r }
  return { error: new FileError(url, r?.status), after: retryAfter(r?.headers.get('retry-after') ?? null, env.now()) }
}

/** A JSON file. */
export function fetchJson<T>(url: string, options: LoadOptions<T> = {}, env: LoadEnv = browser): Promise<T> {
  return again(
    async (n): Promise<Answer<T>> => {
      const a = await askFor(url, n > 0, env)
      if (!('value' in a)) return a
      // (The connection can also break off in the middle of a file.)
      return a.value.json().then(
        (value: T) => ({ value }),
        () => ({ error: new FileError(url) }),
      )
    },
    options,
    env,
  )
}

/**
 * A script (`import()`), with the same retries. The browser does not say why one failed, so the file is asked for once
 * more by its address (most browsers name it) to hear when to come back.
 */
export function importFile<T>(load: () => Promise<T>, options: LoadOptions<T> & { /** It was asked for just now, and this came of it. */ failed?: unknown } = {}, env: LoadEnv = browser): Promise<T> {
  return again(
    async (n): Promise<Answer<T>> => {
      const urlOf = (e: unknown) => /https?:\/\/[^\s'"]+/.exec(String(e))?.[0] ?? ''
      const run = () => load().then((value): { value: T } | string => ({ value }), urlOf)
      const first = n === 0 && options.failed ? urlOf(options.failed) : await run()
      if (typeof first !== 'string') return first
      // (Safari does not name it. It may also stick to the failure: only a new page is sure to help.)
      if (!first) return { error: new FileError('script', undefined, true) }
      const a = await askFor(first, true, env)
      if (!('value' in a)) return a
      const second = await run()
      return typeof second === 'string' ? { error: new FileError(first, undefined, true) } : second
    },
    options,
    env,
  )
}
