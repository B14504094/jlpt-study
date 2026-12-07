// Cross-checks every furigana reading in the authored content.
//   1. dictionary: is the reading a possible reading of the kanji (JMdict words, KANJIDIC2 single kanji)?
//   2. context: does the kuromoji tokenizer (IPADIC) read the kanji the same way in this sentence?
//   3. numbers with counters: sound changes (いっぽん, さんびゃく, よじ, ついたち …) from counters.ts
//   4. vocabulary: is the headword read in its example the way the entry says?
//   5. style: okurigana inside the braces, 何 read なに / なん against the usual rule
// Run: npx tsx scripts/review/readings.ts < /dev/null
// Output: scripts/review/out/readings.json (everything), readings-*.txt (lists to triage by hand).
import {
  allLeaves, builtVocab, japaneseFragments, jmdict, kanjidic, KANJI, LEVELS, parseMarkup, toHira, tokenizer, writeOut,
  type Group, type Leaf, type Token,
} from './lib.ts'
import { accepted, parseNumber } from './counters.ts'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const isKanjiCh = (c: string) => KANJI.test(c)

// ---------- dictionary index: kanji run → readings it has inside JMdict words ----------
console.log('indexing JMdict …')
const VALID = new Map<string, Set<string>>()
const addValid = (run: string, r: string) => {
  let s = VALID.get(run)
  if (!s) VALID.set(run, (s = new Set()))
  s.add(r)
}
for (const e of jmdict()) {
  for (const k of e.kanji) {
    const form = k.text
    if (!KANJI.test(form)) continue
    const readings = e.kana.filter((x) => x.appliesToKanji.includes('*') || x.appliesToKanji.includes(form)).map((x) => toHira(x.text))
    // split the written form into kanji runs and kana
    const runs: string[] = []
    let re = '^'
    let i = 0
    while (i < form.length) {
      if (isKanjiCh(form[i])) {
        let j = i
        while (j < form.length && isKanjiCh(form[j])) j++
        runs.push(form.slice(i, j))
        re += '(.+?)'
        i = j
      } else {
        re += esc(toHira(form[i]))
        i++
      }
    }
    const rx = new RegExp(re + '$')
    for (const r of readings) {
      const m = rx.exec(r)
      if (!m) continue
      runs.forEach((run, n) => addValid(run, m[n + 1]))
      if (runs.length === 1 && runs[0] === form) addValid(form, r)
    }
  }
}
const KD = kanjidic()
const RENDAKU: Record<string, string> = Object.fromEntries(
  [...'かがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどはばひびふぶへべほぼ'.matchAll(/(.)(.)/g)].map((m) => [m[2], m[1]]),
)
Object.assign(RENDAKU, { ぱ: 'は', ぴ: 'ひ', ぷ: 'ふ', ぺ: 'へ', ぽ: 'ほ' })
function singleReadings(ch: string): Set<string> {
  const k = KD.get(ch)
  const out = new Set<string>()
  if (!k) return out
  for (const on of k.on) {
    out.add(on)
    if (/[くつちき]$/.test(on)) out.add(on.slice(0, -1) + 'っ')
  }
  for (const kun of k.kun) {
    const stem = toHira(kun.replace(/^-|-$/g, '').split('.')[0])
    out.add(stem)
  }
  for (const n of k.nanori) out.add(toHira(n))
  return out
}
const singleCache = new Map<string, Set<string>>()
function partValid(part: string, r: string): boolean {
  if (VALID.get(part)?.has(r)) return true
  const un = RENDAKU[r[0]] ? RENDAKU[r[0]] + r.slice(1) : undefined
  if (un && VALID.get(part)?.has(un)) return true
  if (part.length === 1) {
    let s = singleCache.get(part)
    if (!s) singleCache.set(part, (s = singleReadings(part)))
    if (s.has(r) || (un !== undefined && s.has(un))) return true
  }
  return false
}
/** 'dict' = a JMdict word has this run with this reading; 'compose' = it can be put together from parts; '' = neither */
function dictValid(base: string, r: string): 'dict' | 'compose' | '' {
  if (VALID.get(base)?.has(r)) return 'dict'
  const memo = new Map<string, boolean>()
  const go = (bi: number, ri: number): boolean => {
    if (bi === base.length) return ri === r.length
    if (ri >= r.length) return false
    const key = bi + ',' + ri
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    let ok = false
    for (let be = bi + 1; be <= base.length && !ok; be++) {
      const part = base.slice(bi, be)
      for (let re = ri + 1; re <= r.length && !ok; re++) {
        if (partValid(part, r.slice(ri, re)) && go(be, re)) ok = true
      }
    }
    memo.set(key, ok)
    return ok
  }
  return go(0, 0) ? 'compose' : ''
}

