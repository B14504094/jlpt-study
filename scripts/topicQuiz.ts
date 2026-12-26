/**
 * More questions for the topic chapters, written as plain text (furigana are added by scripts/lib/furi.ts).
 *
 *   npx tsx scripts/topicQuiz.ts check <draft.txt> …   what is wrong with a draft
 *   npx tsx scripts/topicQuiz.ts add <draft.txt> …     gives the questions their ids and stores them (content/topics)
 *   npx tsx scripts/topicQuiz.ts fix <draft.txt> …     blocks with an `id` line take the place of the question they name
 *   npx tsx scripts/topicQuiz.ts drop <id> …           takes questions out
 *
 *   === particles n5 wa-topic                the chapter, the level and the section the questions below belong to
 *   id n5-q-particles-24                     (only to change a question)
 *   ? You eat meat, but not fish. | 你吃肉，但是不吃魚。          the situation or the question
 *   j 肉は食べますが、魚（　）食べません。      the sentence, with t its meaning
 *   t I eat meat, but I don't eat fish. | 我吃肉，但不吃魚。
 *   o は / が / も / に                      the right one first; O for options in the learner's language: en | zh / en | zh
 *   ! A contrast: は on both sides. | 兩邊對比，都用「は」。
 *
 * Run `npm run data:merge -- n5` after a change; two judges read them before they are published (scripts/judge).
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TopicQuizSchema, type Localized, type TopicLevel, type TopicQuiz } from '../src/data/schema.ts'
import { MOVED_QUIZ_IDS } from '../src/data/topicSplits.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { zodProblems } from './lib/checks.ts'
import { furi, furiEn, furiZh } from './lib/furi.ts'
import { loadTokenizer } from './lib/particles.ts'
import { CONTENT, listJson, readJson } from './lib/paths.ts'

/** Questions a chapter has at one level, at most. */
const MOST = 24

const [command, ...args] = process.argv.slice(2)
const tok = await loadTokenizer()
/** Every chapter at every level. */
const everyFile = () => readdirSync(join(CONTENT, 'topics'), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? listJson(join(CONTENT, 'topics', d.name)) : []))
const topicFile = (topic: string, level: string) => join(CONTENT, 'topics', topic, `${level}.json`)
const files = new Map<string, TopicLevel>()
const read = (topic: string, level: string) => {
  const f = topicFile(topic, level)
  if (!files.has(f)) files.set(f, readJson<TopicLevel>(f))
  return files.get(f)!
}
const save = () => {
  for (const [f, d] of files) writeFileSync(f, `${JSON.stringify(d, null, 2)}\n`)
}

const loc = (s: string): Localized => {
  const [en, zh] = s.split(' | ').map((x) => x.trim())
  if (!en || !zh) throw new Error(`needs English | Chinese: ${s}`)
  return { en: furiEn(en, tok), zhHant: furiZh(zh, tok) }
}

interface Block {
  topic: string
  level: string
  section: string
  quiz: TopicQuiz
}
function parse(text: string): Block[] {
  const out: Block[] = []
  let at: [string, string, string] | undefined
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const q: Partial<TopicQuiz> = {}
    for (const line of block.split('\n').filter((l) => l.trim())) {
      const key = line.split(' ')[0]
      const rest = line.slice(key.length + 1).trim()
      if (key === '===') at = rest.split(' ') as typeof at
      else if (key === 'id') q.id = rest
      else if (key === '?') q.ask = loc(rest)
      else if (key === 'j') q.ja = furi(rest, tok)
      else if (key === 't') q.translation = loc(rest)
      else if (key === 'o') q.options = rest.split(' / ').map((o) => furi(o.trim(), tok))
      else if (key === 'O') q.options = rest.split(' / ').map(loc)
      else if (key === '!') q.explain = loc(rest)
      else throw new Error(`what is this line? ${line}`)
    }
    if (!q.options) continue
    out.push({ topic: at![0], level: at![1], section: at![2], quiz: { ...q, answer: 0 } as TopicQuiz })
  }
  return out
}

