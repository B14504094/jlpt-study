/** The pictures as the pages need them: the list of them, and one of them ready to be shown. */
import { create } from 'zustand'
import { BUILT_IN } from '../data/buddyPictures.ts'
import { useBuddy } from '../store/buddy.ts'
import { picturesFor, type Mood } from './moods.ts'
import { allPictures, fileOf, type Picture } from './shelf.ts'

/** The learner's own pictures; nothing until they were read. */
export const useGallery = create<{ all?: Picture[] }>(() => ({}))

/** Read them again (after a change). The pages without this code know only how many there are. */
export async function refresh(): Promise<Picture[]> {
  const all = await allPictures()
  useGallery.setState({ all })
  if (useBuddy.getState().pictures !== all.length) useBuddy.setState({ pictures: all.length })
  return all
}

export interface Shown {
  id: string
  src: string
  opaque: boolean
}

const urls = new Map<string, Promise<string | undefined>>()
/** The address of a saved picture in this page. */
export function urlOf(id: string): Promise<string | undefined> {
  let url = urls.get(id)
  if (!url) {
    url = fileOf(id).then((f) => f && URL.createObjectURL(new Blob([f.data], { type: f.type })))
    url.catch(() => urls.delete(id))
    urls.set(id, url)
  }
  return url
}
/** Deleted, or replaced by an import: its address goes too. */
export function forget(...ids: string[]): void {
  for (const id of ids) {
    void urls.get(id)?.then((u) => u && URL.revokeObjectURL(u))
    urls.delete(id)
  }
}

let last = ''
/** A picture for this mood, decoded, so that it appears at once. Another one than the last time, when there are several. */
export async function pictureFor(mood: Mood): Promise<Shown | undefined> {
  const own = useGallery.getState().all ?? (await refresh())
  const from = own.length ? picturesFor(mood, own) : picturesFor(mood, BUILT_IN.map((p) => ({ ...p, id: p.file, opaque: false })))
  const others = from.length > 1 ? from.filter((p) => p.id !== last) : from
  const p = others[Math.floor(Math.random() * others.length)]
  if (!p) return undefined
  const src = 'file' in p ? `${import.meta.env.BASE_URL}buddy/${p.id}` : await urlOf(p.id)
  if (!src) return undefined
  const img = new Image()
  img.src = src
  await img.decode()
  last = p.id
  return { id: p.id, src, opaque: p.opaque }
}
