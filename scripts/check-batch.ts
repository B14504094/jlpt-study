/**
 * Check one authored content file before it is merged.
 *
 *   npm run data:check -- vocab content/vocab/n5/done/batch-01.json
 *   npm run data:check -- grammar content/grammar/n5/lesson-01.json
 *   npm run data:check -- checkpoint content/checkpoint/n5.json
 *   npm run data:check -- topic content/topics/particles/n5.json
 *   npm run data:check -- kanji content/kanji/n5/notes.json
 *   npm run data:check -- reading content/reading/n5/passages-01.json
 *   npm run data:check -- cloze content/reading/n5/cloze-01.json
 *   npm run data:check -- listening content/listening/n5/task-01.json
 *   npm run data:check -- wordform content/word-formation/n2.json
 */
import { basename, dirname, join, resolve, sep } from 'node:path'
import { z } from 'zod'
import { CONTENT, existsSync, listJson, lower, readJson } from './lib/paths.ts'
import {
  AuthoredVocabSchema,
  KanjiNotesSchema,
  authoredVocabProblems,
  checkpointProblems,
  clozeProblems,
  grammarPointProblems,
  kanjiNotesProblems,
  listeningProblems,
  passageProblems,
  topicLevelProblems,
  wordFormationProblems,
  zodProblems,
} from './lib/checks.ts'
import { jmdictByKanji, jmdictFile } from './lib/jmdict.ts'
import {
  CheckpointDataSchema,
  ClozeSchema,
  GrammarPointSchema,
  LEVELS,
  ListeningItemSchema,
  ReadingPassageSchema,
  TopicLevelSchema,
  WordFormationSchema,
  type Level,
} from '../src/data/schema.ts'
import type { BaseKanji } from './import-kanji.ts'
import type { BaseWord } from './import-vocab.ts'

const [kind, fileArg] = process.argv.slice(2)
const KINDS = ['vocab', 'grammar', 'checkpoint', 'topic', 'kanji', 'reading', 'cloze', 'listening', 'wordform']
if (!kind || !fileArg || !KINDS.includes(kind)) {
  console.error(`Usage: npm run data:check -- <${KINDS.join('|')}> <file>`)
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
} else if (kind === 'topic') {
  const r = TopicLevelSchema.safeParse(raw)
  if (!r.success) problems.push(...zodProblems(r.error))
  else {
    count = r.data.sections.reduce((n, s) => n + s.quiz.length, 0)
    const expected = `${r.data.topic}/${lower(r.data.level)}.json`
    if (!file.split(sep).join('/').endsWith(expected)) problems.push(`file should be content/topics/${expected}`)
    problems.push(...topicLevelProblems(r.data))
    // Section and quiz ids are unique across all levels of the topic.
    for (const other of listJson(dirname(file))) {
      if (resolve(other) === file) continue
      const o = TopicLevelSchema.safeParse(readJson(other))
      if (!o.success) continue
      const sections = new Set(o.data.sections.map((s) => s.id))
      for (const s of r.data.sections) if (sections.has(s.id)) problems.push(`section ${s.id}: id already used in ${basename(other)}`)
    }
  }
} else if (kind === 'kanji') {
  const r = KanjiNotesSchema.safeParse(raw)
  if (!r.success) problems.push(...zodProblems(r.error))
  else {
    count = r.data.kanji.length
    problems.push(...kanjiNotesProblems(r.data, readJson<BaseKanji[]>(join(dirname(file), 'base.json'))))
  }
} else if (kind === 'reading' || kind === 'cloze' || kind === 'listening') {
  // Files are arrays of entries; the level is the folder name, ids are unique within the level.
  const level = basename(dirname(file)).toUpperCase() as Level
  if (!LEVELS.includes(level)) problems.push('the file must be in a level folder (…/n5/…)')
  const others = new Set<string>()
  for (const f of listJson(dirname(file))) {
    if (resolve(f) !== file) for (const e of readJson<{ id: string }[]>(f)) others.add(e.id)
  }
  const parsed = z.array(z.unknown()).safeParse(raw)
  if (!parsed.success) problems.push('file must be a JSON array')
  const seen = new Set<string>()
  for (const [i, entry] of (parsed.data ?? []).entries()) {
    const label = (entry as { id?: string })?.id ?? `#${i}`
    const schema = kind === 'reading' ? ReadingPassageSchema : kind === 'cloze' ? ClozeSchema : ListeningItemSchema
    const r = schema.safeParse(entry)
    if (!r.success) {
      problems.push(...zodProblems(r.error).map((p) => `${label}: ${p}`))
      continue
    }
    count++
    if (seen.has(r.data.id) || others.has(r.data.id)) problems.push(`${label}: duplicate id`)
    seen.add(r.data.id)
    const found =
      kind === 'reading'
        ? passageProblems(ReadingPassageSchema.parse(entry), level)
        : kind === 'cloze'
          ? clozeProblems(ClozeSchema.parse(entry), level)
          : listeningProblems(ListeningItemSchema.parse(entry), level)
    problems.push(...found.map((p) => `${label}: ${p}`))
  }
} else if (kind === 'wordform') {
  const r = z.array(WordFormationSchema).safeParse(raw)
  if (!r.success) problems.push(...zodProblems(r.error))
  else {
    count = r.data.length
    const level = basename(file, '.json').toUpperCase()
    for (const w of r.data) if (!w.id.startsWith(`${level.toLowerCase()}-wf-`)) problems.push(`${w.id}: id does not match the file's level`)
    const words = new Map<string, BaseWord>()
    for (const l of LEVELS) {
      const base = join(CONTENT, 'vocab', lower(l as Level), 'base.json')
      if (existsSync(base)) for (const w of readJson<BaseWord[]>(base)) words.set(w.id, w)
    }
    // Wrong options are checked against JMdict and the words listed in affixes.json.
    const jm = jmdictFile()
    const affixes = readJson<{ realWords: string[] }>(join(CONTENT, 'word-formation', 'affixes.json'))
    const real = new Set(affixes.realWords)
    let isWord: ((w: string) => boolean) | undefined
    if (jm) {
      const byKanji = jmdictByKanji(jm)
      isWord = (w) => byKanji.has(w) || real.has(w)
    } else console.warn('raw/jmdict not found: wrong options are not checked against the dictionary')
    problems.push(...wordFormationProblems(r.data, allKnownIds(), words, isWord))
  }
} else {
  const r = CheckpointDataSchema.safeParse(raw)
  if (!r.success) problems.push(...zodProblems(r.error))
  else {
    count = r.data.paraphrase.length + r.data.passages.length + (r.data.usage?.length ?? 0)
    const words = new Map<string, BaseWord>()
    for (const l of LEVELS) {
      const base = join(CONTENT, 'vocab', lower(l as Level), 'base.json')
      if (existsSync(base)) for (const w of readJson<BaseWord[]>(base)) words.set(w.id, w)
    }
    problems.push(...checkpointProblems(r.data, allKnownIds(), words))
  }
}

if (problems.length) {
  console.error(`✗ ${basename(file)}: ${problems.length} problem(s)`)
  for (const p of problems) console.error(`  - ${p}`)
  process.exit(1)
}
console.log(`✓ ${basename(file)}: ${count} entries OK`)
