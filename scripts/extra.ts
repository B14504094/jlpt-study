/**
 * More sentences and short dialogues for the lessons (content/extra/<level>.json).
 *
 *   npx tsx scripts/extra.ts check n5 <draft.txt>   what is wrong with a draft (blocks "# word": a sentence, "## vocab:3": a dialogue)
 *   npx tsx scripts/extra.ts add n5 <draft.txt>     gives the good ones an id and a lesson and stores them
 *   npx tsx scripts/extra.ts place n5               works out every lesson again (after moving lessons of the path)
 *   npx tsx scripts/extra.ts fails n5 <out.txt>     takes out what the judges did not pass (.judge/fails.json), as a draft with their notes
 *   npx tsx scripts/extra.ts drop n5 <id> …         takes some out
 *   npx tsx scripts/extra.ts lighten n5             takes away surplus options that make a sentence wait (before it is judged)
 *   npx tsx scripts/extra.ts count n5               how many every item has
 *
 * Run `npm run data:merge -- n5` after a change; two judges read them before they are published (scripts/judge).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Dialogue, type ExtraFile, type ExtraSentence } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { itemsOf, placeTexts } from './lib/drills.ts'
import { dialogueProblems, dialogueText, dialogueTexts, extraSentence, extraText, extraTexts, parseDialogues, parseSentences, sameScene, sentenceProblems, sentenceText, type Read } from './lib/extra.ts'
import { loadTokenizer } from './lib/particles.ts'
import { CONTENT, existsSync, lower, parseLevel, readJson } from './lib/paths.ts'
import { FormDetector, GrammarDetector, loadLevel, loadTopics, stepIndex, vocabWords, type FullTokenizer, type LevelData } from './lib/taught.ts'

const [command, lv, file] = process.argv.slice(2)
const level = parseLevel(lv)
const code = lower(level)
mkdirSync(join(CONTENT, 'extra'), { recursive: true })
const store = join(CONTENT, 'extra', `${code}.json`)
const numbers = join(CONTENT, 'extra', 'ids.json')
const has: ExtraFile = existsSync(store) ? readJson<ExtraFile>(store) : { sentences: [], dialogues: [] }
/** The last numbers given: the id of a dropped one is not used again. */
const last = existsSync(numbers) ? readJson<Record<string, number>>(numbers) : {}

const topics = loadTopics()
const readers = (['other', 'chinese'] as const).map((r) => LEVELS.map((l) => loadLevel(l, topics, r)).filter((d): d is LevelData => !!d))
const items = itemsOf(readers[0])
const tokenizer = (await loadTokenizer()) as unknown as FullTokenizer
const detector = new FormDetector(tokenizer, vocabWords())
const grammar = new GrammarDetector(readers[0], tokenizer)
const save = () => writeFileSync(store, extraText(has))

const lessonItems = (key: string): string[] => {
  const [kind, n] = key.split(':')
  const d = readers[0].find((x) => x.level === level)!
  return (kind === 'vocab' ? d.vocab : d.grammar.points).filter((x) => x.lesson === Number(n)).map((x) => x.id)
}
const place = (sentences: readonly ExtraSentence[], dialogues: readonly Dialogue[]) =>
  placeTexts([...sentences.map((s) => ({ id: s.id, items: [s.item], texts: extraTexts(s) })), ...dialogues.map((d) => ({ id: d.id, items: lessonItems(d.lesson).slice(0, 1), texts: dialogueTexts(d) }))], level, readers, detector, grammar)

const index = stepIndex(readers[0])
/** Which words of a sentence are of later lessons, for the writer. */
const reason = (s: ExtraSentence): string => {
  const own = at(ownStep(s.item))
  const words = (text: string) =>
    (tokenizer.tokenize(stripFurigana(text)) as { basic_form: string; surface_form: string; pos: string }[]).flatMap((t) => {
      if (/^(助詞|助動詞|記号)$/.test(t.pos)) return []
      const v = [...items.words.values()].filter((x) => x.level === level && (x.word === t.basic_form || x.word === t.surface_form || x.reading === t.surface_form)).sort((a, b) => a.lesson - b.lesson)[0]
      return v && at(`vocab:${v.lesson}`) > own + 5 ? [`${v.word} vocab:${v.lesson}`] : []
    })
  const [inside, choices] = [words(extraSentence(s)), s.wrong.flatMap(words)]
  return `「${stripFurigana(extraSentence(s))}」 from ${s.step}${inside.length ? `; in it: ${[...new Set(inside)].join(', ')}` : ''}${choices.length ? `; options: ${[...new Set(choices)].join(', ')}` : ''}${inside.length + choices.length ? '' : '; a form or pattern taught later'}`
}
/** A sentence with fewer wrong options (three at least) where that lets it be asked ten steps earlier. */
function lighten(xs: readonly ExtraSentence[]): number {
  const waits = xs.filter((s) => s.wrong.length > 3 && at(s.step) > at(ownStep(s.item)))
  const each = placeTexts(waits.flatMap((s) => extraTexts(s).map((t, i, all) => ({ id: `${s.id}/${i}`, items: [s.item], texts: i ? [all[0], t] : [t] }))), level, readers, detector, grammar)
  let n = 0
  for (const s of waits) {
    const steps = s.wrong.map((_, i) => at(each.get(`${s.id}/${i + 1}`)?.step ?? s.step))
    const best = Math.max(...[...steps].sort((a, b) => a - b).slice(0, 3))
    if (best > at(s.step) - 10) continue
    s.wrong = s.wrong.filter((_, i) => steps[i] <= best)
    s.step = each.get(`${s.id}/${steps.indexOf(best) + 1}`)!.step!
    n++
  }
  return n
}
const at = (step: string) => index.get(`${level}:${step}`) ?? 0
const ownStep = (id: string) => (items.words.has(id) ? `vocab:${items.words.get(id)!.lesson}` : `grammar:${items.points.get(id)!.lesson}`)

