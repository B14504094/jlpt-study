// Review of the conjugation engine (src/lib/conjugate.ts) against independent references.
//
//   1. scripts/review/conj-reference.json  - hand-written forms (written before the engine was read)
//   2. kuromoji / IPADIC                   - verb group, adjective type, and "does this form tokenize back to the word?"
//   3. JMdict                              - part of speech, verb group, transitivity, special conjugation classes
//   4. the drill (src/lib/conjDrill.ts)    - can a multiple-choice distractor be a valid form? is the prompt unambiguous?
//
// Read-only: writes scripts/review/out/conjugation.json (+ two text lists) and prints a summary.
// Run: npx tsx scripts/review/conjugation.ts < /dev/null
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  ADJ_FORMS,
  VERB_FORMS,
  conjugate,
  isUsedForm,
  isVerbGroup,
  type ConjException,
  type ConjForm,
  type ConjGroup,
  type VerbForm,
} from '../../src/lib/conjugate.ts'
import { conjGroupQuestion, conjMcQuestion, conjTypeQuestion, drillable } from '../../src/lib/conjDrill.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import type { VocabItem } from '../../src/data/schema.ts'
import { jmdictFile } from '../lib/jmdict.ts'

// ---------- small helpers ----------

const hasKanji = (s: string) => /[㐀-鿿々]/.test(s)
const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
const bare = (s: string) => s.replace(/〜/g, '')
function count<T>(items: readonly T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const x of items) out[key(x)] = (out[key(x)] ?? 0) + 1
  return out
}

interface Row {
  id: string
  word: string
  reading: string
  ours: string
  other: string
  detail: string
}

// ---------- kuromoji ----------

interface Token {
  surface_form: string
  pos: string
  pos_detail_1: string
  conjugated_type: string
  conjugated_form: string
  basic_form: string
  reading?: string
  word_type: string
}
interface Tokenizer {
  tokenize(text: string): Token[]
}
function loadTokenizer(): Promise<Tokenizer> {
  const require = createRequire(import.meta.url)
  const kuromoji = require('kuromoji') as {
    builder(o: { dicPath: string }): { build(cb: (err: unknown, t: Tokenizer) => void): void }
  }
  return new Promise((resolve, reject) => {
    kuromoji.builder({ dicPath: 'node_modules/kuromoji/dict' }).build((err, t) => (err ? reject(err) : resolve(t)))
  })
}
const tokenCache = new Map<string, Token[]>()
let tk: Tokenizer
function tokens(s: string): Token[] {
  let t = tokenCache.get(s)
  if (!t) {
    t = tk.tokenize(s)
    tokenCache.set(s, t)
  }
  return t
}
const show = (ts: readonly Token[]) =>
  ts.map((t) => `${t.surface_form}[${t.pos}${t.pos_detail_1 !== '*' ? '-' + t.pos_detail_1 : ''}${t.conjugated_type !== '*' ? ' ' + t.conjugated_type : ''}${t.basic_form !== t.surface_form ? ' <' + t.basic_form : ''}${t.word_type === 'UNKNOWN' ? ' UNKNOWN' : ''}]`).join(' ')
const kuroReading = (ts: readonly Token[]) => toHira(ts.map((t) => t.reading ?? t.surface_form).join(''))

type Cls = 1 | 2 | 3 | 'i' | 'na'
function kuroClass(t: Token): Cls | undefined {
  if (t.pos === '動詞') {
    if (t.conjugated_type.startsWith('五段')) return 1
    if (t.conjugated_type.startsWith('一段')) return 2
    if (t.conjugated_type.startsWith('サ変') || t.conjugated_type.startsWith('カ変')) return 3
    return undefined
  }
  if (t.pos === '形容詞') return 'i'
  if (t.pos === '名詞' && t.pos_detail_1 === '形容動詞語幹') return 'na'
  return undefined
}

// ---------- 1. reference ----------

type FormMap = Record<string, string[] | null>
interface RefEntry {
  word: string
  reading: string
  group: ConjGroup
  forms: FormMap
  kana: FormMap
  optional: Record<string, string[]>
  optionalKana: Record<string, string[]>
  nullOk: string[]
  /** other groups to run the same entry with (the vocabulary stores 〜ずる verbs as group 2) */
  alsoGroups?: ConjGroup[]
  note?: string
}
interface RefDiff {
  word: string
  group: ConjGroup
  form: string
  kind: string
  engine: string
  reference: string
}

function compareReference() {
  const ref = JSON.parse(readFileSync('scripts/review/conj-reference.json', 'utf8')) as RefEntry[]
  const hard: RefDiff[] = []
  const soft: RefDiff[] = []
  const missing: RefDiff[] = []
  const suppressed: RefDiff[] = []
  let cells = 0
  let engineResults = 0
  let cellsOk = 0
  for (const e0 of ref) {
    for (const group of [e0.group, ...(e0.alsoGroups ?? [])]) {
      const e = { ...e0, group }
      const forms: readonly ConjForm[] = isVerbGroup(e.group) ? VERB_FORMS : ADJ_FORMS
      for (const form of forms) {
        cells++
        const before = hard.length + soft.length + missing.length
        const raw = conjugate(e.word, e.reading, e.group, form)
        const used = isUsedForm(e.word, form)
        const r = used ? raw : null
        const want = e.forms[form] ?? null
        const wantKana = e.kana[form] ?? null
        const opt = e.optional[form] ?? []
        const optKana = e.optionalKana[form] ?? []
        const refText = want ? want.join(' / ') + (opt.length ? ` (optional: ${opt.join(' / ')})` : '') : `null${opt.length ? ` (tolerated: ${opt.join(' / ')})` : ''}`
        const diff = (kind: string, engine: string): RefDiff => ({ word: e.word, group: e.group, form, kind, engine, reference: refText })
        if (raw && !used) suppressed.push(diff('engine builds the form but isUsedForm() hides it', `${raw.word} (${raw.reading})`))
        if (!r) {
          if (want && !e.nullOk.includes(form)) hard.push(diff('engine returns null, reference has a form', 'null'))
          else cellsOk++
          continue
        }
        engineResults += 1 + r.alt.length
        const all = [{ w: r, main: true }, ...r.alt.map((a) => ({ w: a, main: false }))]
        for (const { w, main } of all) {
          const i = want ? want.indexOf(w.word) : -1
          const j = opt.indexOf(w.word)
          const label = main ? 'main form' : 'alt'
          if (i >= 0) {
            if (wantKana && wantKana[i] !== w.reading) hard.push(diff(`kana of ${label} differs (reference ${wantKana[i]})`, `${w.word} (${w.reading})`))
          } else if (j >= 0) {
            soft.push(diff(want ? `${label} is only an optional / colloquial form in the reference` : `${label} given where the reference says the form is not in real use`, `${w.word} (${w.reading})`))
            if (optKana[j] !== undefined && optKana[j] !== w.reading) hard.push(diff(`kana of ${label} differs (reference ${optKana[j]})`, `${w.word} (${w.reading})`))
          } else {
            hard.push(diff(want ? `${label} is not in the reference list` : `${label} given, reference says the form does not exist`, `${w.word} (${w.reading})`))
          }
        }
        for (const s of want ?? []) {
          if (!all.some((x) => x.w.word === s)) missing.push(diff(`accepted form ${s} missing from engine main + alt`, [r.word, ...r.alt.map((a) => a.word)].join(' / ')))
        }
        if (hard.length + soft.length + missing.length === before) cellsOk++
      }
    }
  }
  return { entries: ref.length, cells, cellsOk, engineResults, hard, soft, missing, suppressed }
}

