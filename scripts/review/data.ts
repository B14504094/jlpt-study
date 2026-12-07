// Data cross-checks against the dictionaries and across levels.
//   vocabulary: every word + reading exists in JMdict; duplicates within and across levels; glosses that repeat
//   kanji: stroke counts against KANJIDIC2 and the KanjiVG stroke data; Taiwan forms against OpenCC; duplicates
//   links: every id that content refers to exists (similar, refs, usage words, stems, compounds, path steps)
//   duplicates: the same Japanese sentence used for two different items
//   level fit: words of a harder level inside easier levels' sentences (kuromoji lemmas against the word lists)
// Run: npx tsx scripts/review/data.ts < /dev/null
import * as OpenCC from 'opencc-js'
import {
  allLeaves, builtGrammar, builtKanji, builtVocab, jmIndex, kanjidic, KANJI, LEVELS, parseMarkup, rank, readJson, readingsOf, ROOT, join,
  toHira, tokenizer, writeOut, existsSync,
} from './lib.ts'

interface Hit {
  kind: string
  level: string
  id: string
  detail: string
}
const hits: Hit[] = []
const add = (kind: string, level: string, id: string, detail: string) => hits.push({ kind, level, id, detail })

// ---------- vocabulary ----------
const { byKanji, byKana } = jmIndex()
const vocab = new Map<string, any>()
const seen = new Map<string, string[]>()
const byWord = new Map<string, { level: string; id: string }[]>()
let vocabCount = 0
for (const level of LEVELS) {
  for (const v of builtVocab(level)) {
    vocabCount++
    vocab.set(v.id, v)
    const word: string = v.word.replace(/[〜～~]/g, '')
    const reading = toHira(v.reading.replace(/[〜～~]/g, ''))
    const key = `${word}|${reading}`
    seen.set(key, [...(seen.get(key) ?? []), v.id])
    for (const w of [word, ...(v.alt ?? []).map((a: string) => a.replace(/[〜～~]/g, ''))]) byWord.set(w, [...(byWord.get(w) ?? []), { level, id: v.id }])
    // JMdict
    const forms = [word, ...(v.alt ?? []).map((a: string) => a.replace(/[〜～~]/g, ''))]
    let found = false
    let formKnown = false
    for (const f of forms) {
      const entries = KANJI.test(f) ? byKanji.get(f) : byKana.get(f)
      if (!entries) continue
      formKnown = true
      if (!KANJI.test(f)) {
        if (toHira(f) === reading || entries.length) found = true
      } else if (entries.some((e) => readingsOf(e, f).some((r) => toHira(r) === reading))) found = true
    }
    if (!found && !byKana.get(v.reading) && !formKnown) add('vocab-not-in-jmdict', level, v.id, `${v.word} 【${v.reading}】`)
    else if (!found && formKnown && KANJI.test(word)) {
      const rs = [...new Set((byKanji.get(word) ?? []).flatMap((e) => readingsOf(e, word)))]
      if (rs.length) add('vocab-reading-not-in-jmdict', level, v.id, `${v.word} 【${v.reading}】 — JMdict: ${rs.join('、')}`)
    }
    // glosses
    const zhs: string[] = v.meanings?.zhHant ?? []
    if (new Set(zhs).size !== zhs.length) add('vocab-duplicate-gloss', level, v.id, zhs.join(' / '))
    if (zhs.some((z) => /[A-Za-z]{2,}/.test(z))) add('vocab-latin-in-zh', level, v.id, zhs.join(' / '))
    if (!v.example) add('vocab-no-example', level, v.id, v.word)
  }
}
for (const [key, ids] of seen) if (ids.length > 1) add('vocab-duplicate', ids.map((i) => i.slice(0, 2).toUpperCase()).join('+'), ids.join(' '), key)

