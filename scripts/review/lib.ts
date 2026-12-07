// Shared helpers for the review scripts in this folder (run from the repository root with tsx).
// Nothing here changes content: the scripts only read `content/`, `src/` and `raw/` and write to `scripts/review/out/`.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { ROOT } from '../lib/paths.ts'

export const OUT = join(ROOT, 'scripts', 'review', 'out')
export const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
export type Level = (typeof LEVELS)[number]
export const rank = (l: string) => LEVELS.indexOf(l.toUpperCase() as Level)

export function readJson<T = any>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T
}
export function writeOut(name: string, value: unknown): string {
  const file = join(OUT, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', 'utf8')
  return file
}

export type Severity = 'critical' | 'major' | 'minor'
export interface Finding {
  severity: Severity
  level?: string
  location: string
  problem: string
  fix: string
}
export function writeFindings(name: string, module: string, unit: string, checked: number, findings: Finding[]): void {
  writeOut(`findings/${name}.json`, { module, level: 'all', unit, checked, findings })
  const n = (s: Severity) => findings.filter((f) => f.severity === s).length
  console.log(`${name}: checked ${checked} ${unit}; findings ${findings.length} (critical ${n('critical')}, major ${n('major')}, minor ${n('minor')})`)
}

// ---------- kana ----------
export const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/
export const KANJI_G = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/g
export const KANA = /[぀-ゟ゠-ヿ]/
export const JA_CHAR = /[぀-ゟ゠-ヿ㐀-䶿一-鿿々〆]/
export function toHira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}
export const isKanaOnly = (s: string) => /^[぀-ゟ゠-ヿー]+$/.test(s)

// ---------- furigana markup ----------
const RUBY = /\{([^{}|]+)\|([^{}|]+)\}/g
export interface Group {
  base: string
  rt: string
  /** position of the base in the plain text */
  start: number
  end: number
}
export function parseMarkup(markup: string): { plain: string; groups: Group[] } {
  let plain = ''
  const groups: Group[] = []
  let last = 0
  for (const m of markup.matchAll(RUBY)) {
    const at = m.index ?? 0
    plain += markup.slice(last, at)
    groups.push({ base: m[1], rt: m[2], start: plain.length, end: plain.length + m[1].length })
    plain += m[1]
    last = at + m[0].length
  }
  plain += markup.slice(last)
  return { plain, groups }
}
export const strip = (markup: string) => markup.replace(RUBY, '$1')
export const kanaOf = (markup: string) => markup.replace(RUBY, '$2')

// ---------- walking the authored content ----------
export interface Leaf {
  /** repository-relative file */
  file: string
  level: string
  module: string
  /** nearest enclosing id (or kanji char / section id) */
  id: string
  /** JSON path inside the file */
  path: string
  key: string
  value: string
  /** 'ja' = Japanese (markup), 'zh' / 'en' = prose in that language */
  lang: 'ja' | 'zh' | 'en'
  /** for vocab / grammar example pairs: the plain sentence next to a furigana field */
  plain?: string
}

const SKIP_KEYS = new Set([
  'id', 'keys', 'tags', 'pos', 'level', 'topic', 'format', 'speaker', 'kind', 'stem', 'similar', 'refs', 'answer', 'type',
  'lesson', 'freq', 'note_internal', 'position', 'section', 'grammar', 'levels', 'hint', 'accent', 'char', 'on', 'kun', 'tw',
  'affix', 'affixReading', 'group', 'word_id', 'icon', 'href', 'url', 'source',
])

function levelOfFile(rel: string): string {
  const m = /[\\/](n[1-5])[\\/.]/i.exec(rel) ?? /[\\/-](n[1-5])\.json$/i.exec(rel)
  return m ? m[1].toUpperCase() : 'all'
}
function moduleOfFile(rel: string): string {
  const parts = rel.split(/[\\/]/)
  if (parts[0] === 'src') return 'ui-strings'
  return parts[1] ?? 'other'
}

export function contentFiles(): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) {
        if (name === 'todo') continue
        walk(full)
      } else if (name.endsWith('.json')) {
        const rel = relative(ROOT, full).replace(/\\/g, '/')
        if (/\/base\.json$|overrides\.json$|-todo\.json$|affixes\.json$|kanji\/levels\.json$|content\/levels\.json$|notes-\d\.json$|outline\.json$/.test(rel)) continue
        out.push(rel)
      }
    }
  }
  walk(join(ROOT, 'content'))
  return out.sort()
}

/** Every string a learner can read in one content file. */
export function leavesOf(rel: string): Leaf[] {
  const data = readJson(join(ROOT, rel))
  const level = levelOfFile(rel)
  const module = moduleOfFile(rel)
  const leaves: Leaf[] = []
  const visit = (v: unknown, path: string, key: string, id: string, parent: any, inLang: 'zh' | 'en' | null) => {
    if (typeof v === 'string') {
      if (SKIP_KEYS.has(key)) return
      if (key === 'ja' && parent && typeof parent.furigana === 'string') return
      if (key === 'note') return // a plain-string note is for maintainers (vocabulary batches); learner notes are { en, zhHant }
      if (key === 'target' || key === 'reading' || key === 'word' || key === 'pattern' || key === 'formation') {
        // short Japanese labels without furigana duty
        return
      }
      let lang: Leaf['lang']
      if (inLang) lang = inLang
      else if (key === 'zhHant' || key === 'zh') lang = 'zh'
      else if (key === 'en') lang = 'en'
      else if (JA_CHAR.test(v)) lang = 'ja'
      else return
      const leaf: Leaf = { file: rel, level, module, id, path, key, value: v, lang }
      if (key === 'furigana' && parent && typeof parent.ja === 'string') leaf.plain = parent.ja
      leaves.push(leaf)
      return
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => visit(x, `${path}[${i}]`, key, id, parent, inLang))
      return
    }
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const nextId = typeof o.id === 'string' ? o.id : typeof o.char === 'string' ? `${id ? id + ' ' : ''}${o.char}` : id
      for (const [k, x] of Object.entries(o)) {
        const lang: 'zh' | 'en' | null = inLang ?? (k === 'zhHant' || k === 'zh' ? 'zh' : k === 'en' ? 'en' : null)
        visit(x, path ? `${path}.${k}` : k, k, nextId, o, lang)
      }
    }
  }
  visit(data, '', '', '', null, null)
  return leaves
}

