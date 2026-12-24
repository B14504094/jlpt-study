/**
 * The written questions of the lessons (content/drills/<level>.json).
 *
 *   npx tsx scripts/drills.ts check n5 <draft.txt>   what is wrong with a draft (scripts/lib/drills.ts: parseDraft)
 *   npx tsx scripts/drills.ts add n5 <draft.txt>     gives the good ones an id and a lesson and stores them
 *   npx tsx scripts/drills.ts place n5               works out every lesson again (after moving lessons of the path)
 *   npx tsx scripts/drills.ts fails n5 <out.txt>     takes out what the judges did not pass (.judge/fails.json), as a draft
 *                                                    with their notes, to be written again or left out
 *   npx tsx scripts/drills.ts drop n5 <id> …         takes out questions
 *   npx tsx scripts/drills.ts whole n5               the mistakes whose correction leaves a word out of the sentence
 *
 * `add` stores what passes and prints the rest. Run `npm run data:merge -- n5` after it; the two judges read them before
 * they are published (scripts/judge).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Drill } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { draftText, drillProblems, drillsText, itemsOf, lostWords, parseDraft, placeDrills, sentenceOf } from './lib/drills.ts'
import { loadTokenizer } from './lib/particles.ts'
import { CONTENT, existsSync, lower, parseLevel, readJson } from './lib/paths.ts'
import { FormDetector, GrammarDetector, loadLevel, loadTopics, vocabWords, type FullTokenizer, type LevelData } from './lib/taught.ts'

const [command, lv, file] = process.argv.slice(2)
const level = parseLevel(lv)
const store = join(CONTENT, 'drills', `${lower(level)}.json`)
const numbers = join(CONTENT, 'drills', 'ids.json')
/** Mistakes whose correction leaves a word out on purpose (`shorter: yes` in the draft); the validator reads it too. */
const shorterFile = join(CONTENT, 'drills', 'shorter.json')
const shorter = new Set<string>(existsSync(shorterFile) ? readJson<string[]>(shorterFile) : [])
const drills = existsSync(store) ? readJson<Drill[]>(store) : []
/** The last number given at each level: the id of a dropped question is not used again. */
const last = existsSync(numbers) ? readJson<Record<string, number>>(numbers) : {}

const topics = loadTopics()
const readers = (['other', 'chinese'] as const).map((r) => LEVELS.map((l) => loadLevel(l, topics, r)).filter((d): d is LevelData => !!d))
const items = itemsOf(readers[0])
const tokenizer = (await loadTokenizer()) as unknown as FullTokenizer
const detector = new FormDetector(tokenizer, vocabWords())
const grammar = new GrammarDetector(readers[0], tokenizer)
const save = () => writeFileSync(store, drillsText(drills))