// ---------- kanji ----------
const kd = kanjidic()
const jp2tw = OpenCC.Converter({ from: 'jp', to: 'tw' })
const kanjiSeen = new Map<string, string[]>()
const kanjiLevel = new Map<string, string>()
let kanjiCount = 0
for (const level of LEVELS) {
  const file = builtKanji(level)
  const strokes = readJson<Record<string, string[]>>(join(ROOT, 'src', 'data', 'strokes', `${level.toLowerCase()}.json`))
  for (const k of file.kanji) {
    kanjiCount++
    kanjiSeen.set(k.char, [...(kanjiSeen.get(k.char) ?? []), k.id])
    kanjiLevel.set(k.char, level)
    const ref = kd.get(k.char)
    if (!ref) add('kanji-not-in-kanjidic', level, k.id, k.char)
    else {
      if (ref.strokes !== k.strokes) add('kanji-stroke-count', level, k.id, `${k.char}: site ${k.strokes}, KANJIDIC2 ${ref.strokes}`)
      for (const on of k.on) if (!ref.on.includes(toHira(on))) add('kanji-on-not-in-kanjidic', level, k.id, `${k.char} ${on}`)
      for (const kun of k.kun) if (!ref.kun.includes(kun)) add('kanji-kun-not-in-kanjidic', level, k.id, `${k.char} ${kun}`)
    }
    const paths = strokes[k.char]
    if (!paths) add('kanji-no-stroke-data', level, k.id, k.char)
    else if (paths.length !== k.strokes) add('kanji-stroke-data-count', level, k.id, `${k.char}: ${k.strokes} strokes, ${paths.length} stroke paths (KanjiVG)`)
    const tw = jp2tw(k.char)
    if (k.tw && k.tw === k.char) add('kanji-tw-same', level, k.id, k.char)
    if (!k.tw && tw !== k.char) add('kanji-tw-missing?', level, k.id, `${k.char} → OpenCC ${tw}`)
    if (k.tw && tw !== k.char && tw !== k.tw) add('kanji-tw-differs?', level, k.id, `${k.char}: site ${k.tw}, OpenCC ${tw}`)
    if (k.tw && !k.note) add('kanji-tw-without-note', level, k.id, k.char)
    if (!k.on.length && !k.kun.length) add('kanji-no-reading', level, k.id, k.char)
    for (const id of k.compounds ?? []) {
      const w = vocab.get(id)
      if (!w) add('kanji-compound-missing', level, k.id, id)
      else if (!w.word.includes(k.char)) add('kanji-compound-without-kanji', level, k.id, `${id} ${w.word}`)
    }
  }
}
for (const [c, ids] of kanjiSeen) if (ids.length > 1) add('kanji-duplicate', 'all', ids.join(' '), c)

// ---------- links ----------
const grammarIds = new Map<string, string>()
for (const level of LEVELS) for (const p of builtGrammar(level).points) grammarIds.set(p.id, level)
const known = (id: string) => vocab.has(id) || grammarIds.has(id)
for (const level of LEVELS) {
  for (const p of builtGrammar(level).points) {
    for (const s of p.similar ?? []) {
      if (!grammarIds.has(s)) add('link-similar-missing', level, p.id, s)
      else if (rank(grammarIds.get(s)!) > rank(level)) add('link-similar-harder-level', level, p.id, s)
      if (s === p.id) add('link-similar-self', level, p.id, s)
    }
    for (const ex of p.examples) {
      if (!p.keys.some((k: string) => new RegExp(k).test(ex.ja))) add('grammar-example-without-pattern', level, p.id, ex.ja)
    }
  }
  const cpFile = join(ROOT, 'src', 'data', 'checkpoint', `${level.toLowerCase()}.json`)
  if (existsSync(cpFile)) {
    const cp = readJson(cpFile)
    for (const p of [...(cp.paraphrase ?? []), ...(cp.passages ?? [])]) for (const r of p.refs ?? []) if (!known(r)) add('link-ref-missing', level, p.id, r)
    for (const u of cp.usage ?? []) if (!vocab.has(u.word)) add('link-usage-word-missing', level, u.id, u.word)
    const usageWords = (cp.usage ?? []).map((u: any) => u.word)
    if (new Set(usageWords).size !== usageWords.length) add('usage-word-twice', level, 'usage', usageWords.join(' '))
    for (const w of cp.wordFormation ?? []) if (!vocab.has(w.stem)) add('link-stem-missing', level, w.id, w.stem)
  }
}
const conj = readJson(join(ROOT, 'src', 'data', 'conjugation.json'))
for (const f of conj.forms ?? []) for (const g of f.grammar ?? []) if (!grammarIds.has(g)) add('link-conjugation-grammar-missing', 'all', f.form ?? '', g)

