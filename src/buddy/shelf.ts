/** Where the learner's own pictures are: in this browser (IndexedDB) and nowhere else. */
import type { Mood } from './moods.ts'

export interface Picture {
  id: string
  moods: Mood[]
  w: number
  h: number
  /** Nothing of it is see-through: a photo, or a drawing on its background. */
  opaque: boolean
  /** When it was added (ms): their order. */
  added: number
}
export interface PictureFile {
  type: string
  data: ArrayBuffer
}
export type FullPicture = Picture & PictureFile

/** `blocked`: this browser keeps nothing for the site (a private window, or its settings). `full`: no room. */
export class ShelfError extends Error {
  readonly why: 'blocked' | 'full'
  constructor(why: 'blocked' | 'full', cause?: unknown) {
    super(why, { cause })
    this.why = why
  }
}
const problem = (e: unknown) => (e instanceof ShelfError ? e : new ShelfError((e as { name?: string } | null)?.name === 'QuotaExceededError' ? 'full' : 'blocked', e))

export const SHELF = 'jlpt-buddy'
/** What is known about each picture, and apart from it its file: a page that shows one picture reads one file. */
const [ABOUT, FILES] = ['pictures', 'files']

let shelf: Promise<IDBDatabase> | undefined
function open(): Promise<IDBDatabase> {
  shelf ??= new Promise<IDBDatabase>((ok, fail) => {
    // (Reading `indexedDB` throws where the browser blocks a site's storage.)
    const r = indexedDB.open(SHELF, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore(ABOUT, { keyPath: 'id' })
      r.result.createObjectStore(FILES)
    }
    r.onsuccess = () => {
      // The browser may close it (storage cleared, a newer version in another tab): the next use opens it again.
      r.result.onclose = () => (shelf = undefined)
      r.result.onversionchange = () => {
        r.result.close()
        shelf = undefined
      }
      ok(r.result)
    }
    r.onerror = () => fail(problem(r.error))
    r.onblocked = () => fail(new ShelfError('blocked'))
  }).catch((e: unknown) => {
    shelf = undefined
    throw problem(e)
  })
  return shelf
}

/** One change or one look; a change is kept whole or not at all. */
async function run<T>(mode: IDBTransactionMode, work: (about: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open()
  return new Promise<T>((ok, fail) => {
    try {
      const tx = db.transaction([ABOUT, FILES], mode)
      const r = work(tx.objectStore(ABOUT), tx.objectStore(FILES))
      tx.oncomplete = () => ok(r?.result as T)
      tx.onabort = tx.onerror = () => fail(problem(tx.error ?? r?.error))
    } catch (e) {
      shelf = undefined
      fail(problem(e))
    }
  })
}

const byAge = (a: Picture, b: Picture) => a.added - b.added || (a.id < b.id ? -1 : 1)
export const allPictures = () => run<Picture[]>('readonly', (about) => about.getAll()).then((all) => all.sort(byAge))
export const fileOf = (id: string) => run<PictureFile | undefined>('readonly', (_, files) => files.get(id))
/** Save pictures: all of them or, when there is no room, none. One with an id that is there already takes its place. */
export const savePictures = (all: readonly FullPicture[]) =>
  run<void>('readwrite', (about, files) => {
    for (const { type, data, ...p } of all) {
      about.put(p)
      files.put({ type, data } satisfies PictureFile, p.id)
    }
  })
export const changeMoods = (p: Picture, moods: Mood[]) => run<void>('readwrite', (about) => void about.put({ ...p, moods }))
export const deletePicture = (id: string) =>
  run<void>('readwrite', (about, files) => {
    about.delete(id)
    files.delete(id)
  })
export const deleteAll = () =>
  run<void>('readwrite', (about, files) => {
    about.clear()
    files.clear()
  })
