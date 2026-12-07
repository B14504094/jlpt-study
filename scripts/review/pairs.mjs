// Triage helper: from out/questions.json, list the word pairs whose shown meanings are close enough
// that a meaning question (word → meaning, meaning → word, listening) with both has two right answers.
//   node scripts/review/pairs.mjs <level> [mode] [start] [count]
// mode: first = first glosses equal (en or zh) · subset = every gloss of one side is among the other's
//       seen  = pairs that were actually drawn together in a generated question · all
import { readFileSync } from 'node:fs'

const [lv = 'N5', mode = 'first', start = '0', count = '400'] = process.argv.slice(2)
const j = JSON.parse(readFileSync(new URL('./out/questions.json', import.meta.url), 'utf8'))
const pairs = j.vocabPossiblyAlsoCorrectPairs[lv]

const normEn = (g) =>
  g
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.,:!?"…]/g, ' ')
    .replace(/^\s*(to be|to|a|an|the)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
const normZh = (g) =>
  g
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[，。、：！？…．·\s「」『』～〜~]/g, '')
    .replace(/的$/, '')
    .replace(/地$/, '')
    .trim()

const split = (meaning) => {
  const [en = '', zh = ''] = meaning.split('｜')
  return {
    en: en.split(';').map(normEn).filter(Boolean),
    zh: zh.split(/[；、]/).map(normZh).filter(Boolean),
    rawEn: en,
    rawZh: zh,
  }
}

const seen = new Set()
const out = []
for (const p of pairs) {
  const a = split(p.targetMeaning)
  const b = split(p.distractorMeaning)
  const firstEn = a.en[0] && a.en[0] === b.en[0]
  const firstZh = a.zh[0] && a.zh[0] === b.zh[0]
  const sub = (x, y) => x.length > 0 && x.every((g) => y.includes(g))
  const subset = sub(a.en, b.en) || sub(b.en, a.en) || sub(a.zh, b.zh) || sub(b.zh, a.zh)
  const keep =
    mode === 'all' ||
    (mode === 'first' && (firstEn || firstZh)) ||
    (mode === 'subset' && subset) ||
    (mode === 'both' && firstEn && firstZh) ||
    (mode === 'seen' && p.seenInGenerated.length > 0)
  if (!keep) continue
  const ids = [p.target.split(' ')[0], p.distractor.split(' ')[0]].sort().join('|')
  if (seen.has(ids)) continue
  seen.add(ids)
  out.push({ p, a, b, firstEn, firstZh, subset })
}
console.log(`${lv} ${mode}: ${out.length} unordered pair(s) of ${pairs.length} ordered candidates`)
for (const { p, a, b, firstEn, firstZh, subset } of out.slice(Number(start), Number(start) + Number(count))) {
  const flags = `${firstEn ? 'E' : '-'}${firstZh ? 'Z' : '-'}${subset ? 'S' : '-'}${p.contextEligible ? 'C' : '-'}${p.seenInGenerated.length ? '!' : '-'}`
  console.log(
    `${flags} ${p.target.replace(/^n\d-v-/, '')} = ${a.rawEn.slice(0, 48)}｜${a.rawZh.slice(0, 16)}  <>  ${p.distractor.replace(/^n\d-v-/, '')} = ${b.rawEn.slice(0, 48)}｜${b.rawZh.slice(0, 16)}`,
  )
}
