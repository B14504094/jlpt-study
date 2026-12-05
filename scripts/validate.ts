/**
 * npm run validate
 *
 * Checks every data file under src/data with zod plus the content rules
 * (non-empty English/Chinese, Traditional-only characters, furigana that
 * matches its sentence, examples that contain their word/pattern, unique ids),
 * prints a count table per level and exits non-zero on any problem.
 */
import { basename, join } from 'node:path'
import { z } from 'zod'
import { CONTENT, DATA, existsSync, listJson, readJson } from './lib/paths.ts'
import { checkpointProblems, conjReferenceProblems, grammarPointProblems, vocabItemProblems, zodProblems } from './lib/checks.ts'
import { wordClassProblems, type Classified } from '../src/lib/wordClass.ts'
import {
  CheckpointDataSchema,
  ConjReferenceSchema,
  GrammarFileSchema,
  LEVELS,
  ManifestSchema,
  VocabItemSchema,
  type CheckpointData,
  type GrammarFile,
  type VocabItem,
} from '../src/data/schema.ts'

const problems: string[] = []
const add = (file: string, label: string, list: string[]) => {
  for (const p of list) problems.push(`${file} ${label}: ${p}`)
}

const vocab = new Map<string, VocabItem[]>()
const grammar = new Map<string, GrammarFile>()
const checkpoints = new Map<string, CheckpointData>()
const ids = new Set<string>()
const spellings = new Map<string, string>()

for (const file of listJson(join(DATA, 'vocab'))) {
  const name = `vocab/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const raw = z.array(z.unknown()).safeParse(readJson(file))
  if (!raw.success) {
    problems.push(`${name}: not a JSON array`)
    continue
  }
  const items: VocabItem[] = []
  for (const [i, entry] of raw.data.entries()) {
    const r = VocabItemSchema.safeParse(entry)
    const label = (entry as { id?: string })?.id ?? `#${i}`
    if (!r.success) {
      add(name, label, zodProblems(r.error))
      continue
    }
    const v = r.data
    if (v.level !== level) add(name, label, [`level ${v.level} in file for ${level}`])
    if (ids.has(v.id)) add(name, label, ['duplicate id'])
    ids.add(v.id)
    const key = `${v.word}|${v.reading}`
    if (spellings.has(key)) add(name, label, [`same word and reading as ${spellings.get(key)}`])
    spellings.set(key, v.id)
    add(name, `${label} ${v.word}`, vocabItemProblems(v))
    items.push(v)
  }
  const lessons = [...new Set(items.map((v) => v.lesson))].sort((a, b) => a - b)
  if (lessons.some((l, i) => l !== i + 1)) problems.push(`${name}: lesson numbers are not 1..n`)
  vocab.set(level, items)
}

for (const file of listJson(join(DATA, 'grammar'))) {
  const name = `grammar/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const r = GrammarFileSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  for (const p of r.data.points) {
    if (ids.has(p.id)) add(name, p.id, ['duplicate id'])
    ids.add(p.id)
    if (p.level !== level) add(name, p.id, [`level ${p.level} in file for ${level}`])
    if (!r.data.lessons.some((l) => l.lesson === p.lesson)) add(name, p.id, [`lesson ${p.lesson} has no title`])
  }
  grammar.set(level, r.data)
}
for (const [level, file] of grammar) {
  for (const p of file.points) add(`grammar/${level.toLowerCase()}.json`, `${p.id} ${p.pattern}`, grammarPointProblems(p, ids))
}

for (const file of listJson(join(DATA, 'checkpoint'))) {
  const name = `checkpoint/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const r = CheckpointDataSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  add(name, '', checkpointProblems(r.data, ids))
  checkpoints.set(level, r.data)
}

// Conjugation reference: explanations for the reference page, the drill and the checkpoints.
const conjBuilt = join(DATA, 'conjugation.json')
const conjSource = join(CONTENT, 'conjugation', 'reference.json')
if (!existsSync(conjBuilt)) problems.push('conjugation.json is missing (run npm run data:merge)')
else {
  const r = ConjReferenceSchema.safeParse(readJson(conjBuilt))
  if (!r.success) add('conjugation.json', '', zodProblems(r.error))
  else {
    add('conjugation.json', '', conjReferenceProblems(r.data, ids))
    if (existsSync(conjSource) && JSON.stringify(readJson(conjSource)) !== JSON.stringify(readJson(conjBuilt))) {
      problems.push('conjugation.json is stale (run npm run data:merge)')
    }
  }
}

// The imported word lists must carry the verb group / adjective type too, and agree with the built data.
for (const level of LEVELS) {
  const lv = level.toLowerCase()
  const file = join(CONTENT, 'vocab', lv, 'base.json')
  if (!existsSync(file)) continue
  const name = `content/vocab/${lv}/base.json`
  const built = new Map((vocab.get(level) ?? []).map((v) => [v.id, v]))
  for (const w of readJson<(Classified & { id: string })[]>(file)) {
    add(name, `${w.id} ${w.word}`, wordClassProblems(w))
    const b = built.get(w.id)
    if (b && (b.verbGroup !== w.verbGroup || b.adjType !== w.adjType)) {
      add(name, `${w.id} ${w.word}`, ['verbGroup / adjType differ from src/data (run npm run data:merge)'])
    }
  }
}

const manifestFile = join(DATA, 'manifest.json')
if (!existsSync(manifestFile)) problems.push('manifest.json is missing (run npm run data:merge)')
else {
  const r = ManifestSchema.safeParse(readJson(manifestFile))
  if (!r.success) add('manifest.json', '', zodProblems(r.error))
  else {
    for (const m of r.data.levels) {
      const v = vocab.get(m.level)?.length ?? 0
      const g = grammar.get(m.level)?.points.length ?? 0
      if (m.vocab !== v || m.grammar !== g || m.checkpoint !== checkpoints.has(m.level)) {
        problems.push(`manifest.json: ${m.level} counts are stale (run npm run data:merge)`)
      }
    }
  }
}

// ---------- report ----------
const rows = LEVELS.map((level) => {
  const v = vocab.get(level) ?? []
  const g = grammar.get(level)
  const c = checkpoints.get(level)
  return {
    level,
    words: v.length,
    'vocab lessons': v.reduce((m, x) => Math.max(m, x.lesson), 0),
    grammar: g?.points.length ?? 0,
    'grammar lessons': g?.lessons.length ?? 0,
    examples: v.length + (g?.points.reduce((n, p) => n + p.examples.length, 0) ?? 0),
    'fill-in': g?.points.reduce((n, p) => n + p.fill.length, 0) ?? 0,
    '★ order': g?.points.reduce((n, p) => n + p.order.length, 0) ?? 0,
    paraphrase: c?.paraphrase.length ?? 0,
    passages: c?.passages.length ?? 0,
  }
})
console.table(rows)

if (problems.length) {
  console.error(`\n✗ ${problems.length} problem(s):`)
  for (const p of problems.slice(0, 80)) console.error(`  - ${p}`)
  if (problems.length > 80) console.error(`  … and ${problems.length - 80} more`)
  process.exit(1)
}
if (vocab.size === 0 && grammar.size === 0) {
  console.error('✗ no data files found under src/data')
  process.exit(1)
}
console.log('✓ all data files are valid')
