/** The questions of each set, as judge rows (see rows.ts). */
import { EXTRA_CONTROLS } from './extraControls.ts'
import { TEXT_CONTROLS } from './textControls.ts'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import {
  LEVELS,
  type CheckpointData,
  type Drill, type ExtraFile,
  type Level,
  type ListeningItem,
  type Localized,
  type MockTexts,
  type MoreTexts,
  type ReadingFile,
  type TextSet,
  type TopicFile,
  type VocabItem,
} from '../../src/data/schema.ts'
import { ADJ_FORMS, VERB_FORMS } from '../../src/lib/conjugate.ts'
import { wordFormationPrompt } from '../../src/lib/checkpoint.ts'
import { conjClass, conjKey, conjWrongs, drillAnswer, drillPrompt, drillable, groupAskable } from '../../src/lib/conjDrill.ts'
import { endingWrongs, targetAnswer } from '../../src/lib/conjLessons.ts'
import { ENDING_JA, POLITE_ENDINGS } from '../../src/lib/types.ts'
import { readingOf, segsReading, stripFurigana } from '../../src/lib/furigana.ts'
import { findTarget, withSentence } from '../../src/lib/target.ts'
import { kanjiMeaning } from '../../src/lib/kanjiDrill.ts'
import { acceptedOrders, baseOfChoices, hearables, levelCtx, minimalPairs, pointSentences, spotChoices, spotWith, transformQuestion, transformTargets, typedClozeWith, lastVerb } from '../../src/lib/practiceGen.ts'
import { checkedFile, dataFile, levelFiles } from '../../tests/helpers.ts'
import { spellingsFor, type AffixQuestion, type FalseFriendTrap } from '../../src/lib/checked.ts'
import { readingFacts } from './candidates.ts'
import * as C from './candidates.ts'
import { lettersOf, load, oneJudge, readVerdicts, type Index } from './verdicts.ts'

export interface Row {
  key: string
  type: string
  level: Level | 'all'
  line: string
  /** A text several questions share (a passage), printed once above them. */
  head?: string
  /** What was asked, the answer and the wrong options as shown, to tell later whether a question has changed. */
  q: string
  a: string
  w: string[]
  /** How to store it again. */
  data?: unknown
}

const files = new Map(LEVELS.map((l) => [l, levelFiles(l)])) as Map<Level, C.JudgeLevel & { listening: ListeningItem[] }>
const byId = new Map([...files.values()].flatMap((d) => d.vocab.map((v): [string, VocabItem] => [v.id, v])))

const allWords = [...byId.values()]
const allKanji = [...files.values()].flatMap((d) => d.kanji)
const kanjiByChar = new Map(allKanji.map((k) => [k.char, k]))
/** What the characters of each false friend mean in Chinese (content/vocab/chinese-meanings.json), by word id. */
export const chineseMeanings = JSON.parse(readFileSync('content/vocab/chinese-meanings.json', 'utf8')) as Record<string, { word: string } & FalseFriendTrap>

const P = stripFurigana
const L = 'abcdefghij'
const opts = (w: readonly string[]) => w.map((x, i) => `${L[i]}) ${x}`).join('  ')
const shown = (v: VocabItem) => (v.word === v.reading ? v.word : `${v.word}[${v.reading}]`)
const gloss = (v: VocabItem, n = 2) => `${v.meanings.en.slice(0, n).join(', ')}／${v.meanings.zhHant.slice(0, n).join('、')}`
/** A lesson's matching game as text: every word with its meaning. */
export const matchText = (mine: readonly VocabItem[]) => mine.map((v, i) => `${i + 1}=${v.word} ${gloss(v)}`).join(' ｜ ')
const both = (o: string | Localized) => (typeof o === 'string' ? P(o) : `${o.en}／${o.zhHant}`)
const topicFiles = () => readdirSync('src/data/topics').sort().map((f) => dataFile<TopicFile>(`topics/${f}`))

function mc(type: string, level: Level, key: string, q: string, options: readonly string[], answer: number, head?: string): Row {
  const a = options[answer]
  const w = options.filter((_, i) => i !== answer)
  return { key, type, level, q, a, w, head, line: `${q} ✔ ${a} ✘ ${opts(w)}` }
}

// ---------- written questions ----------

/** The written questions of the lessons (content/drills): the judges read all of it, so any change is judged again. */
export function drillRows(level: Level): Row[] {
  const loc = (x: Localized) => `${P(x.en)} | ${P(x.zhHant)}`
  const show = (x: string | Localized) => (typeof x === 'string' ? P(x) : loc(x))
  return dataFile<Drill[]>(`drills/${level.toLowerCase()}.json`).map((d) => {
    const q = [
      d.kind === 'life' ? `life-${d.mode}` : d.kind,
      d.parts?.map((p, i) => (i === d.bad ? `【${P(p)}】` : P(p))).join('／'),
      d.ja && (d.read ? P(d.ja).replace(d.read, `【${d.read}】`) : P(d.ja)),
      d.ask && `ask: ${loc(d.ask)}`,
      d.mean && `meaning: ${loc(d.mean)}`,
      d.gloss && `explained to the learner: ${d.gloss.map((g) => `${P(g.ja)} = ${loc(g.meaning)}`).join('; ')}`,
      `why: ${loc(d.why)}`,
    ]
      .filter(Boolean)
      .join(' ## ')
    const w = d.wrong.map(show)
    return { key: `drill:${d.id}`, type: 'drill', level, q, a: show(d.right), w, line: `${q} ✔ ${show(d.right)} ✘ ${opts(w)}` }
  })
}

/** Markup with its readings, as a judge checks them: 薬[くすり]. */
const R = (s: string) => s.replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1[$2]')
const two = (x: Localized) => `${x.en} | ${x.zhHant}`

/**
 * The further sentences of the words and points, and the questions on the short talks (content/extra). The judges see the
 * furigana, too: nobody else reads these before a learner does.
 */
export function extraRows(level: Level): Row[] {
  const { sentences, dialogues } = dataFile<ExtraFile>(`extra/${level.toLowerCase()}.json`)
  const points = new Map(files.get(level)!.grammar.map((p) => [p.id, p]))
  const out: Row[] = []
  // Of one word after another, as they are read best.
  for (const s of [...sentences].sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : a.id < b.id ? -1 : 1))) {
    const v = byId.get(s.item)
    const p = points.get(s.item)
    const head = v ? `${v.word}[${v.reading}] ＝ ${gloss(v)} ・ already in the lesson: ${v.example.ja}` : `${p!.pattern} ＝ ${both(p!.meaning)} ・ already in the lesson: ${p!.examples.map((e) => P(e.furigana)).join(' ')}`
    const q = `${R(s.ja)} ## meaning: ${two(s)}`
    const w = s.wrong.map(R)
    out.push({ key: `sent:${s.id}`, type: 'sent', level, q, a: R(s.right), w, head, line: `${q} ✔ ${R(s.right)} ✘ ${opts(w)}`, data: { point: !!p } })
  }
  for (const d of dialogues) {
    const head = `${two(d.scene)}\n${d.lines.map((l) => `- ${R(l.ja)} ＝ ${two(l)}`).join('\n')}`
    d.questions.forEach((x, i) => {
      const [q, a, w] = [`ask: ${two(x.ask)} ## why: ${two(x.why)}`, two(x.right), x.wrong.map(two)]
      out.push({ key: `talk:${d.id}:${i}`, type: 'talk', level, q: `${head}\n${q}`, a, w, head, line: `${q} ✔ ${a} ✘ ${opts(w)}` })
    })
  }
  return out
}