// ---------- vocabulary ----------

function loadVocab(): VocabItem[] {
  const all: VocabItem[] = []
  for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) all.push(...(JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]))
  return all
}

const CHECK_FORMS: readonly VerbForm[] = ['masu', 'nai', 'te', 'ta', 'ba', 'volitional', 'potential', 'passive', 'causative']

function kuromojiChecks(vocab: readonly VocabItem[]) {
  const verbDisagree: Row[] = []
  const verbHomograph: Row[] = []
  const adjDisagree: Row[] = []
  const vsNotSahen: Row[] = []
  const notJudged: Row[] = []
  const specialClass: Row[] = []
  let verbJudged = 0
  let verbAgree = 0
  let adjJudged = 0
  let adjAgree = 0
  let vsJudged = 0

  const formFailures: Row[] = []
  const formUnjudged: Row[] = []
  const readingDiffers: Row[] = []
  let formsChecked = 0
  let formsOk = 0

  for (const v of vocab) {
    const word = bare(v.word)
    const reading = bare(v.reading)
    const row = (ours: string, other: string, detail: string): Row => ({ id: v.id, word: v.word, reading: v.reading, ours, other, detail })

    // ----- verb group -----
    if (v.verbGroup !== undefined) {
      const isNounSuru = v.verbGroup === 3 && !(word.endsWith('る') && reading.endsWith('る'))
      const ts = tokens(word)
      if (isNounSuru) {
        // a noun that takes する: IPADIC marks these 名詞-サ変接続
        if (ts.length === 1 && ts[0].pos === '名詞' && ts[0].word_type !== 'UNKNOWN') {
          vsJudged++
          if (ts[0].pos_detail_1 !== 'サ変接続') vsNotSahen.push(row('vs (noun + する)', `${ts[0].pos}-${ts[0].pos_detail_1}`, show(ts)))
        } else notJudged.push(row(`group ${v.verbGroup} (noun + する)`, ts.length > 1 ? 'multi-token' : 'not a noun', show(ts)))
      } else {
        const last = ts[ts.length - 1]
        const whole = ts.length === 1 && last.pos === '動詞' && last.basic_form === word
        const compound = ts.length > 1 && last.pos === '動詞' && last.basic_form === last.surface_form && ts.every((t) => t.word_type !== 'UNKNOWN')
        const cls = whole || compound ? kuroClass(last) : undefined
        if (cls === undefined) {
          notJudged.push(row(`group ${v.verbGroup}`, !hasKanji(word) ? 'kana-only' : ts.length > 1 ? 'multi-token' : last.pos !== '動詞' ? 'not a verb' : 'other base form / classical type', show(ts)))
        } else {
          verbJudged++
          if (cls === v.verbGroup) verbAgree++
          else {
            // IPADIC returns one analysis only. Does the engine's ます-form tokenize back to this word in our group?
            const masu = conjugate(word, reading, v.verbGroup, 'masu')
            const m = masu ? tokens(masu.word) : []
            const confirmed = m.some((t) => t.pos === '動詞' && kuroClass(t) === v.verbGroup && (t.basic_form === word || t.basic_form === last.basic_form))
            const r = row(`group ${v.verbGroup}`, `kuromoji ${last.conjugated_type}`, `${show(ts)}; ます-form ${masu?.word}: ${show(m)}`)
            if (confirmed) {
              verbAgree++
              verbHomograph.push(r)
            } else verbDisagree.push(r)
          }
          // special conjugation classes known to IPADIC
          const ct = last.conjugated_type
          const te = conjugate(word, reading, v.verbGroup, 'te')
          const masu = conjugate(word, reading, v.verbGroup, 'masu')
          const imp = conjugate(word, reading, v.verbGroup, 'imperative')
          const pairs: [boolean, ConjException, ConjException | undefined][] = [
            [ct.includes('ワ行ウ音便'), 'tou', te?.exception],
            [ct.includes('カ行促音便'), 'iku', te?.exception],
            [ct.includes('ラ行特殊'), 'honorific', masu?.exception],
            [ct.includes('クレル'), 'kureru', imp?.exception],
          ]
          for (const [kuro, key, got] of pairs) {
            if (kuro !== (got === key)) specialClass.push(row(`engine exception: ${got ?? 'none'}`, `kuromoji ${ct}`, `expected ${kuro ? key : 'no ' + key}; て ${te?.word}, ます ${masu?.word}, 命令 ${imp?.word}`))
          }
        }
      }

      // ----- every checked form of the verb -----
      const dict = conjugate(word, reading, v.verbGroup, 'dict')
      if (dict) {
        const D = tokens(dict.word)
        const dLast = D[D.length - 1]
        const dictKnown = D.every((t) => t.word_type !== 'UNKNOWN') && dLast.basic_form === dLast.surface_form && dLast.pos === '動詞'
        const dictReadingOk = kuroReading(D) === dict.reading
        for (const form of CHECK_FORMS) {
          const r = isUsedForm(dict.word, form) ? conjugate(word, reading, v.verbGroup, form) : null
          if (!r) continue
          formsChecked++
          const F = tokens(r.word)
          const info = `${form}: ${r.word} (${r.reading}) -> ${show(F)}`
          const unknown = F.some((t) => t.word_type === 'UNKNOWN')
          if (!dictKnown) {
            formUnjudged.push(row(`group ${v.verbGroup}`, unknown ? 'dictionary form not analysed; form has an unknown token' : 'dictionary form not analysed as one verb', info))
            continue
          }
          const n = D.length
          const prefixOk = D.slice(0, n - 1).every((t, i) => F[i]?.surface_form === t.surface_form)
          const t = F[n - 1]
          const lemma = dLast.basic_form
          // IPADIC lists 愛する under 愛す and 信ずる under 信じる
          const twins = [lemma, lemma.endsWith('する') ? lemma.slice(0, -2) + 'す' : '', lemma.endsWith('ずる') ? lemma.slice(0, -2) + 'じる' : ''].filter(Boolean)
          let ok = false
          if (prefixOk && t) {
            if (twins.includes(t.basic_form)) ok = true
            else if (form === 'potential' && v.verbGroup === 3 && (t.basic_form === 'できる' || t.basic_form === '出来る')) ok = true
            else if (form === 'potential' && v.verbGroup === 1 && F.length === n && t.pos === '動詞' && t.conjugated_type.startsWith('一段') && t.basic_form === t.surface_form) ok = true
          }
          // 恋する analysed as 恋 + する
          if (!ok && n === 1 && lemma.endsWith('する') && F.length >= 2 && F[0].surface_form === lemma.slice(0, -2) && (F[1].basic_form === 'する' || F[1].basic_form === 'できる')) ok = true
          if (ok) {
            formsOk++
            if (dictReadingOk && kuroReading(F) !== r.reading) readingDiffers.push(row(r.reading, kuroReading(F), info))
            continue
          }
          if (!prefixOk) {
            formUnjudged.push(row(`group ${v.verbGroup}`, 'tokens before the verb differ', info))
            continue
          }
          // classify the failure: all of these classes are tokenizer noise unless the list shows otherwise
          const first = F[n - 1] ?? F[0]
          const kind = unknown
            ? 'unknown token'
            : F.length === 1 && F[0].surface_form === r.word && F[0].pos !== '動詞'
              ? 'lexicalised (the whole form is another dictionary word)'
              : F.length === 1 && F[0].basic_form === r.word
                ? 'lexicalised (the whole form is a dictionary verb of its own)'
                : form === 'potential'
                  ? 'potential verb not in IPADIC'
                  : first.pos === '動詞'
                    ? 'analysed as another verb with the same spelling'
                    : 'mis-segmented (first token is not a verb)'
          formFailures.push(row(`group ${v.verbGroup}`, kind, info))
        }
      }
    }

    // ----- adjective type -----
    if (v.adjType !== undefined) {
      const ts = tokens(word)
      const last = ts[ts.length - 1]
      const cls = ts.length === 1 ? kuroClass(last) : last.pos === '形容詞' && last.basic_form === last.surface_form ? 'i' : last.pos === '名詞' && last.pos_detail_1 === '形容動詞語幹' ? 'na' : undefined
      if (ts.some((t) => t.word_type === 'UNKNOWN')) notJudged.push(row(`adj ${v.adjType}`, 'unknown token', show(ts)))
      else {
        adjJudged++
        if (cls === v.adjType) adjAgree++
        else adjDisagree.push(row(`adj ${v.adjType}`, ts.length === 1 ? `kuromoji ${last.pos}-${last.pos_detail_1}` : 'multi-token', show(ts)))
      }
    }
  }
  return {
    cls: { verbJudged, verbAgree, verbDisagree, verbHomograph, adjJudged, adjAgree, adjDisagree, vsJudged, vsNotSahen, notJudged, specialClass },
    forms: { formsChecked, formsOk, formFailures, formUnjudged, readingDiffers },
  }
}

