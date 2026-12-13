import { readFileSync } from 'node:fs'
import { authored } from '../scripts/judge/sets.ts'
const old = (JSON.parse(readFileSync('.judge/authored/rows.json', 'utf8')) as any[]).filter((r) => !r.key.startsWith('control'))
const now = new Map(authored().map((r) => [r.key, r]))
const t: Record<string, Record<string, number>> = {}
const add = (l: string, k: string) => { (t[l] ??= {})[k] = (t[l][k] ?? 0) + 1 }
for (const o of old) { const n = now.get(o.key); add(o.level, 'all'); if (!n) add(o.level, 'deleted'); else if (n.line !== o.line || (n.head ?? '') !== (o.head ?? '')) { add(o.level, 'rewritten'); add(o.level, 'rw ' + o.type) } }
for (const k of now.keys()) if (!old.some((o) => o.key === k)) add('new', k.split(':')[0])
console.log(t, old.length, now.size)
