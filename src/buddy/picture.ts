/** From a file on the learner's device to a small picture. All of it happens in the browser; nothing is sent anywhere. */
import { TYPES } from './box.ts'
import { crop, drawnPart, fit, LONGEST, opaque, outside, whiteAround, whiteEdge, withoutOutside, type Pixels } from './pixels.ts'
import type { PictureFile } from './shelf.ts'

/** `type`: not a PNG, JPG or WebP. `unreadable`: it says it is one, but does not open. `empty`: nothing is drawn on it. */
export class PictureError extends Error {
  readonly why: 'type' | 'unreadable' | 'empty'
  constructor(why: 'type' | 'unreadable' | 'empty') {
    super(why)
    this.why = why
  }
}

export interface Made extends PictureFile {
  w: number
  h: number
  opaque: boolean
}
export interface Draft {
  whole: Made
  /** Without its white background, when it has white around the drawing. */
  cut?: Made
  /** It lies on white: most likely the learner wants it without. */
  onWhite: boolean
}

/** What a file is by its first bytes: its name may say something else. */
export function typeOf(start: Uint8Array): string | undefined {
  const text = (from: number, to: number) => String.fromCharCode(...start.subarray(from, to))
  if (text(1, 4) === 'PNG' && start[0] === 0x89) return 'image/png'
  if (start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff) return 'image/jpeg'
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp'
  return undefined
}

function canvasOf(w: number, h: number): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g) throw new PictureError('unreadable')
  g.imageSmoothingQuality = 'high'
  return { canvas, g }
}

const toBlob = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.9))

async function save(p: Pixels): Promise<Made> {
  const { canvas, g } = canvasOf(p.width, p.height)
  const image = g.createImageData(p.width, p.height)
  image.data.set(p.data)
  g.putImageData(image, 0, 0)
  const solid = opaque(p)
  let blob = await toBlob(canvas, 'image/webp')
  // (Safari makes no WebP: it gives a PNG instead, and says so. A photo is much smaller as a JPG.)
  if (blob?.type !== 'image/webp' && solid) blob = (await toBlob(canvas, 'image/jpeg')) ?? blob
  if (!blob || !TYPES.includes(blob.type)) throw new PictureError('unreadable')
  return { type: blob.type, data: await blob.arrayBuffer(), w: p.width, h: p.height, opaque: solid }
}

/** The size at which the empty edges are looked for. */
const LOOK = 1024
/** So much of the edge stays around the drawing while the white is taken away: all of it is connected there. */
const RIM = 4

const trimmed = (p: Pixels) => {
  const part = drawnPart(p)
  if (!part) throw new PictureError('empty')
  // (A light line in the rim may count now and not on the smaller copy.)
  return crop(p, { ...part, w: Math.min(part.w, LONGEST), h: Math.min(part.h, LONGEST) })
}

export async function readPicture(file: Blob): Promise<Draft> {
  const start = await file
    .slice(0, 12)
    .arrayBuffer()
    .then((b) => new Uint8Array(b))
    .catch(() => {
      throw new PictureError('unreadable')
    })
  const type = typeOf(start)
  if (!type) throw new PictureError('type')
  const url = URL.createObjectURL(new Blob([file], { type }))
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw new PictureError('unreadable')
    })
    const [W, H] = [img.naturalWidth, img.naturalHeight]
    if (!W || !H) throw new PictureError('unreadable')

    // Where the drawing is, on a smaller copy; then that part of the picture itself, at the size it is kept.
    const small = fit(W, H, LOOK)
    const look = canvasOf(small.w, small.h).g
    look.drawImage(img, 0, 0, small.w, small.h)
    const part = drawnPart(look.getImageData(0, 0, small.w, small.h))
    if (!part) throw new PictureError('empty')
    const k = W / small.w
    const left = Math.max(0, (part.x - 1) * k)
    const top = Math.max(0, (part.y - 1) * k)
    const w = Math.min(W, (part.x + part.w + 1) * k) - left
    const h = Math.min(H, (part.y + part.h + 1) * k) - top
    const size = fit(Math.round(w), Math.round(h))
    const { g } = canvasOf(size.w + 2 * RIM, size.h + 2 * RIM)
    // The rim is what is around the drawing in the picture itself, or see-through where the picture ends.
    const [rx, ry] = [(RIM * w) / size.w, (RIM * h) / size.h]
    const [x0, y0] = [Math.max(0, left - rx), Math.max(0, top - ry)]
    const [x1, y1] = [Math.min(W, left + w + rx), Math.min(H, top + h + ry)]
    const at = (x: number, from: number, r: number) => ((x - from) / r) * RIM + RIM
    g.drawImage(img, x0, y0, x1 - x0, y1 - y0, at(x0, left, rx), at(y0, top, ry), ((x1 - x0) / rx) * RIM, ((y1 - y0) / ry) * RIM)
    const pixels: Pixels = g.getImageData(0, 0, size.w + 2 * RIM, size.h + 2 * RIM)

    const out = outside(pixels)
    const whole = trimmed(pixels)
    // Less than this is no background: a few light pixels at the edge.
    if (whiteAround(pixels, out) < 0.01) return { whole: await save(whole), onWhite: false }
    return { whole: await save(whole), cut: await save(trimmed(withoutOutside(pixels, out))), onWhite: whiteEdge(look.getImageData(0, 0, small.w, small.h)) }
  } finally {
    URL.revokeObjectURL(url)
  }
}
