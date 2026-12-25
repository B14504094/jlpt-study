/** What is done to a picture before it is saved, as plain work on its pixels (red, green, blue, opacity). */

export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** The longest side of a saved picture. */
export const LONGEST = 512
/** The size to save a picture at: smaller when it is too large, never larger. */
export function fit(w: number, h: number, longest = LONGEST): { w: number; h: number } {
  const k = Math.min(1, longest / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

const CLEAR = 16
/** White, or so nearly white that nobody sees the difference (a JPG is never quite white). */
const white = (d: Uint8ClampedArray, i: number) => {
  const [r, g, b] = [d[i], d[i + 1], d[i + 2]]
  return Math.min(r, g, b) >= 238 && Math.max(r, g, b) - Math.min(r, g, b) <= 12
}
const empty = (d: Uint8ClampedArray, i: number) => d[i + 3] < CLEAR || white(d, i)
/** Light enough to be what a JPG leaves in the white beside a line. */
const nearlyWhite = (d: Uint8ClampedArray, i: number) => {
  const [r, g, b] = [d[i], d[i + 1], d[i + 2]]
  return Math.min(r, g, b) >= 205 && Math.max(r, g, b) - Math.min(r, g, b) <= 30
}

/** The part of a picture that is drawn on: without its white or see-through edges. Nothing when all of it is empty. */
export function drawnPart({ data, width, height }: Pixels): Box | undefined {
  const rows = new Uint32Array(height)
  const cols = new Uint32Array(width)
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i += 4)
      if (!empty(data, i)) {
        rows[y]++
        cols[x]++
      }
  // (One pixel alone in its row is a speck, unless the whole picture is that small.)
  const least = Math.min(width, height) > 32 ? 2 : 1
  const ends = (n: Uint32Array) => [n.findIndex((k) => k >= least), n.findLastIndex((k) => k >= least)]
  const [top, bottom] = ends(rows)
  const [left, right] = ends(cols)
  return top < 0 || left < 0 ? undefined : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
}

export function crop({ data, width }: Pixels, box: Box): Pixels {
  const out = new Uint8ClampedArray(box.w * box.h * 4)
  for (let y = 0; y < box.h; y++) {
    const from = ((box.y + y) * width + box.x) * 4
    out.set(data.subarray(from, from + box.w * 4), y * box.w * 4)
  }
  return { data: out, width: box.w, height: box.h }
}

/**
 * The white (and the see-through) that is connected to the outer edge. White inside the drawing is not: it is found by
 * walking in from the edge, and a line stops the walk, also one with a gap of a pixel or two.
 */
export function outside({ data, width, height }: Pixels): Uint8Array {
  const n = width * height
  const open = new Uint8Array(n)
  for (let i = 0; i < n; i++) open[i] = empty(data, i * 4) ? 1 : 0
  const near = (i: number, visit: (j: number) => void) => {
    const x = i % width
    const y = (i - x) / width
    for (let b = Math.max(0, y - 1); b <= Math.min(height - 1, y + 1); b++)
      for (let a = Math.max(0, x - 1); a <= Math.min(width - 1, x + 1); a++) if (a !== x || b !== y) visit(b * width + a)
  }
  // The dots a JPG leaves in the white beside a line are white too: light, and with white on most sides, or between white
  // and a line. (A light part of the drawing has more of its own colour around it, and stays.)
  for (let pass = 0; pass < 3; pass++) {
    const specks: number[] = []
    for (let i = 0; i < n; i++) {
      if (open[i] || !nearlyWhite(data, i * 4)) continue
      let around = 0
      let same = 0
      near(i, (j) => {
        if (open[j]) around++
        else if (nearlyWhite(data, j * 4)) same++
      })
      if (around >= 5 || (around >= 2 && same <= 2)) specks.push(i)
    }
    if (!specks.length) break
    for (const i of specks) open[i] = 1
  }
  // The lines are made one pixel thicker first, which closes small gaps.
  const free = open.slice()
  for (let i = 0; i < n; i++) if (!open[i]) near(i, (j) => (free[j] = 0))
  const out = new Uint8Array(n)
  const stack: number[] = []
  const enter = (i: number) => {
    if (!free[i] || out[i]) return
    out[i] = 1
    stack.push(i)
  }
  for (let x = 0; x < width; x++) {
    enter(x)
    enter((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    enter(y * width)
    enter(y * width + width - 1)
  }
  for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
    const x = i % width
    if (x > 0) enter(i - 1)
    if (x < width - 1) enter(i + 1)
    if (i >= width) enter(i - width)
    if (i < n - width) enter(i + width)
  }
  // Then back to the lines themselves.
  const back: number[] = []
  for (let i = 0; i < n; i++) if (out[i]) near(i, (j) => open[j] && !out[j] && back.push(j))
  for (const j of back) out[j] = 1
  return out
}

/** How much white a picture has around the drawing, as a share of it (what is see-through already does not count). */
export function whiteAround({ data }: Pixels, out: Uint8Array): number {
  let n = 0
  for (let i = 0; i < out.length; i++) if (out[i] && data[i * 4 + 3] >= CLEAR) n++
  return n / Math.max(1, out.length)
}

/** Whether the outer edge of a picture is mostly white: then it has a white background. */
export function whiteEdge({ data, width, height }: Pixels): boolean {
  let n = 0
  let all = 0
  const look = (x: number, y: number) => {
    const i = (y * width + x) * 4
    all++
    if (data[i + 3] >= CLEAR && white(data, i)) n++
  }
  for (let x = 0; x < width; x++) {
    look(x, 0)
    look(x, height - 1)
  }
  for (let y = 1; y < height - 1; y++) {
    look(0, y)
    look(width - 1, y)
  }
  return n >= all * 0.6
}

/** The picture without its white background. Where a line fades into the white, it fades into nothing instead. */
export function withoutOutside({ data, width, height }: Pixels, out: Uint8Array): Pixels {
  const d = data.slice()
  const light = (i: number) => (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10
  for (let i = 0; i < out.length; i++) {
    if (out[i]) {
      d[i * 4 + 3] = 0
      continue
    }
    const x = i % width
    const y = (i - x) / width
    let edge = false
    let dark = i
    for (let b = Math.max(0, y - 1); b <= Math.min(height - 1, y + 1); b++)
      for (let a = Math.max(0, x - 1); a <= Math.min(width - 1, x + 1); a++) {
        const j = b * width + a
        if (out[j]) edge = true
        else if (light(j) < light(dark)) dark = j
      }
    if (!edge || light(i) - light(dark) < 24) continue
    d[i * 4 + 3] = Math.round((data[i * 4 + 3] * (255 - light(i))) / (255 - light(dark)))
    for (let c = 0; c < 3; c++) d[i * 4 + c] = data[dark * 4 + c]
  }
  return { data: d, width, height }
}

/** Whether nothing of a picture is see-through (a photo, or a drawing on its background). */
export function opaque({ data }: Pixels): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return false
  return true
}
