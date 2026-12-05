/**
 * Check one authored content file before it is merged.
 *
 *   npm run data:check -- vocab content/vocab/n5/done/batch-01.json
 *   npm run data:check -- grammar content/grammar/n5/lesson-01.json
 *   npm run data:check -- checkpoint content/checkpoint/n5.json
 */
import { basename, dirname, join, resolve } from 'node:path'
import { z } from 'zod'
import { CONTENT, existsSync, listJson, lower, readJson } from './lib/paths.ts'
import {
  AuthoredVocabSchema,
  authoredVocabProblems,
  checkpointProblems,
  grammarPointProblems,
  zodProblems,
} from './lib/checks.ts'
import { CheckpointDataSchema, GrammarPointSchema, LEVELS, type Level } from '../src/data/schema.ts'
import type { BaseWord } from './import-vocab.ts'

const [kind, fileArg] = process.argv.slice(2)
if (!kind || !fileArg || !['vocab', 'grammar', 'checkpoint'].includes(kind)) {
  console.error('Usage: npm run data:check -- <vocab|grammar|checkpoint> <file>')
  process.exit(1)
}
const file = resolve(fileArg)
if (!existsSync(file)) {
  console.error(`No such file: ${file}`)
  process.exit(1)
}

let raw: unknown
try {
  raw = readJson(file)
} catch (e) {
  console.error(`Not valid JSON: ${(e as Error).message}`)
  process.exit(1)
}

const problems: string[] = []
let count = 0

export interface OutlinePoint { id: string; lesson: number; pattern: string }

function allKnownIds(): Set<string> {
  const ids = new Set<string>()
  for (const l of LEVELS) {
    const lv = lower(l as Level)
    const base = join(CONTENT, 'vocab', lv, 'base.json')
    if (existsSync(base)) for (const w of readJson<BaseWord[]>(base)) ids.add(w.id)
    const outline = join(CONTENT, 'grammar', lv, 'outline.json')
    if (existsSync(outline)) for (const p of readJson<OutlinePoint[]>(outline)) ids.add(p.id)
  }
  return ids
}

if (kind === 'vocab') {
  const levelDir = dirname(dirname(file))
  const base = new Map(readJson<BaseWord[]>(join(levelDir, 'base.json')).map((w) => [w.id, w]))
  const todoFile = join(levelDir, 'todo', basename(file))
  const expected = existsSync(todoFile) ? readJson<{ id: string }[]>(todoFile).map((w) => w.id) : undefined
  const others = new Set<string>()
  for (const f of listJson(dirname(file))) {
    if (resolve(f) !== file) for (const e of readJson<{ id: string }[]>(f)) others.add(e.id)
  }
  const parsed = z.array(z.unknown()).safeParse(raw)
  if (!parsed.success) problems.push('file must be a JSON array')
  const seen = new Set<string>()
  for (const [i, entry] of (parsed.data ?? []).entries()) {
    const r = AuthoredVocabSchema.safeParse(entry)
    const label = (entry as { id?: string })?.id ?? `#${i}`
    if (!r.success) {
      problems.push(...zodProblems(r.error).map((p) => `${label}: ${p}`))
      continue
    }
    count++
    const b = base.get(r.data.id)
    if (!b) {
      problems.push(`${label}: id is not in base.json`)
      continue
    }
    if (seen.has(r.data.id) || others.has(r.data.id)) problems.push(`${label}: duplicate id`)
    seen.add(r.data.id)
    problems.push(...authoredVocabProblems(b, r.data).map((p) => `${label} ${b.word}: ${p}`))
  }
  if (expected) {
    for (const id of expected) if (!seen.has(id)) problems.push(`${id}: missing (it is in ${basename(todoFile)})`)
    for (const id of seen) if (!expected.includes(id)) problems.push(`${id}: not part of ${basename(todoFile)}`)
  }
} else if (kind === 'grammar') {
  const outline = readJson<OutlinePoint[]>(join(dirname(file), 'outline.json'))
  const lesson = Number(basename(file).match(/\d+/)?.[0])
  const expected = outline.filter((p) => p.lesson === lesson)
  const known = allKnownIds()
  const parsed = z.array(z.unknown()).safeParse(raw)
  if (!parsed.success) problems.push('file must be a JSON array')
  const seen = new Set<string>()
  for (const [i, entry] of (parsed.data ?? []).entries()) {
    const r = GrammarPointSchema.safeParse(entry)
    const label = (entry as { id?: string })?.id ?? `#${i}`
    if (!r.success) {
      problems.push(...zodProblems(r.error).map((p) => `${label}: ${p}`))
      continue
    }
    count++
    const o = outline.find((p) => p.id === r.data.id)
    if (!o) problems.push(`${label}: id is not in outline.json`)
    else {
      if (o.lesson !== r.data.lesson || o.lesson !== lesson) problems.push(`${label}: lesson should be ${o.lesson}`)
      if (o.pattern !== r.data.pattern) problems.push(`${label}: pattern should be exactly "${o.pattern}"`)
    }
    if (seen.has(r.data.id)) problems.push(`${label}: duplicate id`)
    seen.add(r.data.id)
    problems.push(...grammarPointProblems(r.data, known).map((p) => `${label}: ${p}`))
  }
  for (const p of expected) if (!seen.has(p.id)) problems.push(`${p.id} (${p.pattern}): missing`)
} else {
  const r = CheckpointDataSchema.safeParse(raw)
  if (!r.success) problems.push(...zodProblems(r.error))
  else {
    count = r.data.paraphrase.length + r.data.passages.length
    problems.push(...checkpointProblems(r.data, allKnownIds()))
  }
}

if (problems.length) {
  console.error(`✗ ${basename(file)}: ${problems.length} problem(s)`)
  for (const p of problems) console.error(`  - ${p}`)
  process.exit(1)
}
console.log(`✓ ${basename(file)}: ${count} entries OK`)
