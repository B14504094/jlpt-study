/**
 * Every question the app can ask, as text: the written ones from the content, and the generated ones with the
 * option sets in src/data/checked. content/judged.json lists every question two judges passed, with a hash of its
 * content, so `npm run validate` can tell when a question, its answer or an option was changed after judging.
 */
import { existsSync, readFileSync } from 'node:fs'
import { LEVELS, type Level, type VocabItem } from '../../src/data/schema.ts'
import { spellingsFor, type CheckedFile } from '../../src/lib/checked.ts'
import { drillable } from '../../src/lib/conjDrill.ts'
import { segsReading } from '../../src/lib/furigana.ts'
import { findTarget, withSentence } from '../../src/lib/target.ts'
import { kanjiMeaning } from '../../src/lib/kanjiDrill.ts'
import { pointSentences, spotWith, transformQuestion, typedClozeWith, type TransformTarget } from '../../src/lib/practiceGen.ts'
import { seedOf } from './candidates.ts'
import { authored, both, byId, files, forms, gloss, matchText, P, type Row } from './sets.ts'
import * as C from './candidates.ts'

export interface Stored {
  key: string
  level: Level
  /** What is asked, the marked answer, and the wrong options (or, with `exact`, the other answers accepted). */
  q: string
  a: string
  w: string[]
  exact?: boolean
}

/** The questions that passed: question id → hash of its content. A question that is not listed did not pass. */
export type Ledger = Record<string, string>

/** The translated options at the end of a recording (`1. … / 2. …`), without their numbers and sorted: their order says nothing. */
const anyOrder = (q: string) =>
  q.replace(/^((?:EN|ZH) .*?)1\. (.+)$/gm, (all, before: string, rest: string) => {
    const options = rest.split(/ \/ \d\. /)
    return options.length < 3 ? all : `${before}${options.sort().join(' / ')}`
  })
/** The hash of a question as judged: its text, its answer and its options, in any order. */
export const contentHash = (x: Pick<Stored, 'q' | 'a' | 'w'>) => seedOf(JSON.stringify([anyOrder(x.q), x.a, [...new Set(x.w)].sort()])).toString(36)

/** What is wrong with a question's place in the ledger, if anything. */
export function ledgerProblem(x: Stored, ledger: Ledger): string | undefined {
  const hash = ledger[x.key]
  if (hash === undefined) return 'was never passed by two judges'
  return hash === contentHash(x) ? undefined : 'was changed after it was judged'
}

export const CHECKED = (l: Level) => `src/data/checked/${l.toLowerCase()}.json`
/** One item a line, in order, so that a change shows as one line. */
const sorted = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))
export const lines = <T,>(o: Record<string, T>) => `{\n${Object.entries(sorted(o)).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}`
export const checkedText = (f: CheckedFile) => `{"vocab":${lines(f.vocab)},\n"grammar":${lines(f.grammar)},\n"kanji":${lines(f.kanji)}}\n`
export const LEDGER = 'content/judged.json'
export const readJson = <T,>(file: string, none: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : none)

const word = (id: string): VocabItem => {
  const v = byId.get(id)
  if (!v) throw new Error(`unknown word ${id}`)
  return v
}

