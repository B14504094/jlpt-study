/**
 * The packs: files with several lessons of one kind (scripts/vite-lesson-data.ts makes them). A pack is loaded once, the
 * first time one of its lessons is asked for.
 *
 * After an update the packs have new names. Until they are saved (lib/offline.ts fetches them slowly), a level that was
 * saved for offline use is read from what the version before saved, when the new file does not come.
 */
import { packs, type Pack } from 'virtual:lesson-data'
import { copiesOf, type DataFile } from '../lib/dataFiles.ts'
import { fetchJson, importFile } from '../lib/loadFile.ts'
import { LEVEL_CACHE } from '../lib/offline.ts'
import { putPlainBack } from '../lib/plainExample.ts'
import { conjugates } from '../lib/conjugates.ts'
import type { Level, VocabItem } from './schema.ts'

export type PackKind = keyof typeof packs
type Lessons = Readonly<Record<number, unknown>>
type Code = keyof (typeof packs)[PackKind]

const codeOf = (level: Level) => level.toLowerCase() as Code

/** The lessons of a kind (without the old words, lesson 0). */
export function lessonsOf(kind: PackKind, level: Level): number[] {
  const last = packs[kind][codeOf(level)].at(-1)?.[1] ?? 0
  return Array.from({ length: last }, (_, i) => i + 1)
}

/** The first and last lesson in each file of a kind, in order. */
export const packRangesOf = (kind: PackKind, level: Level): [first: number, last: number][] =>
  packs[kind][codeOf(level)].filter(([, last]) => last > 0).map(([first, last]) => [first, last])

const files = new Map<Pack, Promise<Lessons>>()
function load(kind: PackKind, level: Level, pack: Pack, optional: boolean): Promise<Lessons> {
  let p = files.get(pack)
  if (!p) {
    const code = codeOf(level)
    const [first, last, file] = pack
    p =
      typeof file === 'string'
        ? fetchJson<Lessons>(`${import.meta.env.BASE_URL}assets/${code}/${kind}-${first}-${last}-${file}.json`, { saved: () => savedBefore({ code, name: kind, lessons: [first, last] }) as Promise<Lessons | undefined>, optional })
        : (file() as Promise<Lessons>)
    if (kind === 'vocab')
      p = p.then((lessons) => {
        for (const words of Object.values(lessons)) putPlainBack(words as VocabItem[])
        return lessons
      })
    files.set(pack, p)
    // A failed load is tried again next time.
    p.catch(() => files.delete(pack))
  }
  return p
}

/**
 * The data of one lesson; `empty` when there is no such lesson. Fails when its file does not load; at once, without
 * waiting for a connection, when it is `optional`.
 */
export async function loadLesson<T>(kind: PackKind, level: Level, lesson: number, empty: T, optional = false): Promise<T> {
  const pack = packs[kind][codeOf(level)].find(([first, last]) => first <= lesson && lesson <= last)
  if (!pack) return empty
  return ((await load(kind, level, pack, optional))[lesson] as T | undefined) ?? empty
}

/**
 * One of a level's other files (its search index, outline, reading …): `load` is its `import()`. Until the one of this
 * version is saved, what the version before saved will do.
 */
export const loadLevelFile = <T>(name: string, level: Level, load: () => Promise<T>, optional = false): Promise<T> =>
  importFile(load, { saved: async () => (await savedBefore({ code: codeOf(level), name }))?.[0] as T | undefined, optional })

/**
 * The verbs and adjectives of a level. Their file only repeats words of the lessons (so that the drill need not load all of
 * those), and is not in the copy for offline use: without a connection they come from the saved lessons.
 */
export const loadVerbs = (level: Level, load: () => Promise<VocabItem[]>): Promise<VocabItem[]> =>
  importFile(load, {
    saved: async () => {
      const code = codeOf(level)
      const lessons = await savedBefore({ code, name: 'vocab', lessons: [1, lessonsOf('vocab', level).length] })
      if (lessons) return (Object.values(lessons) as VocabItem[][]).flat().filter(conjugates)
      return (await savedBefore({ code, name: 'conj' }))?.[0] as VocabItem[] | undefined
    },
  })

/** What an earlier version saved of this file, by lesson (0: a file without lessons); undefined unless all of it is there. */
async function savedBefore(want: DataFile): Promise<Lessons | undefined> {
  if (!('caches' in globalThis) || !(await caches.has(LEVEL_CACHE))) return undefined
  const cache = await caches.open(LEVEL_CACHE)
  const copies = copiesOf(want, (await cache.keys()).map((r) => r.url))
  if (!copies) return undefined
  const opened = new Map<string, Promise<unknown>>()
  const open = (url: string) => {
    let p = opened.get(url)
    if (!p)
      opened.set(
        url,
        (p = url.endsWith('.json') ? cache.match(url).then((r) => r!.json() as Promise<unknown>) : import(/* @vite-ignore */ url).then((m: { default: unknown }) => m.default)),
      )
    return p
  }
  return Object.fromEntries(
    await Promise.all([...copies].map(async ([n, url]) => [n, url.endsWith('.json') ? ((await open(url)) as Lessons)[n] : await open(url)] as const)),
  )
}
