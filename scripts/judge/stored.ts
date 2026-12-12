/**
 * Every question the app can ask, as text: the written ones from the content, and the generated ones with the
 * option sets in src/data/checked. content/judged/<level>.json keeps a fingerprint of each question two judges
 * passed, so `npm run validate` can tell when a question, its answer or an option was changed after judging.
 */
import { existsSync, readFileSync } from 'node:fs'
import { LEVELS, type Level, type VocabItem } from '../../src/data/schema.ts'
import type { CheckedFile } from '../../src/lib/checked.ts'
import { kanjiMeaning } from '../../src/lib/kanjiDrill.ts'
import { seedOf } from './candidates.ts'
import { authored, both, byId, derived, files, gloss, matchText, P, type Row } from './sets.ts'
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

/** A question's fingerprint and one per option: `"<question> <option> <option>"`. */
export type Ledger = Record<string, string>

const h = (s: string) => seedOf(s).toString(36)
export const fingerprint = (x: Pick<Stored, 'q' | 'a' | 'w'>) => [h(`${x.q}\n${x.a}`), ...x.w.map(h).sort()].join(' ')

/** What is wrong with a question's place in the ledger, if anything. */
export function ledgerProblem(x: Stored, ledger: Ledger): string | undefined {
  const line = ledger[x.key]
  if (line === undefined) return 'was never passed by two judges'
  const [q, ...opts] = line.split(' ')
  if (q !== h(`${x.q}\n${x.a}`)) return 'was changed after it was judged'
  const passed = new Set(opts)
  const extra = x.w.filter((o) => !passed.has(h(o)))
  if (extra.length) return `has ${x.exact ? 'an accepted answer' : 'an option'} the judges did not pass: ${extra.join(' / ')}`
  if (x.exact && passed.size !== new Set(x.w.map(h)).size) return 'lost an answer the judges accept'
  return undefined
}

export const CHECKED = (l: Level) => `src/data/checked/${l.toLowerCase()}.json`
export const LEDGER = (l: Level) => `content/judged/${l.toLowerCase()}.json`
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

/** The questions made from written sentences that the option sets allow. */
export function storedDerived(checked: ReadonlyMap<Level, CheckedFile>, rows: readonly Row[] = derived()): Stored[] {
  const out: Stored[] = []
  for (const r of rows) {
    const level = r.level as Level
    const [type, id, at] = r.key.split(':')
    const file = checked.get(level)
    const base = { key: r.key, level, q: r.q, a: r.a }
    if (type === 'cz') {
      const z = file?.vocab[id]?.cz
      if (z) out.push({ ...base, q: P(z.s), w: z.accept ?? [], exact: true })
    } else if (type === 'typed') {
      const t = file?.grammar[id]?.typed?.[at]
      if (t) out.push({ ...base, q: `${r.q.slice(0, r.q.lastIndexOf(' '))} ${P(t.base)}`, w: t.accept ?? [], exact: true })
    } else if (type === 'spot') {
      if (file?.grammar[id]?.spot?.[at]) out.push({ ...base, w: [] })
    } else if (type === 'rewrite' && file?.grammar[id]?.rewrite?.[at]) out.push({ ...base, w: [] })
  }
  return out
}

export const readChecked = () => new Map(LEVELS.map((l) => [l, readJson<CheckedFile>(CHECKED(l), { vocab: {}, grammar: {}, kanji: {} })]))
export const readLedgers = () => new Map(LEVELS.map((l) => [l, readJson<Ledger>(LEDGER(l), {})]))
