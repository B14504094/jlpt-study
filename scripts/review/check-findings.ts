// Checks the shape of one findings file and prints its counts.
//   npx tsx scripts/review/check-findings.ts <unit> < /dev/null             scripts/review/out/findings/<unit>.json
//   npx tsx scripts/review/check-findings.ts <unit> --verified < /dev/null  scripts/review/out/verified/<unit>.json
import { existsSync, join, OUT, readJson } from './lib.ts'

const [unit, flag] = process.argv.slice(2)
const verified = flag === '--verified'
const file = join(OUT, verified ? 'verified' : 'findings', `${unit}.json`)
const errors: string[] = []
if (!unit) errors.push('usage: check-findings.ts <unit> [--verified]')
else if (!existsSync(file)) errors.push(`${file} does not exist`)
else {
  let data: any
  try {
    data = readJson(file)
  } catch (e) {
    errors.push(`not valid JSON: ${(e as Error).message}`)
  }
  if (data) {
    if (data.unit !== unit) errors.push(`"unit" must be "${unit}"`)
    for (const k of ['module', 'level']) if (typeof data[k] !== 'string') errors.push(`"${k}" must be a string`)
    if (!Number.isInteger(data.checked) || data.checked < 0) errors.push('"checked" must be a whole number')
    if (!Array.isArray(data.findings)) errors.push('"findings" must be an array')
    else {
      data.findings.forEach((f: any, i: number) => {
        const at = `findings[${i}]`
        if (!['critical', 'major', 'minor'].includes(f.severity)) errors.push(`${at}.severity must be critical, major or minor`)
        for (const k of ['item', 'location', 'problem', 'fix']) if (typeof f[k] !== 'string' || !f[k].trim()) errors.push(`${at}.${k} is missing`)
        if (f.category && !['japanese', 'chinese', 'english', 'exercise', 'level-fit', 'other'].includes(f.category)) errors.push(`${at}.category "${f.category}" is not one of japanese, chinese, english, exercise, level-fit, other`)
        if (verified) {
          if (!['confirmed', 'downgraded', 'rejected', 'unverified'].includes(f.verdict)) errors.push(`${at}.verdict must be confirmed, downgraded, rejected or unverified`)
          if (f.verdict === 'unverified' && f.severity !== 'minor') errors.push(`${at}: a ${f.severity} finding needs a verdict of confirmed, downgraded or rejected`)
          if (f.verdict !== 'unverified' && (typeof f.verifyNote !== 'string' || !f.verifyNote.trim())) errors.push(`${at}.verifyNote is missing`)
          if (f.verdict === 'downgraded' && !['critical', 'major'].includes(f.was)) errors.push(`${at}.was must hold the earlier severity`)
        }
      })
      if (!errors.length) {
        const live = data.findings.filter((f: any) => f.verdict !== 'rejected')
        const n = (s: string) => live.filter((f: any) => f.severity === s).length
        const errorItems = new Set(live.filter((f: any) => f.severity !== 'minor').map((f: any) => f.item)).size
        const out: any = { unit, checked: data.checked, critical: n('critical'), major: n('major'), minor: n('minor'), errorItems }
        if (verified) out.rejected = data.findings.length - live.length
        console.log('OK ' + JSON.stringify(out))
      }
    }
  }
}
if (errors.length) {
  console.log('NOT OK\n' + errors.slice(0, 30).map((e) => '- ' + e).join('\n'))
  process.exit(1)
}
