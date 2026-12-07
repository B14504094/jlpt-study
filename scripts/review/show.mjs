// Print items of one issue key from out/questions.json:  node scripts/review/show.mjs <key> [level] [max] [uniqueField]
import { readFileSync } from 'node:fs'
const [key, level = '', max = '40', uniq = ''] = process.argv.slice(2)
const j = JSON.parse(readFileSync(new URL('./out/questions.json', import.meta.url), 'utf8'))
if (!key) {
  for (const k of Object.keys(j.issueCounts).sort()) console.log(k, j.issueCounts[k])
  process.exit(0)
}
let items = j.issues[key] ?? j[key]?.[level] ?? []
if (level && j.issues[key]) items = items.filter((x) => x.level === level)
if (uniq) {
  const seen = new Set()
  items = items.filter((x) => {
    const k = uniq.split(',').map((f) => JSON.stringify(x[f])).join('|')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
console.log(`${key} ${level}: ${items.length} item(s)`)
for (const x of items.slice(0, Number(max))) console.log(JSON.stringify(x))
