// Builds REVIEW.md and scripts/review/findings.json from the findings files under scripts/review/out/.
// A unit's second-check file (out/verified/<unit>.json) replaces its first-pass file (out/findings/<unit>.json).
// Hand-written sections come from scripts/review/notes/*.md (intro, results of the measurements, limits).
// Run: npx tsx scripts/review/report.ts < /dev/null
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { existsSync, join, LEVELS, OUT, readJson, ROOT } from './lib.ts'

type Sev = 'critical' | 'major' | 'minor'
interface F { severity: Sev; item?: string; location: string; category?: string; problem: string; fix: string; verdict?: string; verifyNote?: string; was?: string; level?: string; addedBy?: string; status?: string }
interface UnitFile { unit: string; module: string; level: string; checked: number; findings: F[]; notes?: string }

const units = new Map<string, any>((existsSync(join(OUT, 'units.json')) ? readJson<any[]>(join(OUT, 'units.json')) : []).map((u) => [u.id, u]))
const planned = existsSync(join(OUT, 'worklist.json')) ? readJson<any>(join(OUT, 'worklist.json')) : { plain: [], groups: [] }
const shotUnits: { id: string; images: number }[] = existsSync(join(OUT, 'shots-units.json')) ? readJson(join(OUT, 'shots-units.json')) : []

// ---------- load ----------
const ROWS: { key: string; label: string; perLevel: boolean; unitLabel: string }[] = [
  { key: 'grammar', label: 'Grammar points', perLevel: true, unitLabel: 'grammar points' },
  { key: 'topics', label: 'Topic pages', perLevel: true, unitLabel: 'sections and quiz questions' },
  { key: 'reading', label: 'Reading', perLevel: true, unitLabel: 'passages and cloze texts' },
  { key: 'listening', label: 'Listening', perLevel: true, unitLabel: 'scripts' },
  { key: 'checkpoint', label: 'Checkpoint and mock-exam items', perLevel: true, unitLabel: 'test items' },
  { key: 'word-formation', label: 'Word formation', perLevel: true, unitLabel: 'items' },
  { key: 'vocab', label: 'Vocabulary', perLevel: true, unitLabel: 'words' },
  { key: 'vocab-lists', label: 'Vocabulary: readings flagged by script', perLevel: true, unitLabel: 'flagged places' },
  { key: 'kanji', label: 'Kanji and false friends', perLevel: true, unitLabel: 'kanji and notes' },
  { key: 'kanji-lists', label: 'Kanji: readings flagged by script', perLevel: true, unitLabel: 'flagged places' },
  { key: 'automated', label: 'Automated content checks', perLevel: false, unitLabel: 'strings' },
  { key: 'conjugation', label: 'Conjugation engine and reference', perLevel: false, unitLabel: 'forms' },
  { key: 'exercises', label: 'Exercises, tests, SRS, progress, backup', perLevel: false, unitLabel: 'cases' },
  { key: 'guide', label: 'JLPT guide, mock layout, kana', perLevel: false, unitLabel: 'facts' },
  { key: 'path', label: 'Study paths', perLevel: false, unitLabel: 'steps' },
  { key: 'ui-text', label: 'Interface text (zh-Hant, English)', perLevel: false, unitLabel: 'strings' },
  { key: 'ui', label: 'Screens (screenshots)', perLevel: false, unitLabel: 'images' },
  { key: 'ui-auto', label: 'UI measurements (axe, keyboard, links, Lighthouse, offline)', perLevel: false, unitLabel: 'checks' },
  { key: 'code', label: 'Code', perLevel: false, unitLabel: 'files' },
  { key: 'licensing', label: 'Credits and licences', perLevel: false, unitLabel: 'sources' },
  { key: 'originality', label: 'Originality spot check', perLevel: false, unitLabel: 'searches' },
  { key: 'second-review', label: 'Second review (REVIEW-antigravity.md), merged', perLevel: false, unitLabel: 'findings' },
  { key: 'second-review-2', label: 'Second review, part 2 (REVIEW-antigravity-2.md), merged', perLevel: false, unitLabel: 'findings' },
]
const rowKey = (file: string, d: UnitFile): string => {
  const u = units.get(file)
  if (u?.kind === 'lists') return `${u.module}-lists`
  if (file.startsWith('shots-')) return 'ui'
  if (file === 'ui-auto') return 'ui-auto'
  if (file === 'conjugation') return 'conjugation'
  if (file === 'exercises') return 'exercises'
  const m = u?.module ?? d.module
  return ROWS.some((r) => r.key === m) ? m : 'code'
}

