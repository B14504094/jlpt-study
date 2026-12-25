/**
 * Fuzzer for the pure logic of the app: question generators, scoring, the spaced-repetition
 * scheduler, streaks, the study path and the backup file parser.
 *
 *   npx tsx scripts/review/fuzz.ts            # everything, a few minutes
 *   FUZZ_SCALE=0.2 npx tsx scripts/review/fuzz.ts   # a quick pass
 *   FUZZ_ONLY=srs,backup npx tsx scripts/review/fuzz.ts   # only these areas
 *
 * Every random choice comes from mulberry32(seed), and every failure prints its seed and context,
 * so it can be replayed. Exits 1 when an invariant fails ("note" lines are not failures).
 * The time-zone checks run in child processes (TZ must be set before Node starts).
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCALE = Number(process.env.FUZZ_SCALE ?? 1)
const ONLY = (process.env.FUZZ_ONLY ?? '').split(',').filter(Boolean)
const want = (area: string) => ONLY.length === 0 || ONLY.includes(area)
/** Scaled iteration count. */
const N = (base: number) => Math.max(1, Math.round(base * SCALE))
const T0 = Date.now()

// ---------- failure registry ----------

interface Entry {
  count: number
  examples: string[]
}
const fails = new Map<string, Entry>()
const notes = new Map<string, Entry>()
let CTX = ''
function record(map: Map<string, Entry>, key: string, detail: string) {
  const e = map.get(key) ?? { count: 0, examples: [] }
  e.count++
  if (e.examples.length < 3) e.examples.push(`[${CTX}] ${detail}`.slice(0, 600))
  map.set(key, e)
}
/** An invariant broke. */
const fail = (key: string, detail = '') => record(fails, key, detail)
/** Suspicious but not necessarily wrong. */
const note = (key: string, detail = '') => record(notes, key, detail)
const checks = { n: 0 }
const ok = (cond: unknown, key: string, detail = ''): boolean => {
  checks.n++
  if (!cond) fail(key, detail)
  return !!cond
}

import { mulberry32, type Rng } from '../../src/lib/rng.ts'

const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
const choice = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]
const subset = <T>(rng: Rng, xs: readonly T[], p = 0.5): T[] => xs.filter(() => rng() < p)

// ---------- child mode: time-zone checks ----------

if (process.argv[2] === '--time') {
  const tz = process.env.TZ ?? 'UTC'
  CTX = `TZ=${tz}`
  await runTime(tz)
  console.log('@@RESULT@@' + JSON.stringify({ fails: [...fails], notes: [...notes], checks: checks.n }))
  process.exit(0)
}

// localStorage stub: the stores read it when they are first imported (see scripts/review/logic.ts).
{
  const mem = new Map<string, string>()
  const fake = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  }
  Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'window', { value: { localStorage: fake, addEventListener() {}, removeEventListener() {} }, configurable: true, writable: true })
}

import { checkReading } from '../../src/lib/kana.ts'
import { stripFurigana, readingOf } from '../../src/lib/furigana.ts'
import { MAX_INTERVAL, MIN_EASE, isLearned, review, type Card, type Grade } from '../../src/lib/srs.ts'
import { LEVELS, type GrammarPoint, type Level, type VocabItem } from '../../src/data/schema.ts'
import { loadAllLevels, loadGuide, loadTopics, type LevelData } from './lib/data.ts'

const levels = loadAllLevels()
const guide = loadGuide()
const topics = loadTopics()
const allVocab = new Map<string, VocabItem>(levels.flatMap((l) => l.vocab.map((v) => [v.id, v] as const)))
const lv = (l: Level) => levels.find((x) => x.level === l)!
/** The words the kanji drill can use for a level: the level's own, plus the compounds of its kanji from other levels (as Practice.tsx loads them). */
const wordsCache = new Map<Level, Map<string, VocabItem>>()
function wordsFor(ld: LevelData): Map<string, VocabItem> {
  let m = wordsCache.get(ld.level)
  if (!m) {
    m = new Map(ld.vocab.map((v) => [v.id, v] as const))
    for (const k of ld.kanji) for (const id of k.compounds) if (!m.has(id) && allVocab.has(id)) m.set(id, allVocab.get(id)!)
    wordsCache.set(ld.level, m)
  }
  return m
}
console.log(`loaded data in ${Date.now() - T0} ms`)

// ---------- helpers ----------

const kata2hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
const norm = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
const BAD = /(^|[^A-Za-z])(undefined|NaN|null|Infinity)([^A-Za-z]|$)|\[object /
const TEXT_KEYS = new Set(['en', 'zhHant', 'furi', 'word', 'reading', 'text', 'ja', 'prefix', 'suffix', 'qid'])

type Q = any

/** Visit every string and number in a value; report undefined where text is expected. */
function walk(x: unknown, path: string, onBad: (what: string, path: string) => void, depth = 0): void {
  if (depth > 12) return
  if (typeof x === 'string') {
    if (BAD.test(x)) onBad(`text "${x.slice(0, 60)}"`, path)
  } else if (typeof x === 'number') {
    if (!Number.isFinite(x)) onBad(`number ${x}`, path)
  } else if (Array.isArray(x)) {
    x.forEach((v, i) => {
      if (v === undefined || v === null) onBad(`${v} element`, `${path}[${i}]`)
      else walk(v, `${path}[${i}]`, onBad, depth + 1)
    })
  } else if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) {
      if (v === undefined) {
        if (TEXT_KEYS.has(k)) onBad(`undefined ${k}`, `${path}.${k}`)
      } else if (v === null) onBad(`null ${k}`, `${path}.${k}`)
      else walk(v, `${path}.${k}`, onBad, depth + 1)
    }
  }
}

const plainOf = (t: Q): string => (t.t === 'ja' ? stripFurigana(t.furi) : `${t.text.en} / ${t.text.zhHant}`)
const hira = (s: string) => kata2hira(s)

function dupIn(list: string[]): string | undefined {
  const seen = new Set<string>()
  for (const s of list) {
    if (seen.has(s)) return s
    seen.add(s)
  }
  return undefined
}

// ---------- vocabulary-aware checks ----------

function glossParts(glosses: readonly string[]): Set<string> {
  const out = new Set<string>()
  for (const g of glosses) {
    const bare = g.toLowerCase().replace(/[(（[［][^)）\]］]*[)）\]］]/g, ' ')
    for (const part of bare.split(/[;,、；，]/)) {
      const c = part.replace(/^\s*(to|the|a|an)\s+/, '').replace(/\s+/g, ' ').trim()
      if (c) out.add(c)
    }
  }
  return out
}
/** Independent test for "the other word could be the answer too": a shared English or Chinese gloss part. */
function sameMeaning(a: VocabItem, b: VocabItem): boolean {
  const ae = glossParts(a.meanings.en)
  const az = glossParts(a.meanings.zhHant)
  for (const g of glossParts(b.meanings.en)) if (ae.has(g)) return true
  for (const g of glossParts(b.meanings.zhHant)) if (az.has(g)) return true
  return false
}

interface VocabIndex {
  byMeaning: Map<string, VocabItem[]>
  byWord: Map<string, VocabItem[]>
}
const vocabIndexCache = new Map<readonly VocabItem[], VocabIndex>()
function vocabIndex(pool: readonly VocabItem[]): VocabIndex {
  let ix = vocabIndexCache.get(pool)
  if (ix) return ix
  ix = { byMeaning: new Map(), byWord: new Map() }
  const add = (m: Map<string, VocabItem[]>, k: string, v: VocabItem) => m.set(k, [...(m.get(k) ?? []), v])
  for (const v of pool) {
    const zh = v.meanings.zhHant.filter((m) => ![v.word, v.reading, ...(v.alt ?? [])].includes(m))
    add(ix.byMeaning, `${v.meanings.en.join('; ')}|${(zh.length ? zh : v.meanings.zhHant).join('；')}`, v)
    add(ix.byWord, norm(stripFurigana(wordFuri(v))), v)
  }
  vocabIndexCache.set(pool, ix)
  return ix
}
let wordFuri: (v: VocabItem) => string = (v) => v.word

// ---------- question checks ----------

interface QCtx {
  /** vocabulary the question may draw from */
  pool?: readonly VocabItem[]
  grammar?: readonly GrammarPoint[]
  /** expected number of options (default 4) */
  options?: number | [number, number]
}

function checkCommon(area: string, q: Q) {
  walk(q, 'q', (what, path) => fail(`${area}.badValue`, `${q.variant ?? q.kind} ${path}: ${what}`))
  ok(typeof q.qid === 'string' && q.qid.length > 0, `${area}.qid`, JSON.stringify(q.qid))
  ok(Array.isArray(q.itemIds), `${area}.itemIds`, String(q.qid))
}

function checkTxt(area: string, q: Q, t: Q, where: string) {
  if (!t || (t.t !== 'ja' && t.t !== 'loc')) return fail(`${area}.txtShape`, `${q.variant} ${where}`)
  if (t.t === 'ja') {
    if (typeof t.furi !== 'string' || t.furi.trim() === '') fail(`${area}.emptyText`, `${q.variant} ${where}`)
    else {
      const p = stripFurigana(t.furi)
      if (/[{}|]/.test(p)) fail(`${area}.brokenMarkup`, `${q.variant} ${where}: ${t.furi}`)
      if (t.mark) {
        const len = [...p].length
        if (!(t.mark.start >= 0 && t.mark.end > t.mark.start && t.mark.end <= p.length)) fail(`${area}.markRange`, `${q.variant} ${where}: ${JSON.stringify(t.mark)} len ${len}`)
      }
    }
  } else if (!t.text || !String(t.text.en ?? '').trim() || !String(t.text.zhHant ?? '').trim()) fail(`${area}.emptyText`, `${q.variant} ${where}: ${JSON.stringify(t.text)}`)
}

const READ_VARIANTS = new Set(['kanjiRead', 'kanjiOwnReading', 'conj'])

const variantCount = new Map<string, number>()
function checkMc(area: string, q: Q, cx: QCtx = {}) {
  variantCount.set(q.variant, (variantCount.get(q.variant) ?? 0) + 1)
  checkCommon(area, q)
  const n = q.options?.length ?? 0
  const [lo, hi] = typeof cx.options === 'number' ? [cx.options, cx.options] : (cx.options ?? [4, 4])
  if (n < lo || n > hi) fail(`${area}.optionCount`, `${q.variant}: ${n} options (expected ${lo}-${hi})`)
  if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < n)) return fail(`${area}.answerRange`, `${q.variant}: answer ${q.answer} of ${n}`)
  q.options.forEach((o: Q, i: number) => checkTxt(area, q, o, `option ${i}`))
  if (q.prompt) checkTxt(area, q, q.prompt, 'prompt')
  // distinct after normalising the displayed text
  const ja = q.options.every((o: Q) => o.t === 'ja')
  const loc = q.options.every((o: Q) => o.t === 'loc')
  if (!ja && !loc) fail(`${area}.mixedOptionKinds`, q.variant)
  const where = (s: string) => `${q.variant} ${q.qid}: ${s}`
  if (ja) {
    const plain = q.options.map((o: Q) => norm(stripFurigana(o.furi)))
    const d = dupIn(plain)
    if (d !== undefined) fail(`${area}.dupOptions`, where(`"${d}" twice in ${JSON.stringify(plain)}`))
    else if (READ_VARIANTS.has(q.variant)) {
      const r = dupIn(q.options.map((o: Q) => hira(norm(readingOf(o.furi)))))
      if (r !== undefined) fail(`${area}.dupReadingOptions`, where(`reading "${r}" twice: ${JSON.stringify(plain)}`))
    }
  } else if (loc) {
    const en = dupIn(q.options.map((o: Q) => norm(o.text.en)))
    const zh = dupIn(q.options.map((o: Q) => norm(o.text.zhHant)))
    if (en !== undefined) fail(`${area}.dupOptionsEn`, where(`"${en}"`))
    if (zh !== undefined) fail(`${area}.dupOptionsZh`, where(`"${zh}"`))
  }
  // blanks
  if (['fill', 'particle', 'context', 'wordFormation'].includes(q.variant) && q.prompt?.t === 'ja') {
    const blanks = stripFurigana(q.prompt.furi).split('（　）').length - 1
    if (blanks !== 1) fail(`${area}.blankCount`, where(`${blanks} blanks in "${q.prompt.furi}"`))
  }
  if (q.variant === 'listen' && !q.audio) fail(`${area}.noAudio`, where(''))
  vocabChecks(area, q, cx)
  spellingChecks(area, q)
}

/** Reading and writing questions: a wrong option may not be another accepted reading or spelling of the word. */
function spellingChecks(area: string, q: Q) {
  const v = q.itemIds?.length === 1 ? allVocab.get(q.itemIds[0]) : undefined
  if (!v) return
  const bare = (x: string) => x.replace(/〜/g, '')
  if (q.variant === 'kanjiRead' && bare(v.example.target) === bare(v.word)) {
    const valid = new Set([v.reading, ...(v.readings ?? []), ...(v.homographs ?? [])].map((r) => hira(bare(r))))
    q.options.forEach((o: Q, i: number) => {
      if (i !== q.answer && valid.has(hira(stripFurigana(o.furi)))) fail(`${area}.kanjiReadDistractorIsValid`, `${v.id} ${v.word}: option ${o.furi}`)
    })
    if (!valid.has(hira(stripFurigana(q.options[q.answer].furi)))) fail(`${area}.kanjiReadAnswerNotListed`, `${v.id} ${v.word}: ${q.options[q.answer].furi}`)
  }
  if (q.variant === 'kanjiWrite') {
    const same = new Set([v.word, ...(v.alt ?? []), ...(v.spellings ?? [])].map(bare))
    q.options.forEach((o: Q, i: number) => {
      if (i !== q.answer && same.has(stripFurigana(o.furi))) fail(`${area}.kanjiWriteDistractorIsValidSpelling`, `${v.id} ${v.word}: option ${o.furi}`)
    })
    const lens = new Set(q.options.map((o: Q) => [...stripFurigana(o.furi)].length))
    if (lens.size > 1) note(`${area}.kanjiWriteOptionLengthsDiffer`, `${v.id}`)
  }
}