if (command === 'place') {
  const places = placeDrills(drills, level, readers, detector, grammar)
  let moved = 0
  for (const d of drills) {
    const p = places.get(d.id)!
    if (!p.step) console.log(`${d.id}: ${p.problem}`)
    else if (p.step !== d.step) {
      d.step = p.step
      moved++
    }
  }
  save()
  console.log(`${drills.length} questions, ${moved} moved to another lesson`)
} else if (command === 'whole') {
  for (const d of drills) {
    const lost = lostWords(d, tokenizer)
    if (lost.length) console.log(`${d.id} ${stripFurigana(d.parts!.map((p, i) => (i === d.bad ? `【${p}】` : p)).join('／'))} → ${sentenceOf(d)} (${lost.join('、')})`)
  }
} else if ((command === 'fails' || command === 'drop') && file) {
  const fails = command === 'fails' ? new Map(readJson<{ key: string; a: string; b: string }[]>('.judge/fails.json').map((f) => [f.key.replace(/^drill:/, ''), `A: ${f.a} ‖ B: ${f.b}`])) : new Map(process.argv.slice(4).map((id) => [id, '']))
  const out = drills.filter((d) => fails.has(d.id))
  drills.splice(0, drills.length, ...drills.filter((d) => !fails.has(d.id)))
  save()
  if (command === 'fails') writeFileSync(file, `${out.map((d) => draftText(d, items, fails.get(d.id))).join('\n\n')}\n`)
  console.log(`${out.length} taken out, ${drills.length} at ${level} now`)
} else if ((command === 'check' || command === 'add') && file) {
  const read = parseDraft(readFileSync(file, 'utf8'), level, items)
  // The sentences the learner has seen already: other questions, examples and exercises.
  const again = new Set(read.map((x) => x.drill.id).filter(Boolean))
  const seen = new Map<string, string>(drills.filter((d) => !again.has(d.id)).map((d) => [sentenceOf(d), d.id]))
  for (const d of readers[0]) {
    for (const v of d.vocab) seen.set(stripFurigana(v.example.furigana), v.id)
    for (const p of d.grammar.points) {
      for (const e of p.examples) seen.set(stripFurigana(e.furigana), p.id)
      for (const f of p.fill) seen.set(stripFurigana(f.furigana).replace('（　）', stripFurigana(f.options[f.answer])), p.id)
    }
  }
  read.forEach((x, i) => {
    const old = x.drill.id
    if (old && !drills.some((d) => d.id === old)) x.problems.push(`no question ${old} to put it in the place of`)
    x.drill.id = old || `${lower(level)}-d-${String(9000 + i).padStart(4, '0')}`
    if (!x.problems.length) x.problems.push(...drillProblems(x.drill, level, items))
    if (x.problems.length) return
    const lost = x.shorter ? [] : lostWords(x.drill, tokenizer)
    if (lost.length) x.problems.push(`the corrected sentence has lost 「${lost.join('、')}」: ${sentenceOf(x.drill)} (write "shorter: yes" when it has to go)`)
    const s = sentenceOf(x.drill)
    const twin = seen.get(s)
    if (twin && s.length > 6) x.problems.push(`the same sentence as ${twin}`)
    else seen.set(s, `the question at line ${x.line}`)
  })
  const places = placeDrills(read.filter((x) => !x.problems.length).map((x) => x.drill), level, readers, detector, grammar)
  for (const x of read) {
    const p = places.get(x.drill.id)
    if (p?.problem) x.problems.push(p.problem)
    else if (p?.step) x.drill.step = p.step
  }
  const good = read.filter((x) => !x.problems.length)
  for (const x of read) if (x.problems.length) console.log(`line ${x.line} (${x.drill.kind} ${x.drill.items.join(' ')}):\n${x.problems.map((p) => `   - ${p}`).join('\n')}`)
  if (command === 'add') {
    let n = Math.max(last[lower(level)] ?? 0, ...drills.map((d) => Number(d.id.slice(-4))))
    for (const x of good) {
      const at = drills.findIndex((d) => d.id === x.drill.id)
      const id = at >= 0 ? x.drill.id : `${lower(level)}-d-${String(++n).padStart(4, '0')}`
      if (at >= 0) drills[at] = x.drill
      else drills.push({ ...x.drill, id })
      if (x.shorter) shorter.add(id)
      else shorter.delete(id)
    }
    last[lower(level)] = n
    save()
    writeFileSync(numbers, `${JSON.stringify(last)}\n`)
    writeFileSync(shorterFile, `${JSON.stringify([...shorter].sort())}\n`)
  }
  const count: Record<string, number> = {}
  for (const x of good) count[x.drill.kind] = (count[x.drill.kind] ?? 0) + 1
  console.log(`${good.length} of ${read.length} are good ${JSON.stringify(count)}${command === 'add' ? `, ${drills.length} at ${level} now` : ''}`)
} else {
  console.error('npx tsx scripts/drills.ts check|add|fails <level> <file.txt> | place|whole <level> | drop <level> <id> …')
  process.exit(1)
}