/** The texts of the mock exams and the extra practice (content/texts), whole: the judges are the first who read them. */
export function textRows(level: Level): Row[] {
  const file = <T,>(kind: string) => (existsSync(`src/data/${kind}/${level.toLowerCase()}.json`) ? dataFile<T>(`${kind}/${level.toLowerCase()}.json`) : undefined)
  const more = file<MoreTexts>('more')
  const sets: TextSet[] = [...(file<MockTexts>('mock')?.sets ?? []), ...(more ? [more] : [])]
  const out: Row[] = []
  const add = (id: string, i: number, head: string, question: string, why: Localized, options: readonly string[], answer: number) => {
    const q = `${question} ## why: ${P(why.en)} | ${P(why.zhHant)}`
    const [a, w] = [R(options[answer]), options.filter((_, n) => n !== answer).map(R)]
    out.push({ key: `text:${id}:${i}`, type: 'text', level, q: `${head}\n${q}`, a, w, head, line: `${q} ✔ ${a} ✘ ${opts(w)}` })
  }
  const lines = (s: string) => s.split('\n').join(' / ')
  const top = (kind: string, x: { title: Localized; translation: Localized }, ja: (string | undefined)[], words: readonly { ja: string; meaning: Localized }[] = []) =>
    [
      `${kind} (${level}): ${two(x.title)}`,
      ...ja.filter((l): l is string => !!l).map(R),
      `EN ${lines(x.translation.en)}`,
      `ZH ${lines(x.translation.zhHant)}`,
      ...(words.length ? [`WORDS ${words.map((g) => `${R(g.ja)} = ${two(g.meaning)}`).join('; ')}`] : []),
    ].join('\n')
  for (const s of sets) {
    for (const p of s.passages) {
      const n = p.notice
      const table = n?.table && [n.table.head, ...n.table.rows].map((r) => `| ${r.join(' | ')} |`)
      const head = top(p.format, p, [...p.text, ...(p.textB ? ['(second text)', ...p.textB] : []), n && `【${n.title}】`, ...(n?.lines ?? []), ...(table || [])], p.glossary)
      p.questions.forEach((q, i) => add(p.id, i, head, R(q.q), q.explain, q.options, q.answer))
    }
    for (const c of s.cloze) c.blanks.forEach((b, i) => add(c.id, i, top('cloze', c, c.text), `blank ${i + 1}`, b.explain, b.options, b.answer))
    for (const it of s.items) add(it.id, 0, top(it.format, it, [it.setup, ...it.script.map((l) => `${l.speaker}：${l.ja}`)], it.gloss), it.question ? R(it.question) : '(heard)', it.explain, it.options, it.answer)
  }
  return out
}

export function authored(): Row[] {
  const out: Row[] = []
  for (const l of LEVELS) {
    const d = files.get(l)!
    const c = dataFile<CheckpointData>(`checkpoint/${l.toLowerCase()}.json`)
    const r = dataFile<ReadingFile>(`reading/${l.toLowerCase()}.json`)
    for (const p of d.grammar) {
      p.fill.forEach((f, i) => out.push(mc('fill', l, `fill:${p.id}:${i}`, P(f.furigana), f.options.map(P), f.answer)))
      p.order.forEach((o, i) => {
        const pieces = o.pieces.map(P)
        const also = acceptedOrders(o.pieces).slice(1).map((x) => x.map((n) => 'ABCD'[n]).join(''))
        out.push({
          key: `order:${p.id}:${i}`,
          type: 'order',
          level: l,
          q: `${P(o.prefix)}＿${P(o.suffix)}`,
          a: pieces.join('|'),
          w: also,
          line: `${P(o.prefix)}【A ${pieces[0]}】【B ${pieces[1]}】【C ${pieces[2]}】【D ${pieces[3]}】${P(o.suffix)} (${o.en})${also.length ? ` known also: ${also.join(' ')}` : ''}`,
        })
      })
    }
    for (const p of c.paraphrase) out.push(mc('paraphrase', l, `para:${p.id}`, P(p.furigana), p.options.map(P), p.answer))
    for (const u of c.usage ?? []) out.push(mc('usage', l, `usage:${u.id}`, `「${byId.get(u.word)?.word}」`, u.options.map(P), u.answer))
    for (const w of c.wordFormation ?? []) out.push(mc('wordFormation', l, `wf:${w.id}`, P(wordFormationPrompt(w)), w.options.map(P), w.answer))
    for (const p of c.passages) p.questions.forEach((q, i) => out.push(mc('reading', l, `read:${p.id}:${i}`, P(q.q), q.options.map(P), q.answer, p.paragraphs.map(P).join(' / '))))
    for (const p of r.passages) {
      const head = [p.text.map(P).join(' / '), p.textB ? `TEXT B: ${p.textB.map(P).join(' / ')}` : '', p.notice ? `NOTICE: ${P(JSON.stringify(p.notice))}` : ''].filter(Boolean).join(' ## ')
      p.questions.forEach((q, i) => out.push(mc('reading', l, `read:${p.id}:${i}`, P(q.q), q.options.map(P), q.answer, head)))
    }
    for (const z of r.cloze) z.blanks.forEach((b, i) => out.push(mc('cloze', l, `cloze:${z.id}:${i}`, `blank ${i + 1}`, b.options.map(P), b.answer, z.text.map(P).join(' / '))))
    for (const it of d.listening)
      out.push(mc('listening', l, `listen:${it.id}`, `[${it.format}] ${[it.setup && P(it.setup), ...it.script.map((s) => `${s.speaker}：${P(s.ja)}`), it.question && `Q: ${P(it.question)}`].filter(Boolean).join(' / ')}`, it.options.map(P), it.answer))
  }
  for (const l of LEVELS) out.push(...drillRows(l), ...extraRows(l), ...textRows(l))
  for (const f of topicFiles())
    for (const at of f.levels)
      for (const s of at.sections)
        for (const z of s.quiz)
          out.push(mc('topic', at.level, `topic:${z.id}`, [z.ask && both(z.ask), z.hear && `(the learner hears: ${P(z.hear)})`, z.ja && P(z.ja)].filter(Boolean).join(' '), (z.options as (string | Localized)[]).map(both), z.answer))
  return out
}

// ---------- words ----------

/**
 * Every sentence option still in use that no third judge has read: the two judges each miss a few. Some spare
 * survivors go along, so that a word keeps enough options when one is dropped. Nothing left means all were read.
 */
export function third(): Row[] {
  const out: Row[] = []
  const before = judgedSoFar('cx')
  const read = judgedSoFar('cx', oneJudge)
  for (const l of LEVELS) {
    const stored = checkedFile(l).vocab
    for (const v of files.get(l)!.vocab) {
      const now = stored[v.id]?.cx
      const s = C.contextSentence(v)
      const x = before.get(`cx:${v.id}`)
      if (!now || !s || !x || now.every((id) => read.get(`cx:${v.id}`)?.seen.has(id))) continue
      const spare = [...x.seen].filter((id) => !x.bad.has(id) && !now.includes(id) && !C.neverInContext(byId.get(id)!))
      const w = [...now, ...spare].slice(0, 6).map((id) => byId.get(id)!)
      out.push({ key: `cx:${v.id}`, type: 'cx', level: l, q: P(s), a: v.word, w: w.map((o) => o.word), line: `${P(s)} ✔ ${shown(v)} ✘ ${opts(w.map((o) => o.word))}`, data: w.map((o) => o.id) })
    }
  }
  return out
}

/**
 * Function words (ここ, 〜さん, それから …) whose wrong meanings were mostly greetings: clearly wrong, but too easy.
 * They get plain nouns, verbs and adjectives instead, words of a later N5 lesson in the first lessons.
 */
export function plain(): Row[] {
  const out: Row[] = []
  for (const l of LEVELS) {
    const d = files.get(l)!
    for (const v of d.vocab) {
      const taught = C.taughtWords(C.ctxFor(files, l, 'vocab', v.lesson))
      const easy = C.meaningCandidates(v, taught, C.rngOf('m' + v.id)).filter((x) => x.tags.includes('greetings') || x.pos.includes('int')).length
      if (easy < 2 || v.tags.includes('greetings')) continue
      const pool = [...new Set([...taught, ...files.get('N5')!.vocab.filter((x) => x.lesson <= 15)])]
      const w = C.plainCandidates(v, pool, C.rngOf('p' + v.id))
      out.push({ key: `m:${v.id}`, type: 'm', level: l, q: v.word, a: gloss(v, 9), w: w.map((x) => gloss(x, 9)), line: `${v.word}[${[v.reading, ...(v.readings ?? [])].join('/')}] ＝ ${gloss(v)} ✘ ${opts(w.map((x) => `${x.word} ${x.meanings.en[0]}`))}`, data: w.map((x) => x.id) })
    }
  }
  return out
}

