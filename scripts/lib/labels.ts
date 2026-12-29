/**
 * content/vocab/labels.json: word labels where the course does not follow JMdict, decided word by word by two judges.
 *
 * - `noSuru`: nouns JMdict marks as する verbs that nobody uses as one (科学する). They are nouns only: no verb table, no drill.
 * - `vi` / `vt`: verbs JMdict marks as both intransitive and transitive that are only one of them in the meaning taught here.
 *
 * The import and `npm run data:class` apply it, and `npm run validate` checks that the words keep these labels.
 */
import { join } from 'node:path'
import { z } from 'zod'
import type { Pos } from '../../src/data/schema.ts'
import { CONTENT, readJson } from './paths.ts'

const words = z.array(z.string().regex(/^[^|]+\|[^|]+$/, 'word|reading'))
export const labelsSchema = z.strictObject({ noSuru: words, vi: words, vt: words })
export type Labels = z.infer<typeof labelsSchema>

export const LABELS_FILE = 'content/vocab/labels.json'
export const readLabels = (): Labels => readJson<Labels>(join(CONTENT, 'vocab', 'labels.json'))

type Labelled = { word: string; reading: string; pos: Pos[] }
const keyOf = (w: Labelled) => `${w.word}|${w.reading}`
const SURU: readonly Pos[] = ['vs', 'vi', 'vt']

/** The parts of speech of a word with the decisions applied. */
export function labelled(w: Labelled, labels: Labels): Pos[] {
  const key = keyOf(w)
  if (labels.noSuru.includes(key)) {
    const rest = w.pos.filter((p) => !SURU.includes(p))
    return rest.length ? rest : ['n']
  }
  if (labels.vi.includes(key)) return w.pos.filter((p) => p !== 'vt')
  if (labels.vt.includes(key)) return w.pos.filter((p) => p !== 'vi')
  return w.pos
}

/** Words of the file that are not in the course, or whose labels are not the decided ones. */
export function labelProblems(all: readonly Labelled[], labels: Labels): string[] {
  const byKey = new Map(all.map((w) => [keyOf(w), w]))
  const out: string[] = []
  for (const [kind, list] of Object.entries(labels) as [keyof Labels, string[]][]) {
    for (const key of list) {
      const w = byKey.get(key)
      if (!w) out.push(`${kind}: ${key} is not a word of the course`)
      else if (labelled(w, labels).length !== w.pos.length) out.push(`${key} is ${w.pos.join(', ')}, but ${kind} says otherwise: run npm run data:class, then npm run data:merge`)
      else if (kind !== 'noSuru' && !w.pos.includes(kind)) out.push(`${kind}: ${key} is not marked ${kind}`)
    }
  }
  const twice = Object.values(labels).flat().filter((k, i, a) => a.indexOf(k) !== i)
  return [...out, ...twice.map((k) => `${k} is there twice`)]
}