// ---------- JMdict ----------

interface JmSense {
  partOfSpeech: string[]
  misc?: string[]
}
interface JmWord {
  id: string
  kanji: { text: string; common: boolean; tags: string[] }[]
  kana: { text: string; common: boolean; tags: string[]; appliesToKanji: string[] }[]
  sense: JmSense[]
}

function jmGroups(tags: ReadonlySet<string>): Set<string> {
  const out = new Set<string>()
  for (const t of tags) {
    if (t === 'v1' || t === 'v1-s') out.add('2')
    else if (t.startsWith('v5')) out.add('1')
    else if (t === 'vk' || t === 'vs' || t === 'vs-i' || t === 'vs-s' || t === 'vs-c') out.add('3')
    else if (t === 'vz') out.add('vz')
    else if (t === 'adj-i' || t === 'adj-ix') out.add('i')
    else if (t === 'adj-na') out.add('na')
  }
  return out
}

function jmdictChecks(vocab: readonly VocabItem[]) {
  const file = jmdictFile()
  if (!file) return undefined
  const words = (JSON.parse(readFileSync(file, 'utf8')) as { words: JmWord[] }).words
  const byKanji = new Map<string, JmWord[]>()
  const byKana = new Map<string, JmWord[]>()
  const push = (m: Map<string, JmWord[]>, k: string, e: JmWord) => {
    const l = m.get(k)
    if (l) l.push(e)
    else m.set(k, [e])
  }
  for (const e of words) {
    for (const k of e.kanji) push(byKanji, k.text, e)
    for (const k of e.kana) push(byKana, k.text, e)
  }
  const readingOk = (e: JmWord, written: string, reading: string) =>
    e.kana.some((k) => k.text === reading && (k.appliesToKanji.includes('*') || k.appliesToKanji.includes(written)))
  const posOf = (e: JmWord) => new Set(e.sense.flatMap((s) => s.partOfSpeech))

  function lookup(word: string, reading: string, alt: readonly string[]): { entries: JmWord[]; how: string } {
    if (hasKanji(word) || word !== reading) {
      const hit = (byKanji.get(word) ?? []).filter((e) => readingOk(e, word, reading))
      if (hit.length) return { entries: hit, how: 'written form + reading' }
    }
    const kana = byKana.get(reading) ?? []
    if (word === reading || !hasKanji(word)) {
      const viaAlt = kana.filter((e) => e.kanji.some((k) => alt.includes(k.text)))
      if (viaAlt.length) return { entries: viaAlt, how: 'kana + alt spelling' }
      const kanaOnly = kana.filter((e) => e.kanji.length === 0 || e.sense.some((s) => (s.misc ?? []).includes('uk')))
      if (kanaOnly.length) return { entries: kanaOnly, how: 'kana (usually-kana entries)' }
      if (kana.length) return { entries: kana, how: 'kana (all homophones)' }
    }
    return { entries: [], how: 'not found' }
  }

  const groupDisagree: Row[] = []
  const adjDisagree: Row[] = []
  const zuru: Row[] = []
  const transitivity: Row[] = []
  const special: Row[] = []
  const suruSpecial: Row[] = []
  const notFound: Row[] = []
  const missingClass: Row[] = []
  const homophones: Row[] = []
  const irregularSpelling: Row[] = []
  let matched = 0
  let groupAgree = 0
  let adjAgree = 0
  let transAgree = 0

  for (const v of vocab) {
    let word = bare(v.word)
    let reading = bare(v.reading)
    const row = (ours: string, other: string, detail: string): Row => ({ id: v.id, word: v.word, reading: v.reading, ours, other, detail })
    const conj = v.verbGroup !== undefined || v.adjType !== undefined
    let found = lookup(word, reading, v.alt ?? [])
    let viaSuru = false
    if (!found.entries.length && v.verbGroup === 3 && word.endsWith('する') && reading.endsWith('する')) {
      // 〜する stored as a verb: fall back to the noun entry
      word = word.slice(0, -2)
      reading = reading.slice(0, -2)
      found = lookup(word, reading, [])
      viaSuru = true
    }
    if (!found.entries.length) {
      if (conj) notFound.push(row(v.pos.join(','), 'no JMdict entry with this written form and reading', ''))
      continue
    }
    const perEntry = found.entries.map(posOf)
    const union = new Set(perEntry.flatMap((s) => [...s]))
    const tagText = found.entries.map((e, i) => `${e.kanji[0]?.text ?? e.kana[0].text}: ${[...perEntry[i]].join(',')}`).join(' | ')

    if (!conj) {
      // reverse check: JMdict says it conjugates, we do not (only when there is exactly one clear entry)
      if (found.entries.length === 1 && found.how === 'written form + reading') {
        const g = jmGroups(union)
        if (g.size) missingClass.push(row(v.pos.join(','), [...g].join(','), tagText))
      }
      continue
    }
    matched++

    // the written form itself: JMdict marks irregular okurigana (io), irregular / outdated / rare kanji (iK, oK, rK, sK)
    if (found.how === 'written form + reading') {
      for (const e of found.entries) {
        const k = e.kanji.find((x) => x.text === word)
        const bad = (k?.tags ?? []).filter((t) => ['io', 'iK', 'oK', 'rK', 'sK'].includes(t))
        if (k && bad.length) irregularSpelling.push(row(v.word, `JMdict tags this spelling ${bad.join(',')}`, `usual spelling: ${e.kanji.find((x) => x.tags.length === 0)?.text ?? e.kanji[0].text}`))
      }
    }

    if (v.verbGroup !== undefined) {
      const ok = perEntry.some((s) => jmGroups(s).has(String(v.verbGroup)))
      const isZ = perEntry.some((s) => s.has('vz'))
      if (isZ && v.verbGroup !== 3) zuru.push(row(`pos ${v.pos.join(',')} / group ${v.verbGroup}`, 'JMdict vz (ずる verb, alternative form of -じる verbs)', tagText))
      if (ok) groupAgree++
      else if (!isZ) groupDisagree.push(row(`pos ${v.pos.join(',')} / group ${v.verbGroup}`, `JMdict ${[...jmGroups(union)].join(',') || 'no verb class'}`, `${tagText}  [matched by ${found.how}${viaSuru ? ', noun of する verb' : ''}]`))

      // transitivity
      const ours = new Set(v.pos.filter((p) => p === 'vt' || p === 'vi'))
      const theirs = new Set([...union].filter((p) => p === 'vt' || p === 'vi'))
      const o = [...ours].sort().join('+') || 'none'
      const t = [...theirs].sort().join('+') || 'none'
      let kind = ''
      if (o === t) transAgree++
      else if (ours.size === 1 && theirs.size === 1) kind = 'opposite'
      else if (ours.size === 2 && theirs.size === 1) kind = 'ours has both, JMdict one'
      else if (ours.size === 1 && theirs.size === 2) kind = 'ours has one, JMdict both'
      else if (ours.size === 0) kind = 'ours has neither'
      else kind = 'JMdict has neither'
      if (kind) transitivity.push(row(o, t, `${kind} | ${tagText}  [${found.how}]`))

      // special conjugation classes
      const w0 = bare(v.word)
      const r0 = bare(v.reading)
      const te = conjugate(w0, r0, v.verbGroup, 'te')
      const masu = conjugate(w0, r0, v.verbGroup, 'masu')
      const imp = conjugate(w0, r0, v.verbGroup, 'imperative')
      const nai = conjugate(w0, r0, v.verbGroup, 'nai')
      const pot = conjugate(w0, r0, v.verbGroup, 'potential')
      const anyEntry = (tag: string) => perEntry.some((s) => s.has(tag))
      const checks: [string, boolean, boolean, string][] = [
        ['v5u-s (問う class: うて)', anyEntry('v5u-s'), te?.exception === 'tou', `て ${te?.word}`],
        ['v5k-s (行く class: って)', anyEntry('v5k-s'), te?.exception === 'iku', `て ${te?.word}`],
        ['v5aru (いらっしゃる class)', anyEntry('v5aru'), masu?.exception === 'honorific', `ます ${masu?.word}`],
        ['v5r-i (ある class)', anyEntry('v5r-i'), nai?.exception === 'aru', `ない ${nai?.word}`],
        ['v1-s (くれる class)', anyEntry('v1-s'), imp?.exception === 'kureru', `命令 ${imp?.word}`],
        ['vz (ずる class)', anyEntry('vz'), masu?.exception === 'zuru', `ます ${masu?.word}`],
      ]
      for (const [name, jm, engine, detail] of checks) {
        if (jm !== engine) special.push(row(engine ? 'engine applies the exception' : 'engine conjugates regularly', jm ? `JMdict ${name}` : `JMdict not ${name}`, `${detail} | ${tagText}`))
      }
      if (anyEntry('vs-s')) {
        suruSpecial.push(row(`ない ${nai?.word}, 可能 ${pot?.word ?? 'null'}, 受身 ${conjugate(w0, r0, v.verbGroup, 'passive')?.word}, 命令 ${imp?.word}${imp?.alt.length ? '/' + imp.alt.map((a) => a.word).join('/') : ''}`, 'JMdict vs-s (special する class)', tagText))
      }
    }
    if (v.adjType !== undefined) {
      const ok = perEntry.some((s) => jmGroups(s).has(v.adjType as string))
      if (ok) adjAgree++
      else adjDisagree.push(row(`pos ${v.pos.join(',')} / adj ${v.adjType}`, `JMdict ${[...union].filter((p) => p.startsWith('adj')).join(',') || 'no adjective class'}`, `${tagText}  [matched by ${found.how}]`))
      const ix = perEntry.some((s) => s.has('adj-ix'))
      const past = conjugate(bare(v.word), bare(v.reading), v.adjType, 'past')
      if (ix !== (past?.exception === 'ii')) special.push(row(`past ${past?.word}`, ix ? 'JMdict adj-ix (いい class)' : 'JMdict not adj-ix', tagText))
    }

    // kana-only verbs with a homophone verb in the other group (the multiple-choice prompt shows only the kana)
    if (v.verbGroup !== undefined && v.verbGroup !== 3 && !hasKanji(bare(v.word)) && !v.word.includes('〜')) {
      const others = (byKana.get(bare(v.reading)) ?? [])
        .map((e) => ({ e, g: jmGroups(posOf(e)), common: e.kana.some((k) => k.text === bare(v.reading) && k.common) }))
        .filter((x) => (x.g.has('1') || x.g.has('2')) && !x.g.has(String(v.verbGroup)))
      if (others.length) {
        homophones.push(row(`group ${v.verbGroup}${v.alt?.length ? ' alt ' + v.alt.join('/') : ''}`, others.map((x) => `${x.e.kanji[0]?.text ?? x.e.kana[0].text} (group ${[...x.g].join(',')}${x.common ? ', common' : ''})`).join('; '), others.some((x) => x.common) ? 'has a common homophone' : 'rare homophones only'))
      }
    }
  }
  return { matched, notFound, groupAgree, groupDisagree, zuru, adjAgree, adjDisagree, transAgree, transitivity, special, suruSpecial, missingClass, homophones, irregularSpelling }
}

