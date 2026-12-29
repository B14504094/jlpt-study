/**
 * Step 1 of the vocabulary workflow.
 *
 *   npm run data:import -- n5 [--force] [--verbose]
 *
 * Reads the open JLPT word list (raw/open-anki-jlpt-decks/<level>.csv) and
 * JMdict (raw/jmdict/jmdict-eng-*.json) and writes content/vocab/<level>/base.json
 * with id, word, reading, part of speech and English glosses.
 * Ids are frozen once written: re-running keeps existing ids and appends new words.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseCsv } from './lib/csv.ts'
import { labelled, readLabels } from './lib/labels.ts'
import { CONTENT, RAW, existsSync, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import { LEVELS, POS, type Level, type Pos } from '../src/data/schema.ts'
import { hasKanji } from '../src/lib/furigana.ts'
import { withWordClass, wordClassProblems } from '../src/lib/wordClass.ts'

interface JmForm { common: boolean; text: string; tags: string[]; appliesToKanji?: string[] }
interface JmSense {
  partOfSpeech: string[]
  appliesToKanji: string[]
  appliesToKana: string[]
  misc: string[]
  field?: string[]
  gloss: { text: string }[]
}
interface JmWord { id: string; kanji: JmForm[]; kana: JmForm[]; sense: JmSense[] }
interface JmDict { version: string; dictDate: string; words: JmWord[] }

export interface BaseWord {
  id: string
  word: string
  reading: string
  alt?: string[]
  pos: Pos[]
  /** Set on every verb: 1 = 五段, 2 = 一段, 3 = する / 来る. Derived from `pos`. */
  verbGroup?: 1 | 2 | 3
  /** Set on every adjective. Derived from `pos`. */
  adjType?: 'i' | 'na'
  en: string[]
  /** Meaning given in the JLPT word list (shows which sense is intended). */
  hint: string
  jmdictId?: string
}

interface Override {
  skip?: boolean
  /** false: the row is marked as a prefix / suffix (〜) but is a word of its own. */
  affix?: boolean
  word?: string
  reading?: string
  alt?: string[]
  jmdictId?: string
  en?: string[]
  pos?: Pos[]
}

const level = parseLevel(process.argv[2])
const force = process.argv.includes('--force')
const lv = lower(level)

const STOP = new Set(
  'to a an the of in on at for e g etc is one s or and with by something someone sth sb v t i adj n as from it this that used esp usu abbr hon'.split(' '),
)
const AFFIX_POS = new Set(['ctr', 'suf', 'n-suf', 'pref', 'n-pref', 'prt'])
const RARE_MISC = new Set(['arch', 'obs', 'rare', 'sl', 'vulg', 'derog', 'obsc', 'dated', 'hist', 'poet'])
const WAVE = /[～〜~]/g

function tokens(text: string): Set<string> {
  const out = new Set<string>()
  for (const raw of text.toLowerCase().replace(/[^a-z]+/g, ' ').split(' ')) {
    if (!raw || STOP.has(raw)) continue
    out.add(raw.length > 4 && raw.endsWith('s') ? raw.slice(0, -1) : raw)
  }
  return out
}
function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0
  for (const x of a) if (b.has(x)) n++
  return n
}
/** Drop notes in brackets such as "(する)" or "(〜を)". */
function clean(textIn: string): string {
  return textIn.replace(/[（(][^）)]*[）)]/g, '').trim()
}

