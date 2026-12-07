// Builds scripts/review/conj-reference.json from the hand-written scripts/review/conj-reference.src.json.
// The only thing it adds is the kana column: the written prefix (kanji) of every form is replaced by its kana
// prefix ("stem"). No conjugation rule lives here - every form is written by hand in the source file.
// Run: npx tsx scripts/review/build-conj-reference.ts < /dev/null
import { readFileSync, writeFileSync } from 'node:fs'

type FormMap = Record<string, string[] | null>
interface Src {
  word: string
  reading: string
  group: 1 | 2 | 3 | 'i' | 'na' | 'noun'
  stem?: [string, string]
  forms: FormMap
  kana?: FormMap
  optional?: Record<string, string[]>
  optionalKana?: Record<string, string[]>
  nullOk?: string[]
  alsoGroups?: (1 | 2 | 3)[]
  note?: string
}

const VERB_FORMS = ['masu', 'dict', 'nai', 'nakatta', 'te', 'ta', 'potential', 'volitional', 'ba', 'tara', 'imperative', 'prohibitive', 'passive', 'causative', 'causativePassive']
const ADJ_FORMS = ['present', 'past', 'negative', 'pastNegative', 'te', 'adverb']

const src = JSON.parse(readFileSync('scripts/review/conj-reference.src.json', 'utf8')) as { entries: Src[] }
const problems: string[] = []
const hasKanji = (s: string) => /[㐀-鿿々]/.test(s)

function toKana(e: Src, s: string): string {
  if (!e.stem) throw new Error(`${e.word}: no stem and no explicit kana`)
  const [w, k] = e.stem
  if (!s.startsWith(w)) {
    problems.push(`${e.word}: form ${s} does not start with stem ${w}`)
    return s
  }
  const out = k + s.slice(w.length)
  if (hasKanji(out)) problems.push(`${e.word}: kana form ${out} still has kanji`)
  return out
}

let cells = 0
const out = src.entries.map((e) => {
  const expected = typeof e.group === 'number' ? VERB_FORMS : ADJ_FORMS
  for (const f of expected) if (!(f in e.forms)) problems.push(`${e.word}: missing form ${f}`)
  for (const f of Object.keys(e.forms)) if (!expected.includes(f)) problems.push(`${e.word}: unexpected form ${f}`)
  for (const f of [...Object.keys(e.optional ?? {}), ...(e.nullOk ?? [])]) if (!expected.includes(f)) problems.push(`${e.word}: unexpected optional/nullOk form ${f}`)

  const kana: FormMap = {}
  for (const f of expected) {
    const v = e.forms[f]
    if (v === null || v === undefined) {
      kana[f] = null
      cells++
      continue
    }
    cells++
    kana[f] = e.kana ? (e.kana[f] ?? null) : v.map((s) => toKana(e, s))
    if (e.kana && (!e.kana[f] || e.kana[f]!.length !== v.length)) problems.push(`${e.word}: explicit kana for ${f} does not match the written list`)
  }
  const optionalKana: Record<string, string[]> = {}
  for (const [f, list] of Object.entries(e.optional ?? {})) {
    optionalKana[f] = e.optionalKana?.[f] ?? (e.kana ? [] : list.map((s) => toKana(e, s)))
    if (e.kana && !e.optionalKana?.[f]) problems.push(`${e.word}: optional ${f} needs explicit optionalKana`)
  }
  // dictionary-form sanity: the first dict/present form must be the word itself (adjectives な/noun: word + だ)
  const base = typeof e.group === 'number' ? e.forms.dict?.[0] : e.forms.present?.[0]
  const want = e.group === 'na' || e.group === 'noun' ? e.word + 'だ' : e.word
  if (base !== want) problems.push(`${e.word}: dictionary cell is ${base}, expected ${want}`)
  const baseKana = typeof e.group === 'number' ? kana.dict?.[0] : kana.present?.[0]
  const wantKana = e.group === 'na' || e.group === 'noun' ? e.reading + 'だ' : e.reading
  if (baseKana !== wantKana) problems.push(`${e.word}: dictionary kana is ${baseKana}, expected ${wantKana}`)

  return {
    word: e.word,
    reading: e.reading,
    group: e.group,
    forms: e.forms,
    kana,
    optional: e.optional ?? {},
    optionalKana,
    nullOk: e.nullOk ?? [],
    ...(e.alsoGroups ? { alsoGroups: e.alsoGroups } : {}),
    ...(e.note ? { note: e.note } : {}),
  }
})

const seen = new Set<string>()
for (const e of out) {
  const key = `${e.word}|${e.reading}|${e.group}`
  if (seen.has(key)) problems.push(`duplicate entry ${key}`)
  seen.add(key)
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
writeFileSync('scripts/review/conj-reference.json', JSON.stringify(out, null, 1) + '\n')
console.log(`conj-reference.json: ${out.length} entries, ${cells} form cells`)
