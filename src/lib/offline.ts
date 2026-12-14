/**
 * Saving levels for offline use. The service worker saves the app and N5 on the first visit (vite.config.ts); the
 * files of N4 to N1 go into one cache of their own, which the service worker also reads: a file when it is opened, a
 * whole level when the learner first opens the level, or every level from Settings. After an update the changed files
 * of the saved levels are fetched again and the outdated ones removed.
 */
import { create } from 'zustand'
import { LEVELS, type Level } from '../data/schema.ts'
import { safeStorage } from '../store/safeStorage.ts'

/** The cache the service worker's route for level files uses (vite.config.ts). */
export const LEVEL_CACHE = 'jlpt-levels'
/** Levels the learner opened or downloaded: kept complete after an update. */
export const OFFLINE_KEY = 'jlpt.offline.v1'
const PARALLEL = 6

/** `offline.json`, made by scripts/vite-offline.ts: each level's files and their size as downloaded. */
export type OfflineList = Partial<Record<Level, { bytes: number; files: string[] }>>

/** What these functions use of a Cache, so that tests can pass a plain one. */
export interface LevelCache {
  keys(): Promise<readonly { url: string }[]>
  put(url: string, response: Response): Promise<void>
  delete(url: string): Promise<boolean>
}
export interface Env {
  cache: LevelCache
  fetch: (url: string) => Promise<Response>
  /** The site's address, ending in a slash. */
  base: string
}

/** Files of these levels that are not saved yet. */
export async function missingFiles(list: OfflineList, levels: readonly Level[], { cache, base }: Pick<Env, 'cache' | 'base'>): Promise<{ level: Level; url: string }[]> {
  const have = new Set((await cache.keys()).map((r) => r.url))
  return levels.flatMap((level) => (list[level]?.files ?? []).map((f) => ({ level, url: base + f })).filter((f) => !have.has(f.url)))
}

/** Save these levels: only the files that are missing. Throws when a file does not load or does not fit. */
export async function saveLevels(list: OfflineList, levels: readonly Level[], env: Env, onProgress: (done: number, total: number) => void = () => {}): Promise<void> {
  const todo = await missingFiles(list, levels, env)
  let done = 0
  onProgress(0, todo.length)
  const queue = [...todo]
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const r = await env.fetch(f.url)
      if (!r.ok) throw new Error(`${f.url}: ${r.status}`)
      await env.cache.put(f.url, r)
      onProgress(++done, todo.length)
    }
  }
  try {
    await Promise.all(Array.from({ length: PARALLEL }, worker))
  } catch (e) {
    // The others stop after the file they are on; what was saved stays saved.
    queue.length = 0
    throw e
  }
}

/** Remove the files of an older version. */
export async function dropOutdated(list: OfflineList, { cache, base }: Pick<Env, 'cache' | 'base'>): Promise<number> {
  const current = new Set(Object.values(list).flatMap((l) => l.files.map((f) => base + f)))
  const old = (await cache.keys()).filter((r) => !current.has(r.url))
  await Promise.all(old.map((r) => cache.delete(r.url)))
  return old.length
}

export interface OfflineState {
  /** Levels saved whole (N5 is, with the app itself). */
  saved: Level[]
  /** Bytes to download for the rest. */
  bytes: number
}

export async function offlineState(list: OfflineList, env: Pick<Env, 'cache' | 'base'>): Promise<OfflineState> {
  const saved: Level[] = []
  let bytes = 0
  for (const level of LEVELS) {
    const l = list[level]
    const missing = l ? (await missingFiles(list, [level], env)).length : 0
    if (!missing) saved.push(level)
    else bytes += (l!.bytes * missing) / l!.files.length
  }
  return { saved, bytes: Math.round(bytes) }
}

// ---------- in the browser ----------