/** Questions that ask about a vocabulary item: no other option may be an equally good answer. */
function vocabChecks(area: string, q: Q, cx: QCtx) {
  if (!cx.pool || !['ja2m', 'm2ja', 'listen', 'context'].includes(q.variant)) return
  const ans = allVocab.get(q.itemIds[0])
  if (!ans) return fail(`${area}.unknownItem`, `${q.variant} ${q.itemIds[0]}`)
  const ix = vocabIndex(cx.pool)
  q.options.forEach((o: Q, i: number) => {
    if (i === q.answer) return
    const cands =
      q.variant === 'm2ja' || q.variant === 'context'
        ? ix.byWord.get(norm(stripFurigana(o.furi)))
        : ix.byMeaning.get(`${o.text.en}|${o.text.zhHant}`)
    if (!cands) return fail(`${area}.optionNotInPool`, `${q.variant} ${q.qid} option ${i}`)
    const bad = (c: VocabItem) => c.id !== ans.id && (sameMeaning(ans, c) || c.word === ans.word || (c.reading === ans.reading && q.variant !== 'context'))
    const wrong = cands.filter((c) => c.id !== ans.id)
    if (wrong.length === 0) fail(`${area}.distractorIsAnswer`, `${q.variant} ${q.qid} option ${i} is the answer item ${ans.id}`)
    else if (wrong.every(bad)) {
      const c = wrong[0]
      const why = c.word === ans.word ? 'same word' : c.reading === ans.reading ? 'same reading' : 'shared gloss'
      fail(`${area}.${why === 'same word' ? 'distractorSameWord' : why === 'same reading' ? 'distractorHomophone' : 'distractorSharesMeaning'}`,
        `${q.variant} ${q.qid}: ${ans.id} ${ans.word}(${ans.meanings.en[0]}) vs ${c.id} ${c.word}(${c.meanings.en[0]})`)
    }
  })
}

function checkType(area: string, q: Q) {
  checkCommon(area, q)
  if (typeof q.reading !== 'string' || !q.reading.trim()) return fail(`${area}.typeNoReading`, q.qid)
  if (typeof q.word !== 'string' || !q.word.trim()) fail(`${area}.typeNoWord`, q.qid)
  const acc: string[] = q.accept ?? [q.word]
  if (acc.length === 0) fail(`${area}.typeEmptyAccept`, q.qid)
  if (acc.some((a) => typeof a !== 'string' || !a.trim())) fail(`${area}.typeBlankAccept`, `${q.qid} ${JSON.stringify(acc)}`)
  const answerKey = q.input === 'romaji' ? acc[0] : q.reading
  if (!checkReading(answerKey, q.reading, acc)) fail(`${area}.typeAnswerRejected`, `${q.qid} reading ${q.reading} accept ${JSON.stringify(acc)}`)
  for (const a of acc) if (a && !checkReading(a, q.reading, acc)) fail(`${area}.typeAcceptRejected`, `${q.qid} "${a}" vs ${q.reading}`)
  if (checkReading('', q.reading, acc) || checkReading('  ', q.reading, acc)) fail(`${area}.typeBlankAccepted`, q.qid)
  if (q.form && q.answer) {
    for (const part of String(q.answer).split('／')) {
      const plain = stripFurigana(part)
      if (!checkReading(plain, q.reading, acc)) fail(`${area}.conjAnswerRejected`, `${q.qid} ${plain} vs ${q.reading}`)
      if (!checkReading(readingOf(part), q.reading, acc)) fail(`${area}.conjReadingRejected`, `${q.qid} ${readingOf(part)} vs ${q.reading}`)
    }
    // typing the prompt itself (the dictionary form) must not pass when it is not the answer
    const prompt = stripFurigana(q.word)
    const answers = String(q.answer).split('／').map(stripFurigana)
    if (checkReading(prompt, q.reading, acc) && !answers.includes(prompt)) fail(`${area}.promptAcceptedAsAnswer`, `${q.qid} form ${q.form}: prompt ${prompt}, answers ${answers.join('/')}`)
    if (checkReading(readingOf(q.word), q.reading, acc) && !answers.map((a) => hira(a)).includes(hira(readingOf(q.word))) && readingOf(q.word) !== q.reading) fail(`${area}.promptReadingAccepted`, `${q.qid} form ${q.form}`)
  }
}

function checkOrder(area: string, q: Q) {
  checkCommon(area, q)
  const p = q.pieces
  if (!Array.isArray(p) || p.length !== 4) return fail(`${area}.orderPieces`, `${q.qid}: ${p?.length}`)
  const d = dupIn(p.map((x: string) => norm(stripFurigana(x))))
  if (d !== undefined) fail(`${area}.orderDupPieces`, `${q.qid} "${d}"`)
  ok(Array.isArray(q.correct) && q.correct.length === 4 && [...q.correct].sort().join() === '0,1,2,3', `${area}.orderCorrectNotPermutation`, `${q.qid} ${JSON.stringify(q.correct)}`)
  ok(q.starSlot === 1 || q.starSlot === 2, `${area}.orderStarSlot`, `${q.qid} ${q.starSlot}`)
  ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4 && q.correct[q.starSlot] === q.answer, `${area}.orderAnswer`, `${q.qid} answer ${q.answer} correct ${JSON.stringify(q.correct)} star ${q.starSlot}`)
  p.forEach((x: string, i: number) => ok(typeof x === 'string' && x.trim() !== '', `${area}.orderEmptyPiece`, `${q.qid} piece ${i}`))
}

function checkMatch(area: string, q: Q) {
  checkCommon(area, q)
  const pairs = q.pairs ?? []
  if (pairs.length < 2) fail(`${area}.matchTooFewPairs`, `${q.qid}: ${pairs.length} pairs`)
  else if (pairs.length < 5) note(`${area}.matchFewerThan5Pairs`, `${q.qid}: ${pairs.length} pairs`)
  ok(Number.isFinite(q.seconds) && q.seconds > 0, `${area}.matchSeconds`, String(q.seconds))
  const ids = pairs.map((p: Q) => p.itemId)
  ok(new Set(ids).size === ids.length, `${area}.matchDupItems`, JSON.stringify(ids))
  ok(JSON.stringify(ids) === JSON.stringify(q.itemIds), `${area}.matchItemIdsMismatch`, q.qid)
  const lefts = pairs.map((p: Q) => norm(plainOf(p.left)))
  const en = pairs.map((p: Q) => norm(p.right.text.en))
  const zh = pairs.map((p: Q) => norm(p.right.text.zhHant))
  if (dupIn(lefts) !== undefined) fail(`${area}.matchDupLeft`, q.qid)
  if (dupIn(en) !== undefined) fail(`${area}.matchDupRightEn`, `${q.qid} ${JSON.stringify(en)}`)
  if (dupIn(zh) !== undefined) fail(`${area}.matchDupRightZh`, `${q.qid} ${JSON.stringify(zh)}`)
  const vs = ids.map((id: string) => allVocab.get(id)).filter(Boolean) as VocabItem[]
  for (let i = 0; i < vs.length; i++)
    for (let j = i + 1; j < vs.length; j++) if (sameMeaning(vs[i], vs[j])) fail(`${area}.matchSynonymPair`, `${vs[i].word}/${vs[j].word}`)
}

function checkAny(area: string, q: Q, cx: QCtx = {}) {
  if (q.kind === 'mc') checkMc(area, q, cx)
  else if (q.kind === 'type') checkType(area, q)
  else if (q.kind === 'order') checkOrder(area, q)
  else if (q.kind === 'match') checkMatch(area, q)
  else if (q.kind === 'flash') {
    checkCommon(area, q)
    ok(q.itemIds.length === 1 && allVocab.has(q.itemIds[0]), `${area}.flashItem`, JSON.stringify(q.itemIds))
  } else fail(`${area}.unknownKind`, String(q.kind))
}

/** A session: unique qids, no repeated question, every question checked. */
function checkSession(area: string, qs: Q[], cx: QCtx = {}, dupOk = false) {
  const seen = new Set<string>()
  const content = new Set<string>()
  for (const q of qs) {
    checkAny(area, q, cx)
    if (seen.has(q.qid)) fail(`${area}.dupQid`, q.qid)
    seen.add(q.qid)
    if (!dupOk && q.kind !== 'match') {
      const key = `${q.kind}|${q.variant}|${JSON.stringify(q.prompt)}|${q.word ?? ''}|${(q.pieces ?? []).join()}|${q.itemIds.join()}`
      if (content.has(key)) fail(`${area}.repeatedQuestion`, `${q.variant} ${q.itemIds.join()}`)
      content.add(key)
    }
  }
}

// =====================================================================================
// generators
// =====================================================================================

const confusableLib = await import('../../src/lib/confusable.ts')
const topicLib = await import('../../src/lib/topicDrill.ts')
const questionsLib = await import('../../src/lib/questions.ts')
const { buildVocabSession, buildGrammarSession, wordTxt } = questionsLib
wordFuri = (v) => (wordTxt(v) as Q).furi
const kanjiLib = await import('../../src/lib/kanjiDrill.ts')
const { kanjiQuestionForId } = kanjiLib
const { buildKanjiPractice } = await import('../../src/lib/kanjiPractice.ts')
const { buildKanaSession, buildKanaSkipTest, SKIP_TEST_SIZE } = await import('../../src/lib/kanaDrill.ts')
const { KANA_TABLES } = await import('../../src/lib/kanaChart.ts')
const { buildConjSession, DRILL_ADJ_FORMS, DRILL_KINDS } = await import('../../src/lib/conjDrill.ts')
const { VERB_FORMS } = await import('../../src/lib/conjugate.ts')
const { buildTopicSession, quizRefs } = await import('../../src/lib/topicDrill.ts')
const readingLib = await import('../../src/lib/reading.ts')
const { clozeQuestions, listeningQuestion, passageQuestions } = readingLib
const checkpointLib = await import('../../src/lib/checkpoint.ts')
const { buildCheckpoint, scoreCheckpoint, buildPlacement, scorePlacement, DEFAULT_COUNTS, PASS_MARK, PLACEMENT_PER_LEVEL } = checkpointLib
const mockLib = await import('../../src/lib/mock.ts')

function lessonsOf<T extends { lesson: number }>(items: readonly T[]): Map<number, T[]> {
  const m = new Map<number, T[]>()
  for (const it of items) m.set(it.lesson, [...(m.get(it.lesson) ?? []), it])
  return m
}

function fuzzVocab() {
  for (const ld of levels) {
    const lessons = [...lessonsOf(ld.vocab)]
    if (!lessons.length) continue
    for (let seed = 1; seed <= N(1500); seed++) {
      const rng = mulberry32(seed * 7919)
      const [lesson, items] = choice(rng, lessons)
      const size = rng() < 0.2 ? undefined : randInt(rng, 5, 20)
      const listen = rng() < 0.5
      const known = new Set(subset(rng, items, rng()).map((v) => v.id))
      CTX = `${ld.level} vocab lesson ${lesson} (${items.length} words) seed ${seed * 7919} size ${size} listen ${listen}`
      const qs = buildVocabSession(items, ld.vocab, { size, listen, known }, mulberry32(seed)) as Q[]
      const want = Math.min(15, Math.max(10, size ?? 13))
      ok(qs.length === want, 'vocabSession.size', `got ${qs.length}, want ${want}`)
      ok(qs.every((q) => q.itemIds.every((id: string) => items.some((v) => v.id === id))), 'vocabSession.itemOutsideLesson')
      if (!listen) ok(!qs.some((q) => q.variant === 'listen'), 'vocabSession.listenWithoutVoice')
      checkSession('vocabSession', qs, { pool: ld.vocab }, true)
      // repeats are expected in a lesson smaller than the session: count them apart
      const keys = qs.filter((q) => q.kind !== 'match').map((q) => `${q.kind}|${q.variant}|${q.itemIds}`)
      if (new Set(keys).size < keys.length && items.length >= want) fail('vocabSession.repeatedWithEnoughWords', `${keys.length - new Set(keys).size} repeats with ${items.length} words`)
      else if (new Set(keys).size < keys.length) note('vocabSession.repeatsInSmallLesson', `lesson has ${items.length} words, session ${want}`)
      // determinism
      if (seed % 50 === 0) {
        const again = buildVocabSession(items, ld.vocab, { size, listen, known }, mulberry32(seed)) as Q[]
        const strip = (a: Q[]) => JSON.stringify(a, (k, v) => (k === 'qid' ? undefined : v))
        const first = buildVocabSession(items, ld.vocab, { size, listen, known }, mulberry32(seed)) as Q[]
        ok(strip(first) === strip(again), 'vocabSession.notDeterministic')
      }
    }
    // tiny lessons and empty ones
    for (const k of [0, 1, 2, 3, 4]) {
      CTX = `${ld.level} vocab tiny lesson of ${k}`
      const qs = buildVocabSession(ld.vocab.slice(0, k), ld.vocab, { listen: true }, mulberry32(k)) as Q[]
      ok(k === 0 ? qs.length === 0 : qs.length === 13, 'vocabSession.tinyLessonSize', `${k} words -> ${qs.length} questions`)
      checkSession('vocabSession.tiny', qs, { pool: ld.vocab }, true)
    }
  }
}

function fuzzGrammar() {
  for (const ld of levels) {
    const lessons = [...lessonsOf(ld.grammar)]
    if (!lessons.length) continue
    const meaningKey = (p: GrammarPoint) => `${p.meaning.en}|${p.meaning.zhHant}`
    for (let seed = 1; seed <= N(1500); seed++) {
      const rng = mulberry32(seed * 104729)
      const [lesson, points] = choice(rng, lessons)
      const size = rng() < 0.2 ? undefined : randInt(rng, 5, 20)
      CTX = `${ld.level} grammar lesson ${lesson} (${points.length} points) seed ${seed} size ${size}`
      const qs = buildGrammarSession(points, ld.grammar, { size }, mulberry32(seed)) as Q[]
      const want = Math.min(15, Math.max(10, size ?? 12))
      const supply = points.reduce((n, p) => n + p.fill.length, 0)
      if (qs.length > want) fail('grammarSession.tooLong', `${qs.length} > ${want}`)
      else if (qs.length < want) (supply >= want ? fail : note)('grammarSession.shorterThanRequested', `${qs.length} of ${want} (fills ${supply})`)
      checkSession('grammarSession', qs, { grammar: ld.grammar })
      const ids = new Set(points.map((p) => p.id))
      ok(qs.every((q) => q.itemIds.every((id: string) => ids.has(id))), 'grammarSession.itemOutsideLesson')
      // every point of the lesson is practised when the session is long enough
      if (qs.length >= points.length && points.length <= want) {
        const covered = new Set(qs.flatMap((q) => q.itemIds))
        const missing = points.filter((p) => !covered.has(p.id) && p.fill.length > 0)
        if (missing.length) note('grammarSession.pointNotPractised', `${missing.map((p) => p.id)} of ${points.length} points in ${want} questions`)
      }
      // pattern questions: no other option may be a near-synonym of the answer
      for (const q of qs.filter((x) => x.variant === 'pattern')) {
        const ans = ld.grammar.find((p) => p.id === q.itemIds[0])
        if (!ans) continue
        q.options.forEach((o: Q, i: number) => {
          if (i === q.answer) return
          const others = ld.grammar.filter((p) => p.id !== ans.id && meaningKey(p) === `${o.text.en}|${o.text.zhHant}`)
          if (others.length && others.every((p) => ans.similar.includes(p.id) || p.similar.includes(ans.id) || p.meaning.en === ans.meaning.en))
            fail('grammarPattern.distractorIsSynonym', `${ans.id} (${ans.meaning.en}) vs ${others[0].id} (${others[0].meaning.en})`)
        })
      }
    }
  }
}

