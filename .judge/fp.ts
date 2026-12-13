import { formProblems, judgedProblems } from '../scripts/judge/stored.ts'
const all = judgedProblems()
const kind: Record<string, number> = {}
for (const p of all) { const k = p.replace(/^judged: (\w+).*?( was| has| lists| is).*/, '$1$2'); kind[k] = (kind[k] ?? 0) + 1 }
console.log('forms', formProblems(), 'all', all.length, kind)
console.log(all.join('\n'))