// ---------- engine survey over the vocabulary ----------

function engineSurvey(vocab: readonly VocabItem[]) {
  const exceptions: Row[] = []
  const oneKanjiSuru: Row[] = []
  const nullForms: Row[] = []
  const odd: Row[] = []
  const altSpellings: Row[] = []
  const potentialCandidates: string[] = []
  const table = (word: string, reading: string, g: ConjGroup, forms: readonly ConjForm[]) =>
    forms
      .map((f) => {
        const r = conjugate(word, reading, g, f)
        return `${f}=${r ? [r.word, ...r.alt.map((a) => a.word)].join('/') : 'null'}`
      })
      .join(' ')
  for (const v of vocab) {
    const word = bare(v.word)
    const reading = bare(v.reading)
    const row = (ours: string, other: string, detail: string): Row => ({ id: v.id, word: v.word, reading: v.reading, ours, other, detail })
    if (v.verbGroup !== undefined) {
      const ex = new Set<string>()
      for (const f of VERB_FORMS) {
        const r = conjugate(word, reading, v.verbGroup, f)
        if (!r && !(f === 'potential')) nullForms.push(row(`group ${v.verbGroup}`, f, 'engine returns null'))
        if (r?.exception) ex.add(r.exception)
      }
      if (ex.size) exceptions.push(row(`group ${v.verbGroup}`, [...ex].join(','), table(word, reading, v.verbGroup, VERB_FORMS)))
      const dict = conjugate(word, reading, v.verbGroup, 'dict')
      if (v.verbGroup === 3 && dict) {
        const base = dict.word.endsWith('する') ? dict.word.slice(0, -2) : ''
        if (base.length === 1 && hasKanji(base)) oneKanjiSuru.push(row(v.pos.join(','), dict.word, table(word, reading, 3, VERB_FORMS)))
      }
      if (v.verbGroup === 2 && !/[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]る$/.test(reading)) odd.push(row('group 2', 'reading does not end in い/え-row + る', table(word, reading, 2, ['masu', 'nai', 'te'])))
      if (v.verbGroup === 1 && /いく$/.test(reading)) odd.push(row('group 1', 'reading ends in いく (engine applies the 行く exception by reading)', table(word, reading, 1, ['masu', 'te', 'ta'])))
      if (v.word.includes('〜')) odd.push(row(`group ${v.verbGroup}`, 'word has 〜', table(word, reading, v.verbGroup, ['masu', 'te'])))
      // intransitive-only verbs: candidates for "no potential form" (non-volitional verbs), for manual screening
      if (v.verbGroup !== 3 && !v.word.includes('〜') && v.pos.includes('vi') && !v.pos.includes('vt')) {
        const p = isUsedForm(word, 'potential') ? conjugate(word, reading, v.verbGroup, 'potential') : null
        if (p) potentialCandidates.push(`${v.level}\t${v.id}\t${v.word}(${v.reading})\t${p.word}`)
      }
    }
    if (v.adjType !== undefined) {
      const ex = new Set<string>()
      for (const f of ADJ_FORMS) {
        const r = conjugate(word, reading, v.adjType, f)
        if (!r) nullForms.push(row(`adj ${v.adjType}`, f, 'engine returns null'))
        if (r?.exception) ex.add(r.exception)
      }
      if (ex.size) exceptions.push(row(`adj ${v.adjType}`, [...ex].join(','), table(word, reading, v.adjType, ADJ_FORMS)))
      if (v.adjType === 'na' && /[なだにのと]$/.test(word)) odd.push(row('adj na', 'dictionary form ends in な / だ / に / の / と', table(word, reading, 'na', ADJ_FORMS)))
      if (v.adjType === 'i' && /いい$/.test(reading)) odd.push(row('adj i', 'reading ends in いい', table(word, reading, 'i', ADJ_FORMS)))
      if (v.verbGroup !== undefined) odd.push(row(`group ${v.verbGroup} + adj ${v.adjType}`, 'both a verb and an adjective', v.pos.join(',')))
    }
    if ((v.verbGroup !== undefined || v.adjType !== undefined) && v.alt?.length && drillable(v)) {
      altSpellings.push(row(v.word, v.alt.join(','), 'typed answers written with the alternative spelling are not in the accept list'))
    }
  }
  return { exceptions, oneKanjiSuru, nullForms, odd, altSpellings, potentialCandidates }
}

