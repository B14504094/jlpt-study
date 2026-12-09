/**
 * Checking handwriting against KanjiVG strokes. A stroke is an SVG path in a 109 × 109 box; a drawn stroke is the
 * pointer's track scaled into the same box. Both are resampled to the same number of points spaced evenly along
 * the line, and compared point by point: a drawn stroke matches when the mean distance is within TOLERANCE.
 * Drawn the other way round it matches reversed (wrong direction); matching a later stroke instead of the next
 * one is the wrong order.
 */

export interface Pt {
  x: number
  y: number
}

/** The KanjiVG box. */
export const BOX = 109
/** Mean distance (in the 109 box) within which a drawn stroke counts as that stroke. */
export const TOLERANCE = 15
/** Strokes shorter than this are dots: either direction is fine. */
export const MIN_DIRECTION_LENGTH = 14
/** Points per resampled stroke. */
export const SAMPLES = 24

const TOKEN = /[MmCcSsLlHhVvZz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, out: Pt[], steps = 12) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    })
  }
}

/** The points along an SVG path (the commands KanjiVG uses: M, C, S, L, H, V, Z, absolute and relative). */
export function pathPoints(d: string): Pt[] {
  const tokens = d.match(TOKEN) ?? []
  const out: Pt[] = []
  let i = 0
  let cmd = ''
  let cur: Pt = { x: 0, y: 0 }
  let start: Pt = cur
  let lastCtrl: Pt | undefined
  const num = () => Number(tokens[i++])
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++]
    const rel = cmd === cmd.toLowerCase()
    const at = (x: number, y: number): Pt => (rel ? { x: cur.x + x, y: cur.y + y } : { x, y })
    switch (cmd.toUpperCase()) {
      case 'M': {
        cur = at(num(), num())
        start = cur
        out.push(cur)
        lastCtrl = undefined
        // Further pairs after a moveto are linetos.
        cmd = rel ? 'l' : 'L'
        break
      }
      case 'L': {
        cur = at(num(), num())
        out.push(cur)
        lastCtrl = undefined
        break
      }
      case 'H': {
        const x = num()
        cur = { x: rel ? cur.x + x : x, y: cur.y }
        out.push(cur)
        lastCtrl = undefined
        break
      }
      case 'V': {
        const y = num()
        cur = { x: cur.x, y: rel ? cur.y + y : y }
        out.push(cur)
        lastCtrl = undefined
        break
      }
      case 'C': {
        const c1 = at(num(), num())
        const c2 = at(num(), num())
        const end = at(num(), num())
        cubic(cur, c1, c2, end, out)
        lastCtrl = c2
        cur = end
        break
      }
      case 'S': {
        const c1 = lastCtrl ? { x: 2 * cur.x - lastCtrl.x, y: 2 * cur.y - lastCtrl.y } : cur
        const c2 = at(num(), num())
        const end = at(num(), num())
        cubic(cur, c1, c2, end, out)
        lastCtrl = c2
        cur = end
        break
      }
      case 'Z': {
        cur = start
        out.push(cur)
        lastCtrl = undefined
        break
      }
      default:
        // Something this reader does not know: stop rather than loop.
        return out
    }
  }
  return out
}

const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

export function lengthOf(points: readonly Pt[]): number {
  let n = 0
  for (let i = 1; i < points.length; i++) n += gap(points[i - 1], points[i])
  return n
}

/** `n` points spaced evenly along the line (all at the one point for a tap). */
export function resample(points: readonly Pt[], n = SAMPLES): Pt[] {
  if (points.length === 0) return []
  const total = lengthOf(points)
  if (total === 0) return Array.from({ length: n }, () => ({ ...points[0] }))
  const step = total / (n - 1)
  const out: Pt[] = [{ ...points[0] }]
  let want = step
  let walked = 0
  for (let i = 1; i < points.length && out.length < n; i++) {
    const a = points[i - 1]
    const b = points[i]
    const seg = gap(a, b)
    while (seg > 0 && walked + seg >= want && out.length < n) {
      const t = (want - walked) / seg
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      want += step
    }
    walked += seg
  }
  while (out.length < n) out.push({ ...points[points.length - 1] })
  return out
}

const shapes = new Map<string, Pt[]>()
/** A KanjiVG stroke, resampled (cached: the same strokes are checked again and again). */
export function strokeShape(d: string): Pt[] {
  let s = shapes.get(d)
  if (!s) shapes.set(d, (s = resample(pathPoints(d))))
  return s
}

/** Mean distance between two resampled strokes, point by point. */
export function meanGap(a: readonly Pt[], b: readonly Pt[]): number {
  let n = 0
  for (let i = 0; i < a.length; i++) n += gap(a[i], b[i])
  return n / a.length
}

export type StrokeVerdict = { ok: true } | { ok: false; why: 'direction' | 'order' | 'shape'; stroke: number }

/**
 * Is `drawn` (points in the 109 box) the stroke `next` of `strokes` (KanjiVG paths)? Wrong when it is that stroke
 * drawn the other way round (direction), another stroke still to come (order), or none of them (shape).
 */
export function judgeStroke(drawn: readonly Pt[], strokes: readonly string[], next: number, tolerance = TOLERANCE): StrokeVerdict {
  const d = resample(drawn)
  const expected = strokeShape(strokes[next])
  if (d.length === 0) return { ok: false, why: 'shape', stroke: next }
  const back = [...d].reverse()
  const forward = meanGap(d, expected)
  const reversed = meanGap(back, expected)
  const dot = lengthOf(expected) < MIN_DIRECTION_LENGTH
  // The stroke still to come that the drawing fits best, drawn the right way round.
  let later = -1
  let laterGap = Infinity
  for (let j = next + 1; j < strokes.length; j++) {
    const g = meanGap(d, strokeShape(strokes[j]))
    if (g < laterGap) [later, laterGap] = [j, g]
  }
  // A later stroke that fits far better than this one: drawn out of order (two strokes close together are not
  // told apart: either is accepted).
  const isLater = laterGap <= tolerance && laterGap < Math.min(forward, reversed) / 2
  // Which way round fits better decides the direction (a short stroke drawn backwards can still be within the
  // tolerance, so the tolerance alone would not tell); a dot may be drawn either way.
  if (!isLater && forward <= tolerance && (forward <= reversed || dot)) return { ok: true }
  if (!isLater && reversed <= tolerance && reversed < laterGap) return dot ? { ok: true } : { ok: false, why: 'direction', stroke: next }
  if (laterGap <= tolerance) return { ok: false, why: 'order', stroke: later }
  return { ok: false, why: 'shape', stroke: next }
}

/** The start of a stroke (for the arrow that shows where to begin). */
export const strokeStart = (d: string): Pt => strokeShape(d)[0]