// ---------- tokenizer reading for a group ----------
interface Tok extends Token {
  start: number
  end: number
}
let lastProper = false
function predict(tokens: Tok[], plain: string, g: Group): string | null {
  const cover = tokens.filter((t) => t.start < g.end && t.end > g.start)
  lastProper = cover.some((t) => t.pos_detail_1 === '固有名詞')
  if (!cover.length || cover.some((t) => !t.reading)) return null
  const ts = cover[0].start
  const te = cover[cover.length - 1].end
  const reading = toHira(cover.map((t) => t.reading).join(''))
  let re = '^'
  let capture = 0
  let count = 0
  let i = ts
  while (i < te) {
    if (i === g.start) {
      re += '(.+?)'
      capture = ++count
      i = g.end
    } else if (isKanjiCh(plain[i]) || /[0-9０-９]/.test(plain[i])) {
      let j = i
      while (j < te && j !== g.start && (isKanjiCh(plain[j]) || /[0-9０-９]/.test(plain[j]))) j++
      re += '(.+?)'
      count++
      i = j
    } else {
      re += esc(toHira(plain[i]))
      i++
    }
  }
  const m = new RegExp(re + '$').exec(reading)
  return m ? m[capture] : null
}

// Words that look like number + counter but are not (triaged by hand: the readings below are correct).
const COUNTER_OK = new Set([
  '十分|じゅうぶん', '一時|いっとき', '一月|ひとつき', '一口|ひとくち', '一行|いっこう', '一通|ひととお', '七色|なないろ', '万人|ばんにん',
  '万歳|ばんざい', '五分|ごぶ', '五品|ごしな', '何人|なにじん', '何人|なんぴと', '何分|なにぶん', '何色|なにいろ', '分|ぶん', '分|ぶ',
  '二分|にぶん', '三分|さんぶん', '四分|よんぶん', '六分|ろくぶん', '一人前|いちにんまえ', '一番|いちばん',
])
const NUM = '[0-9０-９〇一二三四五六七八九十百千万]+|何'
const NUM_BASE = new RegExp(`^(${NUM})(.+)$`)
const NUM_ONLY = new RegExp(`^(?:${NUM})$`)

interface Hit {
  kind: string
  level: string
  module: string
  file: string
  id: string
  path: string
  base: string
  rt: string
  expected?: string
  text: string
}
const hits: Hit[] = []
let groupsChecked = 0
let stringsChecked = 0

