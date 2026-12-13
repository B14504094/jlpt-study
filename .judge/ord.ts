import { files } from '../scripts/judge/sets.ts'
import { readChecked } from '../scripts/judge/stored.ts'
for (const [l, c] of readChecked()) {
  const d = files.get(l)!
  const by = new Map<number, [number, number, number]>()
  for (const p of d.grammar) { const x = by.get(p.lesson) ?? [0, 0, 0]; x[0] += p.order.length; x[1] += (c.grammar[p.id]?.order ?? []).filter((o) => o.star.length).length; x[2]++; by.set(p.lesson, x) }
  console.log(l, [...by].filter(([, x]) => x[1] < 3).map(([n, x]) => `${n}:${x}`).join(' '), [...by.values()].reduce((a, x) => a + x[0], 0), [...by.values()].reduce((a, x) => a + x[1], 0))
}
