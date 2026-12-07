// The main reviewer's second check of first-pass findings.
//   npx tsx scripts/review/judge.ts list [unit…] < /dev/null      critical and major findings of units without a verified file
//   npx tsx scripts/review/judge.ts apply decisions.json < /dev/null
// decisions.json: { "<unit>": { "<index>": ["rejected" | "downgraded" | "confirmed", "<new severity>"?, "<note>"] } }
// Every critical or major finding of a listed unit that has no decision is confirmed; minor findings stay unverified.
import { readdirSync, writeFileSync } from 'node:fs'
import { existsSync, join, OUT, readJson } from './lib.ts'

const [cmd, ...rest] = process.argv.slice(2)
const pending = () =>
  readdirSync(join(OUT, 'findings'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .filter((u) => !existsSync(join(OUT, 'verified', `${u}.json`)))

if (cmd === 'list') {
  const units = rest.length ? rest : pending()
  for (const u of units) {
    const d = readJson(join(OUT, 'findings', `${u}.json`))
    const hits = d.findings.map((f: any, i: number) => ({ f, i })).filter(({ f }: any) => f.severity !== 'minor')
    console.log(`=== ${u} (checked ${d.checked}; ${hits.length} critical/major, ${d.findings.length - hits.length} minor)`)
    for (const { f, i } of hits) console.log(`[${i}] ${f.severity[0].toUpperCase()} ${f.location.slice(0, 90)}\n  P: ${f.problem.slice(0, 300)}\n  F: ${f.fix.slice(0, 160)}`)
  }
} else if (cmd === 'apply') {
  const decisions = readJson<Record<string, Record<string, [string, string?, string?]>>>(rest[0])
  for (const [u, byIndex] of Object.entries(decisions)) {
    const d = readJson(join(OUT, 'findings', `${u}.json`))
    d.findings.forEach((f: any, i: number) => {
      if (f.severity === 'minor' && !byIndex[i]) return void (f.verdict = 'unverified')
      const dec = byIndex[i]
      if (!dec) return Object.assign(f, { verdict: 'confirmed', verifyNote: 'Checked by the main reviewer.' })
      const [verdict, a, b] = dec
      const note = b ?? (verdict === 'downgraded' ? undefined : a) ?? 'Checked by the main reviewer.'
      if (verdict === 'downgraded') Object.assign(f, { verdict, was: f.severity, severity: a, verifyNote: b ?? 'Real, but less serious.' })
      else Object.assign(f, { verdict, verifyNote: note })
    })
    d.verifiedBy = 'main reviewer'
    writeFileSync(join(OUT, 'verified', `${u}.json`), JSON.stringify(d, null, 1))
    const live = d.findings.filter((f: any) => f.verdict !== 'rejected')
    console.log(`${u}: critical ${live.filter((f: any) => f.severity === 'critical').length}, major ${live.filter((f: any) => f.severity === 'major').length}, rejected ${d.findings.length - live.length}`)
  }
} else console.log('usage: judge.ts list [unit…] | apply decisions.json')