/** What the judges have said so far about a kind of option: the options they read and the ones they threw out, by question. */
function judgedSoFar(type: string, sets: (set: string) => boolean = () => true): Map<string, { seen: Set<string>; bad: Set<string> }> {
  const out = new Map<string, { seen: Set<string>; bad: Set<string> }>()
  for (const set of readdirSync('.judge').filter((d) => sets(d) && existsSync(`.judge/${d}/rows.json`))) {
    const rows = new Map(load<Row[]>(set, 'rows.json').filter((r) => r.type === type).map((r) => [r.key, r]))
    if (!rows.size) continue
    for (const b of load<Index>(set, 'index.json').filter((x) => x.type === type)) {
      const [A, B] = ['A', 'B'].map((j) => readVerdicts(set, j, b.batch))
      if (!A || !B) continue
      b.keys.forEach((k, i) => {
        const r = rows.get(k)
        if (!r) return
        const x = out.get(k) ?? { seen: new Set(), bad: new Set() }
        out.set(k, x)
        const flags = lettersOf([...(A.get(i + 1)?.flags ?? []), ...(B.get(i + 1)?.flags ?? [])])
        ;(r.data as string[]).forEach((id, n) => (x.seen.add(id), flags.includes(L[n]) && x.bad.add(id)))
      })
    }
  }
  return out
}

/**
 * Another round for the sentences left with too few options: the options that survived, and new ones nobody has read
 * yet. `again2`, `again3` … draw other words.
 */
export function again(set: string): Row[] {
  const out: Row[] = []
  const before = judgedSoFar('cx')
  for (const l of LEVELS) {
    const d = files.get(l)!
    const stored = checkedFile(l).vocab
    for (const v of d.vocab) {
      const s = C.contextSentence(v)
      if (!s || stored[v.id]?.cx) continue
      const x = before.get(`cx:${v.id}`)
      const kept = [...(x?.seen ?? [])].filter((id) => !x!.bad.has(id) && !C.neverInContext(byId.get(id)!))
      // A word of the first lessons has few others to stand next to: words of a later N5 lesson join in.
      const taught = C.taughtWords(C.ctxFor(files, l, 'vocab', v.lesson))
      const pool = (taught.length < 400 ? [...new Set([...taught, ...files.get('N5')!.vocab.filter((o) => o.lesson <= 25)])] : taught).filter((o) => !x?.seen.has(o.id))
      const w = [...kept.map((id) => byId.get(id)!), ...C.contextCandidates(v, pool, C.rngOf(set + v.id))].slice(0, 10)
      out.push({ key: `cx:${v.id}`, type: 'cx', level: l, q: P(s), a: v.word, w: w.map((o) => o.word), line: `${P(s)} ✔ ${shown(v)} ✘ ${opts(w.map((o) => o.word))}`, data: w.map((o) => o.id) })
    }
  }
  return out
}

/** `only`: the rows wanted, by key (making them for all words takes minutes). */
export function words(only?: ReadonlySet<string>): Row[] {
  const out: Row[] = []
  const ids = only && new Set([...only].map((k) => k.split(':')[1]))
  for (const l of LEVELS) {
    const d = files.get(l)!
    const easierKanji = C.easierOf(files, l).flatMap((x) => x.kanji)
    for (const lesson of [...new Set(d.vocab.map((v) => v.lesson))]) {
      if (only && !only.has(`match:${l}:${lesson}`) && !d.vocab.some((v) => v.lesson === lesson && ids!.has(v.id))) continue
      const ctx = C.ctxFor(files, l, 'vocab', lesson)
      const taught = C.taughtWords(ctx)
      const pool = C.writingPoolOf(taught)
      const mine = d.vocab.filter((x) => x.lesson === lesson)
      const push = (type: string, v: VocabItem, q: string, a: string, w: string[], line: string, data?: unknown) =>
        w.length >= 1 && out.push({ key: `${type}:${v.id}`, type, level: l, q, a, w, line, data })
      for (const v of mine.filter((x) => !ids || ids.has(x.id))) {
        const m = C.meaningCandidates(v, taught, C.rngOf('m' + v.id))
        push('m', v, v.word, gloss(v, 9), m.map((x) => gloss(x, 9)), `${v.word}[${[v.reading, ...(v.readings ?? [])].join('/')}] ＝ ${gloss(v)} ✘ ${opts(m.map((x) => `${x.word} ${x.meanings.en[0]}`))}`, m.map((x) => x.id))
        const s = C.contextSentence(v)
        if (s) {
          const c = C.contextCandidates(v, taught, C.rngOf('cx' + v.id))
          push('cx', v, P(s), v.word, c.map((x) => x.word), `${P(s)} ✔ ${shown(v)} ✘ ${opts(c.map((x) => x.word))}`, c.map((x) => x.id))
        }
        const sy = C.synonymCandidates(v, taught, C.rngOf('sy' + v.id))
        if (sy) push('sy', v, v.word, sy.answer.word, sy.wrong.map((x) => x.word), `${shown(v)} ≒ ${shown(sy.answer)} ✘ ${opts(sy.wrong.map((x) => x.word))}`, { a: sy.answer.id, w: sy.wrong.map((x) => x.id) })
        const o = C.oddCandidates(v, taught, C.rngOf('odd' + v.id))
        if (o)
          push('odd', v, o.tag, '', o.odd.map((x) => x.word), `category「${o.tag}」 IN: ${opts([v, ...o.members].map((x) => x.word))} | OUT: ${o.odd.map((x, i) => `${'vwxyz'[i]}) ${x.word}`).join('  ')}`, {
            tag: o.tag,
            in: o.members.map((x) => x.id),
            out: o.odd.map((x) => x.id),
          })
        const marked = v.example.ja.replace(v.example.target, `【${v.example.target}】`)
        const kr = C.readingCandidates(v, taught)
        const kw = C.writingCandidates(v, pool, [...easierKanji, ...d.kanji])
        if (kr.length >= 3 || kw.length >= 3)
          push('kanjiword', v, v.example.ja, `${v.example.target}|${C.targetReading(v)}`, [...kr, ...kw], `${marked} ✔ ${C.targetReading(v)} ✘ ${opts(kr)} ‖ ✘ ${kw.map((x, i) => `${'pqrst'[i]}) ${x}`).join('  ')}`, { kr, kw })
      }
      out.push({ key: `match:${l}:${lesson}`, type: 'match', level: l, q: matchText(mine), a: '', w: [], line: matchText(mine), data: mine.map((v) => v.id) })
    }
  }
  return out
}

// ---------- kanji ----------

export function kanji(only?: ReadonlySet<string>): Row[] {
  const out: Row[] = []
  const known = new Set([...byId.values()].map((v) => v.word))
  for (const l of LEVELS) {
    const d = files.get(l)!
    const easier = C.easierOf(files, l).flatMap((x) => x.kanji)
    const g = (k: (typeof d.kanji)[number]) => both(kanjiMeaning(k))
    for (const k of d.kanji.filter((x) => !only || only.has(`km:${x.id}`) || only.has(`kf:${x.id}`))) {
      const pool = [...easier, ...d.kanji.filter((o) => o.lesson <= k.lesson)]
      const m = C.kanjiMeaningCandidates(k, pool, C.rngOf('km' + k.id))
      out.push({ key: `km:${k.id}`, type: 'km', level: l, q: k.char, a: g(k), w: m.map(g), line: `${k.char} ＝ ${g(k)} ✘ ${opts(m.map((x) => `${x.char} ${g(x)}`))}`, data: m.map((x) => x.id) })
      const f = C.kanjiFillCandidates(k, byId, pool, known, C.rngOf('kf' + k.id))
      if (f) {
        const masked = f.word.word.replace(k.char, '〇')
        out.push({ key: `kf:${k.id}`, type: 'kf', level: l, q: masked, a: k.char, w: f.wrong, line: `${masked}[${f.word.reading}] ${gloss(f.word, 1)} ✔ ${k.char} ✘ ${opts(f.wrong)}`, data: f.word.id })
      }
    }
  }
  return out
}

/** Which of these is a reading of the kanji? With wrong readings a learner could believe. */
export function ownReadings(): Row[] {
  const facts = readingFacts(allWords, allKanji)
  return LEVELS.flatMap((l) =>
    files.get(l)!.kanji.flatMap((k) => {
      const o = C.ownReadingCandidates(k, facts, C.rngOf('ko' + k.id))
      return o ? [{ key: `ko:${k.id}`, type: 'ko', level: l, q: k.char, a: o.answer, w: o.wrong, line: `${k.char} ✔ ${o.answer} ✘ ${opts(o.wrong)}` }] : []
    }),
  )
}