interface Loaded { file: string; row: string; level: string; kind: string; checked: number; verified: boolean; findings: F[]; notes?: string }
const loaded: Loaded[] = []
const problems: string[] = []
// The merged second reviews are kept in the repository and copied in as already-checked units.
for (const name of ['second-review', 'second-review-2']) {
  const file = join(OUT, '..', `${name}.json`)
  if (!existsSync(file)) continue
  const text = readFileSync(file, 'utf8')
  for (const dir of ['findings', 'verified']) writeFileSync(join(OUT, dir, `${name}.json`), text)
}
const names = existsSync(join(OUT, 'findings')) ? readdirSync(join(OUT, 'findings')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : []
for (const name of names.sort()) {
  let d: UnitFile
  let verified = false
  try {
    d = readJson(join(OUT, 'findings', `${name}.json`))
  } catch {
    problems.push(`${name}: findings file is not valid JSON`)
    continue
  }
  const vf = join(OUT, 'verified', `${name}.json`)
  if (existsSync(vf)) {
    try {
      const v: UnitFile = readJson(vf)
      if (Array.isArray(v.findings) && v.findings.every((f) => f.verdict)) {
        d = v
        verified = true
      } else problems.push(`${name}: second-check file is incomplete, first-pass findings used`)
    } catch {
      problems.push(`${name}: second-check file is not valid JSON, first-pass findings used`)
    }
  }
  const u = units.get(name)
  loaded.push({ file: name, row: rowKey(name, d), level: (u?.level ?? d.level ?? 'all').toUpperCase() === 'ALL' ? 'all' : (u?.level ?? d.level), kind: u?.kind ?? 'full', checked: d.checked ?? 0, verified, findings: (d.findings ?? []).filter((f) => f.verdict !== 'rejected'), notes: d.notes })
}

// ---------- which planned units are missing ----------
const expected = [...planned.plain.map((u: any) => u.id), ...planned.groups.flatMap((g: any) => g.sample.map((u: any) => u.id)), ...shotUnits.map((u) => u.id), 'conjugation', 'exercises', 'ui-auto', 'auto-content']
const missing = expected.filter((id) => !names.includes(id))

// ---------- ids and flat list ----------
const SEV: Sev[] = ['critical', 'major', 'minor']
const levelRank = (l: string) => (l === 'all' ? 9 : LEVELS.indexOf(l as any))
interface Flat extends F { id: string; row: string; rowLabel: string; lv: string; unit: string; unverified: boolean; fixedIn?: string; skipped?: string }
const flat: Flat[] = []
for (const sev of SEV) {
  const list = loaded
    .flatMap((l) => l.findings.filter((f) => f.severity === sev).map((f) => ({ l, f })))
    .sort((a, b) => ROWS.findIndex((r) => r.key === a.l.row) - ROWS.findIndex((r) => r.key === b.l.row) || levelRank(a.l.level) - levelRank(b.l.level) || a.l.file.localeCompare(b.l.file))
  list.forEach(({ l, f }, i) => {
    const prefix = sev === 'critical' ? 'C' : sev === 'major' ? 'M' : 'm'
    flat.push({ ...f, id: `${prefix}-${String(i + 1).padStart(3, '0')}`, row: l.row, rowLabel: ROWS.find((r) => r.key === l.row)!.label, lv: l.level, unit: l.file, unverified: sev !== 'minor' && l.file !== 'auto-content' && !(l.verified && (f.verdict === 'confirmed' || f.verdict === 'downgraded')) })
  })
}
// Findings fixed since the review: { id: { fixed: 'Batch 2', location: start of the location, to catch shifted ids } }.
// A minor finding left open on purpose has { skipped: 'reason' } instead of fixed.
const fixedFile = join(ROOT, 'scripts/review/fixed.json')
const fixedList: Record<string, { fixed?: string; skipped?: string; location: string }> = existsSync(fixedFile) ? readJson(fixedFile) : {}
for (const [id, fx] of Object.entries(fixedList)) {
  const f = flat.find((x) => x.id === id)
  if (!f || !f.location.startsWith(fx.location)) throw new Error(`fixed.json: ${id} is not ${fx.location} (ids moved?)`)
  if (fx.skipped) f.skipped = fx.skipped
  else {
    f.status = 'fixed'
    f.fixedIn = fx.fixed
  }
}
const count = (sev: Sev, pred: (f: Flat) => boolean = () => true) => flat.filter((f) => f.severity === sev && pred(f)).length

// ---------- summary table ----------
const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)} %` : '–')
const lines: string[] = []
const tableRows: string[] = []
const rowStats: any[] = []
for (const r of ROWS) {
  const levels = r.perLevel ? [...LEVELS] : ['all']
  for (const lv of levels) {
    const us = loaded.filter((l) => l.row === r.key && (r.perLevel ? l.level === lv : true))
    if (!us.length) continue
    const checked = us.reduce((n, u) => n + u.checked, 0)
    const fs = flat.filter((f) => f.row === r.key && (r.perLevel ? f.lv === lv : true))
    const c = fs.filter((f) => f.severity === 'critical').length
    const M = fs.filter((f) => f.severity === 'major').length
    const m = fs.filter((f) => f.severity === 'minor').length
    const errorItems = new Set(fs.filter((f) => f.severity !== 'minor').map((f) => `${f.unit.replace(/-(\d+|rest-\d+)$/, '')}|${f.item ?? f.location}`)).size
    const rate = checked ? errorItems / checked : 0
    const sampled = us.some((u) => u.kind === 'sample')
    const whole = us.some((u) => u.kind === 'rest')
    const total = us.map((u) => units.get(u.file)?.extra?.total).find(Boolean)
    const what = sampled ? (whole ? `all ${total} ${r.unitLabel} (${checked} checks; whole level, after the sample failed)` : `${checked} of ${total} ${r.unitLabel} (10 % sample)`) : `${checked} ${r.unitLabel}`
    const countable = !['automated', 'ui', 'ui-auto', 'code', 'exercises', 'conjugation', 'second-review', 'second-review-2'].includes(r.key)
    const verdict = c + M === 0 ? 'Pass' : countable && rate > 0.03 ? 'Fail (over 3 %)' : c > 0 ? 'Fix before launch' : 'Fix before launch (major only)'
    tableRows.push(`| ${r.label} | ${r.perLevel ? lv : 'all'} | ${what} | ${c} critical · ${M} major · ${m} minor | ${countable ? pct(errorItems, checked) : '–'} | ${verdict} |`)
    rowStats.push({ module: r.key, level: lv, checked, critical: c, major: M, minor: m, errorItems, rate, verdict, sampled, whole })
  }
}

const note = (name: string) => (existsSync(join(ROOT, 'scripts/review/notes', `${name}.md`)) ? readFileSync(join(ROOT, 'scripts/review/notes', `${name}.md`), 'utf8').trim() + '\n' : '')
lines.push('# Quality review: JLPT study site (N5–N1)', '')
lines.push(note('intro'))
lines.push('## Summary', '')
lines.push(`**${count('critical')} critical, ${count('major')} major, ${count('minor')} minor findings.**`, '')
const fixedN = (sev: Sev) => count(sev, (f) => f.status === 'fixed')
const skippedN = flat.filter((f) => f.skipped).length
if (Object.keys(fixedList).length) lines.push(`Fixed so far (ticked below): ${fixedN('critical')} critical, ${fixedN('major')} major, ${fixedN('minor')} minor.${skippedN ? ` ${skippedN} minor findings are left open on purpose (reason given).` : ''}`, '')
const unv = flat.filter((f) => f.unverified).length
if (unv) lines.push(`${unv} of the critical and major findings have not had their second check (marked ⚠ below).`, '')
lines.push('| Module | Level | Items checked | Issues found | Error rate | Verdict |', '|---|---|---|---|---|---|', ...tableRows, '')
lines.push('Error rate = items with at least one confirmed critical or major finding ÷ items checked. Verdict: *Pass* = nothing critical or major; *Fix before launch* = critical or major findings, at most 3 % of items; *Fail* = more than 3 % of items have a critical or major finding. Severity: **critical** = wrong Japanese, a wrong answer key (or two correct options), or a broken feature; **major** = something a teacher, editor or engineer would insist on fixing; **minor** = polish.', '')
if (missing.length) lines.push(`> Not finished when this report was built (${missing.length} units): ${missing.join(', ')}`, '')
if (problems.length) lines.push(`> Files with problems: ${problems.join('; ')}`, '')
lines.push(note('results'))

// ---------- findings ----------
const esc = (s: string) => s.replace(/\r?\n/g, ' ').trim()
for (const sev of SEV) {
  const fs = flat.filter((f) => f.severity === sev)
  lines.push(`## ${sev[0].toUpperCase() + sev.slice(1)} findings (${fs.length})`, '')
  if (sev === 'minor') lines.push('To-do list: these stay open after the critical and major fixes.', '')
  let head = ''
  for (const f of fs) {
    const h = `${f.rowLabel}${f.lv === 'all' ? '' : ' · ' + f.lv}`
    if (h !== head) {
      lines.push(`### ${h}`, '')
      head = h
    }
    const box = f.status === 'fixed' ? '[x]' : '[ ]'
    lines.push(`- ${box} **${f.id}**${f.unverified ? ' ⚠' : ''} \`${esc(f.location)}\``)
    lines.push(`  - Problem: ${esc(f.problem)}`)
    lines.push(`  - Fix: ${esc(f.fix)}`)
    if (sev !== 'minor' && f.verifyNote) lines.push(`  - Second check${f.was ? ` (was ${f.was})` : ''}: ${esc(f.verifyNote)}`)
    if (f.fixedIn) lines.push(`  - Fixed: ${f.fixedIn}.`)
    if (f.skipped) lines.push(`  - Left open: ${esc(f.skipped)}`)
  }
  lines.push('')
}
lines.push(note('limits'))

