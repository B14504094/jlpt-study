/**
 * Saving levels for offline use. The service worker saves the app and N5 on the first visit (lib/appCopy.ts); the
 * files of N4 to N1 go into one cache of their own, which the service worker also reads: a file when it is opened, a
 * whole level when the learner first opens the level, or every level from Settings. After an update the new files of the
 * saved levels are fetched slowly; until a level has all of them its old ones stay, and are read (src/data/packs.ts).
 */
import { create } from 'zustand'
import { LEVELS, type Level } from '../data/schema.ts'
import { safeStorage } from '../store/safeStorage.ts'
import { appIsSaved, keepsCopies, saveApp } from './appCopy.ts'
import { copiesOf, dataFile } from './dataFiles.ts'
import { beQuiet, browser, FileError, retryAfter, untilAllowed, type LoadEnv } from './loadFile.ts'

/** The cache the service worker's route for level files uses (vite.config.ts). */
export const LEVEL_CACHE = 'jlpt-levels'
/** Levels the learner opened or downloaded: kept complete after an update. */
export const OFFLINE_KEY = 'jlpt.offline.v1'

/** `offline.json`, made by scripts/vite-offline.ts: each level's files and their size as downloaded. */
export type OfflineList = Partial<Record<Level, { bytes: number; files: string[] }>>

/** What these functions use of a Cache, so that tests can pass a plain one. */
export interface LevelCache {
  keys(): Promise<readonly { url: string }[]>
  put(url: string, response: Response): Promise<void>
  delete(url: string): Promise<boolean>
}
export interface Env extends Pick<LoadEnv, 'fetch' | 'now' | 'wait'> {
  cache: LevelCache
  /** The site's address, ending in a slash. */
  base: string
}

/** Files of these levels that are not saved yet. */
export async function missingFiles(list: OfflineList, levels: readonly Level[], { cache, base }: Pick<Env, 'cache' | 'base'>): Promise<{ level: Level; url: string }[]> {
  const have = new Set((await cache.keys()).map((r) => r.url))
  return levels.flatMap((level) => (list[level]?.files ?? []).map((f) => ({ level, url: base + f })).filter((f) => !have.has(f.url)))
}

/** How fast files are asked for: how many at a time, and the pause after each. */
export interface Pace {
  parallel: number
  gap: number
}
/** The learner waits for it (Settings). */
export const FAST: Pace = { parallel: 4, gap: 0 }
/** A level opened for the first time: beside the pages the learner reads. */
export const QUIET: Pace = { parallel: 2, gap: 0 }
/** The new files of a level that is saved already: the old ones do until then. */
export const SLOW: Pace = { parallel: 1, gap: 2000 }

/** The waits after a file that did not come, in milliseconds; after the last one, saving stops until later. */
export const PATIENCE = [2000, 5000, 15_000, 30_000, 60_000] as const

export interface SaveOptions {
  pace?: Pace
  onProgress?: (done: number, total: number) => void
  /** Asked before each file: something more urgent has to be saved first. */
  stop?: () => boolean
}

/**
 * Save these levels: only the files that are missing. After a 429 it waits as long as the server says, and goes on with
 * one file at a time. Throws when a file does not come after several tries, or does not fit; what was saved stays saved,
 * and the next time only the rest is asked for.
 */
