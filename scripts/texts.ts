/**
 * Texts and recordings for the mock exams only (content/texts/<level>-mock-N.txt, a file is one exam) and more to
 * practise (content/texts/<level>-more-N.txt). How a draft is written: scripts/lib/texts.ts.
 *
 *   npx tsx scripts/texts.ts number n5            gives new blocks their numbers
 *   npx tsx scripts/texts.ts check n5             what is wrong, and which readings to look at
 *   npx tsx scripts/texts.ts show n5 <id> …       the texts as they will be, with furigana
 *
 * Run `npm run data:merge -- n5` after a change; two judges read them before they are published (scripts/judge).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Guide, type TextSet } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { placeTexts } from './lib/drills.ts'
import { loadTokenizer } from './lib/particles.ts'
import { DATA, listJson, parseLevel, readJson } from './lib/paths.ts'
import { FormDetector, GrammarDetector, loadLevel, loadTopics, vocabWords, type FullTokenizer, type LevelData } from './lib/taught.ts'
import { draftFiles, MOCK_CODES, mockTexts, MORE_CODES, moreTexts, numbered, textsToPlace } from './lib/texts.ts'
import { mockShortages, textSetProblems } from './lib/textChecks.ts'

const [command, lv, ...ids] = process.argv.slice(2)
const level = parseLevel(lv)

if (command === 'number') {
  for (const [kind, codes] of [['mock', MOCK_CODES], ['more', MORE_CODES]] as const) {
    const files = draftFiles(level, kind)
    const texts = files.map((f) => readFileSync(f, 'utf8').replace(/\r/g, ''))
    numbered(texts, codes).forEach((t, i) => t !== texts[i] && writeFileSync(files[i], t))
  }
  process.exit()
}

const tokenizer = await loadTokenizer()
const mock = mockTexts(level, tokenizer)
const more = moreTexts(level, tokenizer)
const sets: TextSet[] = [...(mock?.sets ?? []), ...(more ? [more] : [])]

if (command === 'show') {
  for (const s of sets) for (const x of [...s.passages, ...s.cloze, ...s.items]) if (!ids.length || ids.includes(x.id)) console.log(JSON.stringify(x, null, 1))
  process.exit()
}

const problems = sets.flatMap((s) => textSetProblems(s, level))
const guide = readJson<Guide>(join(DATA, 'guide.json')).levels.find((l) => l.level === level)!
mock?.sets.forEach((s, i) => problems.push(...mockShortages(s, guide).map((p) => `mock ${i + 1}: ${p}`)))

// Words and grammar of the level or below, on the paths of both readers.
const topics = loadTopics()
const readers = (['other', 'chinese'] as const).map((r) => LEVELS.map((l) => loadLevel(l, topics, r)).filter((d): d is LevelData => !!d))
const detector = new FormDetector(tokenizer as unknown as FullTokenizer, vocabWords())
const placed = placeTexts(sets.flatMap(textsToPlace), level, readers, detector, new GrammarDetector(readers[0], tokenizer as unknown as FullTokenizer))
for (const [id, p] of placed) if (p.problem) problems.push(`${id}: ${p.problem}`)

// Readings that no text of the site has yet: they come from the tokenizer, so somebody has to read them.
const GROUP = /\{([^|{}"]+)\|([^{}"]+)\}/g
const known = new Set<string>()
for (const dir of ['vocab', 'grammar', 'reading', 'listening', 'topics', 'drills', 'extra', 'checkpoint', 'kanji', 'path'])
  for (const f of listJson(join(DATA, dir))) for (const m of readFileSync(f, 'utf8').matchAll(GROUP)) known.add(m[0])
const fresh = new Map<string, string>()
for (const s of sets)
  for (const x of [...s.passages, ...s.cloze, ...s.items]) for (const m of JSON.stringify(x).matchAll(GROUP)) if (!known.has(m[0])) fresh.set(m[0], x.id)

console.log(problems.join('\n') || 'no problems')
console.log(`\nnew readings: ${[...fresh].map(([g, id]) => `${g} ${id}`).join(', ') || 'none'}`)
/** Words with several readings, with what stands around them. */
const DOUBLE = /.{0,6}\{(方|人|後|家|日|上|下|中|間|今日|明日|一日|十分|何|空|風|辛|開|入|行|角|他|止|降|外|月|本|分|市場|人気|大人気|生|頭|米|金|音|色|目|台|会|話|通|数|着|来|出|所|一番|夜|朝|昼|前|回|度|点)\|[^}]+\}.{0,5}/g
if (command === 'readings') for (const s of sets) for (const x of [...s.passages, ...s.cloze, ...s.items]) console.log(x.id, [...JSON.stringify({ ...x, translation: 0, title: 0 }).matchAll(DOUBLE)].map((m) => m[0]).join('  '))
const answers = (all: { options: string[]; answer: number }[]) => {
  const at = [0, 0, 0, 0]
  let longest = 0
  for (const q of all) {
    at[q.answer]++
    const n = q.options.map((o) => stripFurigana(o).length)
    if (n.every((x, i) => i === q.answer || x < n[q.answer])) longest++
  }
  return `${all.length} questions, right answers at ${at.join('/')}, right one the longest ${longest}`
}
for (const [i, s] of sets.entries()) {
  console.log(`\n${mock && i < mock.sets.length ? `mock ${i + 1}` : 'more'}: ${s.passages.length} passages, ${s.cloze.length} cloze, ${s.items.length} recordings`)
  console.log(`  reading: ${answers(s.passages.flatMap((p) => p.questions))}\n  cloze: ${answers(s.cloze.flatMap((c) => c.blanks))}\n  printed: ${answers(s.items.filter((x) => x.options.length === 4))}\n  spoken: ${answers(s.items.filter((x) => x.options.length === 3))}`)
}
process.exitCode = problems.length ? 1 : 0
