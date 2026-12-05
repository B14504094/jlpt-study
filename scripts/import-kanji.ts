/**
 * Step 1 of the kanji workflow.
 *
 *   npm run data:kanji -- n5
 *
 * Reads KANJIDIC2 (raw/kanjidic2/kanjidic2-en-*.json, from jmdict-simplified) and the
 * community JLPT level list (content/kanji/levels.json; rebuilt from
 * raw/kanji-data/kanji.json when that file is present) and writes
 * content/kanji/<level>/base.json: id, character, stroke count, radical, every
 * reading and English meaning KANJIDIC2 gives. Ids are frozen once written.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CONTENT, RAW, existsSync, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import { LEVELS, type Level } from '../src/data/schema.ts'

interface KdChar {
  literal: string
  radicals: { type: string; value: number }[]
  misc: { grade: number | null; strokeCounts: number[]; frequency: number | null }
  readingMeaning: { groups: { readings: { type: string; value: string }[]; meanings: { lang: string; value: string }[] }[] } | null
}
interface Kanjidic { version: string; dictDate: string; characters: KdChar[] }

export interface BaseKanji {
  id: string
  char: string
  strokes: number
  radical: { char: string; number: number }
  on: string[]
  kun: string[]
  en: string[]
  freq?: number
  grade?: number
}

export interface KanjiLevels {
  source: string
  levels: Record<Level, string>
}

const level = parseLevel(process.argv[2])
const lv = lower(level)

// ---------- level list ----------
const levelsFile = join(CONTENT, 'kanji', 'levels.json')
const community = join(RAW, 'kanji-data', 'kanji.json')
if (existsSync(community)) {
  const data = readJson<Record<string, { jlpt_new: number | null }>>(community)
  const levels = Object.fromEntries(LEVELS.map((l) => [l, ''])) as Record<Level, string>
  for (const [char, info] of Object.entries(data)) {
    if (info.jlpt_new) levels[`N${info.jlpt_new}` as Level] += char
  }
  const out: KanjiLevels = {
    source:
      "JLPT kanji lists compiled by Jonathan Waller (tanos.co.uk, CC BY), taken from the jlpt_new field of davidluzgouveia/kanji-data (MIT).",
    levels,
  }
  writeJson(levelsFile, out)
}
if (!existsSync(levelsFile)) {
  console.error('content/kanji/levels.json is missing and raw/kanji-data/kanji.json is not there to rebuild it.')
  process.exit(1)
}
const chars = [...readJson<KanjiLevels>(levelsFile).levels[level]]

// ---------- KANJIDIC2 ----------
const dir = join(RAW, 'kanjidic2')
const file = existsSync(dir) ? readdirSync(dir).find((f) => /^kanjidic2-en-.*\.json$/.test(f)) : undefined
if (!file) {
  console.error('raw/kanjidic2/kanjidic2-en-<version>.json not found. Download it from the jmdict-simplified releases.')
  process.exit(1)
}
const dict = readJson<Kanjidic>(join(dir, file))
const byChar = new Map(dict.characters.map((c) => [c.literal, c]))

/** Kangxi radical number → the radical as an ordinary character (⼈ → 人). */
export function radicalChar(n: number): string {
  return String.fromCodePoint(0x2f00 + n - 1).normalize('NFKC')
}

const baseFile = join(CONTENT, 'kanji', lv, 'base.json')
const existing = existsSync(baseFile) ? readJson<BaseKanji[]>(baseFile) : []
const idOf = new Map(existing.map((k) => [k.char, k.id]))
let next = existing.reduce((m, k) => Math.max(m, Number(k.id.split('-')[2])), 0)

const entries: BaseKanji[] = []
const missing: string[] = []
for (const char of chars) {
  const c = byChar.get(char)
  if (!c) {
    missing.push(char)
    continue
  }
  const groups = c.readingMeaning?.groups ?? []
  const readings = groups.flatMap((g) => g.readings)
  const radical = c.radicals.find((r) => r.type === 'classical')?.value ?? 1
  entries.push({
    id: idOf.get(char) ?? '',
    char,
    strokes: c.misc.strokeCounts[0],
    radical: { char: radicalChar(radical), number: radical },
    on: readings.filter((r) => r.type === 'ja_on').map((r) => r.value),
    kun: readings.filter((r) => r.type === 'ja_kun').map((r) => r.value),
    en: groups.flatMap((g) => g.meanings.filter((m) => m.lang === 'en').map((m) => m.value)),
    ...(c.misc.frequency ? { freq: c.misc.frequency } : {}),
    ...(c.misc.grade ? { grade: c.misc.grade } : {}),
  })
}
// New kanji get ids in order of newspaper frequency; existing ids never change.
const fresh = entries.filter((e) => !e.id).sort((a, b) => (a.freq ?? 9999) - (b.freq ?? 9999) || a.char.localeCompare(b.char))
for (const e of fresh) e.id = `${lv}-k-${String(++next).padStart(3, '0')}`
entries.sort((a, b) => a.id.localeCompare(b.id))

writeJson(baseFile, entries)
// Keep the other recorded sources (the KanjiVG release is set when the stroke files are imported).
const sourcesFile = join(CONTENT, 'kanji', 'sources.json')
const previous = existsSync(sourcesFile) ? readJson<Record<string, string>>(sourcesFile) : {}
writeJson(sourcesFile, { ...previous, kanjidicVersion: dict.version, kanjidicDate: dict.dictDate })
console.log(`${level}: ${entries.length} kanji written to content/kanji/${lv}/base.json (KANJIDIC2 ${dict.version}, ${dict.dictDate})`)
if (missing.length) console.warn(`not in KANJIDIC2: ${missing.join(' ')}`)
