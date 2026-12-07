// Prints kuromoji form failures of one form, leaving out the する / ずる twins (helper for the manual review).
import { readFileSync } from 'node:fs'
const r = JSON.parse(readFileSync('scripts/review/out/conjugation.json', 'utf8'))
const [form, max = '100'] = process.argv.slice(2)
const rows = r.kuromoji.forms.formFailures.filter((x) => x.detail.startsWith(form + ':') && !/ずる$|する$/.test(x.word) && x.ours !== 'group 3')
console.log(form, rows.length)
for (const x of rows.slice(0, Number(max))) console.log(`${x.id} ${x.word}(${x.reading}) g${x.ours.slice(-1)} | ${x.detail}`)