/** Keys in the order the other questions have them. */
const ordered = ({ id, ask, ja, options, answer, translation, explain }: TopicQuiz): TopicQuiz => ({ id, ...(ask && { ask }), ...(ja && { ja }), options, answer, ...(translation && { translation }), explain })

const numbers = new Map<string, number>()
/** The next free number: ids of a chapter that was split stay with its questions, so every chapter is looked through. */
function nextId(topic: string, level: string): string {
  const key = `${level}-q-${topic}`
  if (!numbers.has(key)) {
    const all = everyFile().flatMap((f) => [...readFileSync(f, 'utf8').matchAll(new RegExp(`"${key}-(\\d{2})"`, 'g'))].map((m) => Number(m[1])))
    // The old number of a question that moved to another page is not used again (src/data/topicSplits.ts).
    const moved = Object.keys(MOVED_QUIZ_IDS).filter((id) => id.slice(0, -3) === key).map((id) => Number(id.slice(-2)))
    numbers.set(key, Math.max(0, ...all, ...moved))
  }
  numbers.set(key, numbers.get(key)! + 1)
  return `${key}-${String(numbers.get(key)).padStart(2, '0')}`
}

if (command === 'drop') {
  for (const f of everyFile()) {
    const d = readJson<TopicLevel>(f)
    if (!d.sections?.some((s) => s.quiz.some((q) => args.includes(q.id)))) continue
    for (const s of d.sections) s.quiz = s.quiz.filter((q) => !args.includes(q.id))
    files.set(f, d)
  }
  save()
} else {
  const blocks = args.flatMap((f) => parse(readFileSync(f, 'utf8')))
  let bad = 0
  const readings = new Set<string>()
  for (const b of blocks) {
    const d = read(b.topic, b.level)
    const section = d.sections.find((s) => s.id === b.section)
    const problems = section ? [] : [`no section ${b.section} in ${b.topic} ${b.level}`]
    if (command !== 'fix' || !b.quiz.id) b.quiz.id = nextId(b.topic, b.level)
    const parsed = TopicQuizSchema.safeParse(b.quiz)
    if (!parsed.success) problems.push(...zodProblems(parsed.error))
    const plain = b.quiz.options.map((o) => (typeof o === 'string' ? stripFurigana(o) : o.zhHant))
    if (new Set(plain).size < plain.length) problems.push('the options are not all different')
    if (b.quiz.ja && !b.quiz.translation) problems.push('the sentence needs its meaning (t)')
    for (const s of [b.quiz.ja ?? '', ...b.quiz.options.map((o) => (typeof o === 'string' ? o : ''))]) for (const m of s.matchAll(/\{([^|{}]+)\|([^{}]+)\}/g)) readings.add(`${m[1]} ${m[2]}`)
    const same = d.sections.flatMap((s) => s.quiz).find((q) => q.id !== b.quiz.id && q.ja && stripFurigana(q.ja) === stripFurigana(b.quiz.ja ?? ''))
    if (same) problems.push(`the same sentence as ${same.id}`)
    if (problems.length) {
      bad++
      console.log(`${b.topic} ${b.level} ${stripFurigana(b.quiz.ja ?? b.quiz.ask?.en ?? '')}\n  ${problems.join('\n  ')}`)
      continue
    }
    if (command === 'fix') {
      const old = d.sections.flatMap((s) => s.quiz.map((q, i) => ({ s, i, q }))).find((x) => x.q.id === b.quiz.id)
      if (!old) console.log(`no question ${b.quiz.id}`)
      else old.s.quiz[old.i] = ordered(b.quiz)
    } else section!.quiz.push(ordered(b.quiz))
  }
  for (const d of files.values()) {
    const n = d.sections.reduce((sum, s) => sum + s.quiz.length, 0)
    console.log(`${d.topic} ${d.level}: ${n} questions${n > MOST ? `, more than ${MOST}` : ''}`)
  }
  console.log(`${blocks.length} questions, ${bad} with problems`)
  if (command === 'check') console.log([...readings].sort().join('、'))
  else if (!bad) save()
}