export async function saveLevels(list: OfflineList, levels: readonly Level[], env: Env, { pace = FAST, onProgress = () => {}, stop = () => false }: SaveOptions = {}): Promise<void> {
  const queue = await missingFiles(list, levels, env)
  const total = queue.length
  let done = 0
  let { gap } = pace
  onProgress(0, total)
  const get = async (url: string) => {
    await untilAllowed(env)
    const r = await env.fetch(url).catch(() => undefined)
    if (r?.ok) await env.cache.put(url, r)
    return r
  }
  // With a pause after each file they go one after the other, also those that were on their way when a 429 came.
  let last: Promise<unknown> = Promise.resolve()
  const inTurn = (url: string) => {
    const mine = last.then(() => get(url))
    last = mine.then(
      () => env.wait(gap),
      () => {},
    )
    return mine
  }
  const save = async (url: string) => {
    for (let n = 0; ; n++) {
      await untilAllowed(env)
      const r = await (gap ? inTurn(url) : get(url))
      if (r?.ok) return
      const gone = r && r.status < 500 && r.status !== 429 && r.status !== 408
      if (gone || n >= PATIENCE.length) throw new FileError(url, r?.status)
      const after = retryAfter(r?.headers.get('retry-after') ?? null, env.now())
      if (r?.status === 429) {
        gap = Math.max(gap, SLOW.gap)
        // (The pages wait as well, but only as long as the server asked for.)
        if (after) beQuiet(env.now() + after)
      }
      await env.wait(Math.max(after, PATIENCE[n]))
    }
  }
  const worker = async () => {
    while (queue.length && !stop()) {
      await save(queue.shift()!.url)
      onProgress(++done, total)
    }
  }
  try {
    await Promise.all(Array.from({ length: pace.parallel }, worker))
  } catch (e) {
    // The others stop after the file they are on.
    queue.length = 0
    throw e
  }
}

/** Remove the files of an older version of this level. Only once the level is saved whole: until then they are its copy. */
export async function dropOutdated(list: OfflineList, level: Level, env: Pick<Env, 'cache' | 'base'>): Promise<number> {
  if (!list[level] || (await missingFiles(list, [level], env)).length) return 0
  const current = new Set(list[level].files.map((f) => env.base + f))
  const old = (await env.cache.keys()).filter((r) => dataFile(r.url)?.code === level.toLowerCase() && !current.has(r.url))
  await Promise.all(old.map((r) => env.cache.delete(r.url)))
  return old.length
}

/** Whether a level works without a connection: each file of it is saved, or an older version of what is in it. */
export async function hasCopy(list: OfflineList, level: Level, { cache, base }: Pick<Env, 'cache' | 'base'>): Promise<boolean> {
  const urls = (await cache.keys()).map((r) => r.url)
  const have = new Set(urls)
  return (list[level]?.files ?? []).every((f) => {
    if (have.has(base + f)) return true
    const file = dataFile(base + f)
    return !!file && !!copiesOf(file, urls)
  })
}

export interface OfflineState {
  /** Levels that work without a connection: none until the app itself is saved, and N5 with it. */
  saved: Level[]
  /** Bytes to download for the rest. */
  bytes: number
}

export async function offlineState(list: OfflineList, env: Pick<Env, 'cache' | 'base'>, app = true): Promise<OfflineState> {
  const saved: Level[] = []
  let bytes = 0
  for (const level of LEVELS) {
    const l = list[level]
    const missing = l && !(await hasCopy(list, level, env)) ? (await missingFiles(list, [level], env)).length : 0
    if (!missing) saved.push(level)
    else bytes += (l!.bytes * missing) / l!.files.length
  }
  return { saved: app ? saved : [], bytes: Math.round(bytes) }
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
      fetch: browser.fetch,
      now: browser.now,
      wait: browser.wait,
      base,
    },
  }
}

interface OfflineUi {
  /** Not known yet, or this browser keeps no offline copy. */
  state?: OfflineState | 'unsupported'
  /** The download from Settings, while it runs. (The app itself counts as one file.) */
  progress?: { done: number; total: number }
  failed?: boolean
}
/** Lives outside the Settings page: the download goes on when the learner leaves it. */
export const useOffline = create<OfflineUi>(() => ({}))

let waiting = false
export async function refreshOffline(): Promise<void> {
  if (!(await keepsCopies())) return useOffline.setState({ state: 'unsupported' })
  const { list, env } = await browserEnv()
  const app = await appIsSaved()
  useOffline.setState({ state: await offlineState(list, env, app) })
  // The first visit: until the app is saved nothing is, whatever levels are there.
  if (app || waiting) return
  waiting = true
  const ok = await saveApp()
  waiting = false
  if (ok) await refreshOffline()
  else if (!useOffline.getState().progress) useOffline.setState({ failed: true })
}

