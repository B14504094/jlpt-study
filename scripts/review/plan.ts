// Splits the hand review into units (one reviewer each): level × module, cut so one unit fits one reader.
// Writes scripts/review/out/units.json plus, per unit, the lists the automated checks produced for its files
// (furigana readings the tokenizer disagrees with, sentences with words two levels harder), and the random
// 10 % vocabulary and kanji samples (seeded, so the same sample comes out every time).
// Run after readings.ts and data.ts: npx tsx scripts/review/plan.ts < /dev/null
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import { builtKanji, builtVocab, existsSync, join, LEVELS, OUT, readJson, ROOT, writeOut } from './lib.ts'

const MAX = 80_000 // characters of JSON per unit
const size = (rel: string) => readFileSync(join(ROOT, rel), 'utf8').length
const list = (dir: string) => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.json')).sort().map((f) => `${dir}/${f}`) : [])

interface Unit {
  id: string
  module: string
  level: string
  files: string[]
  chars: number
  checked: number
  unit: string
  /** full = everything is read; sample = the random 10 %; lists = follow-up of the automated lists; rest = the other 90 %, read only if the sample fails */
  kind?: 'full' | 'sample' | 'lists' | 'rest'
  context?: string
  levelfit?: string
  extra?: Record<string, unknown>
}
const units: Unit[] = []
for (const d of ['samples', 'units']) rmSync(join(OUT, d), { recursive: true, force: true })

function chunk(files: string[]): string[][] {
  const out: string[][] = []
  let cur: string[] = []
  let n = 0
  for (const f of files) {
    const s = size(f)
    if (cur.length && n + s > MAX) {
      out.push(cur)
      cur = []
      n = 0
    }
    cur.push(f)
    n += s
  }
  if (cur.length) out.push(cur)
  return out
}
const count = (files: string[], fn: (data: any) => number) => files.reduce((n, f) => n + fn(readJson(join(ROOT, f))), 0)

for (const level of LEVELS) {
  const lv = level.toLowerCase()
  // grammar: lesson files
  chunk(list(`content/grammar/${lv}`).filter((f) => /lesson-\d+\.json$/.test(f))).forEach((files, i, all) => {
    units.push({
      id: `grammar-${level}-${i + 1}`, module: 'grammar', level, files, chars: files.reduce((n, f) => n + size(f), 0),
      checked: count(files, (d) => d.length), unit: 'grammar points', extra: { part: `${i + 1}/${all.length}`, titles: `content/grammar/${lv}/lessons.json` },
    })
  })
  // topics
  const topicFiles = readdirSync(join(ROOT, 'content/topics')).filter((t) => existsSync(join(ROOT, `content/topics/${t}/${lv}.json`))).sort().map((t) => `content/topics/${t}/${lv}.json`)
  chunk(topicFiles).forEach((files, i, all) => {
    units.push({
      id: `topics-${level}-${i + 1}`, module: 'topics', level, files, chars: files.reduce((n, f) => n + size(f), 0),
      checked: count(files, (d) => d.sections.reduce((n: number, s: any) => n + 1 + (s.quiz?.length ?? 0), 0)), unit: 'sections and quiz questions', extra: { part: `${i + 1}/${all.length}` },
    })
  })
  // reading, listening
  for (const module of ['reading', 'listening']) {
    chunk(list(`content/${module}/${lv}`)).forEach((files, i, all) => {
      units.push({
        id: `${module}-${level}-${i + 1}`, module, level, files, chars: files.reduce((n, f) => n + size(f), 0),
        checked: count(files, (d) => d.length), unit: module === 'reading' ? 'passages and cloze texts' : 'listening scripts', extra: { part: `${i + 1}/${all.length}` },
      })
    })
  }
  // checkpoint, and word formation (N2) as its own unit
  const cpFile = `content/checkpoint/${lv}.json`
  units.push({
    id: `checkpoint-${level}`, module: 'checkpoint', level, files: [cpFile], chars: size(cpFile),
    checked: count([cpFile], (d) => (d.paraphrase?.length ?? 0) + (d.passages?.length ?? 0) + (d.usage?.length ?? 0)), unit: 'test items',
  })
  const wfFile = `content/word-formation/${lv}.json`
  if (existsSync(join(ROOT, wfFile))) {
    units.push({ id: `wordformation-${level}`, module: 'word-formation', level, files: [wfFile, 'content/word-formation/affixes.json'], chars: size(wfFile), checked: count([wfFile], (d) => d.length), unit: 'word-formation items' })
  }
}