// ---------- duplicate sentences ----------
const sentences = new Map<string, string[]>()
const leaves = allLeaves()
for (const l of leaves) {
  if (l.lang !== 'ja') continue
  if (!/(examples|ex\.furigana|fill|script|paraphrase\[\d+\]\.furigana)/.test(l.path) && l.module !== 'vocab') continue
  const plain = parseMarkup(l.value).plain
  if (plain.length < 12 || /（　）/.test(plain) === false && l.path.includes('options')) continue
  sentences.set(plain, [...(sentences.get(plain) ?? []), `${l.id}@${l.file.replace('content/', '')}`])
}
for (const [s, where] of sentences) {
  const ids = [...new Set(where.map((w) => w.split('@')[0]))]
  if (ids.length > 1) add('duplicate-sentence', 'all', ids.join(' '), s)
}

// ---------- level fit ----------
// A word counts as "of level X" when its dictionary form (as written or in kana) is in that level's list and in no easier one.
const wordLevel = new Map<string, string>()
for (const level of LEVELS) {
  for (const v of builtVocab(level)) {
    const forms = [v.word, ...(v.alt ?? [])].map((w: string) => w.replace(/[〜～~]/g, ''))
    for (const f of forms) if (!wordLevel.has(f)) wordLevel.set(f, level)
  }
}
const tok = await tokenizer()
const fit: Record<string, { sentences: number; withHarder: number; twoUp: number }> = {}
const worst: { level: string; module: string; id: string; file: string; words: string; text: string }[] = []
for (const l of leaves) {
  if (l.lang !== 'ja' || l.level === 'all') continue
  if (l.module === 'kanji' || l.path.includes('glossary')) continue
  const { plain } = parseMarkup(l.value)
  if (plain.length < 6) continue
  const key = `${l.module} ${l.level}`
  const row = (fit[key] ??= { sentences: 0, withHarder: 0, twoUp: 0 })
  row.sentences++
  const harder: string[] = []
  let two = false
  for (const t of tok.tokenize(plain)) {
    if (!/^(名詞|動詞|形容詞|副詞)$/.test(t.pos) || /^(非自立|接尾|数|代名詞|固有名詞)$/.test(t.pos_detail_1)) continue
    const lemma = t.basic_form === '*' ? t.surface_form : t.basic_form
    if (!KANJI.test(lemma)) continue // kana words are too ambiguous to place
    const wl = wordLevel.get(lemma)
    if (!wl) continue
    const up = rank(wl) - rank(l.level)
    if (up >= 1) harder.push(`${lemma}(${wl})`)
    if (up >= 2) two = true
  }
  if (harder.length) row.withHarder++
  if (two) {
    row.twoUp++
    worst.push({ level: l.level, module: l.module, id: l.id, file: l.file, words: [...new Set(harder)].join(' '), text: l.value })
  }
}

// ---------- output ----------
const byKind = new Map<string, number>()
for (const h of hits) byKind.set(h.kind, (byKind.get(h.kind) ?? 0) + 1)
console.log(`vocabulary ${vocabCount}, kanji ${kanjiCount}, grammar points ${grammarIds.size}`)
for (const [k, n] of [...byKind].sort()) console.log(k.padEnd(34), n)
console.log('\nlevel fit (sentences with a listed word of a harder level / two or more levels harder):')
for (const [k, r] of Object.entries(fit).sort()) console.log(` ${k.padEnd(22)} ${String(r.sentences).padStart(6)}  harder ${String(r.withHarder).padStart(5)} (${((100 * r.withHarder) / r.sentences).toFixed(1)}%)  2+ levels ${String(r.twoUp).padStart(5)} (${((100 * r.twoUp) / r.sentences).toFixed(1)}%)`)
writeOut('data.json', { vocabCount, kanjiCount, grammar: grammarIds.size, hits, fit })
for (const kind of byKind.keys()) writeOut(`data-${kind.replace(/\?/g, '')}.txt`, hits.filter((h) => h.kind === kind).map((h) => `${h.level} ${h.id} :: ${h.detail}`).join('\n') + '\n')
for (const level of LEVELS) {
  const list = worst.filter((w) => w.level === level)
  writeOut(`levelfit-${level}.txt`, list.map((w) => `${w.file} ${w.id}\n   harder words: ${w.words}\n   ${w.text}`).join('\n') + '\n')
}
