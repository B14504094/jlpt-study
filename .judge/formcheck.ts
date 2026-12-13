import { forms } from '../scripts/judge/sets.ts'
import { fingerprint, formKey, formProblems, type Ledger } from '../scripts/judge/stored.ts'
import { load, readVerdicts, type Index } from '../scripts/judge/verdicts.ts'
import type { Row } from '../scripts/judge/sets.ts'
import { existsSync } from 'node:fs'
// What apply.ts would store from the forms sets judged so far, against what the rules make now.
const led: Ledger = {}
for (const set of ['forms', 'forms2'].filter((s) => existsSync(`.judge/${s}`))) {
  const rows = new Map(load<Row[]>(set, 'rows.json').map((r) => [r.key, r]))
  for (const b of load<Index>(set, 'index.json')) {
    if (b.type !== 'conj' && b.type !== 'group') continue
    const [A, B] = ['A', 'B'].map((j) => readVerdicts(set, j, b.batch))
    if (!A || !B) { console.log('no verdicts', b.batch); continue }
    b.keys.forEach((k, i) => {
      const r = rows.get(k)
      if (!r || k.startsWith('control')) return
      const fl = new Set([...A.get(i + 1)!.flags, ...B.get(i + 1)!.flags])
      if (fl.has('ANS')) return console.log('ANS', r.line.slice(0, 60))
      if (r.type === 'group') for (const w of r.w) { if (!fl.has(w)) led[`group:${k.split(':')[1]}:${w}`] = '' }
      else led[formKey(r)] = fingerprint({ q: r.q, a: r.a, w: r.w.filter((_, n) => !fl.has(String(n + 1))) })
    })
  }
}
const p = formProblems(led)
console.log(p.length); console.log(p.slice(0, 40).join('\n')); console.log(forms().length)