// ---------- samples: a seeded shuffle (mulberry32) ----------
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function shuffle<T>(xs: T[], seed: number): T[] {
  const r = rng(seed)
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const batchOf = new Map<string, string>()
for (const level of LEVELS) for (const f of list(`content/vocab/${level.toLowerCase()}/done`)) for (const e of readJson<any[]>(join(ROOT, f))) batchOf.set(e.id, f)
const slimWord = (v: any) => ({ id: v.id, file: batchOf.get(v.id), word: v.word, reading: v.reading, alt: v.alt, pos: v.pos, verbGroup: v.verbGroup, adjType: v.adjType, meanings: v.meanings, example: v.example, tags: v.tags, freq: v.freq })
const REST_WORDS = 140 // words per reviewer when a whole level has to be read
const SAMPLE_WORDS = 100
const REST_KANJI = 120
const SAMPLE_KANJI = 80
const LIST_ITEMS = 150
const readings = existsSync(join(OUT, 'readings.json')) ? readJson(join(OUT, 'readings.json')).hits : []
const mark = (h: any) => h.text.replace(`{${h.base}|${h.rt}}`, `【{${h.base}|${h.rt}}】`)
const readingLines = (ctx: any[]) => ctx.map((h: any, i: number) => `${i + 1}. ${h.file} ${h.id} ${h.path}\n   written ${h.base}=${h.rt}; tokenizer says ${h.expected}\n   ${mark(h)}`).join('\n') + '\n'
const parts = <T,>(xs: T[], max: number): T[][] => {
  const n = Math.max(1, Math.ceil(xs.length / max))
  const per = Math.ceil(xs.length / n)
  return Array.from({ length: n }, (_, i) => xs.slice(i * per, (i + 1) * per)).filter((p) => p.length)
}
const pad = (n: number) => String(n).padStart(2, '0')

LEVELS.forEach((level, li) => {
  const lv = level.toLowerCase()
  // ----- vocabulary -----
  const all = builtVocab(level)
  const order = shuffle(all, 20261206 + li)
  const n = Math.ceil(all.length / 10)
  const byId = (a: any, b: any) => a.id.localeCompare(b.id)
  parts(order.slice(0, n).sort(byId), SAMPLE_WORDS).forEach((slice, i, arr) => {
    const name = `samples/vocab-${level}-${i + 1}.json`
    writeOut(name, slice.map(slimWord))
    units.push({ id: `vocab-${level}-${i + 1}`, module: 'vocab', level, kind: 'sample', files: [`scripts/review/out/${name}`], chars: 0, checked: slice.length, unit: 'words (random 10 % sample)', extra: { part: `${i + 1}/${arr.length}`, total: all.length } })
  })
  parts(order.slice(n).sort(byId), REST_WORDS).forEach((slice, i, arr) => {
    const name = `samples/vocab-${level}-rest-${pad(i + 1)}.json`
    writeOut(name, slice.map(slimWord))
    units.push({ id: `vocab-${level}-rest-${pad(i + 1)}`, module: 'vocab', level, kind: 'rest', files: [`scripts/review/out/${name}`], chars: 0, checked: slice.length, unit: 'words (rest of the level)', extra: { part: `${i + 1}/${arr.length}`, total: all.length } })
  })
  // ----- kanji -----
  const kf = builtKanji(level)
  const words = new Map(all.map((v) => [v.id, v]))
  const notes = new Map<string, any>((readJson(join(ROOT, `content/kanji/${lv}/notes.json`)).kanji ?? []).map((k: any) => [k.char ?? k.kanji ?? k.id, k]))
  const korder = shuffle(kf.kanji as any[], 20261206 + 10 + li)
  const kn = Math.ceil(kf.kanji.length / 10)
  const slimKanji = (k: any) => ({ ...k, tw: k.tw ?? notes.get(k.char)?.tw, file: `content/kanji/${lv}/notes.json`, compounds: (k.compounds ?? []).map((id: string) => { const w = words.get(id); return w ? `${w.word}（${w.reading}）` : id }) })
  parts(korder.slice(0, kn), SAMPLE_KANJI).forEach((slice, i, arr) => {
    const name = `samples/kanji-${level}-${i + 1}.json`
    const ff = i === 0 ? kf.falseFriends : []
    writeOut(name, { kanji: slice.map(slimKanji), falseFriends: ff })
    units.push({ id: `kanji-${level}-${i + 1}`, module: 'kanji', level, kind: 'sample', files: [`scripts/review/out/${name}`], chars: 0, checked: slice.length + ff.length, unit: i === 0 ? 'kanji (random 10 % sample) and all false-friend notes' : 'kanji (random 10 % sample)', extra: { part: `${i + 1}/${arr.length}`, total: kf.kanji.length, kanji: slice.length, falseFriends: ff.length } })
  })
  parts(korder.slice(kn), REST_KANJI).forEach((slice, i, arr) => {
    const name = `samples/kanji-${level}-rest-${pad(i + 1)}.json`
    writeOut(name, { kanji: slice.map(slimKanji), falseFriends: [] })
    units.push({ id: `kanji-${level}-rest-${pad(i + 1)}`, module: 'kanji', level, kind: 'rest', files: [`scripts/review/out/${name}`], chars: 0, checked: slice.length, unit: 'kanji (rest of the level)', extra: { part: `${i + 1}/${arr.length}`, total: kf.kanji.length } })
  })
  // ----- the automated lists for the whole level's vocabulary examples and kanji notes -----
  for (const module of ['vocab', 'kanji']) {
    const ctx = readings.filter((h: any) => h.kind === 'context' && h.module === module && h.level === level)
    const lfFile = join(OUT, `levelfit-${level}.txt`)
    const blocks = module === 'vocab' && existsSync(lfFile) ? readFileSync(lfFile, 'utf8').split(/\n(?=content\/)/).filter((b) => b.startsWith('content/vocab/')) : []
    const chunks = parts(ctx, LIST_ITEMS)
    if (!chunks.length && blocks.length) chunks.push([])
    chunks.forEach((slice, i, arr) => {
      const id = `${module}-${level}-lists-${i + 1}`
      const u: Unit = { id, module, level, kind: 'lists', files: [], chars: 0, checked: slice.length, unit: 'flagged readings', extra: { part: `${i + 1}/${arr.length}`, contextCount: slice.length } }
      if (slice.length) {
        u.context = `scripts/review/out/units/${id}.readings.txt`
        writeOut(`units/${id}.readings.txt`, readingLines(slice))
      }
      if (i === 0 && blocks.length) {
        u.levelfit = `scripts/review/out/units/${id}.levelfit.txt`
        writeOut(`units/${id}.levelfit.txt`, blocks.join('\n') + '\n')
        u.extra = { ...u.extra, levelfitCount: blocks.length }
        u.checked += blocks.length
        u.unit = 'flagged readings and level-fit sentences'
      }
      units.push(u)
    })
  }
})

// ---------- per-unit lists from the automated checks (units that read whole files) ----------
for (const u of units) {
  if (u.kind) continue
  u.kind = 'full'
  const files = new Set(u.files)
  const ctx = readings.filter((h: any) => h.kind === 'context' && files.has(h.file))
  if (ctx.length) {
    u.context = `scripts/review/out/units/${u.id}.readings.txt`
    writeOut(`units/${u.id}.readings.txt`, readingLines(ctx))
    u.extra = { ...u.extra, contextCount: ctx.length }
  }
  const lfFile = join(OUT, `levelfit-${u.level}.txt`)
  if (existsSync(lfFile)) {
    const blocks = readFileSync(lfFile, 'utf8').split(/\n(?=content\/)/).filter((b) => [...files].some((f) => b.startsWith(f + ' ')))
    if (blocks.length) {
      u.levelfit = `scripts/review/out/units/${u.id}.levelfit.txt`
      writeOut(`units/${u.id}.levelfit.txt`, blocks.join('\n') + '\n')
      u.extra = { ...u.extra, levelfitCount: blocks.length }
    }
  }
}
writeOut('units.json', units)
for (const u of units) console.log(u.id.padEnd(18), String(u.checked).padStart(4), u.unit.padEnd(34), `${Math.round(u.chars / 1000)}k chars`, u.context ? `readings ${(u.extra as any).contextCount}` : '', u.levelfit ? `levelfit ${(u.extra as any).levelfitCount}` : '')
console.log(units.length, 'units')
