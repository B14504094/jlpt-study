/**
 * Kanji components, for the "build the kanji" questions.
 *
 *   npm run data:parts
 *
 * Reads the KanjiVG files (raw/kanjivg/kanji/<code point>.svg, as for `npm run data:strokes`) and writes, for the
 * kanji of every level, the parts the kanji is first split into (休 → 亻 木, 語 → 言 吾), in writing order:
 *
 *   src/data/kanjiParts.json   { "休": ["亻", "木"], … }
 *
 * A kanji is left out when KanjiVG does not split it into at least two named parts that cover every stroke, or
 * when a part is not a character every Japanese font has (CJK Unified Ideographs). KanjiVG is © Ulrich Apel,
 * CC BY-SA 3.0; the derived file stays under that licence.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CONTENT, DATA, RAW, existsSync, lower, readJson, writeJson } from './lib/paths.ts'
import { LEVELS, type Level } from '../src/data/schema.ts'
import { partsFromSvg } from './lib/kanjiParts.ts'

const dir = join(RAW, 'kanjivg', 'kanji')
if (!existsSync(dir)) {
  console.error('raw/kanjivg/kanji not found. Unzip kanjivg-<date>-main.zip from https://github.com/KanjiVG/kanjivg/releases into raw/kanjivg/.')
  process.exit(1)
}

const out: Record<string, string[]> = {}
for (const level of LEVELS) {
  const base = join(CONTENT, 'kanji', lower(level as Level), 'base.json')
  if (!existsSync(base)) continue
  let n = 0
  const chars = readJson<{ char: string }[]>(base).map((k) => k.char)
  for (const c of chars) {
    const file = join(dir, `${c.codePointAt(0)!.toString(16).padStart(5, '0')}.svg`)
    if (!existsSync(file)) continue
    const parts = partsFromSvg(readFileSync(file, 'utf8'), c)
    if (parts) {
      out[c] = parts
      n++
    }
  }
  console.log(`${level}: ${n} of ${chars.length} kanji have parts`)
}
writeJson(join(DATA, 'kanjiParts.json'), out, false)