function fuzzKanji() {
  for (const ld of levels) {
    const lessons = [...lessonsOf(ld.kanji)]
    if (!lessons.length) continue
    for (let seed = 1; seed <= N(150); seed++) {
      const rng = mulberry32(seed * 15485863)
      const [lesson, ks] = choice(rng, lessons)
      CTX = `${ld.level} kanji lesson ${lesson} (${ks.length} kanji) seed ${seed}`
      const qs = buildKanjiPractice(ks, wordsFor(ld), {}, mulberry32(seed)) as Q[]
      if (qs.length === 0) fail('kanjiSession.empty', '')
      for (const k of ks) {
        const n = qs.filter((q) => q.itemIds[0] === k.id).length
        if (n === 0) fail('kanjiSession.kanjiNotAsked', k.char)
      }
      checkSession('kanjiSession', qs, {}, true)
      for (const q of qs) if (q.variant === 'kanjiFill' && !stripFurigana(q.prompt.furi).includes('〇')) fail('kanjiFill.noMask', q.qid)
      // review / mistakes style single questions
      const k = choice(rng, ks)
      const one = kanjiQuestionForId(k, ld.kanji, wordsFor(ld), rng) as Q | undefined
      if (!one) fail('kanjiQuestionForId.none', k.id)
      else checkMc('kanjiQuestionForId', one)
    }
  }
}

function fuzzKana() {
  const groups = KANA_TABLES.map((t: Q) => t.group)
  const modes = ['read', 'pick', 'listen', 'type'] as const
  for (let seed = 1; seed <= N(2500); seed++) {
    const rng = mulberry32(seed * 31)
    // the choices the page (pages/Kana.tsx) offers: one script or both, any of its five group chips, a mode, 10 / 20 / 30
    const scripts = choice(rng, [['hiragana'], ['katakana'], ['hiragana', 'katakana']] as const) as unknown as ('hiragana' | 'katakana')[]
    const chips = groups.filter((g: string) => g !== 'sokuon' && g !== 'choon')
    const picked = subset(rng, chips, 0.5)
    const gs = picked.length ? picked : [choice(rng, chips)]
    const mode = choice(rng, modes)
    const size = choice(rng, [10, 20, 30])
    CTX = `kana scripts ${scripts} groups ${gs} mode ${mode} size ${size} seed ${seed}`
    const qs = buildKanaSession({ scripts, groups: gs, mode, size }, mulberry32(seed)) as Q[]
    if (qs.length > size) fail('kanaSession.tooLong', `${qs.length}`)
    const ids = qs.map((q) => q.qid)
    ok(new Set(ids).size === ids.length, 'kanaSession.dupQid', 'same kana twice in a session')
    for (const q of qs) {
      checkAny('kanaSession', q, { options: [3, 4] })
      if (q.kind === 'mc' && q.options.length < 4) note('kanaSession.fewerThan4Options', `${q.variant} ${q.qid}: ${q.options.length} options`)
    }
    if (qs.length === 0) note('kanaSession.empty', 'nothing to ask for this choice of scripts/groups/mode')
    else if (qs.length < size) note('kanaSession.shorterThanRequested', `${qs.length} of ${size}`)
    if (mode === 'type' && seed % 10 === 0) checkKanaTypeRejects(qs)
  }
  for (let seed = 1; seed <= N(500); seed++) {
    CTX = `kana skip test seed ${seed}`
    const qs = buildKanaSkipTest(mulberry32(seed)) as Q[]
    ok(qs.length === SKIP_TEST_SIZE, 'kanaSkipTest.size', `${qs.length}`)
    const ids = qs.map((q) => q.qid)
    ok(new Set(ids).size === ids.length, 'kanaSkipTest.dupQid')
    qs.forEach((q) => checkMc('kanaSkipTest', q))
  }
}

/** Typing a different kana's romaji must not be accepted. */
function checkKanaTypeRejects(qs: Q[]) {
  const { kanaList } = kanaListCache
  for (const q of qs) {
    const e = kanaList(q.word.charCodeAt(0) >= 0x30a0 ? 'katakana' : 'hiragana').find((x: Q) => x.char === q.word)
    if (!e) continue
    for (const o of kanaList(e.script).filter((x: Q) => ['seion', 'dakuon', 'handakuon', 'yoon'].includes(x.group))) {
      const same = o.char === e.char || o.romaji === e.romaji || (o.sameSound && o.sameSound === e.kana) || (e.sameSound && e.sameSound === o.kana) || o.accept?.some((a: string) => a === e.romaji || (e.accept ?? []).includes(a)) || (e.accept ?? []).includes(o.romaji)
      if (same) continue
      if (checkReading(o.romaji, q.reading, q.accept)) fail('kanaType.acceptsOtherKana', `${e.char}(${e.romaji}) accepts ${o.char}'s romaji ${o.romaji}`)
    }
  }
}
const kanaListCache = await import('../../src/lib/kanaChart.ts')

function fuzzConj() {
  for (let seed = 1; seed <= N(3000); seed++) {
    const rng = mulberry32(seed * 6151)
    const pickedLv = subset(rng, LEVELS, 0.5)
    const chosen = (pickedLv.length ? pickedLv : ['N5']) as Level[]
    const vocab = chosen.flatMap((l) => lv(l).vocab)
    const verbForms = rng() < 0.2 ? [] : subset(rng, VERB_FORMS, rng())
    const adjForms = rng() < 0.4 ? [] : subset(rng, DRILL_ADJ_FORMS, rng())
    const kinds = subset(rng, DRILL_KINDS, 0.6)
    const size = rng() < 0.15 ? undefined : randInt(rng, 3, 35)
    CTX = `conj levels ${chosen} verb ${verbForms.length} adj ${adjForms.length} kinds ${kinds} size ${size} seed ${seed}`
    const qs = buildConjSession(vocab, { verbForms, adjForms, kinds, size }, mulberry32(seed)) as Q[]
    const want = Math.min(30, Math.max(5, size ?? 12))
    if (qs.length > want) fail('conjSession.tooLong', `${qs.length} > ${want}`)
    const canForm = kinds.some((k: string) => k !== 'group') && verbForms.length + adjForms.length > 0
    const canGroup = kinds.includes('group')
    if (!canForm && !canGroup) ok(qs.length === 0, 'conjSession.questionsWithNothingChosen', `${qs.length}`)
    else if (qs.length === 0) note('conjSession.empty', 'something chosen but no question could be built')
    else if (qs.length < want) note('conjSession.shorterThanRequested', `${qs.length} of ${want}`)
    if (qs.length) {
      const keys = qs.map((q) => q.itemIds[0])
      ok(new Set(keys).size === keys.length, 'conjSession.sameWordFormTwice', keys.join())
    }
    for (const q of qs) {
      checkAny('conjSession', q, { options: q.variant === 'conjGroup' ? 3 : 4 })
      conjExtra(q)
    }
  }
}

const conjugateLib = await import('../../src/lib/conjugate.ts')
const conjDrillLib = await import('../../src/lib/conjDrill.ts')
const wordClassLib = await import('../../src/lib/wordClass.ts')
function conjExtra(q: Q) {
  const parsed = conjDrillLib.parseConjId(q.itemIds[0])
  if (!parsed) return fail('conj.badItemId', q.itemIds[0])
  const v = allVocab.get(parsed.vocabId)
  if (!v) return fail('conj.unknownVocab', q.itemIds[0])
  const c = (wordClassLib as Q).conjugableOf(v)
  if (!c) return fail('conj.notConjugable', v.id)
  if (q.variant === 'conjGroup') {
    const want = c.group - 1
    ok(q.answer === want, 'conjGroup.wrongAnswerKey', `${v.word}: key ${q.answer}, group ${c.group}`)
    return
  }
  const form = parsed.target
  const ans = conjDrillLib.drillAnswer(c, form)
  if (!ans) return fail('conj.noAnswer', `${v.word} ${form}`)
  if (q.kind === 'mc') {
    const accepted = new Set([ans, ...ans.alt].flatMap((a: Q) => [a.word, a.reading]).map((s: string) => norm(s)))
    q.options.forEach((o: Q, i: number) => {
      if (i === q.answer) {
        ok(accepted.has(norm(stripFurigana(o.furi))), 'conjMc.answerOptionNotTheAnswer', `${v.word} ${form}: ${o.furi}`)
        return
      }
      const plain = norm(stripFurigana(o.furi))
      if (accepted.has(plain)) fail('conjMc.distractorIsValidForm', `${v.word} ${form}: option ${plain} is also accepted`)
      // the same string as a valid alternative of ANOTHER form of this word is fine, but the reading of the option must differ
      if (accepted.has(norm(hira(readingOf(o.furi))))) fail('conjMc.distractorSameReading', `${v.word} ${form}: ${o.furi}`)
    })
  } else {
    // typed: every accepted spelling is a real conjugation of the word in that form
    const all = new Set([ans.word, ans.reading, ...ans.alt.flatMap((a: Q) => [a.word, a.reading])])
    ok(all.has(q.reading), 'conjType.readingNotInAnswer', `${v.word} ${form}`)
  }
  void conjugateLib
}

function fuzzTopics() {
  for (const file of topics) {
    for (const ref of quizRefs(file)) {
      for (let seed = 1; seed <= N(30); seed++) {
        CTX = `topic ${file.id} ${ref.level} ${ref.quiz.id} seed ${seed}`
        const qs = buildTopicSession(file, ref.level, mulberry32(seed)) as Q[]
        if (seed === 1 || qs.length === 0) {
          for (const q of qs) checkMc('topic', q, { options: [2, 6] })
          ok(qs.length === quizRefs(file, ref.level).length, 'topicSession.size')
          const ids = qs.map((q) => q.qid)
          ok(new Set(ids).size === ids.length, 'topicSession.dupQid', ids.join())
        }
        // every seed: the shuffled answer still points at the authored right option
        const q = qs.find((x) => x.qid === ref.quiz.id)
        if (q) {
          const right = ref.quiz.options[ref.quiz.answer]
          const shown = q.options[q.answer]
          const same = typeof right === 'string' ? shown.t === 'ja' && shown.furi === right : shown.t === 'loc' && JSON.stringify(shown.text) === JSON.stringify(right)
          ok(same, 'topicQuestion.answerMoved', `${ref.quiz.id}`)
        }
      }
    }
  }
}

function fuzzReading() {
  for (const ld of levels) {
    for (const p of ld.reading?.passages ?? []) {
      for (let seed = 1; seed <= N(8); seed++) {
        CTX = `${ld.level} reading ${p.id} seed ${seed}`
        const shuffleOpt = seed % 2 === 0
        const qs = passageQuestions(p, mulberry32(seed), shuffleOpt) as Q[]
        ok(qs.length === p.questions.length, 'passageQuestions.count')
        qs.forEach((q, i) => {
          checkMc('reading', q, { options: [2, 6] })
          const src = p.questions[i]
          ok(plainOf(q.options[q.answer]) === stripFurigana(src.options[src.answer]), 'reading.answerMoved', `${q.qid}`)
        })
        const ids = qs.map((q) => q.qid)
        ok(new Set(ids).size === ids.length, 'reading.dupQid', p.id)
      }
    }
    for (const c of ld.reading?.cloze ?? []) {
      for (let seed = 1; seed <= N(8); seed++) {
        CTX = `${ld.level} cloze ${c.id} seed ${seed}`
        const qs = clozeQuestions(c, mulberry32(seed), seed % 2 === 0) as Q[]
        ok(qs.length === c.blanks.length, 'cloze.count')
        qs.forEach((q, i) => {
          checkMc('cloze', q, { options: [2, 6] })
          ok(plainOf(q.options[q.answer]) === stripFurigana(c.blanks[i].options[c.blanks[i].answer]), 'cloze.answerMoved', q.qid)
          const marker = q.prompt.furi
          ok(c.text.some((par: string) => par.includes(marker)), 'cloze.blankMarkerNotInText', `${q.qid} ${marker}`)
        })
      }
    }
    for (const it of ld.listening) {
      CTX = `${ld.level} listening ${it.id}`
      const q = listeningQuestion(it) as Q
      checkMc('listening', q, { options: [2, 6] })
      ok(readingLib.transcript(it).length > 0, 'listening.nothingToPlay', it.id)
      ok(it.options.length >= 2 && it.answer < it.options.length, 'listening.answerRange', it.id)
    }
  }
}

