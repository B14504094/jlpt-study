/**
 * Checks the verdict files: a line for every question, and the control questions caught.
 *   npx tsx scripts/judge/status.ts <set>   prints what is missing or must be judged again
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Row } from './sets.ts'

export interface Verdict {
  ok: boolean
  /** Flagged letters, numbers, orders or words. */
  flags: string[]
  why: string
}

export function readVerdicts(set: string, judge: string, batch: string): Map<number, Verdict> | undefined {
  const file = join('.judge', set, `${batch}.${judge}.txt`)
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

if (process.argv[1]?.endsWith('status.ts')) {
  const { controlRows } = await import('./sets.ts')
  for (const set of process.argv.slice(2)) {
    const index = load<Index>(set, 'index.json')
    const controls = new Map(controlRows([...new Set(index.map((b) => b.type))]).map((r: Row) => [r.key, (r.data as { bad: string }).bad]))
    let caught = 0
    let total = 0
    for (const judge of ['A', 'B']) {
      const todo: string[] = []
      for (const b of index) {
        const v = readVerdicts(set, judge, b.batch)
        const p = batchProblem(b.keys, v, controls)
        if (p) todo.push(p === 'missing' ? b.batch.slice(6) : `${b.batch.slice(6)} (${b.type}: ${p})`)
        if (v) b.keys.forEach((k, i) => {
          if (!k.startsWith('control:')) return
          total++
          const bad = controls.get(k) ?? ''
          const x = v.get(i + 1)
          if (x && (bad === 'order' ? !x.ok : [...bad].some((c) => lettersOf(x.flags).includes(c)))) caught++
        })
      }
      console.log(`${set} ${judge}: ${index.length - todo.length}/${index.length} done; to do: ${todo.join(', ') || 'none'}`)
    }
    console.log(`controls caught: ${caught}/${total}`)
  }
}
