/**
 * Stroke-order data.
 *
 *   npm run data:strokes
 *
 * Reads the KanjiVG stroke files (raw/kanjivg/kanji/<code point>.svg, from the
 * "main" zip of a KanjiVG release) and writes the stroke paths, in writing order,
 * for all kana and for the kanji of every level that has content/kanji/<level>/base.json:
 *
 *   src/data/strokes/kana.json, src/data/strokes/<level>.json
 *
 * KanjiVG is © Ulrich Apel, CC BY-SA 3.0; the derived files stay under that licence.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONTENT, DATA, RAW, existsSync, lower, readJson, writeJson } from './lib/paths.ts'
import { LEVELS, type Level } from '../src/data/schema.ts'

const dir = join(RAW, 'kanjivg', 'kanji')
if (!existsSync(dir)) {
  console.error('raw/kanjivg/kanji not found. Unzip kanjivg-<date>-main.zip from https://github.com/KanjiVG/kanjivg/releases into raw/kanjivg/.')
  process.exit(1)
}

/** Stroke paths of one character, or undefined when KanjiVG does not have it. */
function strokes(char: string): string[] | undefined {
  const file = join(dir, `${char.codePointAt(0)!.toString(16).padStart(5, '0')}.svg`)
  if (!existsSync(file)) return undefined
  const svg = readFileSync(file, 'utf8')
  const found: { n: number; d: string }[] = []
  for (const tag of svg.match(/<path[^>]*>/g) ?? []) {
    const n = /id="kvg:[0-9a-f]+-s(\d+)"/.exec(tag)
    const d = / d="([^"]+)"/.exec(tag)
    if (n && d) found.push({ n: Number(n[1]), d: d[1].trim() })
  }
  found.sort((a, b) => a.n - b.n)
  return found.length ? found.map((s) => s.d) : undefined
}

function build(chars: Iterable<string>): { out: Record<string, string[]>; missing: string[] } {
  const out: Record<string, string[]> = {}
  const missing: string[] = []
  for (const c of chars) {
    const s = strokes(c)
    if (s) out[c] = s
    else missing.push(c)
  }
  return { out, missing }
}

function range(from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))
}

const kana = build([...range(0x3041, 0x3096), ...range(0x30a1, 0x30fa), 'ー'])
writeJson(join(DATA, 'strokes', 'kana.json'), kana.out, false)
console.log(`kana: ${Object.keys(kana.out).length} characters${kana.missing.length ? ` (not in KanjiVG: ${kana.missing.join(' ')})` : ''}`)

for (const level of LEVELS) {
  const base = join(CONTENT, 'kanji', lower(level as Level), 'base.json')
  if (!existsSync(base)) continue
  const { out, missing } = build(readJson<{ char: string }[]>(base).map((k) => k.char))
  writeJson(join(DATA, 'strokes', `${lower(level as Level)}.json`), out, false)
  console.log(`${level}: ${Object.keys(out).length} kanji${missing.length ? ` (not in KanjiVG: ${missing.join(' ')})` : ''}`)
}