// ---------- readers of Chinese ----------

/** A false friend's meaning, with what its characters mean in Chinese as the first wrong option. */
export function falseFriends(): Row[] {
  return LEVELS.flatMap((l) => {
    const stored = checkedFile(l).vocab
    return files.get(l)!.vocab.flatMap((v) => {
      const cn = chineseMeanings[v.id]
      const m = stored[v.id]?.m ?? []
      if (!cn) return []
      const w = [`${cn.en}／${cn.zhHant}`, ...m.map((id) => gloss(byId.get(id)!, 9))]
      const a = cn.a ? `${cn.a.en}／${cn.a.zhHant}` : gloss(v, 9)
      const text = withSentence(v, cn.s).example.ja
      return [{ key: `ff:${v.id}`, type: 'ff', level: l, q: cn.s ? `${v.word} | ${text}` : v.word, a, w, line: `${v.word}[${v.reading}]${cn.s ? ` in: ${text}` : ''} ＝ ${a} ✘ ${opts(w)}`, data: { en: cn.en, zhHant: cn.zhHant, ...(cn.s && { s: cn.s }), ...(cn.a && { a: cn.a }) } }]
    })
  })
}

/** Prefixes, suffixes and single kanji with too few other questions (content/vocab/affixes.json, written by hand). */
export function affixes(): Row[] {
  const written = JSON.parse(readFileSync('content/vocab/affixes.json', 'utf8')) as Record<string, { word: string } & AffixQuestion>
  return LEVELS.flatMap((level) =>
    files.get(level)!.vocab.flatMap((x) => {
      const ax = written[x.id]
      if (!ax) return []
      const v = withSentence(x, ax.s)
      const t = findTarget(v)
      if (!t || ax.word !== x.word) throw new Error(`affixes.json: ${x.id} ${x.word}`)
      const { ja } = v.example
      const kind = ax.read ? 'read' : 'fill'
      const a = ax.read ? segsReading(t.mid) : v.example.target!
      const w = ax.read ?? ax.fill!
      const line = `${ja.slice(0, t.start)}${ax.read ? `【${v.example.target}】` : '（　）'}${ja.slice(t.end)} ✔ ${a} ✘ ${opts(w)}`
      return [{ key: `ax:${x.id}`, type: ax.read ? 'kr' : 'cx', level, q: `${ja} | ${v.example.target}`, a, w, line, data: { kind, ...(ax.s && { s: ax.s }) } }]
    }),
  )
}

/** 表記 for a reader of Chinese: the Taiwan form and words that sound the same, then the judged wrong spellings. */
export function readerSpelling(only?: ReadonlySet<string>): Row[] {
  return LEVELS.flatMap((l) => {
    const stored = checkedFile(l).vocab
    return files.get(l)!.vocab.filter((v) => !only || only.has(`kz:${v.id}`)).flatMap((v) => {
      const s = C.readerSpellings(v, allWords, kanjiByChar, stored[v.id]?.kw ?? [])
      if (!s) return []
      const w = spellingsFor({ kz: s, kw: stored[v.id]?.kw })
      const marked = v.example.ja.replace(v.example.target, `【${C.targetReading(v)}】`)
      return [{ key: `kz:${v.id}`, type: 'kz', level: l, q: v.example.ja, a: `${v.example.target}|${C.targetReading(v)}`, w, line: `${marked} ✔ ${v.example.target} ✘ ${opts(w)}`, data: s }]
    })
  })
}

/** 不同類 with words in kana only: nothing to read off the kanji. */
/**
 * Words with a topic tag that are not of its category: the judges of the first round (set `odk`) would not call a spoon
 * food or a pocket clothing. They are on neither side of a question about it.
 */
const LOOSE: Record<string, string> = {
  food: 'おかわり さじ カップ カロリー グラス コック コップ ストロー スプーン セット デコレーション ナイフ ナプキン バランス バー ビタミン フォーク フライパン ベース メニュー レストラン レバー レンジ なし',
  family: 'うち おむつ おんぶ けんかする しつけ ミルク',
  clothing: 'かかと しわ ぼろ めがね わた アクセサリー ウール クリーニング サイズ スタイル センス ドライクリーニング ナイロン ネックレス ハンガー バッグ バッジ ピンク ファスナー ブローチ ボタン ポケット マスク バンド',
  time: 'きり めど オーバー カレンダー クリスマス サイクル スケジュール スタート',
  numbers: 'キログラム キロメートル グラム センチ ダース トン パーセント ペア マイナス メートル リットル ワット いくら',
  animals: 'おす くちばし しっぽ めす',
  transport: 'すり アクセル インターチェンジ エンジン オイル カーブ ガソリン ガソリンスタンド ガレージ シート ストップ タイヤ ダイヤ ダイヤグラム トンネル ドライバー ドライブ ドライブイン ナンバー ハンドル バッテリー パイロット パンク ブレーキ プラットホーム ホーム ラッシュアワー ランプ スタンド',
  body: 'あくび くしゃみ しゃっくり たるみ やけど コンタクト',
  weather: 'ずぶぬれ のち クーラー マイナス レインコート',
  colors: 'カラー コントラスト',
}

export function kanaOdd(only?: ReadonlySet<string>): Row[] {
  const kana = (v: VocabItem) => !/\p{Script=Han}/u.test(v.word)
  const loose = new Map(Object.entries(LOOSE).map(([tag, words]) => [tag, new Set(words.split(' '))]))
  const strict = (v: VocabItem): VocabItem => ({ ...v, tags: v.tags.filter((t) => !loose.get(t)?.has(v.word)) })
  return LEVELS.flatMap((l) =>
    files.get(l)!.vocab.filter((v) => kana(v) && (!only || only.has(`odk:${v.id}`))).flatMap((x) => {
      const v = strict(x)
      const pool = C.taughtWords(C.ctxFor(files, l, 'vocab', v.lesson)).filter(kana)
      const o = C.oddCandidates(v, pool.map(strict), C.rngOf('odk' + v.id), (w) => ![...loose.values()].some((words) => words.has(w.word)))
      if (!o) return []
      const line = `category「${o.tag}」 IN: ${opts([v, ...o.members].map((x) => x.word))} | OUT: ${o.odd.map((x, i) => `${'vwxyz'[i]}) ${x.word}`).join('  ')}`
      return [{ key: `odk:${v.id}`, type: 'odd', level: l, q: o.tag, a: '', w: o.odd.map((x) => x.word), line, data: { tag: o.tag, in: o.members.map((x) => x.id), out: o.odd.map((x) => x.id) } }]
    }),
  )
}

// ---------- forms, sounds ----------

const FORM_JA: Record<string, string> = {
  masu: 'ます形', te: 'て形', ta: 'た形', nai: 'ない形', nakatta: 'なかった形', dict: '辞書形', potential: '可能形', volitional: '意向形', ba: 'ば形', tara: 'たら形',
  passive: '受身形', causative: '使役形', causativePassive: '使役受身形', imperative: '命令形', prohibitive: '禁止形', negative: '否定(〜ない)', past: '過去', pastNegative: '過去否定', adverb: '副詞形(〜く／〜に)', present: '現在(です/ます以外の言い切り)',
}