function checkString(leaf: Leaf, markup: string, tok: { tokenize(t: string): Token[] }): void {
  const { plain, groups } = parseMarkup(markup)
  if (!groups.length) return
  stringsChecked++
  let pos = 0
  const tokens: Tok[] = tok.tokenize(plain).map((t) => {
    const start = pos
    pos += t.surface_form.length
    return { ...t, start, end: pos }
  })
  const push = (kind: string, g: Group, expected?: string) =>
    hits.push({ kind, level: leaf.level, module: leaf.module, file: leaf.file, id: leaf.id, path: leaf.path, base: g.base, rt: g.rt, expected, text: markup })
  groups.forEach((g, gi) => {
    groupsChecked++
    const rt = toHira(g.rt)
    // style: kana inside the base (okurigana belongs outside), except ヶ / 々 and words such as 取り扱い written as one group
    if (/[ぁ-ゖ]/.test(g.base)) push('kana-in-base', g)
    // numbers with counters
    const before = /([0-9０-９]+)$/.exec(plain.slice(0, g.start))?.[1]
    const nm = NUM_BASE.exec(g.base)
    const next = groups[gi + 1]
    const okWord = COUNTER_OK.has(`${g.base}|${rt}`)
    if (before && /^[十百千万億]+$/.test(g.base)) return // 250{万|まん}{円|えん}: a unit after digits
    if (before && !NUM_ONLY.test(g.base) && !okWord) {
      const a = accepted(parseNumber(before), g.base)
      if (a) {
        if (!a.counter.includes(rt) && !a.full.includes(rt)) push('counter', g, `${before}${g.base}: ${a.full.join(' / ')}`)
        // 5{日|いつか}: the reading of the whole expression sits on the counter alone
        else if (a.full.includes(rt) && !(a.counter.includes(rt) && rt !== 'たち')) push('ruby-on-counter', g, `{${before}${g.base}|${rt}}`)
        else if (g.base === '日' && rt === 'たち') push('ruby-on-counter', g, `{${before}${g.base}|ついたち}`)
        return
      }
    }
    if (nm && !(g.base === '何' || NUM_ONLY.test(g.base)) && !okWord) {
      const n = nm[1] === '何' ? NaN : parseNumber(nm[1])
      const a = accepted(n, nm[2])
      if (a) {
        if (!a.full.includes(rt)) push('counter', g, a.full.join(' / '))
        // 一日: ついたち after a month, いちにち otherwise
        else if (g.base === '一日' && (rt === 'いちにち') === /月$/.test(plain.slice(0, g.start))) push('date-or-duration', g, rt === 'いちにち' ? 'ついたち' : 'いちにち')
        return
      }
    }
    if (NUM_ONLY.test(g.base) && g.base !== '何' && next && next.start === g.end && !COUNTER_OK.has(`${next.base}|${toHira(next.rt)}`)) {
      const a = accepted(parseNumber(g.base), next.base)
      if (a) {
        if (!a.number.includes(rt)) push('counter', g, `${g.base}${next.base}: ${a.full.join(' / ')}`)
        else if (!a.counter.includes(toHira(next.rt))) push('counter', next, `${g.base}${next.base}: ${a.full.join(' / ')}`)
        return
      }
    }
    const prev = groups[gi - 1]
    if (prev && prev.end === g.start && NUM_ONLY.test(prev.base) && prev.base !== '何' && accepted(parseNumber(prev.base), g.base)) return
    // 何: なん before だ / です / の / と / で / counters, なに before を / が / も / か / に
    if (g.base === '何') {
      const after = plain.slice(g.end, g.end + 3)
      if (rt === 'なに' && /^(です|だ|でし|の[^で]|て[^も]|という|だか|なら|とな|とか|でも)/.test(after)) push('nani-nan', g, 'なん')
      if (rt === 'なん' && /^(を|が|も[^な]|か[^い月所国]|から|まで|より|やら|しろ|ひとつ)/.test(after)) push('nani-nan', g, 'なに')
    }
    // dictionary and context
    const p = predict(tokens, plain, g)
    if (p === rt) return
    const valid = dictValid(g.base, rt)
    if (!valid) push('not-in-dictionary', g, p ?? undefined)
    else if (p !== null) {
      push('tokenizer-differs', g, p)
      // worth a person's look: the tokenizer's reading is itself a real reading of these kanji (a true heteronym),
      // it is not a name, and it is not one of the cases where the tokenizer is always wrong (日本 にっぽん, 何 なに)
      const fineAlways = (/^日本/.test(g.base) && /^にほん/.test(rt)) || g.base === '何' || (g.base === '私' && rt === 'わたし')
      if (!lastProper && !fineAlways && dictValid(g.base, p)) push('context', g, p)
    }
  })
}