/** Every item once or twice: each vocabulary, grammar, kanji and conjugation generator over all the real content. */
const phase = new Map<string, number>()
const timed = <T>(name: string, fn: () => T): T => {
  const t = Date.now()
  try {
    return fn()
  } finally {
    phase.set(name, (phase.get(name) ?? 0) + Date.now() - t)
  }
}
function fuzzExhaustive() {
  const q = questionsLib
  for (const ld of levels) {
    for (let pass = 1; pass <= N(1); pass++) {
      const rng = mulberry32(pass * 99991 + LEVELS.indexOf(ld.level))
      timed('vocab', () => { for (const v of ld.vocab) {
        CTX = `${ld.level} ${v.id} ${v.word} pass ${pass}`
        for (const dir of ['ja2m', 'm2ja'] as const) checkMc('vocab', q.vocabMeaningQuestion(v, ld.vocab, dir, rng), { pool: ld.vocab })
        checkMc('vocab', q.vocabListenQuestion(v, ld.vocab, rng), { pool: ld.vocab })
        if (q.canTypeReading(v)) checkType('vocab', q.vocabTypeQuestion(v))
        const kr = checkpointLib.kanjiReadingQuestion(v, ld.vocab, rng)
        if (kr) checkMc('kanjiReading', kr)
        const cx = checkpointLib.contextQuestion(v, ld.vocab, rng)
        if (cx) checkMc('context', cx, { pool: ld.vocab })
      } })
      const kanjiAll = levels.filter((x) => LEVELS.indexOf(x.level) <= LEVELS.indexOf(ld.level)).flatMap((x) => x.kanji)
      const kanjiPool = [...checkpointLib.kanjiCounts(ld.vocab).keys()]
      const homophones = checkpointLib.homophoneKanji(ld.vocab)
      timed('kanjiWriting', () => { for (const v of checkpointLib.kanjiCandidates(ld.vocab)) {
        CTX = `${ld.level} ${v.id} ${v.word} kanjiWriting pass ${pass}`
        const kw = checkpointLib.kanjiWritingQuestion(v, kanjiPool, homophones, rng, kanjiAll)
        if (kw) checkMc('kanjiWriting', kw)
      } })
      timed('grammar', () => { for (const p of ld.grammar) {
        CTX = `${ld.level} ${p.id} pass ${pass}`
        for (const f of p.fill) checkMc('grammarFill', q.grammarFillQuestion(p, f, rng))
        for (const o of p.order) checkOrder('grammarOrder', q.grammarOrderQuestion(p, o, rng))
        checkMc('grammarPattern', q.grammarPatternQuestion(p, ld.grammar, rng))
      } })
      timed('kanji', () => { for (const k of ld.kanji) {
        CTX = `${ld.level} kanji ${k.id} ${k.char} pass ${pass}`
        const qs = [
          kanjiLib.kanjiMeaningQuestion(k, ld.kanji, rng),
          kanjiLib.kanjiOwnReadingQuestion(k, ld.kanji, rng),
          kanjiLib.kanjiInWordReadingQuestion(k, wordsFor(ld), rng),
          kanjiLib.kanjiInWordWritingQuestion(k, wordsFor(ld), rng, ld.kanji),
          kanjiLib.kanjiFillQuestion(k, ld.kanji, wordsFor(ld), rng),
        ]
        qs.forEach((x, i) => {
          if (x) checkMc('kanjiDrill', x)
          else note(`kanjiDrill.noQuestion.${['meaning', 'ownReading', 'inWordReading', 'inWordWriting', 'fill'][i]}.${ld.level}`, k.char)
        })
        // a question per kanji must always be possible
        if (qs.every((x) => !x)) fail('kanjiDrill.kanjiHasNoQuestion', `${ld.level} ${k.id} ${k.char}`)
      } })
      // conjugation: every word in every form
      const { verbs, adjs } = conjDrillLib.drillPool(ld.vocab)
      timed('conj', () => { for (const e of [...verbs, ...adjs]) {
        CTX = `${ld.level} conj ${e.v.id} ${e.v.word} pass ${pass}`
        for (const form of conjugateLib.formsFor(e.c.group)) {
          const used = conjugateLib.isUsedForm(e.c.word, form, e.c.reading)
          const t = conjDrillLib.conjTypeQuestion(e.v, e.c, form)
          if (t) { checkType('conj', t); conjExtra(t) }
          const m = conjDrillLib.conjMcQuestion(e.v, e.c, form, rng)
          if (m) { checkMc('conj', m); conjExtra(m) }
          if (!t && !m && used && form !== 'dict' && form !== 'present') note(`conj.noQuestionForUsedForm.${ld.level}`, `${e.v.word} ${form}`)
        }
        const g = conjDrillLib.conjGroupQuestion(e.v, e.c)
        if (g) { checkMc('conj', g, { options: 3 }); conjExtra(g) }
      } })
    }
  }
}

/** A level with only a few words (or a hand-picked pool) must still give valid questions, never crash. */
function fuzzSmallPools() {
  for (let seed = 1; seed <= N(800); seed++) {
    const rng = mulberry32(seed * 7)
    const ld = choice(rng, levels.filter((l) => l.vocab.length))
    const k = randInt(rng, 1, 40)
    const pool = Array.from({ length: k }, () => choice(rng, ld.vocab)).filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i)
    const lesson = pool.slice(0, randInt(rng, 1, pool.length))
    CTX = `small pool ${ld.level} seed ${seed} pool ${pool.length} lesson ${lesson.length}`
    let qs: Q[] = []
    try {
      qs = questionsLib.buildVocabSession(lesson, pool, { listen: rng() < 0.5 }, mulberry32(seed)) as Q[]
    } catch (e) {
      fail('smallPool.vocabSessionThrows', String(e).slice(0, 200))
      continue
    }
    for (const q of qs) {
      if (q.kind === 'mc') {
        if (q.options.length < 4) note('smallPool.fewerThan4Options', `${q.variant}: ${q.options.length} options, pool ${pool.length}`)
        checkMc('smallPool', q, { options: [1, 4] })
      } else checkAny('smallPool', q)
    }
    const gp = ld.grammar.length ? Array.from({ length: randInt(rng, 1, 6) }, () => choice(rng, ld.grammar)).filter((v, i, a) => a.indexOf(v) === i) : []
    if (gp.length) {
      try {
        const gs = questionsLib.buildGrammarSession(gp, gp, {}, mulberry32(seed)) as Q[]
        for (const q of gs) checkAny('smallPool.grammar', q, { options: [1, 4] })
      } catch (e) {
        fail('smallPool.grammarSessionThrows', String(e).slice(0, 200))
      }
    }
    // placement with a tiny level
    try {
      const small: Q = { level: ld.level, vocab: pool, grammar: gp, checkpoint: null }
      const ps = buildPlacement([small], mulberry32(seed)) as Q[]
      for (const q of ps) if (q.kind === 'mc') checkMc('smallPool.placement', q, { options: [1, 4] })
      const r = scorePlacement(ps, ps.map((q) => q.answer))
      ok(r.levels.every((l) => l.percent === 100), 'smallPool.placementScore', '')
    } catch (e) {
      fail('smallPool.placementThrows', String(e).slice(0, 200))
    }
  }
}

/** Review and mistakes sessions, built as pages/common.tsx lookupOf() does, from ids of every kind and some that are not ids. */
function fuzzReview() {
  const grammarMap = new Map(levels.flatMap((l) => l.grammar.map((g) => [g.id, g] as const)))
  const kanjiMap = new Map(levels.flatMap((l) => l.kanji.map((k) => [k.id, k] as const)))
  const quizMap = new Map<string, Q>()
  for (const file of topics) for (const lvl of file.levels) for (const sec of lvl.sections) for (const qz of sec.quiz) quizMap.set(qz.id, { file, level: lvl.level })
  const lookup: Q = {
    vocab: allVocab,
    grammar: grammarMap,
    vocabPool: (item: VocabItem) => lv(item.level).vocab,
    other: (id: string, rng: Rng) => {
      const k = kanjiMap.get(id)
      if (k) return kanjiLib.kanjiQuestionForId(k, lv(k.level).kanji, allVocab, rng)
      const e = quizMap.get(id)
      if (e) {
        const ref = quizRefs(e.file, e.level).find((r) => r.quiz.id === id)
        return ref ? topicLib.quizQuestion(ref, rng) : undefined
      }
      return undefined
    },
  }
  const verbs = [...allVocab.values()].filter((v) => v.verbGroup)
  const bogus = ['', '#', 'n5-v-0001#', '#te', 'n5-v-0001#te#te', 'n5-v-0001#nope', '__proto__', 'constructor', 'n9-v-0001', 'n5-v-9999#te', 'n5-g-999', ' ', 'n5-v-0001 ']
  const allIds = [...allVocab.keys(), ...grammarMap.keys(), ...kanjiMap.keys(), ...quizMap.keys()]
  for (let seed = 1; seed <= N(300); seed++) {
    const rng = mulberry32(seed * 8191)
    const ids: string[] = []
    for (let i = 0; i < randInt(rng, 0, 40); i++) {
      const r = rng()
      if (r < 0.6) ids.push(choice(rng, allIds))
      else if (r < 0.8) {
        const v = choice(rng, verbs)
        ids.push(conjDrillLib.conjId(v.id, choice(rng, rng() < 0.2 ? ['group' as const] : conjugateLib.CONJ_FORMS)))
      } else ids.push(choice(rng, bogus))
    }
    const limit = choice(rng, [1, 5, 15, 20, 50])
    CTX = `review seed ${seed} limit ${limit} ids ${ids.length}`
    for (const [name, make] of [
      ['review', () => questionsLib.buildReviewSession(ids, lookup, mulberry32(seed), limit)],
      ['mistakes', () => questionsLib.buildMistakesSession(ids, lookup, { listen: rng() < 0.5 }, mulberry32(seed), limit)],
    ] as [string, () => Q[]][]) {
      let qs: Q[] = []
      try {
        qs = make()
      } catch (e) {
        fail(`${name}Session.throws`, String((e as Error).stack).slice(0, 300))
        continue
      }
      ok(qs.length <= limit, `${name}Session.overLimit`, `${qs.length} > ${limit}`)
      const known = new Set(ids.filter((id) => questionsLib.isKnownItem(id, { vocab: allVocab, grammar: grammarMap, kanji: kanjiMap, quiz: quizMap })))
      const askable = [...new Set(ids)].filter((id) => known.has(id))
      if (qs.length < Math.min(limit, askable.length) && name === 'review') note('reviewSession.knownIdSkipped', `${qs.length} questions from ${askable.length} known ids, limit ${limit}`)
      for (const q of qs) {
        if (q.kind === 'mc' && q.variant === 'conjGroup') checkMc(name, q, { options: 3 })
        else if (q.kind === 'flash') checkAny(name, q)
        else checkAny(name, q, { options: [2, 6] })
        const base = q.itemIds.map((id: string) => conjDrillLib.baseItemId(id))
        ok(q.itemIds.length > 0 && base.every((id: string) => allIds.includes(id) || q.kind === 'match'), `${name}Session.questionForUnknownId`, JSON.stringify(q.itemIds))
        if (q.itemIds.every((id: string) => ids.length && !ids.includes(id))) fail(`${name}Session.questionForIdNotAsked`, JSON.stringify(q.itemIds))
      }
      if (name === 'review') {
        const asked = qs.flatMap((q) => q.itemIds)
        ok(new Set(asked).size === asked.length || new Set(ids).size !== ids.length, 'reviewSession.sameIdTwice', '')
      }
    }
  }
  // known-id predicate must agree with what can be asked: a "known" id always yields a question
  CTX = 'isKnownItem vs generators'
  const sampleIds = [...allVocab.keys()].filter((_, i) => i % 97 === 0)
  for (const id of sampleIds) ok(questionsLib.isKnownItem(id, { vocab: allVocab, grammar: grammarMap }), 'isKnownItem.vocab', id)
  ok(!questionsLib.isKnownItem('n5-v-9999', { vocab: allVocab, grammar: grammarMap }) && !questionsLib.isKnownItem('__proto__', { vocab: allVocab, grammar: grammarMap }), 'isKnownItem.unknown')
}

/** conjugate() on real words in every form, and on garbage: no throw, no stray text. */
function fuzzConjugate() {
  const kana = /^[ぁ-ゟ゠-ヿー]+$/
  for (const ld of levels) {
    const { verbs, adjs } = conjDrillLib.drillPool(ld.vocab)
    for (const e of [...verbs, ...adjs]) {
      CTX = `${ld.level} ${e.v.id} ${e.v.word}`
      let all: Q[] = []
      try {
        all = conjugateLib.conjugateAll(e.c.word, e.c.reading, e.c.group)
      } catch (err) {
        fail('conjugateAll.throws', String(err).slice(0, 200))
        continue
      }
      for (const { form, result } of all) {
        const forms = [result, ...result.alt]
        for (const r of forms) {
          ok(typeof r.word === 'string' && r.word.length > 0 && typeof r.reading === 'string' && r.reading.length > 0, 'conjugate.emptyResult', `${e.v.word} ${form}`)
          ok(kana.test(r.reading), 'conjugate.readingNotKana', `${e.v.word} ${form}: ${r.reading}`)
          ok(!BAD.test(r.word) && !BAD.test(r.reading), 'conjugate.stray', `${e.v.word} ${form}`)
          ok(!/[{}|]/.test(r.word) && !/[{}|]/.test(r.reading), 'conjugate.markup', `${e.v.word} ${form}: ${r.word}`)
        }
        const accepted = new Set(forms.map((r) => r.reading))
        ok(accepted.size === forms.length, 'conjugate.duplicateAlt', `${e.v.word} ${form}`)
      }
    }
  }
  const rng = mulberry32(77)
  const chars = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽっゃゅょーアイウエオ漢字来行する']
  for (let i = 0; i < N(20000); i++) {
    const word = Array.from({ length: randInt(rng, 0, 7) }, () => choice(rng, chars)).join('')
    const reading = rng() < 0.6 ? word : Array.from({ length: randInt(rng, 0, 7) }, () => choice(rng, chars)).join('')
    const group = choice(rng, [1, 2, 3, 'i', 'na', 'noun'] as const)
    const form = choice(rng, conjugateLib.CONJ_FORMS)
    CTX = `conjugate garbage "${word}" "${reading}" ${group} ${form}`
    try {
      const r = conjugateLib.conjugate(word, reading, group, form)
      if (r) ok(typeof r.word === 'string' && typeof r.reading === 'string' && !BAD.test(r.word + r.reading), 'conjugate.garbageResult', JSON.stringify(r))
      conjugateLib.isUsedForm(word, form, reading)
      conjugateLib.looksIchidan(reading)
    } catch (err) {
      fail('conjugate.throwsOnGarbage', String(err).slice(0, 200))
    }
  }
}

