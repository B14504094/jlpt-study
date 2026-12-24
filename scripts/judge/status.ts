/**
 * Checks the verdict files: a line for every question, and the control questions caught.
 *   npx tsx scripts/judge/status.ts <set>   prints what is missing or must be judged again
 */
import { controlRows } from './sets.ts'
import { batchProblem, lettersOf, load, readVerdicts, type Index } from './verdicts.ts'

for (const set of process.argv.slice(2)) {
  const index = load<Index>(set, 'index.json')
  const controls = new Map(controlRows([...new Set(index.map((b) => b.type))]).map((r) => [r.key, (r.data as { bad: string }).bad]))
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
        if (x && (bad === 'order' ? !x.ok : /^[A-Z]+$/.test(bad) ? x.flags.includes(bad) : [...bad].some((c) => lettersOf(x.flags).includes(c)))) caught++
      })
    }
    console.log(`${set} ${judge}: ${index.length - todo.length}/${index.length} done; to do: ${todo.join(', ') || 'none'}`)
  }
  console.log(`controls caught: ${caught}/${total}`)
}
