import { readFileSync } from 'node:fs'
import { allRows } from '../scripts/judge/sets.ts'
// Are the rows of these sets still what the content makes now?
for (const set of process.argv.slice(2)) {
  const old = new Map((JSON.parse(readFileSync(`.judge/${set}/rows.json`, 'utf8')) as { key: string; line: string }[]).filter((r) => !r.key.startsWith('control')).map((r) => [r.key, r.line]))
  const now = allRows(set)
  const diff = now.filter((r) => old.get(r.key) !== r.line)
  const gone = [...old.keys()].filter((k) => !now.some((r) => r.key === k))
  console.log(set, now.length, 'different', diff.length, 'gone', gone.length)
  for (const r of diff.slice(0, 5)) console.log('  now', r.line.slice(0, 200), '\n  was', (old.get(r.key) ?? '-').slice(0, 200))
}