/** The typed-reading checker: right answers in every accepted spelling pass, other words' readings do not, nothing throws. */
function fuzzTyping() {
  const kanaLib = kanaCheckLib
  const items = [...allVocab.values()]
  const typeable = items.filter((v) => questionsLib.canTypeReading(v))
  const own = mulberry32(7)
  for (const v of typeable.filter(() => own() < Math.min(1, N(3000) / typeable.length))) {
    CTX = `${v.id} ${v.word} ${v.reading}`
    const q = questionsLib.vocabTypeQuestion(v) as Q
    const rom = kanaLib.romaji(v.reading)
    const variants: [string, string][] = [
      ['reading', v.reading], ['katakana', toKatakanaSafe(v.reading)], ['romaji', rom], ['ROMAJI', rom.toUpperCase()],
      ['padded', `  ${v.reading} `], ['fullwidth romaji', rom.replace(/[a-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))], ['word', v.word],
    ]
    for (const [label, typed] of variants) {
      if (label === 'katakana' && v.reading.includes('ー')) continue
      if (!checkReading(typed, q.reading, q.accept)) fail(`typing.rightAnswerRejected.${label}`, `${v.word} typed "${typed}" for ${v.reading}`)
    }
    if (checkReading(v.reading + 'あ', q.reading, q.accept) || checkReading(v.reading.slice(1), q.reading, q.accept)) fail('typing.nearMissAccepted', `${v.word} ${v.reading}`)
  }
  // other words' readings
  const buckets = new Map<string, VocabItem[]>()
  for (const v of typeable) {
    const k = kanaLib.normalizeKana(v.reading)
    const key = `${k[0]}|${[...k].length}`
    buckets.set(key, [...(buckets.get(key) ?? []), v])
  }
  let reported = 0
  const sampleRng = mulberry32(31)
  const targets = new Set(typeable.filter(() => sampleRng() < Math.min(1, N(1500) / typeable.length)))
  for (const list of buckets.values()) {
    for (const b of list) {
      if (!targets.has(b)) continue
      const qb = questionsLib.vocabTypeQuestion(b) as Q
      for (const a of list) {
        if (a === b || a.reading === b.reading) continue
        if (kanaLib.normalizeKana(a.reading) === kanaLib.normalizeKana(b.reading)) continue
        if (qb.accept.includes(a.reading) || qb.accept.includes(a.word)) continue
        if (checkReading(a.reading, qb.reading, qb.accept) && reported++ < 1000) {
          CTX = `${b.id} ${b.word}`
          fail('typing.otherWordsReadingAccepted', `typing ${a.reading} (${a.word}, ${a.id}) is accepted for ${b.reading} (${b.word}, ${b.id})`)
        }
      }
    }
  }
  // the romaji without the ん apostrophe (kan'yuu typed as kanyuu) turns into kana of ANOTHER word
  {
    const byReading = new Map<string, VocabItem[]>()
    for (const v of items) byReading.set(kanaLib.normalizeKana(v.reading), [...(byReading.get(kanaLib.normalizeKana(v.reading)) ?? []), v])
    for (const v of items) {
      const own = kanaLib.normalizeKana(v.reading)
      const alt = kanaLib.normalizeKana(kanaLib.romaji(v.reading).replace(/'/g, ''))
      if (alt === own || !kanaLib.romaji(v.reading).includes("'")) continue
      // づ / ぢ typed as zu / ji (ず / じ) are the same sound and accepted on purpose.
      if (alt === own.replace(/づ/g, 'ず').replace(/ぢ/g, 'じ')) continue
      // The answer field turns typed romaji into kana, so the checker sees the kana.
      if (!kanaLib.checkReading(alt, v.reading)) continue
      for (const w of byReading.get(alt) ?? []) {
        CTX = `${v.id} ${v.word}`
        fail('typing.apostropheRomajiIsAnotherWord', `${v.word} (${v.reading}) accepts "${alt}" = ${w.word} (${w.id}); romaji ${kanaLib.romaji(v.reading)}`)
      }
    }
  }
  // garbage never throws
  const rng = mulberry32(5)
  const pieces = ['あ', 'ん', 'ー', 'n', "'", 'nn', ' ', '　', '〜', String.fromCharCode(0xd800), '😀', '漢', 'ｋ', 'ﾊ', String.fromCharCode(0), 'ゐ', 'ヰ', '.', '-', '－']
  for (let i = 0; i < N(20000); i++) {
    const t = Array.from({ length: randInt(rng, 0, 12) }, () => choice(rng, pieces)).join('')
    CTX = `checkReading garbage ${JSON.stringify(t)}`
    try {
      const r = checkReading(t, choice(rng, ['あいう', 'ローマじ', 'かたづける', '〜円', 'ん']), ['x'])
      kanaLib.normalizeKana(t)
      void r
    } catch (e) {
      fail('typing.throwsOnGarbage', String(e).slice(0, 150))
    }
  }
  // long pasted answers must not freeze the page (limit 300 ms)
  for (const [label, typed, want] of [
    ['5 000 kana', 'あ'.repeat(5000), 'あ'],
    ['20 000 kana', 'あ'.repeat(20000), 'あ'],
    ['12 おー pairs', 'おー'.repeat(12), 'おおおおお'],
    ['18 おー pairs', 'おー'.repeat(18), 'おおおおお'],
    ['22 えー pairs', 'えー'.repeat(22), 'えええ'],
  ] as const) {
    CTX = `checkReading ${label}`
    const t = Date.now()
    try {
      checkReading(typed, want)
    } catch (e) {
      fail('typing.throwsOnHugeInput', `${label}: ${String(e).slice(0, 100)}`)
    }
    const ms = Date.now() - t
    if (ms > 300) fail('typing.slowOnLongInput', `${label}: ${ms} ms for one answer check`)
  }
  // kana drill typing: every kana accepts its own romaji and char, and no two different sounds share an accepted spelling
  for (const script of ['hiragana', 'katakana'] as const) {
    const list = kanaCheckLib2.kanaList(script)
    for (const e of list) {
      const tq = kanaDrillLib.kanaTypeQuestion(e) as Q
      CTX = `kana ${e.char}`
      for (const typed of [e.romaji, e.romaji.toUpperCase(), e.char, ...(e.accept ?? [])]) {
        if (!checkReading(typed, tq.reading, tq.accept)) fail('kanaType.rightAnswerRejected', `${e.char}: "${typed}"`)
      }
    }
  }
}
const kanaCheckLib = await import('../../src/lib/kana.ts')
const kanaCheckLib2 = await import('../../src/lib/kanaChart.ts')
const kanaDrillLib = await import('../../src/lib/kanaDrill.ts')
const toKatakanaSafe = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))

function fuzzStatic() {
  CTX = 'confusable pairs'
  const { NEVER_PAIRS } = confusableLib
  for (const [a, b] of NEVER_PAIRS) {
    ok(allVocab.has(a) && allVocab.has(b), 'confusable.unknownId', `${a} ${b}`)
    ok(a !== b, 'confusable.selfPair', a)
  }
  const keys = NEVER_PAIRS.map(([a, b]) => [a, b].sort().join('|'))
  ok(new Set(keys).size === keys.length, 'confusable.duplicatePair')
  CTX = 'path references'
  for (const ld of levels) {
    ok(ld.vocab.every((v) => v.level === ld.level) && ld.grammar.every((g) => g.level === ld.level) && ld.kanji.every((k) => k.level === ld.level), 'data.levelField', ld.level)
    const ids = [...ld.vocab, ...ld.grammar, ...ld.kanji].map((x) => x.id)
    ok(new Set(ids).size === ids.length, 'data.duplicateIds', ld.level)
  }
}

// ---------- scoring ----------

const guideLevel = (l: Level) => (guide as Q).levels.find((x: Q) => x.level === l)

/** An answer index that is wrong for the question (choice questions have 4 pieces or the option count). */
const wrongOf = (q: Q) => (q.answer + 1) % (q.options?.length ?? q.pieces?.length ?? 4)

function randomAnswers(rng: Rng, qs: Q[], pCorrect: number): (number | null | undefined)[] {
  return qs.map((q) => {
    const r = rng()
    if (r < pCorrect) return q.answer
    const n = q.options?.length ?? q.pieces?.length ?? 4
    const x = rng()
    if (x < 0.2) return null
    if (x < 0.3) return undefined
    if (x < 0.4) return -1
    if (x < 0.5) return n + 3
    return (q.answer + 1 + Math.floor(rng() * (n - 1))) % n
  })
}

function fuzzScoreFormulas() {
  // exact scores for every correct/total pair a test can produce
  CTX = 'score formula scan'
  for (let total = 1; total <= 80; total++) {
    const qs = Array.from({ length: total }, (_, i) => ({ kind: 'mc', qid: `q${i}`, itemIds: [`i${i}`], options: [1, 2, 3, 4], answer: 0, section: 'grammar', level: 'N5' }))
    for (let c = 0; c <= total; c++) {
      const answers = qs.map((_, i) => (i < c ? 0 : 1))
      const r = scoreCheckpoint(qs as Q, answers)
      const exact = Math.floor((100 * c) / total)
      if (r.percent !== exact) fail('scoreCheckpoint.percentFloatError', `${c}/${total}: app ${r.percent}, exact ${exact}`)
      const exactPass = 100 * c >= PASS_MARK * total
      if (r.passed !== exactPass) fail('scoreCheckpoint.passFloatError', `${c}/${total}: passed ${r.passed}, exact ${exactPass} (percent ${r.percent})`)
      const p = scorePlacement(qs as Q, answers)
      if (p.levels[0].percent !== exact) fail('scorePlacement.percentFloatError', `${c}/${total}: app ${p.levels[0].percent}, exact ${exact}`)
      if (p.levels[0].passed !== exactPass) fail('scorePlacement.passFloatError', `${c}/${total}: passed ${p.levels[0].passed}, exact ${exactPass}`)
    }
  }
}

function checkCheckpointResult(qs: Q[], answers: (number | null | undefined)[], r: Q, label: string) {
  const expect = qs.filter((q, i) => answers[i] === q.answer).length
  ok(r.total === qs.length && r.correct === expect, `scoreCheckpoint.counts`, `${label}: ${r.correct}/${r.total}, expected ${expect}/${qs.length}`)
  ok(Number.isInteger(r.percent) && r.percent >= 0 && r.percent <= 100, 'scoreCheckpoint.percentRange', `${label}: ${r.percent}`)
  ok(r.passed === (r.total > 0 && r.percent >= PASS_MARK), 'scoreCheckpoint.passInconsistent', `${label}: ${r.percent} -> ${r.passed}`)
  ok(r.sections.reduce((n: number, s: Q) => n + s.total, 0) === r.total && r.sections.reduce((n: number, s: Q) => n + s.correct, 0) === r.correct, 'scoreCheckpoint.sectionSums', label)
  ok(r.sections.every((s: Q) => s.correct <= s.total && s.total > 0), 'scoreCheckpoint.sectionBounds', label)
  const wrongIds = new Set(qs.filter((q, i) => answers[i] !== q.answer).flatMap((q) => q.itemIds))
  ok(r.weakIds.length === new Set(r.weakIds).size && r.weakIds.every((id: string) => wrongIds.has(id)) && [...wrongIds].every((id) => r.weakIds.includes(id)), 'scoreCheckpoint.weakIds', label)
}

const sizes = new Map<string, [number, number]>()
function fuzzCheckpoint() {
  const contentOf = (ld: LevelData): Q => ({ level: ld.level, vocab: ld.vocab, grammar: ld.grammar, checkpoint: ld.checkpoint, kanji: levels.filter((x) => LEVELS.indexOf(x.level) <= LEVELS.indexOf(ld.level)).flatMap((x) => x.kanji) })
  for (const ld of levels) {
    if (!ld.vocab.length || !ld.grammar.length) continue
    const content = contentOf(ld)
    const wantTotal = Object.entries(DEFAULT_COUNTS).filter(([k]) => k !== 'reading').reduce((n, [, c]) => n + (c as number), 0)
    for (let seed = 1; seed <= N(250); seed++) {
      CTX = `${ld.level} checkpoint seed ${seed}`
      const rng = mulberry32(seed * 977)
      const qs = buildCheckpoint(content, mulberry32(seed)) as Q[]
      if (qs.length === 0) { fail('checkpoint.empty'); continue }
      const ids = qs.map((q) => q.qid)
      ok(new Set(ids).size === ids.length, 'checkpoint.dupQid', ids.filter((x, i) => ids.indexOf(x) !== i).join())
      for (const q of qs) checkAny('checkpoint', q, { options: [3, 4] })
      // section sizes: documented as 37-40 questions
      const per: Record<string, number> = {}
      for (const q of qs) per[q.section ?? '?'] = (per[q.section ?? '?'] ?? 0) + 1
      for (const [sec, want] of Object.entries(DEFAULT_COUNTS)) {
        if (sec === 'reading') continue
        const got = per[sec] ?? 0
        if (got > (want as number)) fail('checkpoint.sectionTooBig', `${sec}: ${got} > ${want}`)
        else if (got < (want as number)) note(`checkpoint.sectionShort.${ld.level}.${sec}`, `${got} of ${want}`)
      }
      if (qs.length < 30) note(`checkpoint.fewQuestions.${ld.level}`, `${qs.length} (default ${wantTotal}+reading)`)
      sizes.set(ld.level, [Math.min(sizes.get(ld.level)?.[0] ?? 1e9, qs.length), Math.max(sizes.get(ld.level)?.[1] ?? 0, qs.length)])
      // no word asked twice (its reading / meaning would be given away)
      const asked = qs.filter((q) => q.section !== 'reading').flatMap((q) => (q.itemIds as string[]).map((i) => i.split('#')[0]))
      const dups = asked.filter((x, i) => asked.indexOf(x) !== i)
      if (dups.length) note(`checkpoint.itemAskedTwice.${ld.level}`, dups.join())
      // scoring
      const n = qs.length
      checkCheckpointResult(qs, qs.map((q) => q.answer), scoreCheckpoint(qs, qs.map((q) => q.answer)), 'all right')
      const all = scoreCheckpoint(qs, qs.map((q) => q.answer))
      ok(all.percent === 100 && all.passed && all.weakIds.length === 0, 'scoreCheckpoint.allRightNot100', `${all.percent}`)
      const wrong = qs.map(wrongOf)
      const w = scoreCheckpoint(qs, wrong)
      ok(w.percent === 0 && !w.passed && w.correct === 0, 'scoreCheckpoint.allWrongNot0', `${w.percent}`)
      const blank = scoreCheckpoint(qs, [])
      ok(blank.percent === 0 && !blank.passed, 'scoreCheckpoint.blankNot0', `${blank.percent}`)
      const nulls = scoreCheckpoint(qs, Array(n).fill(null))
      ok(nulls.percent === 0 && !nulls.passed, 'scoreCheckpoint.nullsNot0', `${nulls.percent}`)
      for (let k = 0; k < 4; k++) {
        const answers = randomAnswers(rng, qs, rng())
        checkCheckpointResult(qs, answers, scoreCheckpoint(qs, answers), `random ${k}`)
      }
      ok(scoreCheckpoint([], []).percent === 0 && !scoreCheckpoint([], []).passed, 'scoreCheckpoint.emptyTest')
      // determinism of the question text
      if (seed % 25 === 0) {
        const strip = (a: Q[]) => JSON.stringify(a, (k, v) => (k === 'qid' ? undefined : v))
        ok(strip(buildCheckpoint(content, mulberry32(seed)) as Q[]) === strip(qs), 'checkpoint.notDeterministic', '')
      }
    }
  }
}