export function allLeaves(): Leaf[] {
  return contentFiles().flatMap(leavesOf)
}

/** Japanese fragments quoted inside prose: 「…」 in Chinese, runs of Japanese text in English. */
export function japaneseFragments(text: string, lang: 'zh' | 'en'): string[] {
  if (lang === 'zh') return [...text.matchAll(/「([^「」]*)」/g)].map((m) => m[1]).filter((s) => KANA.test(s) || /\{/.test(s))
  const out: string[] = []
  const re = /(?:\{[^{}|]+\|[^{}|]+\}|[぀-ゟ゠-ヿ㐀-䶿一-鿿々〆ー、。！？〜～（）「」・])+/g
  for (const m of text.matchAll(re)) if (/[぀-ゟ゠-ヿ{]/.test(m[0])) out.push(m[0])
  return out
}
/** Chinese text with the Japanese taken out (quoted Japanese and furigana markup). */
export function chineseOnly(text: string): string {
  return text.replace(/「[^「」]*」/g, '「」').replace(RUBY, '')
}

// ---------- built data ----------
export function builtVocab(level: string): any[] {
  return readJson(join(ROOT, 'src', 'data', 'vocab', `${level.toLowerCase()}.json`))
}
export function builtGrammar(level: string): any {
  return readJson(join(ROOT, 'src', 'data', 'grammar', `${level.toLowerCase()}.json`))
}
export function builtKanji(level: string): any {
  return readJson(join(ROOT, 'src', 'data', 'kanji', `${level.toLowerCase()}.json`))
}

// ---------- JMdict ----------
export interface JmWord {
  kanji: { text: string; common: boolean; tags: string[] }[]
  kana: { text: string; common: boolean; tags: string[]; appliesToKanji: string[] }[]
  sense: { partOfSpeech: string[]; gloss: { text: string }[]; misc?: string[] }[]
}
let jm: JmWord[] | undefined
export function jmdict(): JmWord[] {
  if (!jm) {
    const dir = join(ROOT, 'raw', 'jmdict')
    const name = readdirSync(dir).find((f) => /^jmdict-eng-.*\.json$/.test(f))
    if (!name) throw new Error('raw/jmdict/jmdict-eng-*.json is missing')
    jm = readJson<{ words: JmWord[] }>(join(dir, name)).words
  }
  return jm
}
/** written form → readings, and written form → entries */
export function jmIndex(): { byKanji: Map<string, JmWord[]>; byKana: Map<string, JmWord[]> } {
  const byKanji = new Map<string, JmWord[]>()
  const byKana = new Map<string, JmWord[]>()
  const add = (m: Map<string, JmWord[]>, k: string, e: JmWord) => {
    const l = m.get(k)
    if (l) l.push(e)
    else m.set(k, [e])
  }
  for (const e of jmdict()) {
    for (const k of e.kanji) add(byKanji, k.text, e)
    for (const k of e.kana) add(byKana, k.text, e)
  }
  return { byKanji, byKana }
}
export function readingsOf(e: JmWord, written: string): string[] {
  return e.kana.filter((k) => k.appliesToKanji.includes('*') || k.appliesToKanji.includes(written)).map((k) => k.text)
}

export function kanjidic(): Map<string, { on: string[]; kun: string[]; nanori: string[]; strokes: number }> {
  const dir = join(ROOT, 'raw', 'kanjidic2')
  const name = readdirSync(dir).find((f) => /^kanjidic2-en-.*\.json$/.test(f))
  if (!name) throw new Error('raw/kanjidic2 is missing')
  const map = new Map<string, { on: string[]; kun: string[]; nanori: string[]; strokes: number }>()
  for (const c of readJson<{ characters: any[] }>(join(dir, name)).characters) {
    const rm = c.readingMeaning
    const readings = rm?.groups?.flatMap((g: any) => g.readings) ?? []
    map.set(c.literal, {
      on: readings.filter((r: any) => r.type === 'ja_on').map((r: any) => toHira(r.value)),
      kun: readings.filter((r: any) => r.type === 'ja_kun').map((r: any) => r.value),
      nanori: rm?.nanori ?? [],
      strokes: c.misc?.strokeCounts?.[0] ?? 0,
    })
  }
  return map
}

// ---------- kuromoji ----------
export interface Token {
  surface_form: string
  pos: string
  pos_detail_1: string
  pos_detail_2: string
  pos_detail_3: string
  conjugated_type: string
  conjugated_form: string
  basic_form: string
  reading?: string
  pronunciation?: string
  word_position: number
  word_type: string
}
export function tokenizer(): Promise<{ tokenize(text: string): Token[] }> {
  const require = createRequire(import.meta.url)
  const kuromoji = require('kuromoji')
  return new Promise((resolve, reject) => {
    kuromoji.builder({ dicPath: join(ROOT, 'node_modules', 'kuromoji', 'dict') }).build((err: unknown, t: any) => (err ? reject(err) : resolve(t)))
  })
}

export { ROOT, existsSync, join }