export function wantedLevels(): Level[] {
  try {
    const x: unknown = JSON.parse(safeStorage.getItem(OFFLINE_KEY) ?? '[]')
    return Array.isArray(x) ? LEVELS.filter((l) => x.includes(l)) : []
  } catch {
    return []
  }
}
const want = (levels: readonly Level[]) => {
  const all = new Set([...wantedLevels(), ...levels])
  if (all.size !== wantedLevels().length) safeStorage.setItem(OFFLINE_KEY, JSON.stringify(LEVELS.filter((l) => all.has(l))))
}

/** Whether this browser keeps an offline copy at all (false in a private window, or when it is blocked). */
async function supported(): Promise<boolean> {
  return 'caches' in globalThis && !!(await navigator.serviceWorker?.getRegistration().catch(() => undefined))
}

let listPromise: Promise<OfflineList> | undefined
async function browserEnv(): Promise<{ list: OfflineList; env: Env }> {
  const base = new URL(import.meta.env.BASE_URL, location.href).href
  listPromise ??= fetch(`${base}offline.json`).then((r) => {
    if (!r.ok) throw new Error(`offline.json: ${r.status}`)
    return r.json() as Promise<OfflineList>
  })
  listPromise.catch(() => (listPromise = undefined))
  const cache = await caches.open(LEVEL_CACHE)
  return {
    list: await listPromise,
    env: {
      cache: { keys: () => cache.keys(), put: (u, r) => cache.put(u, r), delete: (u) => cache.delete(u) },
      fetch: (u) => fetch(u),
      base,
    },
  }
}

interface OfflineUi {
  /** Not known yet, or this browser keeps no offline copy. */
  state?: OfflineState | 'unsupported'
  /** The download from Settings, while it runs. */
  progress?: { done: number; total: number }
  failed?: boolean
}
/** Lives outside the Settings page: the download goes on when the learner leaves it. */
export const useOffline = create<OfflineUi>(() => ({}))

export async function refreshOffline(): Promise<void> {
  if (!(await supported())) return useOffline.setState({ state: 'unsupported' })
  const { list, env } = await browserEnv()
  useOffline.setState({ state: await offlineState(list, env) })
}

/** The button in Settings. */
export async function downloadAll(): Promise<void> {
  if (useOffline.getState().progress) return
  useOffline.setState({ progress: { done: 0, total: 0 }, failed: false })
  try {
    const { list, env } = await browserEnv()
    want(LEVELS)
    await saveLevels(list, LEVELS, env, (done, total) => useOffline.setState({ progress: { done, total } }))
  } catch {
    useOffline.setState({ failed: true })
  }
  useOffline.setState({ progress: undefined })
  await refreshOffline().catch(() => {})
}

const opened = new Set<Level>()
/**
 * A page of this level was opened: save the level in the background, once, when the page itself has loaded. Not when
 * the learner's browser asks to save data.
 */
export function saveOpenedLevel(level: Level): void {
  if (level === 'N5' || opened.has(level) || !('serviceWorker' in navigator) || !('caches' in globalThis)) return
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
  opened.add(level)
  // `ready` waits for the service worker of a first visit; it never comes where the browser blocks them.
  navigator.serviceWorker.ready
    .then(() => new Promise((ok) => setTimeout(ok, 3000)))
    .then(browserEnv)
    .then(async ({ list, env }) => {
      want([level])
      await saveLevels(list, [level], env)
    })
    // Offline, or no room: the files opened one by one are still saved; the level is tried again on its next page.
    .catch(() => opened.delete(level))
}

/** After an update: fetch the changed files of the saved levels, then drop the outdated ones. */
export function keepSavedLevels(): void {
  if (!('serviceWorker' in navigator) || !('caches' in globalThis)) return
  navigator.serviceWorker.ready
    .then(() => new Promise((ok) => setTimeout(ok, 5000)))
    .then(browserEnv)
    .then(async ({ list, env }) => {
      await saveLevels(list, wantedLevels(), env)
      await dropOutdated(list, env)
    })
    .catch(() => {})
}
