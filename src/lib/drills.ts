/**
 * The written questions of the lessons: common mistakes (中文式日文), word partners (搭配), word usage (用法), similar grammar
 * (相似文法), the same kanji read in two ways (同字不同音) and daily life (生活日語). They are written in content/drills, and
 * each belongs to the lesson after which everything in it has been taught (scripts/drills.ts).
 */
import type { Drill, DrillKind } from '../data/schema.ts'
import { stripFurigana } from './furigana.ts'
import { pickType, typeAllowed, type PracticeType, type TypePrefs } from './practiceTypes.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { ja, loc, type McQuestion, type QBase, type Question, type Txt } from './types.ts'

const txt = (x: Drill['right']): Txt => (typeof x === 'string' ? ja(x) : loc(x))

/** Wrong choices shown beside the right one. */
const WRONG = 3

const plain = (s: string) => stripFurigana(s)

/** A question from a written one. A mistake is found in its sentence, or shown and put right. */
export function drillQuestion(d: Drill, rng: Rng): Question {
  const base: Omit<QBase, 'kind'> = { qid: d.id, key: `drill:${d.id}`, itemIds: [d.items[0]], drill: d.kind }
  if (d.kind === 'mistake') {
    const parts = d.parts!
    const right = d.right as string
    if (d.wrong.length < 2 || rng() < 0.5)
      return { ...base, kind: 'spot', parts: [...parts], answer: d.bad!, fix: right, translation: d.mean!, explain: d.why }
  }
  const order = shuffle([d.right, ...sample([...d.wrong], WRONG, rng)], rng)
  const q: McQuestion = { ...base, kind: 'mc', variant: 'fill', options: order.map(txt), answer: order.indexOf(d.right), explain: d.why }
  switch (d.kind) {
    case 'mistake': {
      const before = plain(d.parts!.slice(0, d.bad!).join('')).length
      q.variant = 'mistake'
      q.ask = d.mean
      q.prompt = ja(d.parts!.join(''), { start: before, end: before + plain(d.parts![d.bad!]).length, mode: 'underline' })
      break
    }
    case 'partner':
      q.variant = 'partner'
      q.ask = d.mean
      q.prompt = ja(d.ja!)
      break
    case 'similar':
      q.variant = 'similar'
      q.ask = d.ask
      q.prompt = ja(d.ja!)
      q.translation = d.mean
      break
    case 'usage':
      q.variant = 'usage'
      q.prompt = ja(d.ja!)
      break
    case 'sameKanji': {
      const at = plain(d.ja!).indexOf(d.read!)
      q.variant = 'kanjiRead'
      q.prompt = ja(d.ja!, { start: at, end: at + d.read!.length, mode: 'nofuri' })
      q.translation = d.mean
      break
    }
    case 'life':
      q.variant = d.mode === 'hear' ? 'lifeHear' : d.mode === 'read' ? 'lifeRead' : 'lifeSay'
      q.ask = d.ask
      if (d.mode === 'hear') Object.assign(q, { audio: plain(d.ja!), said: d.ja })
      else if (d.ja) q.prompt = ja(d.ja)
      q.translation = d.mean
      if (d.gloss) q.gloss = d.gloss
  }
  return q
}

/** Can it be asked now: its kind is on, and one that is heard has a voice. */
export const drillAllowed = (d: Pick<Drill, 'kind' | 'mode'>, prefs: TypePrefs | undefined): boolean => typeAllowed(d.kind, prefs) && (d.mode !== 'hear' || prefs?.voice !== false)

/** Up to `n` of a lesson's written questions, of as many kinds as there are, `most` of a kind; each item once while others are left. */
export function pickDrills(drills: readonly Drill[], n: number, prefs: TypePrefs | undefined, rng: Rng, known: ReadonlySet<string> = new Set(), most: Partial<Record<DrillKind, number>> = {}): Question[] {
  const byKind = new Map<DrillKind, Drill[]>()
  // What is not learned yet comes first.
  const order = shuffle(drills.filter((d) => drillAllowed(d, prefs)), rng).sort((a, b) => Number(known.has(a.items[0])) - Number(known.has(b.items[0])))
  for (const d of order) byKind.set(d.kind, [...(byKind.get(d.kind) ?? []), d])
  const used = new Map<PracticeType, number>()
  const items = new Set<string>()
  const out: Question[] = []
  while (out.length < n) {
    const kind = pickType([...byKind.keys()].filter((k) => byKind.get(k)!.length && (used.get(k) ?? 0) < (most[k] ?? n)), used, prefs, rng)
    if (!kind) break
    const list = byKind.get(kind)!
    const at = Math.max(0, list.findIndex((d) => !items.has(d.items[0])))
    const [d] = list.splice(at, 1)
    items.add(d.items[0])
    used.set(kind, (used.get(kind) ?? 0) + 1)
    out.push(drillQuestion(d, rng))
  }
  return out
}