function fuzzPlacement() {
  const contents: Q[] = levels.map((ld) => ({ level: ld.level, vocab: ld.vocab, grammar: ld.grammar, checkpoint: ld.checkpoint }))
  const usable = contents.filter((c) => c.vocab.length >= 8 && c.grammar.length > 0)
  for (let seed = 1; seed <= N(1500); seed++) {
    CTX = `placement seed ${seed}`
    const rng = mulberry32(seed * 131)
    const qs = buildPlacement(contents, mulberry32(seed)) as Q[]
    const ids = qs.map((q) => q.qid)
    ok(new Set(ids).size === ids.length, 'placement.dupQid', '')
    for (const q of qs) {
      if (q.kind === 'order') checkOrder('placement', q)
      else checkMc('placement', q)
      ok(!!q.level, 'placement.noLevel', q.qid)
    }
    for (const c of usable) {
      const n = qs.filter((q) => q.level === c.level).length
      ok(n === PLACEMENT_PER_LEVEL, 'placement.perLevelCount', `${c.level}: ${n} questions`)
    }
    // each word / point at most once per level
    for (const c of usable) {
      const items = qs.filter((q) => q.level === c.level).map((q) => q.itemIds[0])
      ok(new Set(items).size === items.length, 'placement.itemTwice', `${c.level}`)
    }
    // levels are in order (easiest first)
    const order = qs.map((q) => LEVELS.indexOf(q.level))
    ok(order.every((x, i) => i === 0 || x >= order[i - 1]), 'placement.levelOrder', '')
    // scoring
    const checkResult = (answers: (number | null | undefined)[], label: string) => {
      const r = scorePlacement(qs, answers)
      for (const l of r.levels) {
        const own = qs.filter((q) => q.level === l.level)
        const correct = own.filter((q) => answers[qs.indexOf(q)] === q.answer).length
        ok(l.total === own.length && l.correct === correct, 'scorePlacement.counts', `${label} ${l.level}`)
        ok(Number.isInteger(l.percent) && l.percent >= 0 && l.percent <= 100, 'scorePlacement.percentRange', `${label} ${l.level} ${l.percent}`)
        ok(l.passed === (100 * l.correct >= PASS_MARK * l.total), 'scorePlacement.passInconsistent', `${label} ${l.level} ${l.correct}/${l.total} -> ${l.percent} ${l.passed}`)
      }
      const firstFail = r.levels.find((l) => !l.passed)
      ok(r.clearedAll === (r.levels.length > 0 && !firstFail), 'scorePlacement.clearedAll', label)
      ok(r.recommended === (firstFail?.level ?? r.levels[r.levels.length - 1]?.level), 'scorePlacement.recommended', `${label}: ${r.recommended}`)
      return r
    }
    const right = checkResult(qs.map((q) => q.answer), 'all right')
    ok(right.clearedAll && right.levels.every((l) => l.percent === 100), 'scorePlacement.allRightNot100', '')
    const wrong = checkResult(qs.map(wrongOf), 'all wrong')
    ok(wrong.levels.every((l) => l.percent === 0) && !wrong.clearedAll && wrong.recommended === 'N5', 'scorePlacement.allWrongNot0', JSON.stringify(wrong.recommended))
    checkResult([], 'blank')
    checkResult(randomAnswers(rng, qs, rng()), 'random')
  }
  CTX = 'placement empty'
  const none = scorePlacement([], [])
  ok(none.levels.length === 0 && none.recommended === undefined && !none.clearedAll, 'scorePlacement.empty', JSON.stringify(none))
}

function fuzzMock() {
  for (const ld of levels) {
    const gl = guideLevel(ld.level)
    if (!gl || !ld.vocab.length) continue
    const content: Q = { level: ld.level, vocab: ld.vocab, grammar: ld.grammar, checkpoint: ld.checkpoint, reading: ld.reading, listening: ld.listening, kanji: levels.filter((x) => LEVELS.indexOf(x.level) <= LEVELS.indexOf(ld.level)).flatMap((x) => x.kanji) }
    const noQuestionsFor = new Set<string>()
    for (let seed = 1; seed <= N(60); seed++) {
      CTX = `${ld.level} mock seed ${seed}`
      const rng = mulberry32(seed * 4241)
      const sections = mockLib.buildMock(content, gl, mulberry32(seed)) as Q[]
      const qs = sections.flatMap((s) => s.parts.flatMap((p: Q) => p.questions)) as Q[]
      const ids = qs.map((q) => q.qid)
      ok(new Set(ids).size === ids.length, 'mock.dupQid', ids.filter((x, i) => ids.indexOf(x) !== i).join())
      for (const s of sections) {
        for (const p of s.parts) {
          ok(p.questions.length > 0, 'mock.emptyPart', p.itemType)
          for (const q of p.questions) {
            if (q.kind === 'order') checkOrder('mock', q)
            else checkMc('mock', q, { options: [2, 6] })
            ok(q.itemType === p.itemType, 'mock.itemTypeMismatch', q.qid)
          }
          // the number of units for the part is the guide's, unless the content is short
          const want = gl.mock[p.itemType] as number
          const passageBased = !!(mockLib.PASSAGE_FORMAT as Q)[p.itemType]
          if (!passageBased && p.questions.length > want) fail('mock.partTooBig', `${p.itemType}: ${p.questions.length} > ${want}`)
        }
      }
      for (const [t, n] of Object.entries(gl.mock as Record<string, number>)) {
        const got = sections.flatMap((s) => s.parts).find((p: Q) => p.itemType === t)?.questions.length ?? 0
        if (n && got === 0) note(`mock.noQuestionsForType.${ld.level}`, t)
      }
      const scoringSeen = new Set(qs.map((q) => mockLib.scoringSectionOf(ld.level, q.itemType)))
      for (const sc of gl.scoring) if (!scoringSeen.has(sc.id)) noQuestionsFor.add(sc.id)
      // scoring
      const mapOf = (answers: (number | null | undefined)[]) => new Map<string, number | null>(qs.map((q, i) => [q.qid, (answers[i] ?? null) as number | null]))
      const check = (answers: (number | null | undefined)[], label: string) => {
        const r = mockLib.scoreMock(ld.level, gl, qs, mapOf(answers))
        for (const s of r.sections) {
          ok(Number.isInteger(s.score) && s.score >= 0 && s.score <= s.max, 'scoreMock.sectionScoreRange', `${label} ${s.id}: ${s.score}/${s.max}`)
          ok(s.correct <= s.total, 'scoreMock.sectionCounts', `${label} ${s.id}`)
          ok(s.passed === (s.score >= s.pass), 'scoreMock.sectionPassInconsistent', `${label} ${s.id}`)
          const total = qs.filter((q) => mockLib.scoringSectionOf(ld.level, q.itemType) === s.id).length
          ok(s.total === total, 'scoreMock.sectionTotal', `${label} ${s.id}: ${s.total} vs ${total}`)
        }
        ok(r.total.score === r.sections.reduce((n: number, s: Q) => n + s.score, 0), 'scoreMock.totalNotSum', label)
        ok(Number.isInteger(r.total.score) && r.total.score >= 0 && r.total.score <= r.total.max, 'scoreMock.totalRange', `${label}: ${r.total.score}/${r.total.max}`)
        ok(r.passed === (r.total.score >= r.total.pass && r.sections.every((s: Q) => s.passed)), 'scoreMock.passInconsistent', label)
        ok(r.parts.reduce((n: number, p: Q) => n + p.total, 0) === qs.length, 'scoreMock.partTotals', label)
        return r
      }
      const right = check(qs.map((q) => q.answer), 'all right')
      for (const s of right.sections) if (s.total > 0) ok(s.score === s.max, 'scoreMock.allRightNotMax', `${s.id}: ${s.score}/${s.max}`)
      ok(right.weakIds.length === 0, 'scoreMock.allRightHasWeak', '')
      const wrong = check(qs.map(wrongOf), 'all wrong')
      ok(wrong.total.score === 0 && !wrong.passed, 'scoreMock.allWrongNot0', `${wrong.total.score}`)
      const blank = check([], 'blank')
      ok(blank.total.score === 0 && !blank.passed, 'scoreMock.blankNot0', `${blank.total.score}`)
      check(randomAnswers(rng, qs, rng()), 'random')
      // a mock with every section present must be passable
      if (scoringSeen.size === gl.scoring.length) ok(right.passed, 'scoreMock.allRightDoesNotPass', `${right.total.score}/${right.total.pass}`)
    }
    for (const id of noQuestionsFor) note(`mock.sectionNeverFilled.${ld.level}`, `scoring section ${id} has no questions in the built exam: that section scores 0 and cannot be passed`)
  }
}

// ---------- SRS ----------

function fuzzSrs() {
  const weirdEf = [MIN_EASE, MIN_EASE + 0.01, 2.5, 3.4, 10, 1000, 1e6, 1e300, 1e308, Number.MAX_VALUE]
  const weirdIv = [0, 1, 6, 15, 365, 36499, 36500]
  for (let seed = 1; seed <= N(60000); seed++) {
    const rng = mulberry32(seed)
    const today0 = randInt(rng, 0, 30000)
    let card: Card | undefined
    if (rng() < 0.8) {
      card = {
        ef: rng() < 0.5 ? choice(rng, weirdEf) : MIN_EASE + rng() * 3,
        iv: rng() < 0.6 ? choice(rng, weirdIv) : randInt(rng, 0, 36500),
        reps: rng() < 0.2 ? 0 : randInt(rng, 0, 50),
        due: rng() < 0.2 ? 0 : today0 + randInt(rng, -400, 40000),
        lapses: randInt(rng, 0, 100),
      }
    }
    let today = today0
    const steps = randInt(rng, 1, 40)
    CTX = `srs seed ${seed} start ${JSON.stringify(card)}`
    let prev = card
    for (let s = 0; s < steps; s++) {
      today += rng() < 0.3 ? 0 : rng() < 0.05 ? -randInt(rng, 1, 3) : randInt(rng, 0, 500)
      const grade = randInt(rng, 0, 5) as Grade
      const c = review(prev, grade, today)
      const where = `step ${s} grade ${grade} today ${today} from ${JSON.stringify(prev)} -> ${JSON.stringify(c)}`
      const fin = [c.ef, c.iv, c.reps, c.due, c.lapses].every(Number.isFinite)
      if (!ok(fin, 'srs.nonFinite', where)) break
      ok(c.ef >= MIN_EASE, 'srs.efBelowFloor', where)
      ok(Number.isInteger(c.iv) && c.iv >= 0 && c.iv <= MAX_INTERVAL, 'srs.intervalRange', where)
      ok(Number.isInteger(c.due) && c.due >= today, 'srs.dueBeforeToday', where)
      ok(c.due === today + c.iv, 'srs.dueNotTodayPlusInterval', where)
      ok(Number.isInteger(c.reps) && c.reps >= 0 && Number.isInteger(c.lapses) && c.lapses >= (prev?.lapses ?? 0), 'srs.repsLapses', where)
      if (grade < 3) ok(c.reps === 0 && c.iv === 0 && c.due === today && c.lapses === (prev?.lapses ?? 0) + 1, 'srs.forgottenState', where)
      else ok(c.reps === (prev?.reps ?? 0) + 1 && c.iv >= 1 && c.lapses === (prev?.lapses ?? 0), 'srs.rememberedState', where)
      ok(isLearned(c) === c.reps >= 1, 'srs.isLearned', where)
      if (grade >= 3 && prev && prev.reps >= 2) ok(c.iv >= Math.min(MAX_INTERVAL, prev.iv + 1) || prev.iv >= MAX_INTERVAL, 'srs.intervalShrinks', where)
      prev = c
    }
  }
  CTX = 'srs misc'
  ok(!isLearned(undefined), 'srs.isLearnedUndefined')
  ok(review(undefined, 4, 100).due === 101, 'srs.newCardFirstReview')
}

async function fuzzStore() {
  const { useProgress } = await import('../../src/store/progress.ts')
  const { dayNumber } = await import('../../src/lib/srs.ts')
  const st = () => useProgress.getState()
  for (let seed = 1; seed <= N(300); seed++) {
    const rng = mulberry32(seed)
    st().reset()
    CTX = `store.answer seed ${seed}`
    const ids = ['a', 'b', 'c', 'n5-v-0001', '__proto__x']
    for (let i = 0; i < randInt(rng, 1, 60); i++) {
      const batch = subset(rng, ids, 0.5)
      const grade = randInt(rng, 0, 5) as Grade
      const before = { ...st().cards }
      st().answer(batch, grade)
      const today = dayNumber()
      for (const id of batch) {
        const c = st().cards[id]
        ok(!!c && Number.isFinite(c.ef) && c.ef >= MIN_EASE && Number.isInteger(c.due) && c.due >= today, 'store.cardInvariant', `${id} ${JSON.stringify(c)}`)
        if (grade < 3) ok(st().mistakes[id] !== undefined && c.reps === 0, 'store.wrongNotInMistakes', id)
        else if (before[id] && before[id].due > today) ok(JSON.stringify(c) === JSON.stringify(before[id]), 'store.notDueCardChanged', id)
      }
      ok(Object.values(st().days).every((n) => Number.isInteger(n) && n > 0), 'store.days', '')
    }
  }
  st().reset()
}

// ---------- study path ----------

const pathLib = await import('../../src/lib/path.ts')