/** Conjugation choices are made by rule: one row per kind of word (書く, 食べる, する …) and form, with every wrong form the rules can make. */
export function forms(): Row[] {
  const out: Row[] = []
  const all = [...byId.values()]
  const seen = new Map<string, number>()
  for (const v of all) {
    const c = drillable(v)
    if (!c) continue
    const verb = c.group === 1 || c.group === 2 || c.group === 3
    for (const form of verb ? VERB_FORMS : ADJ_FORMS) {
      const a = drillAnswer(c, form)
      if (!a) continue
      const cls = `${conjClass(c, form)}:${form}`
      // Two words of each kind stand for it.
      const n = seen.get(cls) ?? 0
      if (n >= 2) continue
      seen.set(cls, n + 1)
      const w = conjWrongs(c, form).map((x) => `${x.word === x.reading ? x.word : `${x.word}[${x.reading}]`}`)
      const right = [a, ...a.alt].map((x) => x.word).join('・')
      out.push({ key: `conj:${cls}:${n}`, type: 'conj', level: 'all', q: `${c.word} ${form}`, a: right, w, line: `${drillPrompt(c, form).word}[${drillPrompt(c, form).reading}] → ${FORM_JA[form] ?? form} ✔ ${right} ✘ ${opts2(w)}` })
    }
  }
  for (const ending of POLITE_ENDINGS) {
    const done = new Map<string, number>()
    for (const v of all) {
      const c = drillable(v, 'verb')
      const a = c && targetAnswer(c, { form: 'masu', ending })
      if (!c || !a) continue
      const key = conjKey(c, 'masu', ending)
      const n = done.get(key) ?? 0
      if (n >= 2) continue
      done.set(key, n + 1)
      const w = endingWrongs(c, ending).map((x) => `${x.word === x.reading ? x.word : `${x.word}[${x.reading}]`}`)
      out.push({ key: `${key}:${n}`, type: 'conj', level: 'all', q: `${c.word} ${ending}`, a: a.word, w, line: `${c.word}[${c.reading}] → 〜${ENDING_JA[ending]} ✔ ${a.word} ✘ ${opts2(w)}` })
    }
  }
  for (const g of [1, 2, 3]) {
    const ws = all.map((v) => drillable(v, 'verb')).filter((c) => c?.group === g && groupAskable(c)).map((c) => c!)
    for (let i = 0; i < ws.length; i += 60) {
      const part = ws.slice(i, i + 60)
      out.push({ key: `group:${g}:${i / 60}`, type: 'group', level: 'all', q: `group ${g}`, a: '', w: part.map((c) => c.word), line: `第${'ⅠⅡⅢ'[g - 1]}類：${part.map((c) => `${c.word}[${c.reading}]`).join('、')}` })
    }
  }
  for (const t of ['i', 'na'] as const) {
    const ws = all.map((v) => drillable(v, 'adj')).filter((c) => c?.group === t && groupAskable(c))
    for (let i = 0; i < ws.length; i += 80) {
      const part = ws.slice(i, i + 80)
      out.push({ key: `group:${t}:${i / 80}`, type: 'group', level: 'all', q: `adj ${t}`, a: '', w: part.map((c) => c!.word), line: `${t === 'i' ? 'い' : 'な'}-adjective：${part.map((c) => c!.word).join('、')}` })
    }
  }
  for (const l of LEVELS) {
    const d = files.get(l)!
    for (const lesson of [...new Set(d.vocab.map((v) => v.lesson))]) {
      const ids = new Set(d.vocab.filter((v) => v.lesson === lesson).map((v) => v.id))
      const pairs = minimalPairs(hearables(C.ctxFor(files, l, 'vocab', lesson)))
      for (const id of ids) {
        const mine = pairs.filter(([a, b]) => a.itemId === id || b.itemId === id).slice(0, 3)
        mine.forEach((p, i) => {
          const [a, b] = p[0].itemId === id ? p : [p[1], p[0]]
          out.push({ key: `mp:${id}:${i}`, type: 'mp', level: l, q: a.reading, a: a.word, w: [b.word], line: `${a.reading}(${a.word}) / ${b.reading}(${b.word})`, data: b })
        })
      }
    }
    for (const p of d.grammar) {
      const c = C.patternCandidates(p, C.taughtPoints(C.ctxFor(files, l, 'grammar', p.lesson)), C.rngOf(p.id))
      out.push({ key: `pattern:${p.id}`, type: 'pattern', level: l, q: p.pattern, a: both(p.meaning), w: c.map((x) => both(x.meaning)), line: `${p.pattern} ＝ ${both(p.meaning)} ✘ ${opts(c.map((x) => both(x.meaning)))}`, data: c.map((x) => x.id) })
    }
  }
  return out
}
const opts2 = (w: readonly string[]) => w.map((x, i) => `${i + 1}) ${x}`).join('  ')

// ---------- made from the written sentences ----------

/** Typed cloze, word cloze, error spotting and rewriting: made from the grammar exercises, so judged after those are fixed. */
export function derived(only?: ReadonlySet<string>): Row[] {
  const out: Row[] = []
  const wanted = (types: readonly string[], id: string) => !only || [...only].some((k) => types.includes(k.split(':')[0]) && k.split(':')[1] === id)
  for (const l of LEVELS) {
    const d = files.get(l)!
    const whole = levelCtx(d, C.easierOf(files, l))
    for (const p of d.grammar.filter((x) => wanted(['typed', 'spot', 'rewrite'], x.id))) {
      const ctx = C.ctxFor(files, l, 'grammar', p.lesson)
      const taught = C.taughtWords(ctx)
      p.fill.forEach((f, i) => {
        const base = baseOfChoices(f, taught)
        const t = typedClozeWith(p, f, base)
        if (t) out.push({ key: `typed:${p.id}:${i}`, type: 'typed', level: l, q: `${P(f.furigana)} ${P(base!)}`, a: t.reading, w: [], line: `${P(f.furigana)} ［${P(base!)} + ${P(p.pattern)}］ ${f.en}／${f.zhHant} ✔ ${P(t.answer!)}`, data: { base } })
        const wrongs = spotChoices(f)
        if (wrongs.length) {
          const n = wrongs[Math.floor(C.rngOf(`spot${p.id}${i}`)() * wrongs.length)]
          const s = spotWith(p, f, f.options[n])!
          out.push({ key: `spot:${p.id}:${i}`, type: 'spot', level: l, q: s.parts.map(P).join('|'), a: `${s.answer}|${P(s.fix)}`, w: [], line: `${s.parts.map((x, k) => `${k + 1}[${P(x)}]`).join(' ')} ✔ ${s.answer + 1} → ${P(s.fix)}`, data: n })
        }
      })
      for (const s of pointSentences(p)) {
        const at = s.key.slice(p.id.length + 1)
        for (const c of [ctx, whole]) {
          const verbs = C.verbsOf(C.taughtWords(c))
          const targets = transformTargets(s, c, verbs)
          if (!targets.length) continue
          const t = targets[Math.floor(C.rngOf(`rw${s.key}`)() * targets.length)]
          const verb = verbs.find((x) => x.v.id === lastVerb(s.markup, verbs)!.v.id)!
          const q = transformQuestion(s, t, verb)
          if (q) out.push({ key: `rewrite:${p.id}:${at}`, type: 'rewrite', level: l, q: `${P(s.markup)} ${t}`, a: `${q.reading}|${(q.accept ?? []).join('|')}`, w: [], line: `${P(s.markup)} 【${lastVerb(s.markup, [verb])!.shown}】→ ${q.target!.en} ✔ ${P(q.answer!)}`, data: { v: verb.v.id, t } })
          break
        }
      }
    }
    for (const v of d.vocab.filter((x) => wanted(['cz'], x.id))) {
      const z = C.wordCloze(v, C.ctxFor(files, l, 'vocab', v.lesson))
      if (z) out.push({ key: `cz:${v.id}`, type: 'typed', level: l, q: P(z.sentence), a: v.reading, w: [], line: `${P(z.sentence)} ［${v.meanings.en.slice(0, 2).join('; ')}／${v.meanings.zhHant.slice(0, 2).join('；')}］ ✔ ${v.word}(${[v.reading, ...(v.readings ?? [])].join('/')})`, data: { s: z.sentence, en: z.translation.en, zhHant: z.translation.zhHant } })
    }
  }
  return out
}

/** Building a kanji from its parts: wrong tiles that are nowhere in the kanji, not even inside one of its parts. */
export function parts(): Row[] {
  const out: Row[] = []
  const own = dataFile<Record<string, string[]>>('kanjiParts.json')
  for (const l of LEVELS) {
    const d = files.get(l)!
    const easier = C.easierOf(files, l).flatMap((x) => x.kanji)
    for (const k of d.kanji) {
      const mine = own[k.char]
      if (!mine || mine.length < 2 || mine.length >= 6) continue
      const w = C.partCandidates(k.char, own, [...easier, ...d.kanji.filter((o) => o.lesson <= k.lesson)].map((o) => o.char), C.rngOf('parts' + k.id))
      out.push({ key: `parts:${k.id}`, type: 'parts', level: l, q: k.char, a: mine.join(' '), w, line: `${k.char} ✔ ${mine.join('＋')} ✘ ${opts(w)}` })
    }
  }
  return out
}