// ---------- the drill ----------

const GODAN_A: Record<string, string> = { う: 'わ', く: 'か', ぐ: 'が', す: 'さ', つ: 'た', ぬ: 'な', ぶ: 'ば', む: 'ま', る: 'ら' }

/** Forms that are valid Japanese for this word and form although the engine does not list them (independent of the engine). */
function alsoValid(word: string, group: ConjGroup, form: ConjForm): { form: string; why: string }[] {
  const out: { form: string; why: string }[] = []
  const stem1 = word.slice(0, -1)
  if (group === 2 && !word.endsWith('ずる')) {
    if (form === 'potential') out.push({ form: stem1 + 'れる', why: 'ら抜き potential (colloquial)' })
    if (form === 'causative') out.push({ form: stem1 + 'さす', why: 'short causative' })
    if (form === 'causativePassive') out.push({ form: stem1 + 'さされる', why: 'short causative-passive' })
    if (form === 'imperative') out.push({ form: stem1 + 'よ', why: 'written imperative' }, { form: stem1 + 'ろ', why: 'imperative in ろ' })
  } else if (group === 1) {
    const a = GODAN_A[word.slice(-1)]
    if (a) {
      if (form === 'potential') out.push({ form: stem1 + a + 'れる', why: 'older potential with れる (same string as the passive)' })
      if (form === 'causative') out.push({ form: stem1 + a + 'す', why: 'short causative' })
      if (form === 'causativePassive') out.push({ form: stem1 + a + 'せられる', why: 'long causative-passive' }, { form: stem1 + a + 'される', why: 'short causative-passive' })
    }
  } else if (group === 3) {
    if (word.endsWith('来る') || word.endsWith('くる')) {
      if (form === 'potential') out.push({ form: word.slice(0, -1) + 'れる', why: 'ら抜き potential (colloquial)' })
    } else {
      const base = word.endsWith('する') ? word.slice(0, -2) : word
      if (form === 'imperative') out.push({ form: base + 'せよ', why: 'written imperative' }, { form: base + 'しろ', why: 'imperative' })
      if (form === 'causative') out.push({ form: base + 'さす', why: 'short causative' })
      if (form === 'passive') out.push({ form: base + 'せられる', why: 'older passive (standard for one-kanji する verbs)' })
    }
  } else if (group === 'na' || group === 'noun') {
    if (form === 'negative') out.push({ form: word + 'でない', why: 'written negative' }, { form: word + 'ではない', why: 'negative' }, { form: word + 'じゃない', why: 'negative' })
    if (form === 'pastNegative') out.push({ form: word + 'でなかった', why: 'written past negative' })
  }
  return out
}