/** The button in Settings. */
export async function downloadAll(): Promise<void> {
  if (useOffline.getState().progress) return
  // (Saving in the background stops for it: `stop` below.)
  useOffline.setState({ progress: { done: 0, total: 0 }, failed: false })
  let failed = false
  try {
    const { list, env } = await browserEnv()
    want(LEVELS)
    const app = saveApp()
    await saveLevels(list, LEVELS, env, { pace: FAST, onProgress: (done, total) => useOffline.setState({ progress: { done, total: total + 1 } }) })
    for (const level of LEVELS) await dropOutdated(list, level, env)
    failed = !(await app)
  } catch {
    failed = true
  }
  useOffline.setState({ progress: undefined, failed })
  if (failed) saveLater()
  await refreshOffline().catch(() => {})
}

/** After a download that stopped, how long until it goes on by itself, longer each time (or when the connection is back). */
const LATER = 5 * 60_000
const LATEST = 60 * 60_000
let pause = LATER

let running = false
/** A level was opened that is not saved at all: it goes before the slow renewal of the others. */
let urgent = false
const busy = () => !!useOffline.getState().progress

/**
 * Saves what is missing of the levels the learner opened or downloaded, one level after the other: first the ones that
 * are not saved at all, then the new files of those that an older version of the site saved (they work meanwhile), slowly.
 */
async function saveWanted(): Promise<void> {
  if (running || busy()) return
  running = true
  // Two tabs do not save the same files at once: the second one waits, and finds nothing left to do.
  if (navigator.locks) await navigator.locks.request(LEVEL_CACHE, saveMissing)
  else await saveMissing()
  running = false
}

async function saveMissing(): Promise<void> {
  try {
    const { list, env } = await browserEnv()
    for (;;) {
      urgent = false
      const todo: { level: Level; copy: boolean }[] = []
      for (const level of wantedLevels()) {
        if ((await missingFiles(list, [level], env)).length) todo.push({ level, copy: await hasCopy(list, level, env) })
        else await dropOutdated(list, level, env)
      }
      const next = todo.find((x) => !x.copy) ?? todo[0]
      if (!next && urgent) continue
      if (!next || busy()) break
      await saveLevels(list, [next.level], env, { pace: next.copy ? SLOW : QUIET, stop: () => busy() || (next.copy && urgent) })
      pause = LATER
    }
  } catch {
    // No connection, a server that has had enough, or no room: what was saved stays.
    saveLater()
  }
}

let later: ReturnType<typeof setTimeout> | undefined
function saveLater(): void {
  const go = () => {
    clearTimeout(later)
    globalThis.removeEventListener('online', go)
    void saveWanted()
  }
  clearTimeout(later)
  later = setTimeout(go, pause)
  pause = Math.min(pause * 2, LATEST)
  globalThis.addEventListener('online', go, { once: true })
}

/** Whether to save levels unasked. Not when the learner's browser asks to save data, or keeps no offline copy. */
const mayDownload = () =>
  'serviceWorker' in navigator && 'caches' in globalThis && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

/** `ready` waits for the service worker of a first visit; it never comes where the browser blocks them. */
const afterStart = (ms: number) => navigator.serviceWorker.ready.then(() => new Promise((ok) => setTimeout(ok, ms)))

const opened = new Set<Level>()
/** A page of this level was opened: save the level in the background, once the page itself has loaded. */
export function saveOpenedLevel(level: Level): void {
  if (level === 'N5' || opened.has(level) || !mayDownload()) return
  opened.add(level)
  void afterStart(3000).then(() => {
    if (!wantedLevels().includes(level)) urgent = true
    want([level])
    return saveWanted()
  })
}

/** At the start: go on with what is not saved yet of the wanted levels. After an update that is everything new in them. */
export function keepSavedLevels(): void {
  if (mayDownload()) void afterStart(5000).then(saveWanted)
}
