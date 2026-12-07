/**
 * npm run audit:taught [-- --add] [-- --json <file>]
 *
 * Lists every use of a form or grammar point before the study-path step that teaches it (scripts/lib/taught.ts).
 * --add writes a note to content/ahead.json for each use in an example sentence, topic page or listening
 * transcript that has none yet (review them: rewriting the sentence is often better), and drops stale notes. Questions, options,
 * exercises, reading passages and drills must be rewritten; npm run validate fails until they are.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { LEVELS } from '../src/data/schema.ts'
import { loadTokenizer } from './lib/particles.ts'
import {
  AHEAD_FILE,
  FormDetector,
  syncNotes,
  audit,
  formatAhead,
  loadLevel,
  loadTopics,
  taughtProblems,
  vocabWords,
  type AheadContent,
  type FullTokenizer,
  type LevelData,
} from './lib/taught.ts'

const args = process.argv.slice(2)
const tok = (await loadTokenizer()) as unknown as FullTokenizer
const topics = loadTopics()
const levels = LEVELS.map((l) => loadLevel(l, topics)).filter((d): d is LevelData => !!d)
const findings = audit(levels, new FormDetector(tok, vocabWords()))
const ahead: AheadContent = existsSync(AHEAD_FILE) ? JSON.parse(readFileSync(AHEAD_FILE, 'utf8')) : {}

const json = args.indexOf('--json')
if (json >= 0) writeFileSync(args[json + 1], JSON.stringify(findings, null, 1))
if (args.includes('--add')) {
  const { added, removed } = syncNotes(findings, ahead)
  writeFileSync(AHEAD_FILE, formatAhead(ahead))
  console.log(`content/ahead.json: ${added} note(s) added, ${removed} removed; run npm run data:merge to build them`)
}

const count = new Map<string, number>()
for (const f of findings) count.set(f.level, (count.get(f.level) ?? 0) + 1)
console.log('uses before the step that teaches them:', Object.fromEntries(count), 'total', findings.length)
const problems = taughtProblems(findings, ahead)
for (const p of problems) console.log('-', p)
console.log(problems.length ? `\n✗ ${problems.length} to fix` : '\n✓ every use is taught first or explained')