function mapPos(tags: string[]): Pos[] {
  const out = new Set<Pos>()
  for (const t of tags) {
    if (t === 'n' || t === 'n-suf' || t === 'n-pref' || t === 'n-adv' || t === 'n-t' || t === 'n-pr') out.add('n')
    else if (t === 'pn') out.add('pn')
    else if (t === 'num') out.add('num')
    else if (t === 'ctr') out.add('ctr')
    else if (t === 'v1' || t === 'v1-s') out.add('v1')
    // vz: 〜ずる verbs (応ずる) are サ変 verbs; they conjugate like 〜じる.
    else if (t === 'vz') out.add('vz')
    else if (t.startsWith('v5')) out.add('v5')
    else if (t === 'vk') out.add('vk')
    else if (t === 'vs' || t === 'vs-i' || t === 'vs-s') out.add('vs')
    else if (t === 'vi') out.add('vi')
    else if (t === 'vt') out.add('vt')
    else if (t === 'adj-i' || t === 'adj-ix') out.add('adj-i')
    else if (t === 'adj-na') out.add('adj-na')
    else if (t === 'adj-no') out.add('adj-no')
    else if (t === 'adj-pn') out.add('adj-pn')
    else if (t === 'adv' || t === 'adv-to') out.add('adv')
    else if (t === 'prt') out.add('prt')
    else if (t === 'conj') out.add('conj')
    else if (t === 'int') out.add('int')
    else if (t === 'exp') out.add('exp')
    else if (t === 'aux' || t === 'aux-v' || t === 'aux-adj' || t === 'cop') out.add('aux')
    else if (t === 'pref') out.add('pref')
    else if (t === 'suf') out.add('suf')
  }
  if (tags.includes('n-suf')) out.add('suf')
  if (tags.includes('n-pref')) out.add('pref')
  return POS.filter((p) => out.has(p))
}

// ---------- load sources ----------
const csvFile = join(RAW, 'open-anki-jlpt-decks', `${lv}.csv`)
const jmDir = join(RAW, 'jmdict')
const jmFile = existsSync(jmDir) ? readdirSync(jmDir).find((f) => /^jmdict-eng-.*\.json$/.test(f)) : undefined
if (!existsSync(csvFile) || !jmFile) {
  console.error('Missing raw sources. See content/README.md ("Getting the sources").')
  process.exit(1)
}
const rows = parseCsv(readFileSync(csvFile, 'utf8')).slice(1)
console.log(`Reading JMdict (${jmFile}) ...`)
const jm = readJson<JmDict>(join(jmDir, jmFile))
const byKanji = new Map<string, JmWord[]>()
const byKana = new Map<string, JmWord[]>()
const byId = new Map<string, JmWord>()
const push = (map: Map<string, JmWord[]>, key: string, w: JmWord) => {
  const list = map.get(key)
  if (list) list.push(w)
  else map.set(key, [w])
}
for (const w of jm.words) {
  byId.set(w.id, w)
  for (const k of w.kanji) push(byKanji, k.text, w)
  for (const k of w.kana) push(byKana, k.text, w)
}

const overridesFile = join(CONTENT, 'vocab', 'overrides.json')
const overrides: Record<string, Override> = existsSync(overridesFile) ? readJson(overridesFile) : {}

const bare = (w: string) => w.replace(WAVE, '')

// Words already used by easier levels are not repeated, nor are other spellings of them.
const taken = new Set<string>()
const takenByEntry = new Map<string, BaseWord[]>()
for (const other of LEVELS.slice(0, LEVELS.indexOf(level))) {
  const f = join(CONTENT, 'vocab', lower(other as Level), 'base.json')
  if (!existsSync(f)) continue
  for (const w of readJson<BaseWord[]>(f)) {
    taken.add(`${bare(w.word)}|${w.reading}`)
    if (w.jmdictId) takenByEntry.set(`${w.jmdictId}|${w.reading}`, [...(takenByEntry.get(`${w.jmdictId}|${w.reading}`) ?? []), w])
  }
}

/** Rare, outdated, irregular or search-only spellings in JMdict. */
const RARE_FORM = new Set(['rK', 'oK', 'iK', 'sK'])
/** The kanji of a spelling, in order: 売り上げ → 売上. */
const skeleton = (w: string) => [...bare(w)].filter((c) => hasKanji(c)).join('')
const isRareForm = (e: JmWord, w: string) => e.kanji.find((k) => k.text === bare(w))?.tags.some((t) => RARE_FORM.has(t)) ?? false
/**
 * Two rows that are the same JMdict entry with the same reading are one word in two spellings
 * (売上 / 売り上げ, 編み物 / あみもの, 馴れる / 慣れる) — unless they use different, ordinary kanji
 * (温かい / 暖かい, 計る / 測る), which the test treats as separate words. Affixes stay apart.
 */