function parseFuri(markup: string): { word: string; reading: string } {
  return { word: markup.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, '$1'), reading: markup.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, '$2') }
}

function drillAudit(vocab: readonly VocabItem[], homophoneIds: ReadonlySet<string>) {
  const validDistractor: Row[] = []
  const structural: Row[] = []
  const homophoneDistractor: Row[] = []
  const patterns = new Map<string, { n: number; lemmaOk: number; examples: string[] }>()
  const noMc: Row[] = []
  let mc = 0
  let typed = 0
  let vsSeen = 0
  let mcWithHint = 0
  let groupQuestions = 0
  let groupWithHint = 0
  for (const v of vocab) {
    const c = drillable(v)
    if (!c) continue
    const isNounSuru = c.group === 3 && c.word !== 'する' && c.word.endsWith('する') && !/^.する$/.test(c.word)
    if (isNounSuru && vsSeen++ % 12 !== 0) continue // noun + する all behave alike: sample them
    const forms: readonly ConjForm[] = isVerbGroup(c.group) ? VERB_FORMS : ADJ_FORMS
    const engineForms = new Map<string, string>()
    for (const f of forms) {
      const r = conjugate(c.word, c.reading, c.group, f)
      if (r) for (const w of [r, ...r.alt]) engineForms.set(w.word, f)
    }
    const gq = conjGroupQuestion(v, c)
    if (gq) {
      groupQuestions++
      if (gq.hint) groupWithHint++
    }
    for (const form of forms) {
      const row = (ours: string, other: string, detail: string): Row => ({ id: v.id, word: c.word, reading: c.reading, ours, other, detail })
      const tq = conjTypeQuestion(v, c, form)
      if (tq) typed++
      let made = false
      for (const seed of [1, 2, 3]) {
        const q = conjMcQuestion(v, c, form, mulberry32(seed * 7919 + typed))
        if (!q) continue
        made = true
        mc++
        if (q.hint) mcWithHint++
        const opts = q.options.map((o) => (o.t === 'ja' ? parseFuri(o.furi) : { word: '?', reading: '?' }))
        const answer = opts[q.answer]
        const engine = conjugate(c.word, c.reading, c.group, form)
        if (opts.length !== 4 || new Set(opts.map((o) => o.word)).size !== 4) structural.push(row(form, 'options are not 4 distinct strings', opts.map((o) => o.word).join(' | ')))
        if (!engine || (answer.word !== engine.word && answer.word !== engine.reading)) structural.push(row(form, 'answer option is not the engine form', `${answer.word} vs ${engine?.word}`))
        const valid = alsoValid(c.word, c.group, form)
        // the same kana in the other verb group (いる: 居る / 要る)
        const twin = homophoneIds.has(v.id) && (c.group === 1 || c.group === 2) ? conjugate(c.word, c.reading, c.group === 1 ? 2 : 1, form) : null
        opts.forEach((o, i) => {
          if (i === q.answer) return
          const hit = valid.find((x) => x.form === o.word)
          if (hit) validDistractor.push(row(form, o.word, `${hit.why}; answer ${answer.word}; options ${opts.map((x) => x.word).join(' | ')}`))
          if (twin && [twin, ...twin.alt].some((w) => w.word === o.word)) homophoneDistractor.push(row(form, o.word, `correct ${form} of the homophone verb in the other group; answer ${answer.word}; options ${opts.map((x) => x.word).join(' | ')}`))
          if (engine && [engine, ...engine.alt].some((w) => w.word === o.word || w.reading === o.reading)) structural.push(row(form, 'distractor equals the answer or an accepted alternative', o.word))
          // classify the wrong form by how it differs from the dictionary form
          const other = engineForms.get(o.word)
          let cp = 0
          while (cp < c.word.length && cp < o.word.length && c.word[cp] === o.word[cp]) cp++
          const key = other ? `${c.group}|${form}|real form (${other})` : `${c.group}|${form}|〜${c.word.slice(cp)} → 〜${o.word.slice(cp)}`
          const p = patterns.get(key) ?? { n: 0, lemmaOk: 0, examples: [] }
          p.n++
          if (!other) {
            const ts = tokens(o.word)
            if (ts.every((t) => t.word_type !== 'UNKNOWN') && ts[0].basic_form === c.word && ts.length <= 3) p.lemmaOk++
          }
          if (p.examples.length < 3 && !p.examples.includes(`${c.word}→${o.word}`)) p.examples.push(`${c.word}→${o.word}`)
          patterns.set(key, p)
        })
      }
      if (!made && tq) noMc.push(row(form, 'no multiple-choice question can be built (fewer than 3 distractors)', ''))
    }
  }
  const patternList = [...patterns.entries()].map(([key, p]) => ({ key, ...p })).sort((a, b) => a.key.localeCompare(b.key, 'ja'))
  return { mc, typed, mcWithHint, groupQuestions, groupWithHint, validDistractor, homophoneDistractor, structural, noMc, patterns: patternList }
}

