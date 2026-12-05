/**
 * Build the app data for one level from the authored content.
 *
 *   npm run data:merge -- n5 [--allow-partial]
 *
 * content/vocab/<level>/{base.json,done/*.json}      → src/data/vocab/<level>.json
 * content/grammar/<level>/{outline,lessons,lesson-*} → src/data/grammar/<level>.json
 * content/checkpoint/<level>.json                    → src/data/checkpoint/<level>.json
 * and refreshes src/data/manifest.json for all levels.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CONTENT, DATA, existsSync, listJson, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import type { AuthoredVocab } from './lib/checks.ts'
import type { BaseWord } from './import-vocab.ts'
import {
  LEVELS,
  TAGS,
  type CheckpointData,
  type ConjReference,
  type GrammarFile,
  type GrammarPoint,
  type Level,
  type Localized,
  type Manifest,
  type VocabItem,
} from '../src/data/schema.ts'

const level = parseLevel(process.argv[2])
const allowPartial = process.argv.includes('--allow-partial')
const lv = lower(level)
const LESSON_SIZE = 20
let incomplete = false

function writeLines(file: string, items: unknown[]): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, '[\n' + items.map((i) => JSON.stringify(i)).join(',\n') + '\n]\n', 'utf8')
}

// ---------- vocabulary ----------
const vocabDir = join(CONTENT, 'vocab', lv)
if (existsSync(join(vocabDir, 'base.json'))) {
  const base = readJson<BaseWord[]>(join(vocabDir, 'base.json'))
  const authored = new Map<string, AuthoredVocab>()
  for (const f of listJson(join(vocabDir, 'done'))) {
    for (const a of readJson<AuthoredVocab[]>(f)) authored.set(a.id, a)
  }
  const missing = base.filter((w) => !authored.has(w.id))
  if (missing.length) {
    incomplete = true
    console.warn(`vocab: ${missing.length} of ${base.length} words have no authored entry yet`)
  }
  const tagRank = (a: AuthoredVocab) => TAGS.indexOf(a.tags[0])
  const ready = base
    .filter((w) => authored.has(w.id))
    .map((w) => ({ w, a: authored.get(w.id)! }))
    .sort((x, y) => x.a.freq - y.a.freq || tagRank(x.a) - tagRank(y.a) || x.w.id.localeCompare(y.w.id))
  const lessonCount = Math.max(1, Math.round(ready.length / LESSON_SIZE))
  const items: VocabItem[] = ready.map(({ w, a }, i) => {
    const item: VocabItem = {
      id: w.id,
      level,
      lesson: Math.min(Math.floor(i / LESSON_SIZE) + 1, lessonCount),
      word: w.word,
      reading: w.reading,
      pos: w.pos,
      ...(w.verbGroup !== undefined ? { verbGroup: w.verbGroup } : {}),
      ...(w.adjType !== undefined ? { adjType: w.adjType } : {}),
      meanings: { en: a.en ?? w.en, zhHant: a.zh },
      example: { ja: a.ex.ja, furigana: a.ex.furigana, en: a.ex.en, zhHant: a.ex.zh, target: a.ex.target },
      tags: a.tags,
    }
    if (w.alt?.length) item.alt = w.alt
    return item
  })
  writeLines(join(DATA, 'vocab', `${lv}.json`), items)
  console.log(`vocab: ${items.length} words in ${lessonCount} lessons`)
}

// ---------- grammar ----------
const grammarDir = join(CONTENT, 'grammar', lv)
if (existsSync(join(grammarDir, 'outline.json'))) {
  const outline = readJson<{ id: string; lesson: number; pattern: string }[]>(join(grammarDir, 'outline.json'))
  const lessons = readJson<{ lesson: number; title: Localized }[]>(join(grammarDir, 'lessons.json'))
  const written = new Map<string, GrammarPoint>()
  for (const f of listJson(grammarDir).filter((p) => /lesson-\d+\.json$/.test(p))) {
    for (const p of readJson<GrammarPoint[]>(f)) written.set(p.id, p)
  }
  const missing = outline.filter((o) => !written.has(o.id))
  if (missing.length) {
    incomplete = true
    console.warn(`grammar: ${missing.length} of ${outline.length} points are not written yet`)
  }
  const points = outline.filter((o) => written.has(o.id)).map((o) => written.get(o.id)!)
  if (points.length) {
    const present = new Set(points.map((p) => p.lesson))
    const ids = new Set(points.map((p) => p.id))
    const file: GrammarFile = {
      level,
      lessons: lessons.filter((l) => present.has(l.lesson)),
      // While a level is partly written, drop links to points that do not exist yet.
      points: points.map((p) => ({ ...p, similar: p.similar.filter((s) => ids.has(s) || !s.startsWith(lv)) })),
    }
    mkdirSync(join(DATA, 'grammar'), { recursive: true })
    writeFileSync(
      join(DATA, 'grammar', `${lv}.json`),
      `{"level":${JSON.stringify(level)},\n"lessons":${JSON.stringify(file.lessons)},\n"points":[\n` +
        file.points.map((p) => JSON.stringify(p)).join(',\n') +
        '\n]}\n',
      'utf8',
    )
    console.log(`grammar: ${points.length} points in ${present.size} lessons`)
  }
}

// ---------- checkpoint ----------
const cpFile = join(CONTENT, 'checkpoint', `${lv}.json`)
if (existsSync(cpFile)) {
  const cp = readJson<CheckpointData>(cpFile)
  writeJson(join(DATA, 'checkpoint', `${lv}.json`), cp, false)
  console.log(`checkpoint: ${cp.paraphrase.length} paraphrase items, ${cp.passages.length} passages`)
} else {
  incomplete = true
  console.warn('checkpoint: content/checkpoint file not written yet')
}

// ---------- conjugation reference (shared by all levels) ----------
const conjFile = join(CONTENT, 'conjugation', 'reference.json')
if (existsSync(conjFile)) {
  const ref = readJson<ConjReference>(conjFile)
  writeJson(join(DATA, 'conjugation.json'), ref)
  console.log(`conjugation: ${ref.forms.length} verb forms, ${ref.adjectives.forms.length} adjective forms`)
}

// ---------- manifest ----------
const sources = readJson<{ jmdictVersion: string; jmdictDate: string }>(join(CONTENT, 'vocab', 'sources.json'))
const manifest: Manifest = {
  generatedAt: new Date().toISOString().slice(0, 10),
  sources,
  levels: LEVELS.map((l) => {
    const code = lower(l as Level)
    const vf = join(DATA, 'vocab', `${code}.json`)
    const gf = join(DATA, 'grammar', `${code}.json`)
    const vocab = existsSync(vf) ? readJson<VocabItem[]>(vf) : []
    const grammar = existsSync(gf) ? readJson<GrammarFile>(gf) : undefined
    return {
      level: l,
      vocab: vocab.length,
      vocabLessons: vocab.reduce((m, v) => Math.max(m, v.lesson), 0),
      grammar: grammar?.points.length ?? 0,
      grammarLessons: grammar?.lessons.length ?? 0,
      checkpoint: existsSync(join(DATA, 'checkpoint', `${code}.json`)),
    }
  }),
}
writeJson(join(DATA, 'manifest.json'), manifest)

if (incomplete && !allowPartial) {
  console.error('\nLevel is incomplete. Finish the content, or pass --allow-partial to build what exists.')
  process.exit(1)
}
console.log('done')
