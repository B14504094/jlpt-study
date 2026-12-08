/**
 * npm run audit:taught [-- --add] [-- --json <file>] [-- --words-json <file>] [-- --shrink] [-- --known <level> <step>] [-- --level <level>]
 *
 * Lists every use of a form or grammar point before the study-path step that teaches it (scripts/lib/taught.ts),
 * and every question or exercise that uses a word or kanji no earlier step has taught (scripts/lib/taughtWords.ts).
 * --add writes a note to content/ahead.json for each form used in an example sentence, topic page or listening
 * transcript that has none yet (review them: rewriting the sentence is often better), and drops stale notes. Questions, options,
 * exercises, reading passages and drills must be rewritten; npm run validate fails until they are.
 * --shrink drops the questions that are fixed from content/taught-words-baseline.json.
 * --known N5 grammar:3 prints the words a learner knows right after that step, with their meaning, to rewrite a question.
 * --level N5 shows the word findings of one level only.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { LEVELS, type Level } from '../src/data/schema.ts'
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
import { WORD_BASELINE_FILE, formatBaseline, shrinkBaseline, wordAudit, wordProblems, type WordBaseline } from './lib/taughtWords.ts'

const args = process.argv.slice(2)
const arg = (name: string, n = 1) => {
  const i = args.indexOf(name)
  return i >= 0 ? args.slice(i + 1, i + 1 + n) : null
}
const tok = (await loadTokenizer()) as unknown as FullTokenizer
const topics = loadTopics()
const levels = LEVELS.map((l) => loadLevel(l, topics)).filter((d): d is LevelData => !!d)

const known = arg('--known', 2)
if (known) {
  const [level, step] = known as [Level, string]
  const out: string[] = []
  wordAudit(levels, tok, { level, step, out })
  if (!out.length) {
    console.error(`no step ${step} in the ${level} path`)
    process.exit(1)
  }
  // Vocabulary with its meaning, then everything else a learner has met (pattern words, topic lists).
  const meaning = new Map<string, string>()
  for (const d of levels) for (const v of d.vocab) meaning.set(v.word, `${v.word} (${v.reading}) ${v.meanings.en.slice(0, 2).join('; ')}`)
  const words = out.filter((w) => meaning.has(w))
  const rest = out.filter((w) => !meaning.has(w))
  console.log(`Words a learner knows right after ${level} ${step} (every lower level, plus this level's lessons so far):`)
  for (const w of words) console.log(meaning.get(w))
  console.log(`\nAlso taught (grammar patterns, topic lists, other spellings): ${rest.join('、')}`)
  process.exit(0)
}

const findings = audit(levels, new FormDetector(tok, vocabWords()))
const ahead: AheadContent = existsSync(AHEAD_FILE) ? JSON.parse(readFileSync(AHEAD_FILE, 'utf8')) : {}

const json = arg('--json')
if (json) writeFileSync(json[0], JSON.stringify(findings, null, 1))
if (args.includes('--add')) {
  const { added, removed } = syncNotes(findings, ahead)
  writeFileSync(AHEAD_FILE, formatAhead(ahead))
  console.log(`content/ahead.json: ${added} note(s) added, ${removed} removed; run npm run data:merge to build them`)
}

const count = new Map<string, number>()
for (const f of findings) count.set(f.level, (count.get(f.level) ?? 0) + 1)
console.log('uses before the step that teaches them:', Object.fromEntries(count), 'total', findings.length)
const problems = taughtProblems(findings, ahead)

// Words
const words = wordAudit(levels, tok)
let baseline: WordBaseline = existsSync(WORD_BASELINE_FILE) ? JSON.parse(readFileSync(WORD_BASELINE_FILE, 'utf8')) : {}
if (args.includes('--shrink')) {
  baseline = shrinkBaseline(words, baseline)
  writeFileSync(WORD_BASELINE_FILE, formatBaseline(baseline))
  console.log('content/taught-words-baseline.json: fixed questions removed')
}
const wordsJson = arg('--words-json')
if (wordsJson) writeFileSync(wordsJson[0], JSON.stringify(words, null, 1))
const only = arg('--level')?.[0]
const wordCount = new Map<string, number>()
for (const f of words) wordCount.set(f.level, (wordCount.get(f.level) ?? 0) + 1)
const listed = LEVELS.map((l) => [l, baseline[l]?.length ?? 0] as const).filter(([, n]) => n)
console.log('questions with a word not taught yet:', Object.fromEntries(wordCount), 'of which on the baseline:', Object.fromEntries(listed))
problems.push(...wordProblems(only ? words.filter((f) => f.level === only) : words, only ? { [only]: baseline[only as Level] } : baseline))

for (const p of problems) console.log('-', p)
console.log(problems.length ? `\n✗ ${problems.length} to fix` : '\n✓ every use is taught first or explained')
