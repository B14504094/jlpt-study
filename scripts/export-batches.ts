/**
 * Step 2 of the vocabulary workflow.
 *
 *   npm run data:export -- n5 [batchSize]
 *
 * Writes content/vocab/<level>/todo/batch-XX.json for every word in base.json
 * that has no authored entry yet in content/vocab/<level>/done/.
 */
import { rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import { CONTENT, existsSync, listJson, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import type { BaseWord } from './import-vocab.ts'

const level = parseLevel(process.argv[2])
const size = Number(process.argv[3] ?? 60)
const dir = join(CONTENT, 'vocab', lower(level))
const base = readJson<BaseWord[]>(join(dir, 'base.json'))

const done = new Set<string>()
const usedNumbers = new Set<number>()
for (const f of listJson(join(dir, 'done'))) {
  usedNumbers.add(Number(basename(f).match(/\d+/)?.[0] ?? 0))
  for (const e of readJson<{ id: string }[]>(f)) done.add(e.id)
}
const todoDir = join(dir, 'todo')
if (existsSync(todoDir)) rmSync(todoDir, { recursive: true })

const pending = base.filter((w) => !done.has(w.id))
let n = 1
let written = 0
for (let i = 0; i < pending.length; i += size) {
  while (usedNumbers.has(n)) n++
  const batch = pending.slice(i, i + size).map(({ id, word, reading, alt, pos, en, hint }) => ({ id, word, reading, alt, pos, en, hint }))
  writeJson(join(todoDir, `batch-${String(n).padStart(2, '0')}.json`), batch)
  usedNumbers.add(n)
  written++
}
console.log(`${level}: ${base.length} words, ${done.size} done, ${pending.length} exported in ${written} batch(es) → ${todoDir}`)