// ---------- main ----------

function head(title: string) {
  console.log(`\n=== ${title} ===`)
}
function list(rows: readonly Row[], max = 40) {
  for (const r of rows.slice(0, max)) console.log(`  ${r.id} ${r.word}(${r.reading})  ours: ${r.ours}  other: ${r.other}${r.detail ? '  | ' + r.detail : ''}`)
  if (rows.length > max) console.log(`  … ${rows.length - max} more (see scripts/review/out/conjugation.json)`)
}

async function main() {
  tk = await loadTokenizer()
  const vocab = loadVocab()
  const conjWords = vocab.filter((v) => v.verbGroup !== undefined || v.adjType !== undefined)

  const reference = compareReference()
  head('1. reference list')
  console.log(`entries ${reference.entries}, cells ${reference.cells} (identical or acceptable: ${reference.cellsOk}), engine results compared ${reference.engineResults}`)
  console.log(`hard mismatches ${reference.hard.length}, soft (optional / tolerated) ${reference.soft.length}, accepted forms missing ${reference.missing.length}, hidden by isUsedForm ${reference.suppressed.length}`)
  for (const d of reference.hard) console.log(`  HARD  ${d.word} [${d.group}] ${d.form}: ${d.kind}: engine ${d.engine}; reference ${d.reference}`)
  for (const d of reference.missing) console.log(`  MISS  ${d.word} [${d.group}] ${d.form}: ${d.kind}: engine ${d.engine}; reference ${d.reference}`)
  for (const d of reference.soft) console.log(`  SOFT  ${d.word} [${d.group}] ${d.form}: ${d.kind}: engine ${d.engine}; reference ${d.reference}`)

  const kuro = kuromojiChecks(vocab)
  head('2a. verb group / adjective type vs kuromoji (IPADIC)')
  console.log(`verbs judged ${kuro.cls.verbJudged}: agree ${kuro.cls.verbAgree} (of which ${kuro.cls.verbHomograph.length} only after the ます-form check: homographs), disagree ${kuro.cls.verbDisagree.length}`)
  list(kuro.cls.verbDisagree, 60)
  console.log(`adjectives judged ${kuro.cls.adjJudged}: agree ${kuro.cls.adjAgree}, differ ${kuro.cls.adjDisagree.length}`, count(kuro.cls.adjDisagree, (r) => `${r.ours} / ${r.other}`))
  console.log(`not judged ${kuro.cls.notJudged.length}`, count(kuro.cls.notJudged, (r) => r.other))
  console.log(`noun + する: judged ${kuro.cls.vsJudged}, not 名詞-サ変接続 in IPADIC ${kuro.cls.vsNotSahen.length}`)
  console.log('special conjugation classes (kuromoji vs engine exceptions):')
  list(kuro.cls.specialClass, 40)
  head('2b. engine forms tokenized')
  console.log(`forms checked ${kuro.forms.formsChecked}, ok ${kuro.forms.formsOk}, failures ${kuro.forms.formFailures.length}, not judged ${kuro.forms.formUnjudged.length}, reading differs ${kuro.forms.readingDiffers.length}`)
  console.log('failures by kind:', count(kuro.forms.formFailures, (r) => r.other))

  const jm = jmdictChecks(vocab)
  head('2c. JMdict')
  if (jm) {
    console.log(`words matched ${jm.matched}, not found ${jm.notFound.length}`)
    console.log(`verb group: agree ${jm.groupAgree}, disagree ${jm.groupDisagree.length}, ずる verbs (vz) stored as another class ${jm.zuru.length}`)
    list(jm.groupDisagree, 60)
    list(jm.zuru, 20)
    console.log(`adjective type: agree ${jm.adjAgree}, disagree ${jm.adjDisagree.length}`)
    list(jm.adjDisagree, 60)
    console.log(`transitivity: agree ${jm.transAgree}, differ ${jm.transitivity.length}`, count(jm.transitivity, (r) => r.detail.split(' | ')[0]))
    list(jm.transitivity.filter((r) => !r.detail.startsWith('ours has one')), 20)
    console.log(`special classes: engine exception vs JMdict class mismatches ${jm.special.length}; vs-s verbs ${jm.suruSpecial.length}`)
    list(jm.special, 20)
    console.log(`JMdict has a verb / adjective class, vocabulary has none: ${jm.missingClass.length}`, count(jm.missingClass, (r) => r.other))
    console.log(`kana-only verbs with a homophone verb in the other group: ${jm.homophones.length}`, count(jm.homophones, (r) => r.detail))
    list(jm.homophones.filter((r) => r.detail === 'has a common homophone'), 30)
    console.log(`written forms JMdict marks irregular / rare: ${jm.irregularSpelling.length}`)
    list(jm.irregularSpelling, 40)
  } else console.log('JMdict file not found in raw/jmdict')

  const survey = engineSurvey(vocab)
  head('3. engine survey over the vocabulary')
  console.log(`exceptions applied to ${survey.exceptions.length} words`, count(survey.exceptions, (r) => r.other))
  console.log(`one kanji + する: ${survey.oneKanjiSuru.length}; null forms: ${survey.nullForms.length}; odd shapes: ${survey.odd.length}; drillable words with alt spellings: ${survey.altSpellings.length}; vi-only verbs with a built potential: ${survey.potentialCandidates.length}`)

  const homophoneIds = new Set((jm?.homophones ?? []).filter((r) => r.detail === 'has a common homophone').map((r) => r.id))
  const drill = drillAudit(vocab, homophoneIds)
  head('4. drill')
  console.log(`typed questions ${drill.typed}, multiple-choice questions built ${drill.mc} (with a meaning hint: ${drill.mcWithHint}), group questions ${drill.groupQuestions} (with a hint: ${drill.groupWithHint})`)
  console.log(`distractors that are valid forms: ${drill.validDistractor.length}`, count(drill.validDistractor, (r) => `${r.ours}: ${r.detail.split(';')[0]}`))
  console.log(`distractors that are the correct form of a kana homophone: ${drill.homophoneDistractor.length}`, count(drill.homophoneDistractor, (r) => r.word))
  console.log(`structural problems: ${drill.structural.length}; forms with a typed question but no multiple choice: ${drill.noMc.length}`)

  const result = {
    summary: {
      referenceEntries: reference.entries,
      referenceCells: reference.cells,
      referenceCellsOk: reference.cellsOk,
      referenceEngineResults: reference.engineResults,
      referenceHard: reference.hard.length,
      referenceSoft: reference.soft.length,
      referenceMissing: reference.missing.length,
      vocabularyWordsChecked: conjWords.length,
      verbs: vocab.filter((v) => v.verbGroup !== undefined).length,
      adjectives: vocab.filter((v) => v.adjType !== undefined).length,
      kuromojiVerbsJudged: kuro.cls.verbJudged,
      kuromojiVerbDisagree: kuro.cls.verbDisagree.length,
      kuromojiAdjJudged: kuro.cls.adjJudged,
      kuromojiAdjDiffer: kuro.cls.adjDisagree.length,
      kuromojiNotJudged: kuro.cls.notJudged.length,
      kuromojiVsNotSahen: kuro.cls.vsNotSahen.length,
      formsTokenized: kuro.forms.formsChecked,
      formsOk: kuro.forms.formsOk,
      formFailures: kuro.forms.formFailures.length,
      formUnjudged: kuro.forms.formUnjudged.length,
      jmdictMatched: jm?.matched ?? 0,
      jmdictGroupDisagree: jm?.groupDisagree.length ?? 0,
      jmdictZuru: jm?.zuru.length ?? 0,
      jmdictAdjDisagree: jm?.adjDisagree.length ?? 0,
      jmdictTransitivityDiffer: jm?.transitivity.length ?? 0,
      jmdictTransitivityByKind: count(jm?.transitivity ?? [], (r) => r.detail.split(' | ')[0]),
      jmdictMissingClass: jm?.missingClass.length ?? 0,
      drillTypedQuestions: drill.typed,
      drillMcQuestions: drill.mc,
      drillValidDistractors: drill.validDistractor.length,
      drillHomophoneDistractors: drill.homophoneDistractor.length,
    },
    reference,
    kuromoji: kuro,
    jmdict: jm,
    survey,
    drill,
  }
  mkdirSync('scripts/review/out', { recursive: true })
  writeFileSync('scripts/review/out/conjugation.json', JSON.stringify(result, null, 1) + '\n')
  writeFileSync(
    'scripts/review/out/conjugation-form-failures.txt',
    kuro.forms.formFailures.map((r) => `${r.other}\t${r.id}\t${r.word}(${r.reading})\t${r.ours}\t${r.detail}`).sort().join('\n') + '\n',
  )
  writeFileSync('scripts/review/out/conjugation-potential-candidates.txt', 'level\tid\tword\tpotential built by the engine (intransitive-only verbs: screen for non-volitional verbs)\n' + survey.potentialCandidates.join('\n') + '\n')
  console.log('\nwritten: scripts/review/out/conjugation.json, conjugation-form-failures.txt, conjugation-potential-candidates.txt')
  console.log(result.summary)
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