function sameWord(a: Pick<BaseWord, 'word' | 'reading' | 'jmdictId'>, b: Pick<BaseWord, 'word' | 'reading' | 'jmdictId'>): boolean {
  if (!a.jmdictId || a.jmdictId !== b.jmdictId || a.reading !== b.reading) return false
  if (/[～〜~]/.test(a.word) || /[～〜~]/.test(b.word)) return false
  if (!hasKanji(bare(a.word)) || !hasKanji(bare(b.word))) return true
  // Same kanji, or some of them written in kana (手ごろ / 手頃, 日にち / 日日).
  const [short, long] = [skeleton(a.word), skeleton(b.word)].sort((x, y) => x.length - y.length)
  let at = 0
  for (const c of long) if (c === short[at]) at++
  if (at === short.length && short[0] === long[0]) return true
  const e = byId.get(a.jmdictId)
  return !!e && (isRareForm(e, a.word) || isRareForm(e, b.word))
}
/** Lower is the better headword: JMdict's order of spellings, kana when the word is usually written in kana. */
function formRank(e: JmWord | undefined, w: string): number {
  if (!e) return 0
  const i = e.kanji.findIndex((k) => k.text === bare(w))
  if (i < 0) return e.sense[0]?.misc.includes('uk') ? -1 : 50
  return i + (e.kanji[i].tags.some((t) => RARE_FORM.has(t)) ? 100 : 0)
}

const outFile = join(CONTENT, 'vocab', lv, 'base.json')
const previous: BaseWord[] = existsSync(outFile) && !force ? readJson(outFile) : []
const prevIds = new Map(previous.map((w) => [`${w.word}|${w.reading}`, w.id]))
let nextId = previous.reduce((m, w) => Math.max(m, Number(w.id.slice(-4))), 0) + 1

function applies(list: string[] | undefined, form: string | undefined): boolean {
  return !list || list.includes('*') || (form !== undefined && list.includes(form))
}

interface Picked { entry: JmWord; senses: JmSense[]; kanjiForm?: string }

function pick(variants: string[], reading: string, hint: string, affix: boolean, forcedId?: string): Picked | undefined {
  const hintTokens = tokens(hint)
  const candidates: { entry: JmWord; kanjiForm?: string; base: number }[] = []
  if (forcedId && byId.has(forcedId)) {
    const e = byId.get(forcedId)!
    candidates.push({ entry: e, kanjiForm: variants.find((v) => e.kanji.some((k) => k.text === v)), base: 100 })
  } else {
    for (const v of variants) {
      if (!hasKanji(v)) continue
      for (const e of byKanji.get(v) ?? []) {
        const kanaOk = e.kana.some((k) => k.text === reading && applies(k.appliesToKanji, v))
        candidates.push({ entry: e, kanjiForm: v, base: kanaOk ? 10 : 0 })
      }
    }
    if (!candidates.some((c) => c.base >= 10)) {
      for (const e of byKana.get(reading) ?? []) candidates.push({ entry: e, base: hasKanji(variants[0]) ? 1 : 6 })
      if (!hasKanji(variants[0]) && variants[0] !== reading) {
        for (const e of byKana.get(variants[0]) ?? []) candidates.push({ entry: e, base: 6 })
      }
    }
  }
  let best: (Picked & { score: number }) | undefined
  for (const c of candidates) {
    const usable = c.entry.sense.filter(
      (s) => applies(s.appliesToKanji, c.kanjiForm) && (s.appliesToKana.includes('*') || s.appliesToKana.includes(reading)),
    )
    const senses = usable.length ? usable : c.entry.sense
    const scored = senses.map((s, i) => ({
      s,
      n:
        overlap(hintTokens, tokens(s.gloss.map((g) => g.text).join(' '))) +
        (affix && s.partOfSpeech.some((p) => AFFIX_POS.has(p)) ? 2 : 0) -
        (i > 0 && ((s.field?.length ?? 0) > 0 || s.misc.some((m) => RARE_MISC.has(m))) ? 5 : 0),
    }))
    const top = Math.max(...scored.map((x) => x.n))
    const chosen = top > 0 ? scored.filter((x) => x.n === top).slice(0, 2).map((x) => x.s) : [senses[0]]
    const common = c.entry.kana.some((k) => k.text === reading && k.common) || c.entry.kanji.some((k) => k.common)
    const score = c.base + top * 3 + (common ? 2 : 0)
    if (!best || score > best.score) best = { entry: c.entry, senses: chosen, kanjiForm: c.kanjiForm, score }
  }
  return best
}

