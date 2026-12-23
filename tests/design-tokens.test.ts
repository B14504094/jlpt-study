import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = readdirSync('src', { recursive: true, encoding: 'utf-8' }).filter((f) => f.endsWith('.tsx'))
const read = (f: string) => readFileSync(join('src', f), 'utf-8')

/** WCAG contrast of two hex colours. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const css = readFileSync('src/styles/tokens.css', 'utf-8')
const [lightCss, darkCss] = css.split('.dark {')
const colours = (block: string) => Object.fromEntries([...block.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]))
const LIGHT = colours(lightCss)
const DARK = { ...LIGHT, ...colours(darkCss) }

describe('design tokens', () => {
  it('pages use the tokens: no raw palette colours, no per-class dark mode, no loose radius or shadow', () => {
    const raw =
      /(?<![\w-])(?:text|bg|border(?:-[trblxy])?|ring|outline|fill|stroke|divide|accent|from|to)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+|white(?![\w-]))|(?<![\w-])dark:|(?<![\w-])rounded-(?:md|lg|xl|2xl|3xl)(?![\w-])|(?<![\w-])shadow-(?:sm|md|lg|xl)|bg-gradient|backdrop-blur/g
    const found = files.flatMap((f) => (read(f).match(raw) ?? []).map((c) => `${f}: ${c}`))
    expect(found).toEqual([])
  })

  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('%s: text is AA on every surface it is used on', (_name, c) => {
    const low = [
      ...['paper', 'sheet', 'shade', 'wash'].flatMap((bg) => ['ink', 'soft', 'act'].map((fg) => [fg, bg])),
      ['on-act', 'act'],
      ['on-act', 'act-strong'],
      ...['paper', 'sheet'].flatMap((bg) => ['good', 'bad'].map((fg) => [fg, bg])),
      ['faded', 'sheet'],
      ['good', 'good-wash'],
      ['bad', 'bad-wash'],
      ['ink', 'good-wash'],
      ['ink', 'bad-wash'],
      ['soft', 'good-wash'],
      ['soft', 'bad-wash'],
    ].filter(([fg, bg]) => contrast(c[fg], c[bg]) < 4.5)
    expect(low).toEqual([])
  })

  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('%s: the lines of the squares stay much fainter than the text, and a control has a visible outline', (_name, c) => {
    for (const line of ['grid', 'frame', 'line']) expect(contrast(c[line], c.sheet), line).toBeLessThan(2.2)
    expect(contrast(c.grid, c.sheet)).toBeLessThan(contrast(c.soft, c.sheet) / 3)
    for (const bg of ['paper', 'sheet']) expect(contrast(c.edge, c[bg]), bg).toBeGreaterThanOrEqual(3)
    // The lighter ink of a skipped step reads clearly lighter than ink.
    expect(contrast(c.faded, c.sheet)).toBeLessThan(contrast(c.ink, c.sheet) / 2.5)
  })
})
