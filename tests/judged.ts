/**
 * The rule behind every question with options: it is one that two judges passed, and it shows nothing they did not
 * pass. `judgedProblem` checks a question as the learner gets it against content/judged.json and src/data/checked.
 */
import { LEVELS, type Level } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { meaningText } from '../src/lib/meaning.ts'
import type { Question, Txt } from '../src/lib/types.ts'
import { isForm, ledgerProblem, readChecked, readLedger, storedAuthored, storedDerived, storedItems, type Stored } from '../scripts/judge/stored.ts'
import { levelFiles } from './helpers.ts'

const P = stripFurigana
export const shown = (o: Txt | string): string => (typeof o === 'string' ? P(o) : o.t === 'ja' ? P(o.furi) : `${o.text.en}／${o.text.zhHant}`)

const ledger = readLedger()
export const formKeys: ReadonlySet<string> = new Set(Object.keys(ledger).filter(isForm).map((k) => k.split('=')[0]))

let all: Map<string, Stored> | undefined
/** Every question with stored options, by key. */
export function storedByKey(): Map<string, Stored> {
  if (!all) {
    const checked = readChecked()
    all = new Map([...storedAuthored(checked), ...storedDerived(checked), ...LEVELS.flatMap((l) => storedItems(l, checked.get(l)!))].map((x) => [x.key, x]))
  }
  return all
}

const words = new Map(LEVELS.flatMap((l) => levelFiles(l).vocab.map((v) => [v.id, v] as const)))
const points = new Map(LEVELS.flatMap((l) => levelFiles(l).grammar.map((p) => [p.id, p] as const)))
const checkedFiles = readChecked()

/** Kinds with one right answer by the way they are made (a reading to type, a number to write, a kana to pick). */
const BY_CONSTRUCTION = new Set(['flash', 'write', 'memory'])
const TYPED_BY_CONSTRUCTION = new Set([undefined, 'dictation', 'number', 'numbers'])

/** A further sentence (lib/extra.ts): asked in several ways, all on the sentence and the options that were passed. */
function extraProblem(q: Question, key: string): string | undefined {
  const [, id, way] = key.split(':')
  const s = storedByKey().get(`sent:${id}`)
  if (!s) return `${key} was never passed`
  const bad = ledgerProblem(s, ledger)
  if (bad) return `${key} ${bad}`
  if (q.kind === 'type') return ['typed', 'heard'].includes(way) ? undefined : `${key} on a typed question`
  if (q.kind !== 'mc') return `${key} on a ${q.kind} question`
  const options = q.options.map(shown)
  const wrong = options.filter((_, i) => i !== q.answer)
  if (new Set(options).size !== options.length) return `${key} shows an option twice`
  const bare = (x: string) => x.replace(/\[[^\]]*\]/g, '')
  const allowed = way === 'read' ? words.get(q.itemIds[0])!.checked!.kr! : s.w.map(bare)
  if (!way && options[q.answer] !== bare(s.a)) return `${key} has an answer the judges did not pass`
  const more = extra(wrong, allowed)
  return more.length ? `${key} shows options the judges did not pass: ${more.join(' / ')}` : undefined
}

const extra = (have: readonly string[], allowed: readonly string[]) => have.filter((x) => !allowed.includes(x))

export function judgedProblem(q: Question): string | undefined {
  if (q.kind === 'match') {
    for (const a of q.pairs) for (const b of q.pairs) if (words.get(a.itemId)?.checked?.clash?.includes(b.itemId)) return `pairs ${a.itemId} with ${b.itemId}`
    return q.pairs.every((p) => words.has(p.itemId)) ? undefined : 'unknown word'
  }
  const key = q.key
  if (!key) {
    if (BY_CONSTRUCTION.has(q.kind)) return undefined
    if (q.kind === 'type' && TYPED_BY_CONSTRUCTION.has(q.variant)) return undefined
    if (q.kind === 'mc' && /^kana/.test(q.variant)) return undefined
    return `${q.kind} question without a judged key`
  }
  const type = key.split(':')[0]
  if (type === 'conj' || type === 'group') return formKeys.has(key) ? undefined : `${key} was not passed`
  // Made from a written sentence: the question itself is what was judged.
  const direct = (text: string, a: string) => {
    const s = storedByKey().get(key)
    if (!s) return `${key} was never passed`
    const bad = ledgerProblem(s, ledger)
    if (bad) return `${key} ${bad}`
    return s.q === text && s.a === a ? undefined : `${key} is not the question that was judged`
  }
  if (type === 'spot' && q.kind === 'spot') return direct(q.parts.map(P).join('|'), `${q.answer}|${P(q.fix)}`)
  if (type === 'typed' && q.kind === 'type') return direct(`${shown(q.sentence!)} ${P(q.base!)}`, q.reading)
  if (type === 'cz' && q.kind === 'type') return direct(shown(q.sentence!), q.reading)
  if (type === 'rewrite' && q.kind === 'type') return ledger[key] ? undefined : `${key} was never passed`
  if (type === 'sent') return extraProblem(q, key)
  const s = storedByKey().get(key)
  if (!s) return `${key} has no stored options`
  const bad = ledgerProblem(s, ledger)
  if (bad) return `${key} ${bad}`
  if (q.kind === 'order' || q.kind === 'build') {
    const [, pid, i] = key.split(':')
    const o = points.get(pid)!.checked!.order[Number(i)]
    if (q.kind === 'order') return o.star.includes(q.starSlot) ? undefined : `${key} ★ in a slot that can change`
    const text = (order: readonly number[]) => order.map((n) => P(q.tiles[n])).join('|')
    const pieces = points.get(pid)!.order[Number(i)].pieces.map(P)
    const good = new Set([[0, 1, 2, 3], ...(o.also ?? [])].map((x) => x.map((n) => pieces[n]).join('|')))
    const have = new Set(q.orders.map(text))
    return good.size === have.size && [...good].every((x) => have.has(x)) ? undefined : `${key} accepts other orders than the judges`
  }
  if (q.kind === 'parts') {
    const more = extra(q.tiles, [...s.a.split(' '), ...s.w])
    return more.length ? `${key} shows ${more}` : undefined
  }
  if (q.kind !== 'mc') return `${key} on a ${q.kind} question`
  const options = q.options.map(shown)
  const answer = options[q.answer]
  const wrong = options.filter((_, i) => i !== q.answer)
  if (new Set(options).size !== options.length) return `${key} shows an option twice`
  let allowed = type === 'talk' ? s.w.map((x) => x.replace(' | ', '／')) : s.w
  if (type === 'm') {
    const ids = checkedFiles.get(key.slice(2, 4).toUpperCase() as Level)!.vocab[key.slice(2)].m.map((id) => words.get(id)!)
    allowed = ids.flatMap((v) => [v.word, shown({ t: 'loc', text: meaningText(v) })])
  } else if (type === 'odd') {
    allowed = [s.a, ...s.w.filter((x) => x[0] === '+').map((x) => x.slice(1))]
    if (!s.w.includes(`-${answer}`)) return `${key} has an answer the judges did not pass: ${answer}`
  } else if (type === 'mp') allowed = [...s.w]
  const more = type === 'mp' ? wrong.filter((x) => !allowed.some((w) => x === w || x.startsWith(`${w}（`))) : extra(wrong, allowed)
  return more.length ? `${key} shows options the judges did not pass: ${more.join(' / ')}` : undefined
}