function glosses(senses: JmSense[]): string[] {
  const out: string[] = []
  senses.forEach((s, i) => {
    for (const g of s.gloss.slice(0, i === 0 ? 3 : 2)) {
      if (out.length < 4 && !out.includes(g.text) && (g.text.length <= 60 || out.length === 0)) out.push(g.text)
    }
  })
  return out
}

const result: BaseWord[] = []
const seen = new Map<string, BaseWord>()
const report = {
  unmatched: [] as string[],
  kanaized: [] as string[],
  merged: [] as string[],
  skipped: [] as string[],
  crossLevel: [] as string[],
}

for (const row of rows) {
  const [expression, readingRaw, hint] = row.map((c) => (c ?? '').trim())
  if (!expression) continue
  const key = `${expression}|${readingRaw}`
  const ov = overrides[key] ?? {}
  if (ov.skip) {
    report.skipped.push(key)
    continue
  }
  const first = clean(expression.split(/[;；]/)[0])
  const affix = ov.affix ?? /[～〜~]/.test(expression)
  const prefixAffix = /^[^～〜~]+[～〜~]$/.test(first)
  const variants = expression
    .split(/\s*[;；]\s*/)
    .map((v) => bare(clean(v)))
    .filter(Boolean)
  const listed = bare(clean(readingRaw.split(/\s*[;；]\s*/)[0]))
  // Some rows give a noun's reading with する added (運動 / うんどうする): drop it unless the word has it too.
  // A verb that itself ends in る (擦る / こする) keeps its reading.
  const reading = ov.reading ?? (listed.length > 2 && listed.endsWith('する') && !variants[0].endsWith('る') ? listed.slice(0, -2) : listed)
  let picked = pick(variants, reading, hint, affix, ov.jmdictId)
  // "コピーする" / "ゆっくりと": look up the bare word when the full form is not an entry.
  for (const tail of ['する', 'と']) {
    if (!picked && variants[0].endsWith(tail) && reading.endsWith(tail)) {
      picked = pick([variants[0].slice(0, -tail.length)], reading.slice(0, -tail.length), hint, affix)
    }
  }

  let word = variants[0]
  let alt = variants.slice(1)
  let en: string[]
  let pos: Pos[]
  if (picked) {
    en = glosses(picked.senses)
    pos = mapPos(picked.senses.flatMap((s) => s.partOfSpeech))
    if (word.endsWith('する') && word.length > 2 && !pos.includes('vs')) pos = [...pos, 'vs']
    const usuallyKana = picked.senses[0].misc.includes('uk')
    if (hasKanji(word) && usuallyKana) {
      alt = variants.filter((v) => hasKanji(v))
      word = reading
      report.kanaized.push(`${expression} → ${reading}`)
    } else if (word.includes('御')) {
      const modern = [word.replace(/御/g, 'ご'), word.replace(/御/g, 'お')].find(
        (f) => picked!.entry.kanji.some((k) => k.text === f) || picked!.entry.kana.some((k) => k.text === f),
      )
      if (modern) {
        report.kanaized.push(`${word} → ${modern}`)
        word = modern
      }
    }
  } else {
    en = hint.split(/\s*[,;]\s*/).filter(Boolean).slice(0, 4)
    pos = ['n']
    report.unmatched.push(`${key} (${hint})`)
  }
  if (ov.word) word = ov.word
  if (ov.alt) alt = ov.alt
  if (ov.en) en = ov.en
  if (ov.pos) pos = ov.pos
  if (pos.length === 0) pos = ['exp']

  // A different word with the same spelling already exists: keep them apart by using the kanji form.
  const clash = seen.get(`${word}|${reading}`)
  if (clash && picked && clash.jmdictId !== picked.entry.id && !ov.word) {
    const kanjiForm = variants.find((v) => hasKanji(v))
    if (kanjiForm) word = kanjiForm
  }
  alt = alt.filter((a) => a !== word)

  const id2 = `${word}|${reading}`
  if (taken.has(id2)) {
    report.crossLevel.push(id2)
    continue
  }
  const entryKey = picked ? `${picked.entry.id}|${reading}` : undefined
  const candidate = { word: affix ? `〜${word}` : word, reading, jmdictId: picked?.entry.id }
  const easier = entryKey ? (takenByEntry.get(entryKey) ?? []).find((w) => sameWord(w, candidate)) : undefined
  if (easier) {
    report.crossLevel.push(`${id2} (another spelling of ${easier.id} ${easier.word})`)
    continue
  }
  const variantOf = entryKey && !ov.word ? result.find((w) => w.jmdictId === picked!.entry.id && sameWord(w, candidate)) : undefined
  if (variantOf && !seen.get(id2)) {
    const better = formRank(picked!.entry, word) < formRank(picked!.entry, variantOf.word)
    const forms = [...new Set([variantOf.word, ...(variantOf.alt ?? []), word, ...alt])]
    if (better) {
      seen.set(id2, variantOf)
      variantOf.word = word
    }
    variantOf.alt = forms.filter((f) => f !== variantOf.word && hasKanji(f))
    if (variantOf.alt.length === 0) delete variantOf.alt
    for (const g of en) if (variantOf.en.length < 4 && !variantOf.en.includes(g)) variantOf.en.push(g)
    if (!variantOf.hint.includes(hint)) variantOf.hint = `${variantOf.hint}; ${hint}`
    report.merged.push(`${key} → ${variantOf.id} (another spelling)`)
    continue
  }
  const dup = seen.get(id2)
  if (dup && (!picked || dup.jmdictId !== picked.entry.id)) {
    report.unmatched.push(`${key} — same spelling as ${dup.id}; add an override in content/vocab/overrides.json`)
    continue
  }
  if (dup) {
    dup.alt = [...new Set([...(dup.alt ?? []), ...alt])]
    if (dup.alt.length === 0) delete dup.alt
    for (const g of en) if (dup.en.length < 4 && !dup.en.includes(g)) dup.en.push(g)
    dup.pos = POS.filter((p) => dup.pos.includes(p) || pos.includes(p))
    if (!dup.hint.includes(hint)) dup.hint = `${dup.hint}; ${hint}`
    report.merged.push(`${key} → ${dup.id}`)
    continue
  }
  const shown = affix ? (prefixAffix ? `${word}〜` : `〜${word}`) : word
  const shownAlt = affix ? alt.map((a) => (prefixAffix ? `${a}〜` : `〜${a}`)) : alt
  const id = prevIds.get(`${shown}|${reading}`) ?? `${lv}-v-${String(nextId++).padStart(4, '0')}`
  const item: BaseWord = { id, word: shown, reading, pos, en, hint }
  if (shownAlt.length) item.alt = shownAlt
  if (picked) item.jmdictId = picked.entry.id
  seen.set(id2, item)
  result.push(item)
}

