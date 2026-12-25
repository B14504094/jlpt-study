/** The pictures as one file, to take them to another device. Nothing else is in it, and the export of the progress has no pictures. */
import { isMood, type Mood } from './moods.ts'
import { LONGEST } from './pixels.ts'
import type { FullPicture } from './shelf.ts'

const KIND = 'jlpt-study-pictures'
export const TYPES = ['image/png', 'image/jpeg', 'image/webp']

interface Saved {
  id: string
  moods: Mood[]
  w: number
  h: number
  opaque: boolean
  added: number
  type: string
  data: string
}

function toText(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}
const toBytes = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer

export const pack = (all: readonly FullPicture[]) => ({ kind: KIND, version: 1, pictures: all.map((p): Saved => ({ ...p, data: toText(p.data) })) })

const size = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0 && (x as number) <= LONGEST

/** The pictures of such a file; nothing when it is another kind of file. What is damaged is left out. */
export function unpack(text: string): FullPicture[] | undefined {
  let file: { kind?: unknown; pictures?: unknown }
  try {
    file = JSON.parse(text)
  } catch {
    return undefined
  }
  if (file?.kind !== KIND || !Array.isArray(file.pictures)) return undefined
  return file.pictures.flatMap((x: Partial<Saved> | null): FullPicture[] => {
    if (!x || typeof x.id !== 'string' || !x.id || !size(x.w) || !size(x.h) || typeof x.data !== 'string' || !TYPES.includes(x.type!)) return []
    const moods = Array.isArray(x.moods) ? x.moods.filter(isMood) : []
    try {
      return moods.length ? [{ id: x.id, moods, w: x.w, h: x.h, opaque: x.opaque === true, added: Number(x.added) || 0, type: x.type!, data: toBytes(x.data) }] : []
    } catch {
      return []
    }
  })
}