function fuzzPath() {
  // 1. the share rule against exact integer arithmetic
  CTX = 'path pass share'
  for (let total = 1; total <= 400; total++) {
    const items = Array.from({ length: total }, (_, i) => ({ id: `v${i}`, lesson: 1 }))
    for (let learned = 0; learned <= total; learned++) {
      const cards: Record<string, Card> = {}
      for (let i = 0; i < learned; i++) cards[`v${i}`] = { ef: 2.5, iv: 1, reps: 1, due: 1, lapses: 0 }
      const sp = pathLib.stepProgress({ kind: 'vocab', lesson: 1 }, { level: 'N5', vocab: items, grammar: [], kanji: [], reading: null, listening: [], cards, done: {}, checkpointPassed: false })
      const exact = 5 * learned >= 4 * total
      if (sp.complete !== exact) fail('path.passShareFloatError', `${learned}/${total} learned: complete ${sp.complete}, exact ${exact}`)
      ok(sp.done === learned && sp.total === total && sp.done <= sp.total, 'path.stepCounts', `${learned}/${total}`)
    }
  }
  for (const score of [79, 79.99, 80, 80.00000000000001, 100]) ok(pathLib.itemPassed({ at: 1, score }) === score >= 80, 'path.itemPassedThreshold', String(score))
  ok(pathLib.itemPassed({ at: 1 }) && !pathLib.itemPassed(null) && !pathLib.itemPassed(undefined) && !pathLib.itemPassed(5), 'path.itemPassedShapes')

  // 2. the real paths against the real content
  for (const ld of levels) {
    if (!ld.path) continue
    const input = (cards: Record<string, Card>, done: Record<string, unknown>, passed: boolean): Q => ({
      level: ld.level, vocab: ld.vocab, grammar: ld.grammar, kanji: ld.kanji, reading: ld.reading, listening: ld.listening, cards, done, checkpointPassed: passed,
    })
    const steps = ld.path.stages.flatMap((s) => s.steps)
    CTX = `${ld.level} path content`
    const keys = steps.map(pathLib.pathStepKey)
    const dup = dupIn(keys)
    if (dup !== undefined) fail('path.duplicateStep', `${ld.level} ${dup}`)
    for (const st of steps) {
      const sp = pathLib.stepProgress(st, input({}, {}, false))
      if (sp.total === 0) fail('path.stepWithNoItems', `${ld.level} ${pathLib.pathStepKey(st)}: total 0, can never complete, nextStep stays here forever`)
      ok(!sp.complete, 'path.completeWithNoProgress', `${ld.level} ${pathLib.pathStepKey(st)}`)
    }
    const lessonsSeen = (kind: 'vocab' | 'grammar' | 'kanji', items: readonly { lesson: number }[]) => {
      const inPath = new Set(steps.filter((s) => s.kind === kind).map((s: Q) => s.lesson))
      for (const l of new Set(items.map((i) => i.lesson))) if (!inPath.has(l)) note(`path.lessonNotInPath.${ld.level}`, `${kind} lesson ${l}`)
    }
    lessonsSeen('vocab', ld.vocab); lessonsSeen('grammar', ld.grammar); lessonsSeen('kanji', ld.kanji)
    // 3. random progress states
    const learnable = [...ld.vocab.map((v) => v.id), ...ld.grammar.map((g) => g.id), ...ld.kanji.map((k) => k.id)]
    const doneIds = [...(ld.reading?.passages.map((p) => p.id) ?? []), ...(ld.reading?.cloze.map((c) => c.id) ?? []), ...ld.listening.map((i) => i.id), 'kana', `guide:${ld.level}`, `mock:${ld.level}`, `conj:${ld.level}`, ...topics.map((t) => `topic:${t.id}:${ld.level}`)]
    for (let seed = 1; seed <= N(300); seed++) {
      CTX = `${ld.level} path seed ${seed}`
      const rng = mulberry32(seed)
      const p = rng()
      const cards: Record<string, Card> = {}
      for (const id of learnable) {
        const r = rng()
        if (r < p) cards[id] = { ef: 2.5, iv: 1, reps: choice(rng, [0, 1, 1, 5]), due: 1, lapses: 0 }
      }
      for (let i = 0; i < 5; i++) cards[`unknown-${i}`] = { ef: 2.5, iv: 1, reps: 1, due: 1, lapses: 0 }
      const done: Record<string, unknown> = {}
      const weird: unknown[] = [null, 0, 5, 'x', [], {}, { score: '90' }, { score: null }, { at: 1, score: 79.9 }, { at: 1, score: 80 }, { at: 1 }, { at: 1, score: 100 }]
      for (const id of doneIds) if (rng() < p) done[id] = rng() < 0.8 ? { at: 1, ...(rng() < 0.7 ? { score: randInt(rng, 0, 100) } : {}) } : choice(rng, weird)
      done['unknown'] = { at: 1 }
      const inp = input(cards, done, rng() < p)
      let completeCount = 0
      let firstIncomplete = -1
      steps.forEach((st, i) => {
        const sp = pathLib.stepProgress(st, inp)
        ok(Number.isInteger(sp.done) && Number.isInteger(sp.total) && sp.done >= 0 && sp.done <= sp.total, 'path.doneExceedsTotal', `${pathLib.pathStepKey(st)} ${sp.done}/${sp.total}`)
        ok(typeof sp.complete === 'boolean' && (!sp.complete || sp.total > 0), 'path.completeWithoutItems', pathLib.pathStepKey(st))
        if (sp.complete) completeCount++
        else if (firstIncomplete < 0) firstIncomplete = i
      })
      const pos = pathLib.nextStep(ld.path, inp)
      const tot = pathLib.pathTotals(ld.path, inp)
      ok(tot.total === steps.length && tot.done === completeCount, 'path.totals', `${tot.done}/${tot.total} vs ${completeCount}/${steps.length}`)
      if (firstIncomplete < 0) ok(pos === undefined, 'path.nextStepWhenAllDone', JSON.stringify(pos))
      else {
        const real = pos && ld.path.stages[pos.stage]?.steps[pos.step]
        ok(!!real && pos!.index === firstIncomplete && steps[firstIncomplete] === real, 'path.nextStepWrong', `${JSON.stringify(pos)} expected index ${firstIncomplete}`)
      }
    }
    // everything done -> undefined
    CTX = `${ld.level} path all done`
    const cards: Record<string, Card> = Object.fromEntries(learnable.map((id) => [id, { ef: 2.5, iv: 1, reps: 1, due: 1, lapses: 0 }]))
    const done = Object.fromEntries(doneIds.map((id) => [id, { at: 1, score: 100 }]))
    const full = input(cards, done, true)
    const left = steps.filter((s) => !pathLib.stepProgress(s, full).complete)
    ok(left.length === 0 && pathLib.nextStep(ld.path, full) === undefined, 'path.cannotCompleteEverything', left.map(pathLib.pathStepKey).join())
  }
}

// ---------- backup ----------

