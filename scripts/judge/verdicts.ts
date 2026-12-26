/** Reads the judges' verdict files, and checks them: a line for every question, and the control questions caught. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Verdict {
  ok: boolean
  /** Flagged letters, numbers, orders or words. */
  flags: string[]
  why: string
  /** The start of the right answer as the judge copied it (`12 ok = 飲みます`): shows that the numbering did not slip. */
  echo?: string
}

/** A third reading (`third1`, `third2` …) of options two judges passed: one fresh judge, C, whose word is enough to drop one. */
export const oneJudge = (set: string) => set.startsWith('third')

/** `9 T = …` is `9 x T = …`: a judge who writes only the code still means a flag. */
export const withX = (line: string): string => line.replace(/^(\s*\d+\.?\s+)(?=(?:T|ANS|JA|RD|TR|ZH|SAME|WHY|FREE|EAR)\b[^|=]*=)/, '$1x ')

export function readVerdicts(set: string, judge: string, batch: string): Map<number, Verdict> | undefined {
  const file = join('.judge', set, `${batch}.${oneJudge(set) ? 'C' : judge}.txt`)
  if (!existsSync(file)) return undefined
  const out = new Map<number, Verdict>()
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = withX(raw)
    const m = /^\s*(\d+)\.?\s+(ok|x)\b\s*([^|=]*)(?:=\s*([^|]*))?(?:\|\s*(.*))?$/i.exec(line)
    if (!m) continue
    // the copied answer may stand after the reason: `7 x a | … can be said = 飲みます`
    const late = m[4] ? undefined : /^(.*)\s=\s*([^=]+)$/.exec(m[5] ?? '')
    const why = late ? late[1] : m[5]
    const echo = (m[4] ?? late?.[2])?.trim()
    const flags = m[3].trim().split(/[,、\s]+/).filter(Boolean)
    out.set(Number(m[1]), { ok: m[2].toLowerCase() === 'ok', flags, why: (why ?? '').trim(), ...(echo && { echo }) })
  }
  return out
}

/** Letters as single flags: `bd` → b, d (orders, numbers, words and ANS stay whole). */
export const lettersOf = (flags: readonly string[]) => flags.flatMap((f) => (/^[a-z]+$/.test(f) ? [...f] : [f]))

export const load = <T,>(set: string, file: string) => JSON.parse(readFileSync(join('.judge', set, file), 'utf8')) as T
export type Index = { batch: string; type: string; keys: string[] }[]

// (Without the brackets of a reading: a judge who copies four characters may close them, 「入[は]」 for 「入[はい]るが早いか」.)
const bare = (s: string) => s.replace(/[\s。、.,!?！？「」|[\]]/g, '')
/** `answers`: the right answer of every question, where the judges copy its start. */
export function batchProblem(keys: readonly string[], v: ReadonlyMap<number, Verdict> | undefined, controls: ReadonlyMap<string, string>, answers?: ReadonlyMap<string, string>): string | undefined {
  if (!v) return 'missing'
  const gone = keys.filter((_, i) => !v.has(i + 1)).length
  if (gone > 0) return `${gone} of ${keys.length} questions without a verdict`
  // (A judge who copied none at all: the planted questions have to show it.)
  const slip = answers && [...v.values()].some((x) => x.echo) ? keys.findIndex((k, i) => !v.get(i + 1)!.echo || !bare(answers.get(k) ?? '').startsWith(bare(v.get(i + 1)!.echo!).slice(0, 4))) : -1
  if (slip >= 0) return `question ${slip + 1} has the answer of another one (${v.get(slip + 1)!.echo ?? 'none'})`
  const mine = keys.map((k, i) => ({ k, n: i + 1 })).filter((x) => x.k.startsWith('control:'))
  const missed = mine.filter(({ k, n }) => {
    const bad = controls.get(k) ?? ''
    const { flags, ok } = v.get(n)!
    const got = lettersOf(flags)
    // A fault of the question itself has a code of its own (ANS, RD, TR …), a second right answer the letters of the options.
    return bad === 'order' ? ok : /^[A-Z]+$/.test(bad) ? !flags.includes(bad) : ![...bad].some((b) => got.includes(b))
  })
  if (mine.length && missed.length * 2 > mine.length) return `missed ${missed.length} of ${mine.length} control questions`
  return undefined
}
