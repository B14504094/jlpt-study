import { crc32, deflateSync } from 'node:zlib'

/** A PNG file from the colour of each pixel (red, green, blue, opacity). */
export function png(width: number, height: number, at: (x: number, y: number) => readonly number[]): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0, i = 0; y < height; y++) {
    i++
    for (let x = 0; x < width; x++) for (const c of at(x, y)) raw[i++] = c
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    size.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

/**
 * A plain grey figure that stands in for a picture of the study buddy: a large head, a small body with a white middle,
 * and an outline. Only the tests make it; it is never part of the site.
 */
export function greyPicture({ size = 300, grey = 170, arms = 'down', paper = 'white', tight = false }: { size?: number; grey?: number; arms?: 'down' | 'up'; paper?: 'white' | 'clear'; tight?: boolean } = {}): Buffer {
  // `tight`: without the empty edges, as the app keeps a picture.
  const [left, top, w, h] = tight ? [0.245, 0.105, 0.51, 0.78] : [0, 0, 1, 1]
  const up = arms === 'up' ? -1 : 1
  const parts = [
    [0.5, 0.34, 0.24, 0.22],
    [0.5, 0.7, 0.15, 0.17],
    [0.33, 0.62 + up * 0.06, 0.05, 0.09],
    [0.67, 0.62 + up * 0.06, 0.05, 0.09],
  ]
  const [line, middle] = [0.014, [0.5, 0.72, 0.075, 0.09]]
  const inside = ([cx, cy, rx, ry]: number[], x: number, y: number, more = 0) => ((x - cx) / (rx + more)) ** 2 + ((y - cy) / (ry + more)) ** 2 <= 1
  const colour = (x: number, y: number): readonly number[] => {
    if (inside(middle, x, y)) return [255, 255, 255, 255]
    if (inside(middle, x, y, line)) return [70, 70, 70, 255]
    if (parts.some((p) => inside(p, x, y))) return [grey, grey, grey, 255]
    if (parts.some((p) => inside(p, x, y, line))) return [70, 70, 70, 255]
    return paper === 'white' ? [255, 255, 255, 255] : [70, 70, 70, 0]
  }
  return png(Math.round(size * w), Math.round(size * h), (px, py) => {
    const sum = [0, 0, 0, 0]
    for (const a of [0.25, 0.75]) for (const b of [0.25, 0.75]) colour(left + (px + a) / size, top + (py + b) / size).forEach((c, i) => (sum[i] += c / 4))
    return sum.map(Math.round)
  })
}