async function fuzzBackup() {
  const backup = await import('../../src/lib/backup.ts')
  const { migrateMovedIds, MOVED_IDS } = await import('../../src/data/movedIds.ts')
  const { dayNumber } = await import('../../src/lib/srs.ts')
  const protoBefore = Object.getOwnPropertyNames(Object.prototype).sort().join()
  const day = dayNumber()
  const randState = (rng: Rng): Q => {
    const cards: Record<string, Card> = {}
    const mistakes: Record<string, { n: number; at: number }> = {}
    const days: Record<string, number> = {}
    for (let i = 0; i < randInt(rng, 0, 30); i++) {
      cards[`n${randInt(rng, 1, 5)}-v-${randInt(rng, 5000, 9999)}`] = {
        ef: MIN_EASE + Math.round(rng() * 400) / 100,
        iv: randInt(rng, 0, 36500),
        reps: randInt(rng, 0, 100),
        due: randInt(rng, 0, day + 36500),
        lapses: randInt(rng, 0, 50),
      }
    }
    for (let i = 0; i < randInt(rng, 0, 10); i++) mistakes[`n3-g-${randInt(rng, 1, 999)}`] = { n: randInt(rng, 1, 20), at: randInt(rng, 0, 2e12) }
    for (let i = 0; i < randInt(rng, 0, 40); i++) days[`${randInt(rng, 2020, 2030)}-${String(randInt(rng, 1, 12)).padStart(2, '0')}-${String(randInt(rng, 1, 28)).padStart(2, '0')}`] = randInt(rng, 0, 500)
    const checkpoints: Q = {}
    for (const l of subset(rng, LEVELS)) checkpoints[l] = { best: randInt(rng, 0, 100), passed: rng() < 0.5, attempts: randInt(rng, 0, 9), at: randInt(rng, 0, 2e12) }
    const conj: Q = {}
    for (const f of subset(rng, VERB_FORMS)) conj[f] = { right: randInt(rng, 0, 99), wrong: randInt(rng, 0, 99) }
    const done: Q = {}
    for (let i = 0; i < randInt(rng, 0, 10); i++) done[`topic:x${i}:N5`] = rng() < 0.5 ? { at: randInt(rng, 0, 2e12) } : { at: randInt(rng, 0, 2e12), score: randInt(rng, 0, 100) }
    return { cards, mistakes, days, checkpoints, unlocked: subset(rng, LEVELS), conj, done }
  }
  const settings: Q = { lang: 'en', showBoth: true, furigana: 'tap', romaji: false, theme: 'dark', unlockAll: false, timer: true, listenRate: '0.85' }
  const stable = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))

  // 1. round trip
  for (let seed = 1; seed <= N(1500); seed++) {
    CTX = `backup roundtrip seed ${seed}`
    const rng = mulberry32(seed)
    const progress = randState(rng)
    const drill = rng() < 0.5 ? { levels: ['N5'], verbForms: ['te'], adjForms: [], kinds: ['type'], size: 10 } : undefined
    const file = backup.buildExport(progress, settings, new Date(randInt(rng, 0, 4e12)), drill as Q)
    const parsed = backup.parseExport(JSON.stringify(file))
    if (!ok(parsed !== undefined, 'backup.ownExportRejected', stable(file).slice(0, 200))) continue
    {
      const a = stable(file.progress)
      const b = stable(parsed!.progress)
      if (a !== b) {
        let i = 0
        while (a[i] === b[i]) i++
        fail('backup.roundTripChanged', `seed ${seed}: exported ...${a.slice(Math.max(0, i - 80), i + 60)} / imported ...${b.slice(Math.max(0, i - 80), i + 60)}`)
      }
    }
    ok(stable(parsed!.settings) === stable(settings), 'backup.settingsRoundTrip', stable(parsed!.settings))
    ok(parsed!.exportedAt === file.exportedAt, 'backup.exportedAt')
    ok(backup.parseExport(JSON.stringify(parsed)) !== undefined, 'backup.reparse', '')
    const again = backup.parseExport(JSON.stringify(backup.buildExport(parsed!.progress as Q, settings, new Date(0))))
    ok(!!again && stable(again.progress) === stable(parsed!.progress), 'backup.notIdempotent', '')
  }

  // 2. moved ids
  CTX = 'backup moved ids'
  for (const [from, to] of Object.entries(MOVED_IDS)) {
    const a: Card = { ef: 2.5, iv: 6, reps: 2, due: 100, lapses: 0 }
    const b: Card = { ef: 2.0, iv: 15, reps: 3, due: 90, lapses: 1 }
    const m = migrateMovedIds({ cards: { [from]: a, [to]: b }, mistakes: { [from]: { n: 2, at: 5 }, [to]: { n: 1, at: 9 } } })
    ok(!(from in m.cards!) && m.cards![to].reps === 3 && m.mistakes![to].n === 3 && m.mistakes![to].at === 9, 'migrateMovedIds.merge', from)
    ok(stable(migrateMovedIds(m)) === stable(m), 'migrateMovedIds.notIdempotent', from)
  }

  // 3. hostile input
  const valid = JSON.parse(JSON.stringify(backup.buildExport(randState(mulberry32(5)), settings, new Date(1e12), { levels: ['N5'], verbForms: [], adjForms: [], kinds: [], size: 10 } as Q)))
  valid.progress.cards['n5-v-0001'] = { ef: 2.5, iv: 6, reps: 2, due: 20000, lapses: 0 }
  const validText = JSON.stringify(valid)
  const junk: unknown[] = [null, true, false, 0, -1, 1.5, 1e308, -1e308, '', 'x', 'NaN', 'undefined', '__proto__', [], {}, [[]], { a: 1 }, 2 ** 53, -(2 ** 53), 1e-320, 36500, 36501, '2026-02-31', '9999-99-99']
  const mutate = (rng: Rng, x: Q, depth = 0): Q => {
    if (x && typeof x === 'object') {
      const keys = Object.keys(x)
      const out: Q = Array.isArray(x) ? [...x] : { ...x }
      const r = rng()
      if (keys.length && r < 0.35) {
        const k = choice(rng, keys)
        out[k] = depth < 4 && rng() < 0.6 ? mutate(rng, out[k], depth + 1) : choice(rng, junk)
      } else if (keys.length && r < 0.5) {
        if (Array.isArray(out)) out.splice(Math.floor(rng() * out.length), 1)
        else delete out[choice(rng, keys)]
      } else if (r < 0.65 && !Array.isArray(out)) {
        out[choice(rng, ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', '2026-01-01', 'n5-v-0001'])] = choice(rng, [{ ef: 2.5, iv: 1, reps: 1, due: 1, lapses: 0 }, junk[8], {}, 3, { n: 1, at: 1 }, { right: 1, wrong: 1 }])
      } else if (keys.length) {
        const k = choice(rng, keys)
        out[k] = mutate(rng, out[k], depth + 1)
      }
      return out
    }
    return choice(rng, junk)
  }
  const accepted: Q[] = []
  const tryParse = (text: string, label: string) => {
    let r: Q
    try {
      r = backup.parseExport(text)
    } catch (e) {
      return fail('backup.parseExportThrows', `${label}: ${String(e).slice(0, 120)}`)
    }
    if (protoBefore !== Object.getOwnPropertyNames(Object.prototype).sort().join() || ({} as Q).ef !== undefined || ({} as Q).iv !== undefined)
      fail('backup.prototypePollution', label)
    if (r === undefined) return
    const re = backup.ExportSchema.safeParse(r)
    if (!re.success) return fail('backup.resultFailsOwnSchema', `${label}: ${re.error.issues[0]?.message}`)
    accepted.push(r)
    checkAccepted(r, label)
  }
  const checkAccepted = (r: Q, label: string) => {
    for (const [obj, name] of [[r.progress.cards, 'cards'], [r.progress.mistakes, 'mistakes'], [r.progress.conj, 'conj'], [r.progress.done, 'done'], [r.progress, 'progress'], [r, 'file']] as [Q, string][]) {
      if (Object.getPrototypeOf(obj) !== Object.prototype) fail('backup.prototypeReplaced', `${label}: ${name} has a foreign prototype`)
    }
    for (const [id, c] of Object.entries(r.progress.cards) as [string, Card][]) {
      for (const g of [1, 3, 4, 5] as Grade[]) {
        const n = review(c, g, day)
        if (![n.ef, n.iv, n.due].every(Number.isFinite) || n.ef < MIN_EASE || n.due < day) {
          fail('backup.importedCardBreaksScheduler', `${label}: ${id} ${JSON.stringify(c)} grade ${g} -> ${JSON.stringify(n)}`)
          break
        }
      }
    }
  }
  for (let seed = 1; seed <= N(6000); seed++) {
    CTX = `backup mutate seed ${seed}`
    const rng = mulberry32(seed * 2654435761)
    let obj: Q = JSON.parse(validText)
    for (let i = 0; i < randInt(rng, 1, 3); i++) obj = mutate(rng, obj)
    let text = JSON.stringify(obj)
    const r = rng()
    if (r < 0.1) text = text.slice(0, Math.floor(rng() * text.length))
    else if (r < 0.2) {
      const at = Math.floor(rng() * text.length)
      text = text.slice(0, at) + choice(rng, ['}', '{', '"', ',', '1e999', '-1e999', '\u0000', 'NaN', 'Infinity', 'null']) + text.slice(at + 1)
    } else if (r < 0.25) text = text.replace(/\b(\d+)\b/, choice(rng, ['1e999', '-0', '0.0000001', '1E2', '99999999999999999999']))
    tryParse(text, `seed ${seed}`)
  }
  // raw JSON text of other shapes
  CTX = 'backup raw'
  const texts: [string, string][] = [
    ['empty', ''], ['whitespace', '   '], ['null', 'null'], ['array', '[]'], ['number', '1'], ['string', '"x"'], ['bom', '﻿' + validText], ['nul', validText + '\u0000'],
    ['depth array 100k', '['.repeat(100000) + ']'.repeat(100000)],
    ['depth object 50k', '{"a":'.repeat(50000) + '1' + '}'.repeat(50000)],
    ['huge string', JSON.stringify({ ...valid, exportedAt: 'x'.repeat(8_000_000) })],
    ['huge key', JSON.stringify({ ...valid, ['k'.repeat(2_000_000)]: 1 })],
    ['ef 1e999', validText.replace('"ef":2.5', '"ef":1e999')],
    ['ef 1e308', validText.replace('"ef":2.5', '"ef":1e308')],
    ['ef 1e300', validText.replace('"ef":2.5', '"ef":1e300')],
    ['iv 36500', validText.replace('"iv":6', '"iv":36500')],
    ['due huge', validText.replace('"due":20000', '"due":9007199254740991')],
    ['proto card', validText.replace('"cards":{', '"cards":{"__proto__":{"ef":2.5,"iv":1,"reps":1,"due":1,"lapses":0},')],
    ['proto mistakes', validText.replace('"mistakes":{', '"mistakes":{"__proto__":{"n":1,"at":1},')],
    ['proto done', validText.replace('"done":{', '"done":{"__proto__":{"at":1},')],
    ['proto root', validText.replace('{"app"', '{"__proto__":{"polluted":true},"app"')],
    ['constructor card', validText.replace('"cards":{', '"cards":{"constructor":{"ef":2.5,"iv":1,"reps":1,"due":1,"lapses":0},')],
    ['version 2', validText.replace('"version":1', '"version":2')],
    ['day key 2026-02-31', validText.replace('"days":{', '"days":{"2026-02-31":5,')],
    ['day key 0000-00-00', validText.replace('"days":{', '"days":{"0000-00-00":5,')],
    ['day key 9999-99-99', validText.replace('"days":{', '"days":{"9999-99-99":5,')],
    ['duplicate keys', validText.replace('"version":1', '"version":1,"version":1')],
  ]
  for (const [label, text] of texts) tryParse(text, label)
  ok(({} as Q).polluted === undefined, 'backup.prototypePollution', '__proto__ at the root polluted Object.prototype')
  // non-string argument
  for (const x of [undefined, null, 5, {}, []]) {
    try {
      const r = (backup.parseExport as Q)(x)
      ok(r === undefined, 'backup.nonStringAccepted', String(x))
    } catch (e) {
      fail('backup.parseExportThrowsOnNonString', `${String(x)}: ${String(e).slice(0, 80)}`)
    }
  }
  CTX = 'backup accepted'
  note('backup.accepted', `${accepted.length} mutated inputs were accepted as valid`)
  // impossible day keys the schema accepts: how the streak code copes
  const streak = await import('../../src/lib/streak.ts')
  const weirdDays = { '2026-02-31': 1, '2026-03-01': 1, '2026-03-02': 1, '2026-03-03': 1 }
  CTX = 'streak impossible day keys'
  const ls = streak.longestStreak(weirdDays)
  if (ls !== 3) note('streak.impossibleDayKeyCounted', `{2026-02-31, 03-01, 03-02, 03-03} -> longestStreak ${ls} (02-31 is not a day; schema accepts it)`)
}

// ---------- time zones ----------

async function runTime(tz: string) {
  const { dayKey, dayNumber, DAY_MS, review, newCard } = await import('../../src/lib/srs.ts')
  const { currentStreak, longestStreak } = await import('../../src/lib/streak.ts')
  if (new Date(2024, 0, 1).getTimezoneOffset() === new Date(2024, 6, 1).getTimezoneOffset() && tz.includes('/') && !['Asia/Taipei', 'Asia/Kolkata', 'Asia/Kathmandu', 'Pacific/Kiritimati', 'Pacific/Apia', 'Africa/Cairo'].includes(tz) && tz !== 'UTC')
    note('tz.noDst', `${tz}: no offset change between January and July 2024`)
  const rng = mulberry32(12345)
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
  const keyNum = (k: string) => {
    const [y, m, d] = k.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / DAY_MS
  }
  const shift = (k: string, days: number) => new Date((keyNum(k) + days) * DAY_MS).toISOString().slice(0, 10)
  const check = (ms: number, why: string) => {
    const d = new Date(ms)
    const intl = fmt.format(d)
    const key = dayKey(d)
    const num = dayNumber(d)
    if (key !== intl) fail('tz.dayKeyDiffersFromIntl', `${why} ${d.toISOString()}: dayKey ${key}, Intl ${intl}`)
    if (num !== keyNum(key)) fail('tz.dayNumberDiffersFromDayKey', `${why} ${d.toISOString()}: dayNumber ${num}, dayKey ${key} (= ${keyNum(key)})`)
    checks.n += 2
  }
  // scan 1990..2040 hourly for offset changes, then minute by minute around them
  const start = Date.UTC(1990, 0, 1)
  const end = Date.UTC(2040, 0, 1)
  let last = new Date(start).getTimezoneOffset()
  const changes: number[] = []
  let lastNum = dayNumber(new Date(start))
  const skips: number[] = []
  for (let t = start; t < end; t += 3_600_000) {
    const off = new Date(t).getTimezoneOffset()
    if (off !== last) {
      changes.push(t)
      last = off
    }
    const num = dayNumber(new Date(t))
    if (num < lastNum) fail('tz.dayNumberWentBackwards', `${new Date(t).toISOString()}: ${lastNum} -> ${num}`)
    if (num > lastNum + 1) skips.push(t)
    if (num > lastNum + 1) note('tz.dayNumberSkipsDays', `${new Date(t).toISOString()}: ${lastNum} -> ${num} (the zone skipped a date)`)
    lastNum = num
    if (t % (24 * 3_600_000 * 7) === 0) check(t, 'hourly')
  }
  for (const c of changes) for (let m = -240; m <= 240; m += 1) check(c + m * 60_000, 'transition')
  // around local midnight, and random instants
  for (let i = 0; i < 20000; i++) {
    const t = start + Math.floor(rng() * (end - start))
    const d = new Date(t)
    const mid = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    check(mid - 1, 'before midnight')
    check(mid, 'midnight')
    check(mid + 1, 'after midnight')
    check(t, 'random')
  }
  CTX = `TZ=${tz} (${changes.length} offset changes 1990-2040)`

  // streak against a calendar model
  const days = (s: Record<string, number>) => s
  const modelCurrent = (map: Record<string, number>, now: Date) => {
    const today = fmt.format(now)
    let k = (map[today] ?? 0) > 0 ? today : shift(today, -1)
    let n = 0
    while ((map[k] ?? 0) > 0) {
      n++
      k = shift(k, -1)
    }
    return n
  }
  const modelLongest = (map: Record<string, number>) => {
    const ks = Object.keys(map).filter((k) => map[k] > 0).map(keyNum).sort((a, b) => a - b)
    let best = 0
    let run = 0
    ks.forEach((x, i) => {
      run = i > 0 && x - ks[i - 1] === 1 ? run + 1 : i > 0 && x === ks[i - 1] ? run : 1
      best = Math.max(best, run)
    })
    return best
  }
  const nowsAround = [...changes.slice(0, 40), ...changes.slice(-40)]
  for (let i = 0; i < 6000; i++) {
    const base = rng() < 0.5 && nowsAround.length ? choice(rng, nowsAround) + randInt(rng, -48, 48) * 3_600_000 : start + Math.floor(rng() * (end - start))
    const now = new Date(base + randInt(rng, 0, 3_599_999))
    const today = fmt.format(now)
    // a zone that skipped a calendar date (Kiritimati 1994, Apia 2011): the calendar model does not apply for a while after
    if (skips.some((s) => now.getTime() >= s - 3 * DAY_MS && now.getTime() - s < 100 * DAY_MS)) continue
    const map: Record<string, number> = {}
    const mode = rng()
    for (let off = -70; off <= 5; off++) {
      const p = mode < 0.3 ? 0.97 : mode < 0.6 ? 0.5 : 0.15
      if (off > 0 && rng() < 0.9) continue
      if (rng() < p) map[shift(today, off)] = randInt(rng, 0, 4)
    }
    const cur = currentStreak(days(map), now)
    const want = modelCurrent(map, now)
    if (cur !== want) fail('streak.currentWrong', `now ${now.toISOString()} (${today}) days ${JSON.stringify(Object.keys(map).sort().slice(-12))}: got ${cur}, expected ${want}`)
    ok(Number.isInteger(cur) && cur >= 0, 'streak.currentRange', String(cur))
    const lon = longestStreak(map)
    const wantL = modelLongest(map)
    if (lon !== wantL) fail('streak.longestWrong', `days ${JSON.stringify(Object.keys(map).sort())}: got ${lon}, expected ${wantL}`)
    // future activity (clock was set ahead) must not make the streak negative or larger than the longest
    const futureOnly = Object.fromEntries(Object.entries(map).filter(([k]) => k > today))
    ok(currentStreak(futureOnly, now) === 0, 'streak.futureCounted', `${tz} ${JSON.stringify(futureOnly)}`)
  }
  ok(currentStreak({}, new Date()) === 0 && longestStreak({}) === 0, 'streak.empty')
  // the store's rule for "today" with a clock that moves
  for (let i = 0; i < 2000; i++) {
    const t = start + Math.floor(rng() * (end - start))
    const today = dayNumber(new Date(t))
    const c = review(i % 3 === 0 ? undefined : newCard(today), 4, today)
    ok(c.due - today === c.iv && Number.isInteger(c.due), 'tz.srsDue', `${tz}`)
  }
}

function runTimeZones() {
  const zones = ['UTC', 'Asia/Taipei', 'Pacific/Kiritimati', 'America/Adak', 'Pacific/Pago_Pago', 'Asia/Kolkata', 'Asia/Kathmandu', 'Pacific/Chatham', 'Australia/Lord_Howe', 'America/Sao_Paulo', 'America/St_Johns', 'Europe/London', 'America/New_York', 'Pacific/Apia', 'Africa/Cairo']
  const self = fileURLToPath(import.meta.url)
  for (const tz of zones) {
    const r = spawnSync(process.execPath, ['--import', 'tsx', self, '--time'], { env: { ...process.env, TZ: tz, FUZZ_SCALE: String(SCALE) }, encoding: 'utf8', maxBuffer: 1 << 28 })
    const m = /@@RESULT@@(.*)/.exec(r.stdout ?? '')
    if (!m) {
      CTX = `TZ=${tz}`
      fail('tz.childCrashed', `${(r.stderr ?? '').slice(-400)} ${(r.stdout ?? '').slice(-200)}`)
      continue
    }
    const res = JSON.parse(m[1]) as { fails: [string, Entry][]; notes: [string, Entry][]; checks: number }
    checks.n += res.checks
    const merge = (into: Map<string, Entry>, list: [string, Entry][]) => {
      for (const [k, e] of list) {
        const t = into.get(k) ?? { count: 0, examples: [] }
        t.count += e.count
        for (const ex of e.examples) if (t.examples.length < 3) t.examples.push(ex)
        into.set(k, t)
      }
    }
    merge(fails, res.fails)
    merge(notes, res.notes)
    console.log(`  TZ ${tz}: ${res.checks} checks, ${res.fails.length} failing keys`)
  }
}

// =====================================================================================
// run
// =====================================================================================

const areas: [string, () => void | Promise<void>][] = [
  ['vocab', fuzzVocab],
  ['grammar', fuzzGrammar],
  ['kanji', fuzzKanji],
  ['kana', fuzzKana],
  ['conj', fuzzConj],
  ['topics', fuzzTopics],
  ['exhaustive', fuzzExhaustive],
  ['smallpool', fuzzSmallPools],
  ['review', fuzzReview],
  ['conjugate', fuzzConjugate],
  ['typing', fuzzTyping],
  ['static', fuzzStatic],
  ['reading', fuzzReading],
  ['scoring', fuzzScoreFormulas],
  ['checkpoint', fuzzCheckpoint],
  ['placement', fuzzPlacement],
  ['mock', fuzzMock],
  ['srs', fuzzSrs],
  ['store', fuzzStore],
  ['path', fuzzPath],
  ['backup', fuzzBackup],
  ['time', runTimeZones],
]

for (const [name, fn] of areas) {
  if (!want(name)) continue
  const t = Date.now()
  const before = [...fails.values()].reduce((n, e) => n + e.count, 0)
  try {
    await fn()
  } catch (e) {
    CTX = name
    fail(`${name}.fuzzerCrashed`, String((e as Error)?.stack ?? e).slice(0, 500))
  }
  const after = [...fails.values()].reduce((n, e) => n + e.count, 0)
  if (name === 'exhaustive') console.log('  phases: ' + [...phase].map(([k, v]) => `${k} ${v} ms`).join(', '))
  console.log(`${name.padEnd(11)} ${String(Date.now() - t).padStart(7)} ms   ${after - before} failures`)
}

const show = (title: string, map: Map<string, Entry>) => {
  console.log(`\n=== ${title}: ${map.size} kinds ===`)
  for (const [k, e] of [...map].sort(([a], [b]) => (a < b ? -1 : 1))) {
    console.log(`${k}  x${e.count}`)
    for (const ex of e.examples) console.log(`    ${ex}`)
  }
}
show('FAILURES', fails)
show('NOTES (suspicious, not failures)', notes)
console.log('\nmultiple-choice questions checked by variant: ' + [...variantCount].sort().map(([k, n]) => `${k} ${n}`).join(', '))
console.log(`\n${checks.n} checks, ${fails.size} failing invariants (${[...fails.values()].reduce((n, e) => n + e.count, 0)} occurrences), runtime ${((Date.now() - T0) / 1000).toFixed(1)} s`)
process.exit(fails.size ? 1 : 0)