/** The generated questions of one level's words and kanji, from its option sets. */
export function storedItems(level: Level, file: CheckedFile): Stored[] {
  const out: Stored[] = []
  const d = files.get(level)!
  const add = (key: string, q: string, a: string, w: string[], exact?: boolean) => out.push({ key, level, q, a, w, ...(exact && { exact }) })
  for (const v of d.vocab) {
    const s = file.vocab[v.id]
    if (!s) continue
    if (s.m) add(`m:${v.id}`, v.word, gloss(v, 9), s.m.map((id) => gloss(word(id), 9)))
    if (s.cx) add(`cx:${v.id}`, `${s.cue ?? ''}${P(C.contextSentence(v) ?? '')}`, v.word, s.cx.map((id) => word(id).word))
    if (s.sy) add(`sy:${v.id}`, v.word, word(s.sy.a).word, s.sy.w.map((id) => word(id).word))
    if (s.odd) add(`odd:${v.id}`, s.odd.tag, v.word, [...s.odd.in.map((id) => `+${word(id).word}`), ...s.odd.out.map((id) => `-${word(id).word}`)])
    const target = `${v.example.target}|${C.targetReading(v)}`
    if (s.kr) add(`kr:${v.id}`, v.example.ja, target, s.kr)
    if (s.kw) add(`kw:${v.id}`, v.example.ja, target, s.kw)
    if (s.ff) add(`ff:${v.id}`, s.ff.s ? `${v.word} | ${withSentence(v, s.ff.s).example.ja}` : v.word, s.ff.a ? both(s.ff.a) : gloss(v, 9), [both(s.ff), ...(s.m ?? []).map((id) => gloss(word(id), 9))])
    if (s.kz) add(`kz:${v.id}`, v.example.ja, target, spellingsFor(s))
    if (s.ax) {
      const own = withSentence(v, s.ax.s)
      add(`ax:${v.id}`, `${own.example.ja} | ${own.example.target}`, s.ax.read ? segsReading(findTarget(own)!.mid) : own.example.target!, s.ax.read ?? s.ax.fill!)
    }
    if (s.odk) add(`odk:${v.id}`, s.odk.tag, v.word, [...s.odk.in.map((id) => `+${word(id).word}`), ...s.odk.out.map((id) => `-${word(id).word}`)])
    for (const p of s.mp ?? []) add(`mp:${v.id}:${p.id}`, v.reading, v.word, [p.word])
  }
  for (const lesson of [...new Set(d.vocab.map((v) => v.lesson))]) {
    const mine = d.vocab.filter((v) => v.lesson === lesson)
    const pairs = mine.flatMap((v) => (file.vocab[v.id]?.clash ?? []).map((o) => [v.id, o].sort().join('~')))
    add(`match:${level}:${lesson}`, matchText(mine), '', [...new Set(pairs)], true)
  }
  for (const k of d.kanji) {
    const s = file.kanji[k.id]
    if (!s) continue
    if (s.m) add(`km:${k.id}`, k.char, both(kanjiMeaning(k)), s.m.map((id) => both(kanjiMeaning(kanjiById.get(id)!))))
    if (s.own) add(`ko:${k.id}`, k.char, s.own.a, s.own.w)
    if (s.parts) add(`parts:${k.id}`, k.char, kanjiParts[k.char].join(' '), s.parts)
    if (s.fill) add(`kf:${k.id}`, word(s.fill.v).word.replace(k.char, '〇'), k.char, s.fill.w)
  }
  for (const p of d.grammar) {
    const s = file.grammar[p.id]
    if (s?.pattern) add(`pattern:${p.id}`, p.pattern, both(p.meaning), s.pattern.map((id) => both(pointById.get(id)!.meaning)))
  }
  return out
}
const kanjiParts = readJson<Record<string, string[]>>('src/data/kanjiParts.json', {})
const kanjiById = new Map([...files.values()].flatMap((d) => d.kanji.map((k) => [k.id, k] as const)))
const pointById = new Map([...files.values()].flatMap((d) => d.grammar.map((p) => [p.id, p] as const)))

/** The written questions of every level; the ★ questions with their other good orders. */
export function storedAuthored(checked: ReadonlyMap<Level, CheckedFile>, rows: readonly Row[] = authored()): Stored[] {
  return rows.map((r) => {
    const level = r.level as Level
    if (r.type !== 'order') return { key: r.key, level, q: r.q, a: r.a, w: r.w }
    const [, pid, i] = r.key.split(':')
    const o = checked.get(level)?.grammar[pid]?.order?.[Number(i)]
    return { key: r.key, level, q: r.q, a: r.a, w: (o?.also ?? []).map((x) => x.map((n) => 'ABCD'[n]).join('')), exact: true }
  })
}

