// Prints one section of scripts/review/out/conjugation.json (helper for the manual review).
import { readFileSync } from 'node:fs'
const r = JSON.parse(readFileSync('scripts/review/out/conjugation.json', 'utf8'))
const [path, max = '80', filter = ''] = process.argv.slice(2)
let v = r
for (const k of path.split('.')) v = v?.[k]
if (!Array.isArray(v)) { console.log(JSON.stringify(v, null, 1).slice(0, 6000)); process.exit(0) }
const rows = v.filter((x) => !filter || JSON.stringify(x).includes(filter))
console.log(path, rows.length)
for (const x of rows.slice(0, Number(max))) console.log(x.id !== undefined ? `${x.id} ${x.word}(${x.reading}) | ${x.ours} | ${x.other} | ${x.detail}` : JSON.stringify(x))