const tok = await tokenizer()
console.log('reading content …')
for (const leaf of allLeaves()) {
  if (leaf.lang === 'ja') checkString(leaf, leaf.value, tok)
  else for (const frag of japaneseFragments(leaf.value, leaf.lang)) if (frag.includes('{')) checkString(leaf, frag, tok)
}

// ---------- vocabulary: the headword's reading inside its example ----------
let vocabChecked = 0
for (const level of LEVELS) {
  for (const v of builtVocab(level)) {
    const ex = v.example
    if (!ex?.furigana || !ex.target) continue
    vocabChecked++
    const { plain, groups } = parseMarkup(ex.furigana)
    const at = plain.indexOf(ex.target)
    if (at < 0) continue
    // kana reading of the target span
    let reading = ''
    let i = at
    const end = at + ex.target.length
    while (i < end) {
      const g = groups.find((x) => x.start <= i && i < x.end)
      if (g) {
        reading += toHira(g.rt)
        i = g.end
      } else {
        reading += toHira(plain[i])
        i++
      }
    }
    const word: string = v.word.replace(/[〜～~]/g, '')
    const wr = toHira(v.reading.replace(/[〜～~]/g, ''))
    const isInflected = v.pos.some((p: string) => /^v|^adj-i/.test(p))
    const stem = isInflected && wr.length > 1 ? wr.slice(0, -1) : wr
    const irregular = /来る$|^くる$|する$|^いい$|^よい$|良い$/.test(word)
    if (!reading.includes(stem) && !irregular) {
      hits.push({
        kind: 'vocab-target-reading', level, module: 'vocab', file: `src/data/vocab/${level.toLowerCase()}.json`, id: v.id, path: 'example',
        base: v.word, rt: v.reading, expected: reading, text: ex.furigana,
      })
    }
  }
}

// ---------- output ----------
const byKind = new Map<string, Hit[]>()
for (const h of hits) byKind.set(h.kind, [...(byKind.get(h.kind) ?? []), h])
console.log(`strings ${stringsChecked}, furigana groups ${groupsChecked}, vocabulary examples ${vocabChecked}`)
for (const [k, list] of byKind) console.log(k.padEnd(24), list.length)
writeOut('readings.json', { stringsChecked, groupsChecked, vocabChecked, hits })

// lists for triage: unique (base, reading, expected) with counts and two examples
for (const [kind, list] of byKind) {
  const buckets = new Map<string, Hit[]>()
  for (const h of list) {
    const key = kind === 'tokenizer-differs' || kind === 'not-in-dictionary' ? `${h.base}\t${h.rt}\t${h.expected ?? ''}` : `${h.base}\t${h.rt}\t${h.expected ?? ''}\t${h.id}${h.path}`
    buckets.set(key, [...(buckets.get(key) ?? []), h])
  }
  const lines = [...buckets.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([key, hs]) => {
      const [base, rt, expected] = key.split('\t')
      const ex = hs.slice(0, 2).map((h) => `${h.level} ${h.id || h.file} :: ${h.text.length > 90 ? h.text.slice(0, 90) + '…' : h.text}`)
      return `${hs.length}\t${base}\t${rt}\t${expected}\n    ${ex.join('\n    ')}`
    })
  writeOut(`readings-${kind}.txt`, lines.join('\n') + '\n')
}

// per-level lists for the hand review: every place where a real alternative reading exists and the tokenizer chose it
const mark = (h: Hit) => h.text.replace(`{${h.base}|${h.rt}}`, `【{${h.base}|${h.rt}}】`)
for (const level of [...LEVELS, 'all']) {
  const list = (byKind.get('context') ?? []).filter((h) => h.level === level)
  if (!list.length) continue
  const lines = list.map((h, i) => `${i + 1}. ${h.file} ${h.id} ${h.path}\n   written ${h.base}=${h.rt}, tokenizer ${h.expected}\n   ${mark(h)}`)
  writeOut(`readings-context-${level}.txt`, lines.join('\n') + '\n')
  console.log(`context list ${level}: ${list.length}`)
}