/** The questions made from written sentences that the option sets allow, as `derived()` lists them for the judges. */
export function storedDerived(checked: ReadonlyMap<Level, CheckedFile>): Stored[] {
  const out: Stored[] = []
  for (const [level, file] of checked) {
    const d = files.get(level)!
    for (const v of d.vocab) {
      const z = file.vocab[v.id]?.cz
      if (z) out.push({ key: `cz:${v.id}`, level, q: P(z.s), a: v.reading, w: z.accept ?? [], exact: true })
    }
    for (const p of d.grammar) {
      const s = file.grammar[p.id]
      if (!s) continue
      const gone = (key: string) => out.push({ key, level, q: 'a sentence that is not there any more', a: '', w: [] })
      for (const [at, t] of Object.entries(s.typed ?? {})) {
        const f = p.fill[Number(at)]
        const q = f && typedClozeWith(p, f, t.base)
        if (q) out.push({ key: `typed:${p.id}:${at}`, level, q: `${P(f.furigana)} ${P(t.base)}`, a: q.reading, w: t.accept ?? [], exact: true })
        else gone(`typed:${p.id}:${at}`)
      }
      for (const [at, n] of Object.entries(s.spot ?? {})) {
        const f = p.fill[Number(at)]
        const q = f && n.length === 1 && spotWith(p, f, f.options[n[0]])
        if (q) out.push({ key: `spot:${p.id}:${at}`, level, q: q.parts.map(P).join('|'), a: `${q.answer}|${P(q.fix)}`, w: [] })
        else gone(`spot:${p.id}:${at}`)
      }
      for (const [at, r] of Object.entries(s.rewrite ?? {})) {
        const from = pointSentences(p).find((x) => x.key === `${p.id} ${at}`)
        const v = word(r.v)
        const c = drillable(v, 'verb')
        const q = from && c && transformQuestion(from, r.t as TransformTarget, { v, c })
        if (q) out.push({ key: `rewrite:${p.id}:${at}`, level, q: `${P(from.markup)} ${r.t}`, a: `${q.reading}|${(q.accept ?? []).join('|')}`, w: [] })
        else gone(`rewrite:${p.id}:${at}`)
      }
    }
  }
  return out
}

/** The fewest wrong options a question may have: topic pages also ask "着て or 切って?", with two choices. */
const fewest = (key: string) => (/^od[dk]:/.test(key) ? 3 : key.startsWith('topic') ? 1 : key.startsWith('sent:') ? 3 : 2)

/** Every written and derived question as it is now; read from the files once. */
let current: Stored[] | undefined
function currentQuestions(): Stored[] {
  if (!current) {
    const checked = readChecked()
    current = [...storedAuthored(checked), ...storedDerived(checked), ...LEVELS.flatMap((l) => storedItems(l, checked.get(l)!))]
  }
  return current
}

/**
 * The rule of the question bank: every question the app can ask was passed by two judges as it is now, with no
 * option they did not pass. Conjugation and verb-group questions are made by rule, and judged by rule.
 */
export function judgedProblems(ledger: Ledger = readLedger()): string[] {
  const out: string[] = []
  const all = currentQuestions()
  for (const x of all) {
    const p = ledgerProblem(x, ledger)
    if (p) out.push(`judged: ${x.key} ${p} (${x.q.slice(0, 40).replaceAll('\n', ' ')}): judge it again (scripts/judge)`)
    else if (!x.exact && !/^(order|spot|rewrite|mp)/.test(x.key) && x.w.length < fewest(x.key)) out.push(`judged: ${x.key} has too few wrong options`)
  }
  const keys = new Set(all.map((x) => x.key))
  for (const k of Object.keys(ledger)) if (!isForm(k) && !keys.has(k)) out.push(`judged: ${LEDGER} lists ${k}, which is not a question (run scripts/judge/apply.ts)`)
  return [...out, ...formProblems(ledger)]
}

/** Conjugations and verb groups: made by rule, for any word. */
export const isForm = (key: string) => /^(conj|group):/.test(key)
/** A word in a verb group, as the ledger lists it. */
export const groupEntry = (group: string, w: string): [string, string] => [`group:${group}:${w}`, contentHash({ q: w, a: group, w: [] })]

/** A judged conjugation in the ledger: its class and form, and the word that stood for them. */
export const formKey = (r: Row) => `${r.key.split(':').slice(0, -1).join(':')}=${r.line.split(' → ')[0]}`

let currentForms: Row[] | undefined

/** Conjugation and group questions the rules make that were not passed, or not with these options. */
export function formProblems(ledger: Ledger = readLedger()): string[] {
  const out: string[] = []
  for (const r of (currentForms ??= forms())) {
    if (r.type === 'group')
      for (const w of r.w) {
        const [key, hash] = groupEntry(r.key.split(':')[1], w)
        if (ledger[key] !== hash) out.push(`judged: ${key} was never passed by two judges`)
      }
    if (r.type !== 'conj') continue
    const p = ledgerProblem({ key: formKey(r), level: 'N5', q: r.q, a: r.a, w: r.w }, ledger)
    if (p) out.push(`judged: ${formKey(r)} ${p}`)
  }
  return out
}

export const readChecked = () => new Map(LEVELS.map((l) => [l, readJson<CheckedFile>(CHECKED(l), { vocab: {}, grammar: {}, kanji: {} })]))
export const readLedger = () => readJson<Ledger>(LEDGER, {})
