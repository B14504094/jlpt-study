// Prints content/conjugation/reference.json in a compact readable form (for the manual review).
import { readFileSync } from 'node:fs'

const ref = JSON.parse(readFileSync('content/conjugation/reference.json', 'utf8')) as Record<string, unknown>
const only = process.argv.slice(2)

function show(v: unknown, path: string): void {
  if (v === null || v === undefined) return
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
    console.log(`${path}: ${v}`)
    return
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => show(x, `${path}[${i}]`))
    return
  }
  const o = v as Record<string, unknown>
  const keys = Object.keys(o)
  if (keys.every((k) => typeof o[k] === 'string' || typeof o[k] === 'number') && JSON.stringify(o).length < 160 && !('en' in o)) {
    console.log(`${path}: ${JSON.stringify(o)}`)
    return
  }
  for (const k of keys) show(o[k], `${path}.${k}`)
}

for (const k of Object.keys(ref)) {
  if (only.length && !only.includes(k)) continue
  console.log(`\n######## ${k}`)
  show(ref[k], k)
}
