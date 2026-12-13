import { readFileSync } from 'node:fs'
import { derived } from '../scripts/judge/sets.ts'
const old = new Map((JSON.parse(readFileSync('.judge/derived/rows.json', 'utf8')) as any[]).map((r) => [r.key, r]))
const now = derived(); const seen = new Set(now.map((r) => r.key)); let same = 0
for (const r of now) { const o = old.get(r.key); if (o?.line === r.line) { same++; continue } console.log(o ? 'CHANGED' : 'NEW', r.key, r.line.slice(0, 110), '|', /✔.*/.exec(r.line)?.[0], '| was', o && /［.*? /.exec(o.line)?.[0]) }
for (const [k, o] of old) if (!seen.has(k)) console.log('GONE', k, o.line.slice(0, 110), /✔.*/.exec(o.line)?.[0])
console.log(same)