writeFileSync(join(ROOT, 'REVIEW.md'), lines.join('\n').replace(/\n{3,}/g, '\n\n'))
writeFileSync(join(ROOT, 'scripts/review/findings.json'), JSON.stringify({ summary: rowStats, findings: flat.map(({ row, rowLabel, lv, ...f }) => ({ ...f, module: row, level: lv })) }, null, 1) + '\n')

// ---------- console ----------
console.log(`files: ${loaded.length} (${loaded.filter((l) => l.verified).length} with a second check); missing ${missing.length}`)
console.log(`critical ${count('critical')}, major ${count('major')}, minor ${count('minor')}; without second check ${unv}`)
for (const s of rowStats) console.log(`${s.module.padEnd(16)} ${String(s.level).padEnd(4)} checked ${String(s.checked).padStart(6)}  C ${String(s.critical).padStart(3)}  M ${String(s.major).padStart(3)}  m ${String(s.minor).padStart(4)}  rate ${(s.rate * 100).toFixed(1).padStart(5)} %  ${s.verdict}`)
// the same item reported from two units (candidates for duplicates)
const seen = new Map<string, Flat[]>()
for (const f of flat) if (f.item && f.severity !== 'minor') seen.set(f.item, [...(seen.get(f.item) ?? []), f])
const dup = [...seen.values()].filter((v) => new Set(v.map((x) => x.unit)).size > 1)
if (dup.length) console.log('same item in two units:', dup.map((v) => v.map((x) => `${x.id}(${x.unit})`).join('+')).join('  '))
if (missing.length) console.log('missing:', missing.join(' '))
if (problems.length) console.log('problems:', problems.join('; '))