if (command === 'lighten') {
  console.log(`${lighten(has.sentences)} sentences lost options that would have made them wait`)
  save()
} else if (command === 'place') {
  const places = place(has.sentences, has.dialogues)
  let moved = 0
  for (const x of [...has.sentences, ...has.dialogues]) {
    const p = places.get(x.id)!
    if (!p.step) console.log(`${x.id}: ${p.problem}`)
    else if (p.step !== x.step) {
      x.step = p.step
      moved++
    }
  }
  save()
  console.log(`${has.sentences.length} sentences, ${has.dialogues.length} dialogues, ${moved} moved`)
} else if (command === 'count') {
  const n = new Map<string, number>()
  for (const s of has.sentences) n.set(s.item, (n.get(s.item) ?? 0) + 1)
  const d = readers[0].find((x) => x.level === level)!
  const all = [...d.vocab, ...d.grammar.points].map((x) => x.id)
  const tally: Record<string, number> = {}
  for (const id of all) tally[`${id.slice(3, 4)}${n.get(id) ?? 0}`] = (tally[`${id.slice(3, 4)}${n.get(id) ?? 0}`] ?? 0) + 1
  console.log(`${has.sentences.length} sentences, ${has.dialogues.length} dialogues; items with so many (v = word, g = point):`, JSON.stringify(tally))
  const waits = has.sentences.map((s) => at(s.step) - at(ownStep(s.item)))
  console.log(`asked from the lesson itself: ${waits.filter((w) => w === 0).length}, within 20 steps: ${waits.filter((w) => w > 0 && w <= 20).length}, later: ${waits.filter((w) => w > 20).length}`)
} else if ((command === 'fails' || command === 'drop') && file) {
  const fails = command === 'fails' ? new Map<string, string>() : new Map(process.argv.slice(4).map((id) => [id, '']))
  if (command === 'fails') for (const f of readJson<{ key: string; a: string; b: string }[]>('.judge/fails.json')) {
    const [type, id] = f.key.split(':')
    if (type === 'sent' || type === 'talk') fails.set(id, [fails.get(id), `${type === 'talk' ? `question ${Number(f.key.split(':')[2]) + 1} ` : ''}A: ${f.a} ‖ B: ${f.b}`].filter(Boolean).join(' ‖ '))
  }
  const sentences = has.sentences.filter((s) => fails.has(s.id))
  const dialogues = has.dialogues.filter((d) => fails.has(d.id))
  has.sentences = has.sentences.filter((s) => !fails.has(s.id))
  has.dialogues = has.dialogues.filter((d) => !fails.has(d.id))
  save()
  if (command === 'fails') writeFileSync(file, `${[...sentences.map((s) => sentenceText(s, items, fails.get(s.id))), ...dialogues.map((d) => dialogueText(d, fails.get(d.id)))].join('\n\n')}\n`)
  console.log(`${sentences.length} sentences and ${dialogues.length} dialogues taken out; ${has.sentences.length} and ${has.dialogues.length} at ${level} now`)
} else if ((command === 'check' || command === 'add') && file) {
  const text = readFileSync(file, 'utf8')
  const sentences = parseSentences(text, level, items)
  const dialogues = parseDialogues(text)
  // What the learner has seen: the examples, exercises and other sentences.
  const seen = new Map<string, string>(has.sentences.map((s) => [stripFurigana(extraSentence(s)), s.id]))
  for (const d of readers[0]) {
    for (const v of d.vocab) seen.set(stripFurigana(v.example.furigana), v.id)
    for (const p of d.grammar.points) {
      for (const e of p.examples) seen.set(stripFurigana(e.furigana), p.id)
      for (const f of p.fill) seen.set(stripFurigana(f.furigana).replace('（　）', stripFurigana(f.options[f.answer])), p.id)
    }
  }
  const byItem = new Map<string, string[]>()
  for (const s of has.sentences) byItem.set(s.item, [...(byItem.get(s.item) ?? []), stripFurigana(extraSentence(s))])
  sentences.forEach((x, i) => {
    x.value.id = `${code}-s-${String(9000 + i).slice(-4)}`
    if (!x.problems.length) x.problems.push(...sentenceProblems(x.value, items, tokenizer))
    if (x.problems.length) return
    const s = stripFurigana(extraSentence(x.value))
    const word = items.words.get(x.value.item)?.word ?? ''
    if (seen.has(s)) x.problems.push(`the same sentence as ${seen.get(s)}`)
    const twin = (byItem.get(x.value.item) ?? []).find((o) => sameScene(o, s, word || '〓', tokenizer))
    if (twin) x.problems.push(`almost another sentence of this item: ${twin}`)
    if (x.problems.length) return
    seen.set(s, `the sentence at line ${x.line}`)
    byItem.set(x.value.item, [...(byItem.get(x.value.item) ?? []), s])
  })
  dialogues.forEach((x, i) => {
    x.value.id = `${code}-t-${String(900 + i)}`
    if (!lessonItems(x.value.lesson).length) x.problems.push(`no lesson ${x.value.lesson}`)
    if (!x.problems.length) x.problems.push(...dialogueProblems(x.value))
  })
  const ok = <T,>(xs: Read<T>[]) => xs.filter((x) => !x.problems.length)
  const places = place(ok(sentences).map((x) => x.value), ok(dialogues).map((x) => x.value))
  for (const x of [...sentences, ...dialogues]) {
    const p = places.get(x.value.id)
    if (p?.problem) x.problems.push(p.problem)
    else if (p?.step) x.value.step = p.step
  }
  for (const x of [...sentences, ...dialogues]) if (x.problems.length) console.log(`line ${x.line} (${'item' in x.value ? (items.words.get(x.value.item)?.word ?? x.value.item) : x.value.lesson}):\n${x.problems.map((p) => `   - ${p}`).join('\n')}`)
  if (command === 'check') {
    // A word whose sentences all wait for a much later lesson has nothing new to ask for weeks.
    const waits = new Map<string, number>()
    for (const x of ok(sentences)) waits.set(x.value.item, Math.min(waits.get(x.value.item) ?? 999, at(x.value.step) - at(ownStep(x.value.item))))
    // (In the first lessons hardly any words are known: it cannot be helped there.)
    const late = [...waits].filter(([id, w]) => w > 12 && at(ownStep(id)) - at('vocab:1') > 15)
    if (late.length) {
      console.log('hint: both sentences of these words have to wait for much later lessons. Give each word ONE sentence with words and grammar taught by its own lesson or soon after (the lessons are in words.md); what makes them wait:')
      for (const [id, w] of late) console.log(`   ${items.words.get(id)?.word ?? id} (${ownStep(id)}, +${w} steps): ${ok(sentences).filter((x) => x.value.item === id).map((x) => reason(x.value)).join(' ／ ')}`)
    }
    const lateTalks = ok(dialogues).filter((x) => at(x.value.step) - at(x.value.lesson) > 12)
    if (lateTalks.length) console.log(`hint: these dialogues use words of much later lessons; use easier words if you can: ${lateTalks.map((x) => `${x.value.lesson} (can be asked from ${x.value.step})`).join(', ')}`)
  }
  if (command === 'add') {
    const lighter = lighten(ok(sentences).map((x) => x.value))
    if (lighter) console.log(`${lighter} sentences lost options that would have made them wait`)
    const next = (key: string, ids: readonly string[]) => (last[key] = Math.max(last[key] ?? 0, 0, ...ids.map((id) => Number(id.split('-')[2]))) + 1)
    for (const x of ok(sentences)) has.sentences.push({ ...x.value, id: `${code}-s-${String(next(`${code}-s`, has.sentences.map((s) => s.id))).padStart(4, '0')}` })
    for (const x of ok(dialogues)) has.dialogues.push({ ...x.value, id: `${code}-t-${String(next(`${code}-t`, has.dialogues.map((d) => d.id))).padStart(3, '0')}` })
    save()
    writeFileSync(numbers, `${JSON.stringify(last)}\n`)
  }
  console.log(`good: ${ok(sentences).length} of ${sentences.length} sentences (${new Set(ok(sentences).map((x) => x.value.item)).size} items), ${ok(dialogues).length} of ${dialogues.length} dialogues${command === 'add' ? `; ${has.sentences.length} and ${has.dialogues.length} at ${level} now` : ''}`)
} else {
  console.error('npx tsx scripts/extra.ts check|add|fails <level> <file.txt> | place|count <level> | drop <level> <id> …')
  process.exit(1)
}
