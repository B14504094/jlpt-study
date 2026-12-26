/**
 * Every question of the app as one line of text for a judge, with the data needed to store it again.
 *
 *   npx tsx scripts/judge/rows.ts <set> …   → .judge/<set>/batch-NNN.txt and .judge/<set>/rows.json
 *
 * Sets: `authored` (written questions), `words`, `kanji`, `forms` (generated ones), `derived` (made from authored
 * sentences: typed cloze, error spotting, transformation), and `redo` (questions changed since they were judged).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Level, type VocabItem } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { rngOf } from './candidates.ts'
import { drillable } from '../../src/lib/conjDrill.ts'
import { allRows, authored, byId, controlRows, derived, forms } from './sets.ts'
import { formKey, groupEntry, ledgerProblem, readChecked, readLedger, storedAuthored, storedDerived, storedItems } from './stored.ts'
import type { Row } from './sets.ts'

const OUT = '.judge'

/** Batch size in characters: about 150–300 questions. */
const MAX = 15000
/** … and of the lessons' written questions, which take longer to read: a judge gets two of these at most. */
const DRILL_CHARS = 13000

export function writeBatches(set: string, rows: readonly Row[], max = MAX) {
  const dir = join(OUT, set)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const batches: { type: string; rows: Row[]; size: number }[] = []
  // One type of question per batch; levels follow each other.
  const types = [...new Set(rows.map((r) => r.type))]
  for (const type of types) {
    let cur: (typeof batches)[number] | undefined
    for (const r of rows.filter((x) => x.type === type)) {
      const size = r.line.length + (r.type === 'text' && r.head === cur?.rows.at(-1)?.head ? 0 : (r.head?.length ?? 0))
      if (!cur || cur.size + size > (['drill', 'sent', 'talk', 'text'].includes(type) ? Math.min(max, DRILL_CHARS) : max)) batches.push((cur = { type, rows: [], size: 0 }))
      cur.rows.push(r)
      cur.size += size
    }
  }
  // Control questions: known to have a second right answer. A judge who passes one has not read carefully.
  const controls = controlRows(types)
  for (const [i, b] of batches.entries()) {
    // (Of the kinds the batch holds: a judge of 用法 questions gets faulty 用法 questions.)
    const kinds = new Set(b.rows.map((r) => r.line.split(' ')[0]))
    // (Among the sentences of grammar points faulty patterns, among those of words faulty words.)
    const patterns = b.rows.filter((r) => (r.data as { point?: boolean } | undefined)?.point).length * 2 > b.rows.length
    const mine = controls.filter((c) => c.type === b.type && (b.type !== 'drill' || kinds.has(c.line.split(' ')[0])) && (b.type !== 'sent' || c.key.startsWith('control:pattern:') === patterns))
    const rng = rngOf(`${set}${i}`)
    const plant = (from: readonly Row[], n: number) => {
      for (let k = 0; k < Math.min(n, from.length); k++) {
        const c = from[Math.floor(rng() * from.length)]
        if (b.rows.includes(c)) continue
        let at = 1 + Math.floor(rng() * b.rows.length)
        // (Not between two questions of one text.)
        while (at < b.rows.length && b.rows[at].head && b.rows[at].head === b.rows[at - 1].head) at++
        b.rows.splice(at, 0, c)
      }
    }
    plant(mine, b.type === 'text' ? 4 : ['drill', 'sent', 'talk'].includes(b.type) ? 5 : Math.max(3, Math.min(8, Math.round(b.rows.length / 20))))
    // Among the talks always some whose Chinese nobody would say.
    if (b.type === 'talk') plant(mine.filter((c) => (c.data as { bad: string }).bad === 'ZH'), 4)
  }
  const index: { batch: string; type: string; keys: string[] }[] = []
  batches.forEach((b, i) => {
    const name = `batch-${String(i + 1).padStart(3, '0')}`
    let head = ''
    const lines = b.rows.map((r, n) => {
      const h = r.head && r.head !== head ? `\n### ${r.head}\n` : ''
      head = r.head ?? ''
      return `${h}${n + 1}. ${r.line}`
    })
    writeFileSync(join(dir, `${name}.txt`), `# type: ${b.type} — ${b.rows.length} questions\n${lines.join('\n')}\n`)
    index.push({ batch: name, type: b.type, keys: b.rows.map((r) => r.key) })
  })
  writeFileSync(join(dir, 'rows.json'), JSON.stringify(rows))
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index))
  return batches
}

/** Written questions (and ones made from them) that the ledger does not cover as they are now. */
function changed(): Row[] {
  const [checked, ledger] = [readChecked(), readLedger()]
  const rows = [...authored(), ...(process.argv.includes('derived') ? derived() : [])]
  const bad = new Set(storedAuthored(checked, rows.filter((r) => !DERIVED.includes(r.type))).filter((x) => ledgerProblem(x, ledger)).map((x) => x.key))
  const ok = new Set(storedDerived(checked).filter((x) => !ledgerProblem(x, ledger)).map((x) => x.key))
  // `--not=redo1`: another set is with the judges already.
  const others = new Set(process.argv.flatMap((a) => (a.startsWith('--not=') ? (JSON.parse(readFileSync(join(OUT, a.slice(6), 'rows.json'), 'utf8')) as Row[]).map((r) => r.key) : [])))
  // `--only=n5`: while the questions of another level are still being written.
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
  return rows.filter((r) => !others.has(r.key) && (!only || r.key.includes(`:${only}-`)) && (DERIVED.includes(r.type) ? !ok.has(r.key) : bad.has(r.key)))
}
/** The questions of a set that did not pass, or were changed since (`ff2`: false friends with another trap). */
function again(set: string): Row[] {
  const ledger = readLedger()
  const ok = new Map(LEVELS.flatMap((l) => storedItems(l, readChecked().get(l)!)).filter((x) => !ledgerProblem(x, ledger)).map((x) => [x.key, x] as const))
  return allRows(set).filter((r) => !ok.has(r.key) || (r.type === 'ff' && (ok.get(r.key)!.w[0] !== r.w[0] || ok.get(r.key)!.q !== r.q)))
}
/** The forms and groups of verbs and adjectives that no judge has read yet (`new-forms`). */
function newForms(): Row[] {
  const ledger = readLedger()
  const reading = new Map([...byId.values()].flatMap((v) => drillable(v) ?? []).map((c) => [c.word, c.reading]))
  return forms().flatMap((r) => {
    if (r.type === 'conj') return ledger[formKey(r)] ? [] : [r]
    if (r.type !== 'group') return []
    const w = r.w.filter((x) => !ledger[groupEntry(r.key.split(':')[1], x)[0]])
    return w.length ? [{ ...r, w, line: `${r.line.split('：')[0]}：${w.map((x) => `${x}[${reading.get(x)}]`).join('、')}` }] : []
  })
}
const DERIVED = ['cz', 'typed', 'spot', 'rewrite']

if (process.argv[1]?.endsWith('rows.ts')) {
  for (const set of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
    const rows = set.startsWith('redo') ? changed() : set === 'new-forms' ? newForms() : /^(ko|ff|kz|odk)\d$/.test(set) ? again(set.slice(0, -1)) : allRows(set)
    const batches = writeBatches(set, rows)
    const n: Record<string, number> = {}
    for (const r of rows) n[r.type] = (n[r.type] ?? 0) + 1
    console.log(set, rows.length, 'questions,', batches.length, 'batches', JSON.stringify(n))
  }
}
export { LEVELS, stripFurigana }
export type { Level, VocabItem }
