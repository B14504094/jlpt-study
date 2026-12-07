// Counts what there is to review: strings per module, level and language, and items per module.
// Run: npx tsx scripts/review/inventory.ts < /dev/null   (add --keys to list the field names per module)
import { allLeaves, writeOut } from './lib.ts'

const leaves = allLeaves()
const table = new Map<string, { ja: number; zh: number; en: number; chars: number }>()
const keys = new Map<string, number>()
for (const l of leaves) {
  const key = `${l.module} ${l.level}`
  const row = table.get(key) ?? { ja: 0, zh: 0, en: 0, chars: 0 }
  row[l.lang]++
  row.chars += l.value.length
  table.set(key, row)
  const k = `${l.module} ${l.lang} ${l.path.replace(/\[\d+\]/g, '[]').replace(/^\[\]\.?/, '')}`
  keys.set(k, (keys.get(k) ?? 0) + 1)
}
const rows = [...table.entries()].sort()
for (const [k, r] of rows) console.log(k.padEnd(24), `ja ${r.ja}`.padEnd(10), `zh ${r.zh}`.padEnd(10), `en ${r.en}`.padEnd(10), `chars ${r.chars}`)
console.log('total strings', leaves.length)
if (process.argv.includes('--keys')) for (const [k, n] of [...keys.entries()].sort()) console.log(String(n).padStart(6), k)
writeOut('inventory.json', Object.fromEntries(rows))