result.sort((a, b) => a.id.localeCompare(b.id))
// Verb group / adjective type, derived from the part of speech once duplicates are merged and the decided labels are applied.
const labels = readLabels()
const classified = result.map((w) => withWordClass({ ...w, pos: labelled(w, labels) }))
for (const w of classified) {
  for (const p of wordClassProblems(w)) report.unmatched.push(`${w.id} ${w.word}: ${p} — fix "pos" with an override`)
}
writeJson(outFile, classified)
writeJson(join(CONTENT, 'vocab', 'sources.json'), { jmdictVersion: jm.version, jmdictDate: jm.dictDate })

console.log(`\n${level}: ${rows.length} list rows → ${result.length} words → ${outFile}`)
console.log(`  switched to kana / modern form: ${report.kanaized.length}`)
console.log(`  merged duplicates: ${report.merged.length}`)
console.log(`  already in an easier level: ${report.crossLevel.length}`)
console.log(`  skipped by override: ${report.skipped.length}`)
console.log(`  needs attention: ${report.unmatched.length}`)
for (const u of report.unmatched) console.log(`    - ${u}`)
if (process.argv.includes('--verbose')) {
  console.log('\nKana/modern forms:\n  ' + report.kanaized.join('\n  '))
  console.log('\nMerged:\n  ' + report.merged.join('\n  '))
}
