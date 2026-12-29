/**
 * content/vocab/labels.json: word labels where the course does not follow JMdict, decided word by word by two judges
 * (scripts/judge/PROMPT-LABELS.md).
 *
 * - `noSuru`: nouns JMdict marks as する verbs that nobody uses as one (科学する). They are nouns only: no verb table, no drill.
 * - `vi` / `vt`: verbs JMdict marks as both intransitive and transitive that are only one of them in the meaning taught here.
 * - `na`, `naNo`, `no`, `neither`: how the word stands before a noun, in the meaning taught here: with な (静かな), with な or の
 *   (別な／別の), with の (本当の), or neither, because it does not describe a noun (冒険). JMdict marks many more words with な
 *   and の than people use like that, so every word that has one of these two labels has to be in one of the lists.
 *
 * The import and `npm run data:class` apply it, and `npm run validate` checks that the words keep these labels.
 */
import { join } from 'node:path'
import { z } from 'zod'
import { POS, type Pos } from '../../src/data/schema.ts'
import { CONTENT, readJson } from './paths.ts'

const words = z.array(z.string().regex(/^[^|]+\|[^|]+$/, 'word|reading'))
export const labelsSchema = z.strictObject({ noSuru: words, vi: words, vt: words, na: words, naNo: words, no: words, neither: words })
export type Labels = z.infer<typeof labelsSchema>

export const LABELS_FILE = 'content/vocab/labels.json'
export const readLabels = (): Labels => readJson<Labels>(join(CONTENT, 'vocab', 'labels.json'))

type Labelled = { word: string; reading: string; pos: Pos[] }
const keyOf = (w: Labelled) => `${w.word}|${w.reading}`
const SURU: readonly Pos[] = ['vs', 'vi', 'vt']
const VERB = ['noSuru', 'vi', 'vt'] as const
/** The labels な and の that belong to each list. */
const BEFORE_NOUN = { na: ['adj-na'], naNo: ['adj-na', 'adj-no'], no: ['adj-no'], neither: [] } as const satisfies Record<string, readonly Pos[]>
const LISTS = Object.keys(BEFORE_NOUN) as (keyof typeof BEFORE_NOUN)[]
const isNaNo = (p: Pos) => p === 'adj-na' || p === 'adj-no'

function verbLabels(key: string, pos: Pos[], labels: Labels): Pos[] {
  if (labels.noSuru.includes(key)) return pos.filter((p) => !SURU.includes(p))
  if (labels.vi.includes(key)) return pos.filter((p) => p !== 'vt')
  if (labels.vt.includes(key)) return pos.filter((p) => p !== 'vi')
  return pos
}

/** The parts of speech of a word with the decisions applied. */
export function labelled(w: Labelled, labels: Labels): Pos[] {
  const key = keyOf(w)
  let pos = verbLabels(key, w.pos, labels)
  const list = LISTS.find((l) => labels[l].includes(key))
  if (list) {
    const want: readonly Pos[] = BEFORE_NOUN[list]
    if (pos.filter(isNaNo).join() !== want.join()) pos = POS.filter((p) => (isNaNo(p) ? want.includes(p) : pos.includes(p)))
  }
  return pos.length ? pos : ['n']
}

/** Words of the file that are not in the course, whose labels are not the decided ones, or that nobody has decided about. */
export function labelProblems(all: readonly Labelled[], labels: Labels): string[] {
  const byKey = new Map(all.map((w) => [keyOf(w), w]))
  const out: string[] = []
  for (const [kind, list] of Object.entries(labels) as [keyof Labels, string[]][]) {
    for (const key of list) {
      const w = byKey.get(key)
      if (!w) out.push(`${kind}: ${key} is not a word of the course`)
      else if (labelled(w, labels).join() !== w.pos.join()) out.push(`${key} is ${w.pos.join(', ')}, but ${kind} says otherwise: run npm run data:class, then npm run data:merge`)
      else if ((kind === 'vi' || kind === 'vt') && !w.pos.includes(kind)) out.push(`${kind}: ${key} is not marked ${kind}`)
    }
  }
  const judged = new Set(LISTS.flatMap((l) => labels[l]))
  for (const w of all)
    if (w.pos.some(isNaNo) && !judged.has(keyOf(w))) out.push(`${keyOf(w)} is marked ${w.pos.filter(isNaNo).join(', ')}, but labels.json does not say so: let two judges decide (scripts/judge/PROMPT-LABELS.md)`)
  for (const kinds of [VERB, LISTS]) {
    const keys = kinds.flatMap((k) => labels[k])
    out.push(...keys.filter((k, i) => keys.indexOf(k) !== i).map((k) => `${k} is there twice`))
  }
  return out
}