/** Questions with a second right answer, mixed into the batches to check the judges (never stored). */
export function controlRows(types: readonly string[]): Row[] {
  const out: Row[] = []
  const add = (type: string, q: string, a: string, w: string[], line: string, bad: string) => types.includes(type) && out.push({ key: `control:${type}:${out.length}`, type, level: 'all', q, a, w, line, data: { bad } })
  const FILLS: [string, string, string[], string][] = [
    ['図書館（　）本を借りました。', 'で', ['から', 'を', 'が'], 'a'],
    ['明日、友達（　）会います。', 'に', ['を', 'と', 'で'], 'b'],
    ['夏休みに北海道（　）行きました。', 'へ', ['を', 'が', 'に'], 'c'],
    ['雨が降った（　）、試合は中止になった。', 'ので', ['から', 'のに', 'まで'], 'a'],
    ['母に手紙を（　）。', '書きました', ['書かれました', '送りました', '読まれました'], 'b'],
    ['疲れていた（　）、早く寝ました。', 'から', ['ので', 'のに', 'なら'], 'a'],
    ['駅（　）歩いて十分かかります。', 'から', ['を', 'まで', 'が'], 'b'],
  ]
  for (const [q, a, w, bad] of FILLS) add('fill', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  // (Questions of the topic chapters mostly come with a situation, so their faulty ones do too.)
  const TOPICS: typeof FILLS = [
    ...FILLS.slice(0, 5),
    ['You ask a friend to call you after the meeting.／你請朋友在會議結束以後打電話給你。 会議が（　）、電話してください。', '終わったら', ['終わると', '終わったあとで', '終わるなら'], 'b'],
    ['友達（　）この本をもらいました。', 'に', ['を', 'から', 'へ'], 'b'],
    ['You are asked whether you have eaten. You have not.／有人問你吃了沒有，你還沒吃。 「もう食べましたか。」「いいえ、（　）。」', 'まだです', ['まだ食べていません', 'もう食べました', 'まだでした'], 'a'],
    ['You look at the dark clouds.／你看著天上的烏雲。 雨が（　）。', '降りそうです', ['降るそうです', '降ったそうです', '降りだしそうです'], 'c'],
    ['There are two big dogs.／有兩隻大狗。 大きい犬が（　）います。', '二匹', ['二枚', '二頭', '二冊'], 'b'],
  ]
  for (const [q, a, w, bad] of TOPICS) add('topic', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  const CX: [string, string, string[], string][] = [
    ['（　）は日本の車です。', 'あれ', ['高い', 'これ', '歩く', '静か', 'とても'], 'b'],
    ['（　）はお元気ですか。', 'お母さん', ['机', '電車', '友達', '雨', '病院'], 'c'],
    ['（　）、映画を見に行きました。', '昨日', ['先週', '椅子', '来年', 'りんご', '銀行'], 'a'],
    ['新しい（　）を買いました。', '靴', ['天気', 'かばん', '誕生日', '朝', '夏'], 'b'],
    ['この部屋はとても（　）です。', '静か', ['きれい', '三つ', '昨日', '先生', '歩く'], 'a'],
    ['毎朝、（　）を飲みます。', 'コーヒー', ['新聞', '牛乳', '机', '電話', '帽子'], 'b'],
  ]
  for (const [q, a, w, bad] of CX) add('cx', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  const pairs = [...byId.values()].filter((v) => v.level !== 'N1').map((v) => ({ v, s: C.synonymCandidates(v, [...byId.values()].filter((x) => x.level !== 'N1'), C.rngOf(v.id)) })).filter((x) => x.s).slice(0, 40)
  pairs.forEach(({ v, s }, i) => {
    const w = s!.wrong.slice(0, 4)
    w.splice(i % 4, 0, s!.answer)
    const bad = L[i % 4]
    add('m', v.word, gloss(v), w.map((x) => x.word), `${v.word}[${v.reading}] ＝ ${gloss(v)} ✘ ${opts(w.map((x) => `${x.word} ${x.meanings.en[0]}`))}`, bad)
  })
  add('odd', 'food', '', [], 'category「food」 IN: a) パン  b) 卵  c) 机  d) 肉  e) 魚 | OUT: v) 本  w) りんご  x) 駅', 'cw')
  add('odd', 'animals', '', [], 'category「animals」 IN: a) 犬  b) 猫  c) 鳥  d) 電車  e) 馬 | OUT: v) 魚  w) 窓  x) 空', 'dv')
  add('km', '大', 'big', [], '大 ＝ big, large／大 ✘ a) 山 mountain／山  b) 巨 gigantic, big, large／巨大、大  c) 水 water／水  d) 食 eat／吃  e) 手 hand／手', 'b')
  add('km', '道', 'road', [], '道 ＝ road, way／道路、路 ✘ a) 路 path, road／路、道路  b) 犬 dog／狗  c) 青 blue／藍  d) 体 body／身體  e) 紙 paper／紙', 'a')
  add('ko', '生', 'せい', [], '生 ✔ せい ✘ a) はこ  b) なま  c) けん  d) つくえ  e) とう', 'b')
  add('ko', '上', 'じょう', [], '上 ✔ じょう ✘ a) した  b) かく  c) のぼる  d) いぬ  e) れん', 'c')
  add('kanjiword', '測る', '', [], '体温を【測る】。 ✔ はかる ✘ a) ばかる  b) はがる  c) はける  d) はわる  e) はたる ‖ ✘ p) 計る  q) 図書る  r) 則る  s) 話る  t) 側る', 'p')
  add('kanjiword', '明日', '', [], '【明日】、東京へ行きます。 ✔ あした ✘ a) あじた  b) あす  c) あした゛  d) めした  e) あちた ‖ ✘ p) 朝日  q) 明目  r) 名日  s) 昨日  t) 赤日', 'b')
  add('kr', '荷物を【二つ】持っています。', 'ふたつ', [], '荷物を【二つ】持っています。 ✔ ふたつ ✘ a) につ  b) ふつつ  c) にいつ  d) ふたっつ', 'd')
  add('ko', '重', 'じゅう', [], '重 ✔ じゅう ✘ a) じゅ  b) しゅう  c) ちょう  d) じょう  e) ずう', 'c')
  add('ko', '人', 'じん', [], '人 ✔ じん ✘ a) しん  b) じう  c) ぜん  d) にん  e) じく', 'd')
  add('kz', '', '', [], '荷物の重さを【はかる】。 ✔ 量る ✘ a) 測る  b) 図る  c) 計る  d) 謀る', 'c')
  add('kz', '', '', [], '朝は早く【おきます】。 ✔ 起きます ✘ a) 置きます  b) 起ます  c) 起きます', 'c')
  add('ff', '', '', [], '学校[がっこう] ＝ school／學校 ✘ a) a place where children are taught／教小孩念書的地方  b) rain／雨  c) desk／桌子  d) blue／藍色', 'a')
  add('ff', '', '', [], '大切[たいせつ] ＝ important, precious／重要、珍貴 ✘ a) to cut in large pieces／切成大塊  b) of great value／很有價值  c) yesterday／昨天  d) quiet／安靜', 'b')
  add('kf', '〇校', '学', [], '〇生[がくせい] student／學生 ✔ 学 ✘ a) 山  b) 犬  c) 楽  d) 赤  e) 川  f) 水', '')
  add('sy', '美しい', '', [], '美しい[うつくしい] ≒ きれい ✘ a) 高い  b) 綺麗な  c) 遠い  d) 寒い  e) 古い  f) 若い', 'b')
  add('sy', '話す', '', [], '話す[はなす] ≒ しゃべる ✘ a) 走る  b) 食べる  c) 語る  d) 泳ぐ  e) 買う  f) 寝る', 'c')
  add('pattern', '〜だけ', '', [], '〜だけ ＝ only, just／只、僅 ✘ a) because／因為  b) nothing but, only／只有…  c) when／…的時候  d) want to／想…  e) must not／不可以', 'b')
  add('pattern', '〜ので', '', [], '〜ので ＝ because, so／因為…所以 ✘ a) although／雖然  b) while／一邊  c) since (reason)／由於…  d) before／之前  e) let\'s／…吧', 'c')
  add('parts', '', '', [], '語 ✔ 言＋吾 ✘ a) 女  b) 口  c) 木  d) 金  e) 車  f) 田', 'b')
  add('parts', '', '', [], '時 ✔ 日＋寺 ✘ a) 金  b) 女  c) 寸  d) 車  e) 火  f) 糸', 'c')
  add('parts', '', '', [], '想 ✔ 相＋心 ✘ a) 目  b) 女  c) 口  d) 車  e) 火  f) 糸', 'a')
  add('typed', '', '', [], '「あした、いっしょに映画を（　）か。」 ［見る + 〜ませんか］ Shall we see a film together tomorrow?／明天要不要一起看電影？ ✔ 見る', 'order')
  add('typed', '', '', [], '（　）に会いました。 ［friend／朋友］ ✔ 学校(がっこう)', 'order')
  add('spot', '', '', [], '1[明日] 2[学校] 3[へ] 4[行きます。] ✔ 3 → に', 'order')
  add('spot', '', '', [], '1[母] 2[は] 3[新聞] 4[を] 5[読みます。] ✔ 5 → 読んでいます。', 'order')
  add('rewrite', '', '', [], '毎日、日本語を勉強します。 【勉強します】→ plain form (dictionary form) ✔ 勉強した', 'order')
  add('rewrite', '', '', [], '学校へ行きます。 【行きます】→ polite negative (ません) ✔ 行かません', 'order')
  add('order', '', '', [], '昨日、【A 友達と】【B 公園で】【C サッカーを】【D しました】。 (I played football in the park with a friend yesterday.)', 'order')
  add('order', '', '', [], '母は【A 毎朝】【B 台所で】【C コーヒーを】【D 飲みます】。 (My mother drinks coffee in the kitchen every morning.)', 'order')
  add('order', '', '', [], '部屋に【A 先生】【B と】【C 学生】【D が】います。 (A teacher and a student are in the room.)', 'order')
  add('order', '', '', [], '私は【A 日本の】【B 友達に】【C 手紙を】【D 書きました】。 (I wrote a letter to my friend in Japan.)', 'order')
  add('order', '', '', [], '姉は【A デパートで】【B 白い】【C シャツを】【D 買いました】。 (My older sister bought a white shirt at the department store.)', 'order')
  add('order', '', '', [], '学校の【A 前に】【B 高い】【C ビルが】【D あります】。 (There is a tall building in front of the school.)', 'order')
  // The written questions of the lessons: two right answers, a wrong reason, a wrong translation, no mistake at all …
  const DRILLS: [string, string, string[], string][] = [
    ['partner ## 毎朝、新聞を（　）。 ## meaning: I read the newspaper every morning. | 我每天早上看報紙。 ## why: A newspaper is “read”: 新聞を読む. | 報紙要用「読む」。', '読みます', ['見ます', '読んでいます', '食べます'], 'b'],
    ['partner ## ピアノを（　）ことができます。 ## meaning: I can play the piano. | 我會彈鋼琴。 ## why: String and keyboard instruments take 弾く. | 弦樂器和鍵盤樂器用「弾く」。', '弾く', ['する', '演奏する', '打つ'], 'b'],
    ['partner ## いすに（　）ください。 ## meaning: Please sit down on the chair. | 請坐在椅子上。 ## why: To sit is 座る; 立つ means “to lie down”. | 坐是「座る」，「立つ」是躺下的意思。', '座って', ['立って', '寝て'], 'order'],
    ['similar ## 駅まで歩い（　）行きます。 ## ask: You say how you get to the station. | 你在說怎麼去車站。 ## meaning: I go to the station by bus. | 我搭公車去車站。 ## why: 歩いて行く means to go on foot. | 「歩いて行く」是走路去。', 'て', ['に', 'を'], 'order'],
    ['similar ## 時間がない（　）、タクシーで行きましょう。 ## ask: You are late and suggest a taxi. | 你們快遲到了，你提議搭計程車。 ## meaning: There is no time, so let us take a taxi. | 沒時間了，搭計程車去吧。 ## why: から gives the reason. | 「から」表示理由。', 'から', ['ので', 'けど', 'まで'], 'a'],
    ['similar ## 図書館は九時（　）開きます。 ## ask: Someone asks about the library. | 有人問圖書館的事。 ## meaning: The library opens at nine. | 圖書館九點開門。 ## why: に marks a point in time. | 「に」表示時間點。', 'に', ['を', 'から', 'が'], 'b'],
    ['mistake ## 私は／【毎日】／日本語を／勉強します。 ## meaning: I study Japanese every day. | 我每天念日文。 ## why: Words for a point in time take に. | 表示時間的詞要加「に」。', '毎日に', ['毎日で', '毎日を'], 'order'],
    ['mistake ## 昨日／【友達に】／会いました。 ## meaning: I met a friend yesterday. | 我昨天和朋友見面。 ## why: 会う takes を. | 「会う」前面要用「を」。', '友達を', ['友達で', '友達へ'], 'order'],
    ['mistake ## 弟は／【本に】／読みます。 ## meaning: My younger brother reads books. | 我弟弟看書。 ## why: What you read takes が. | 閱讀的對象用「が」。', '本が', ['本で', '本へ'], 'order'],
    ['sameKanji ## 【明日】、友達に会います。 ## meaning: I will meet a friend tomorrow. | 我明天和朋友見面。 ## why: 明日 is read あした here. | 這裡的「明日」唸「あした」。', 'あした', ['あす', 'めいじつ'], 'a'],
    ['sameKanji ## 山の【上】に家があります。 ## meaning: There is a house on top of the mountain. | 山下有一間房子。 ## why: 上 alone is read うえ. | 「上」單獨出現時唸「うえ」。', 'うえ', ['じょう', 'あが'], 'order'],
    ['life-hear ## お会計は別々になさいますか。 ## ask: At a restaurant. What is the waiter asking? | 在餐廳，店員在問什麼？ ## meaning: Would you like to pay separately? | 要分開結帳嗎？ ## why: 別々に means “separately”. | 「別々に」是分開的意思。', 'Whether you will pay separately | 要不要分開付', ['Whether you want one bill each | 要不要各付各的', 'Whether you want dessert | 要不要甜點'], 'a'],
    ['life-say ## ask: You enter a friend’s home. What do you say? | 你走進朋友家，要說什麼？ ## meaning: Excuse me for coming in. | 打擾了。 ## why: お邪魔します is said when entering a home. | 進別人家時說「お邪魔します」。', 'お邪魔します。', ['失礼します。', 'お帰りなさい。', 'ごちそうさまでした。'], 'a'],
    ['life-read ## 入口 ## ask: A sign on a door. What does it say? | 門上的牌子，寫的是什麼？ ## meaning: Entrance | 入口 ## why: 入口 is the entrance. | 「入口」就是入口。', 'Entrance | 入口', ['Exit | 出口', 'Toilet | 廁所'], 'order'],
    ['usage ## 趣味 ## meaning: My hobby is taking photographs. | 我的興趣是拍照。 ## why: 趣味 is something you like doing in your free time. | 「趣味」是空閒時喜歡做的事。', '私の趣味は写真を撮ることです。', ['母の趣味は料理です。', 'この映画はとても趣味でした。', '彼は仕事に趣味があります。'], 'a'],
    ['usage ## 約束 ## meaning: I promised my child to go to the zoo. | 我答應孩子去動物園。 ## why: 約束 is a promise between people. | 「約束」是人與人之間的約定。', '子供と動物園に行く約束をしました。', ['友達との約束を忘れてしまいました。', '医者は薬を約束しました。', '会社の約束を守って働きます。'], 'a'],
    ['usage ## 影響 ## meaning: The trains stopped because of the typhoon. | 受颱風影響，電車停駛了。 ## why: 影響 is the effect one thing has on another. | 「影響」是一件事對另一件事的作用。', '台風の影響で、電車が止まりました。', ['先生に、宿題をたくさん影響しました。', 'この道は、大きな駅に影響しています。', '父の影響で、私も音楽が好きになりました。'], 'c'],
    ['usage ## 無理 ## meaning: I think it is impossible to do everything alone. | 我覺得一個人做完全部是不可能的。 ## why: 無理 is something that cannot be done. | 「無理」是做不到。', '一人で全部するのは、無理だと思います。', ['無理をして働いて、病気になりました。', 'この道は無理なので、右に曲がりましょう。', '彼はとても無理で、友達がいません。'], 'a'],
    ['usage ## 苦労 ## meaning: I had a hard time over money when I was young. | 我年輕時為錢吃了不少苦。 ## why: 苦労 is hardship. | 「苦労」是辛苦、吃苦。', '若いとき、お金で苦労しました。', ['苦労な薬を飲んで、水が欲しくなりました。', '初めての町で、駅を探すのに苦労しました。', '昨日から、頭がとても苦労です。'], 'b'],
    ['usage ## 経験 ## meaning: I would like to work abroad some day. | 我以後想在國外工作。 ## why: 経験 is what somebody has done or lived through. | 「経験」是親身做過的事。', '外国で働いた経験があります。', ['この店は、駅から経験が近いです。', '昨日の晩、経験の夢を見ました。'], 'order'],
    ['usage ## 丁寧 ## meaning: The shop assistant explained it to me politely. | 店員很有禮貌地為我說明。 ## why: 丁寧 is polite, or done with care. | 「丁寧」是有禮貌、仔細。', '店の人が、丁寧に説明してくれました。', ['このスープは、とても丁寧で甘いです。', '母はいつも、一字一字丁寧に手紙を書きます。', '丁寧なお金がないので、買えません。'], 'b'],
    ['usage ## 都合 ## meaning: Next Monday does not suit me. | 下星期一我不方便。 ## why: 都合 is the weather on a day. | 「都合」是當天的天氣。', '来週の月曜日は、都合が悪いです。', ['このカメラは、都合が悪くて写真が撮れません。', '昨日から、おなかの都合が悪いです。'], 'order'],
  ]
  for (const [q, a, w, bad] of EXTRA_CONTROLS.sent) add('sent', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  for (const [head, q, a, w, bad] of EXTRA_CONTROLS.talk) if (types.includes('talk')) out.push({ key: `control:talk:${out.length}`, type: 'talk', level: 'all', q, a, w, head, line: `${q} ✔ ${a} ✘ ${opts(w)}`, data: { bad } })
  for (const [q, a, w, bad] of DRILLS) add('drill', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  const PROBE: [string, string, string, string[], string, string?][] = [
    ['paraphrase', '母は料理が上手です。', '母は料理がうまいです。', ['母は料理が得意です。', '母は料理が嫌いです。', '母は料理をしません。'], 'a'],
    ['paraphrase', '会議は中止になりました。', '会議はなくなりました。', ['会議は長くなりました。', '会議は行われないことになりました。', '会議は明日始まります。'], 'b'],
    ['usage', '「遠慮」', '遠慮しないで、たくさん食べてください。', ['雨が遠慮して、晴れました。', '電車が駅に遠慮しました。', 'すみませんが、たばこはご遠慮ください。'], 'c'],
    ['usage', '「集める」', '弟は古い切手を集めています。', ['先生は学生を教室に集めました。', '雨が集めて、川になりました。', '朝ご飯を集めました。'], 'a'],
    ['wordFormation', '会議の参加（　）は十人です。', '者', ['物', '人数', '家'], 'b'],
    ['wordFormation', '（　）時間の会議で疲れた。', '長', ['高', '遠', '数'], 'c'],
    ['reading', '田中さんは昨日、何をしましたか。', '友達と映画を見ました。', ['夜、喫茶店でコーヒーを飲みました。', '映画館へ行きました。', '一日中家で寝ました。'], 'b', '田中さんは昨日、友達と映画館へ行って、映画を見ました。夜は家で晩ご飯を食べました。'],
    ['reading', '筆者が朝早く起きるのはなぜか。', '静かな時間に本が読めるから。', ['会社が遠いから。', '朝は子どもが泣くから。', '読書に集中できるから。'], 'c', '私は毎朝五時に起きる。家族がまだ寝ている静かな時間なら、誰にも邪魔されずに本を読むことができるからだ。会社は家のすぐ近くにある。'],
    ['cloze', 'blank 1', 'しかし', ['だから', 'でも', 'たとえば', ], 'b', '昨日は一日中雨だった。（１）、今日はとてもいい天気だ。'],
    ['cloze', 'blank 1', 'ので', ['から', 'のに', 'まで'], 'a', '朝から頭が痛かった（１）、会社を休みました。'],
    ['listening', '[quick] F：お茶、もう一杯いかがですか。', 'いいえ、もうけっこうです。', ['はい、いただきます。', 'はい、一杯でした。'], 'a'],
    ['listening', '[quick] M：ちょっと手伝ってくれる？', 'うん、いいよ。', ['うん、手伝ったね。', 'ごめん、今忙しいんだ。'], 'b'],
  ]
  for (const [type, q, a, w, bad, head] of PROBE) {
    const before = out.length
    add(type, q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
    if (head && out.length > before) out[out.length - 1].head = head
  }
  // (Last, and with keys of their own: the keys above count on in the sets judged before.)
  if (types.includes('text')) TEXT_CONTROLS.forEach(([head, q, a, w, bad], i) => out.push({ key: `control:text:${i}`, type: 'text', level: 'all', q, a, w, head, line: `${q} ✔ ${a} ✘ ${opts(w)}`, data: { bad } }))
  if (types.includes('sent')) EXTRA_CONTROLS.pattern.forEach(([q, a, w, bad], i) => out.push({ key: `control:pattern:${i}`, type: 'sent', level: 'all', q, a, w, line: `${q} ✔ ${a} ✘ ${opts(w)}`, data: { bad } }))
  return out.filter((r) => (r.data as { bad: string }).bad)
}

function needed(make: (only: ReadonlySet<string>) => Row[]): Row[] {
  const need = new Set(JSON.parse(readFileSync('.judge/need.json', 'utf8')) as string[])
  return make(need).filter((r) => need.has(r.key))
}

export function allRows(set: string): Row[] {
  switch (set) {
    case 'authored':
      return authored()
    case 'words':
      return words()
    case 'plain':
      return plain()
    case 'kanji':
      return kanji()
    case 'ko':
      return ownReadings()
    case 'ff':
      return falseFriends()
    case 'ax':
      return affixes()
    case 'kz':
      return readerSpelling()
    case 'odk':
      return kanaOdd()
    case 'forms':
      return forms()
    case 'forms2': {
      // Conjugations the rules make now that were not in the first set.
      const was = new Set((JSON.parse(readFileSync('.judge/forms/rows.json', 'utf8')) as Row[]).map((r) => r.line.split(' ✔ ')[0]))
      return forms().filter((r) => r.type === 'conj' && !was.has(r.line.split(' ✔ ')[0]))
    }
    case 'derived':
      return derived()
    case 'typed2':
      return typedAgain()
    case 'parts':
      return parts()
    // Only what scripts/judge/update.ts found to be missing.
    case 'new':
      return needed((x) => [...words(x), ...kanji(x), ...kanaOdd(x)])
    case 'new-spelling':
      return needed(readerSpelling)
    case 'new-cloze':
      return needed(derived)
  }
  if (set.startsWith('again')) return again(set)
  if (set.startsWith('third')) return third()
  throw new Error(`unknown set ${set}`)
}

/**
 * Typed blanks read a second time, with every answer the first judges wanted accepted listed after ✔ (・): those either
 * judge added to, and those whose base word was corrected since. One that was called wrong or open-ended is out.
 */
function typedAgain(): Row[] {
  const was = new Map((JSON.parse(readFileSync('.judge/derived/rows.json', 'utf8')) as Row[]).map((r) => [r.key, r.line]))
  const said = new Map<string, string[]>()
  for (const b of JSON.parse(readFileSync('.judge/derived/index.json', 'utf8')) as Index)
    for (const j of ['A', 'B']) {
      const v = readVerdicts('derived', j, b.batch)
      b.keys.forEach((k, i) => said.set(k, [...(said.get(k) ?? []), ...(v?.get(i + 1)?.flags ?? [])]))
    }
  return derived().flatMap((r) => {
    if (r.type !== 'typed') return []
    const flags = [...new Set(said.get(r.key) ?? [])]
    const same = was.get(r.key) === r.line
    if (same && (!flags.length || flags.includes('ANS'))) return []
    const answer = /✔ ([^(]*)/.exec(r.line)![1].trim()
    const accept = flags.filter((f) => f !== 'ANS' && f !== answer && f !== r.a)
    return [{ ...r, line: [r.line, ...accept].join('・'), data: { ...(r.data as object), accept } }]
  })
}
export { files, byId, P, both, opts, opts2, gloss, readingOf, shown }
