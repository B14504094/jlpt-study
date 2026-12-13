/** Reads the judges' verdict files, and checks them: a line for every question, and the control questions caught. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Verdict {
  ok: boolean
  /** Flagged letters, numbers, orders or words. */
  flags: string[]
  why: string
}

/** A third reading (`third1`, `third2` …) of options two judges passed: one fresh judge, C, whose word is enough to drop one. */
export const oneJudge = (set: string) => set.startsWith('third')

export function readVerdicts(set: string, judge: string, batch: string): Map<number, Verdict> | undefined {
  const file = join('.judge', set, `${batch}.${oneJudge(set) ? 'C' : judge}.txt`)
  if (!existsSync(file)) return undefined
  const out = new Map<number, Verdict>()
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(\d+)\.?\s+(ok|x)\b\s*([^|]*)(?:\|\s*(.*))?$/i.exec(line)
    if (!m) continue
    const flags = m[3].trim().split(/[,、\s]+/).filter(Boolean)
    out.set(Number(m[1]), { ok: m[2].toLowerCase() === 'ok', flags, why: (m[4] ?? '').trim() })
  }
  return out
}

/** Letters as single flags: `bd` → b, d (orders, numbers, words and ANS stay whole). */
export const lettersOf = (flags: readonly string[]) => flags.flatMap((f) => (/^[a-z]+$/.test(f) ? [...f] : [f]))

export const load = <T,>(set: string, file: string) => JSON.parse(readFileSync(join('.judge', set, file), 'utf8')) as T
export type Index = { batch: string; type: string; keys: string[] }[]

export function batchProblem(keys: readonly string[], v: ReadonlyMap<number, Verdict> | undefined, controls: ReadonlyMap<string, string>): string | undefined {
  if (!v) return 'missing'
  const gone = keys.filter((_, i) => !v.has(i + 1)).length
  if (gone > 0) return `${gone} of ${keys.length} questions without a verdict`
  const mine = keys.map((k, i) => ({ k, n: i + 1 })).filter((x) => x.k.startsWith('control:'))
  const missed = mine.filter(({ k, n }) => {
    const bad = controls.get(k) ?? ''
    const got = lettersOf(v.get(n)!.flags)
    return bad === 'order' ? v.get(n)!.ok : ![...bad].some((b) => got.includes(b))
  })
  if (mine.length && missed.length * 2 > mine.length) return `missed ${missed.length} of ${mine.length} control questions`
  return undefined
}
