/**
 * Pre-launch audit of every generated exercise.
 *
 *   npx tsx scripts/review/questions.ts < /dev/null
 *
 * For every level it runs every question generator over every item it can ask about,
 * with several seeds, and checks structure, answer keys, "exactly one correct option",
 * typed-answer checking, and the mock exam / checkpoint / placement builders.
 * A summary is printed; details go to scripts/review/out/questions.json.
 */
import { join } from 'node:path'
import { toKatakana, toRomaji } from 'wanakana'
import { BLANK, LEVELS, type GrammarPoint, type Kanji, type Level, type VocabItem } from '../../src/data/schema.ts'
import {
  contextQuestion,
  homophoneKanji,
  kanjiCandidates,
  kanjiCounts,
  kanjiReadingQuestion,
  kanjiWritingQuestion,
  mutateReading,
  paraphraseQuestion,
  usageQuestion,
  wordFormationQuestion,
} from '../../src/lib/checkpoint.ts'
import {
  DRILL_ADJ_FORMS,
  conjGroupQuestion,
  conjMcQuestion,
  conjTypeQuestion,
  conjId,
  drillAnswer,
  drillPool,
  isConjItem,
} from '../../src/lib/conjDrill.ts'
import { ADJ_FORMS, VERB_FORMS, conjugate, conjugateAll, isVerbGroup, type ConjForm } from '../../src/lib/conjugate.ts'
import {
  KANJI_RE,
  hasKanji,
  parseFurigana,
  readingOf,
  segsReading,
  segsText,
  splitAt,
  stripFurigana,
  wordFurigana,
  type Seg,
} from '../../src/lib/furigana.ts'
import { checkReading, normalizeKana } from '../../src/lib/kana.ts'
import { kanaList } from '../../src/lib/kanaChart.ts'
import { buildKanaSession, buildKanaSkipTest, kanaListenQuestion, kanaPickQuestion, kanaReadQuestion, kanaTypeQuestion, soundOf } from '../../src/lib/kanaDrill.ts'
import { buildKanjiPractice } from '../../src/lib/kanjiPractice.ts'
import {
  kanjiFillQuestion,
  kanjiInWordReadingQuestion,
  kanjiInWordWritingQuestion,
  kanjiMeaning,
  kanjiMeaningQuestion,
  kanjiQuestionForId,
  kanjiReadings,
} from '../../src/lib/kanjiDrill.ts'
import {
  buildGrammarSession,
  buildMistakesSession,
  buildReviewSession,
  buildVocabSession,
  canTypeReading,
  grammarFillQuestion,
  grammarOrderQuestion,
  grammarPatternQuestion,
  matchQuestion,
  meaningText,
  posGroup,
  vocabListenQuestion,
  vocabMeaningQuestion,
  vocabTypeQuestion,
  wordTxt,
  type ItemLookup,
} from '../../src/lib/questions.ts'
import { clozeQuestions, listeningQuestion, passageQuestions } from '../../src/lib/reading.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import { buildTopicSession, quizQuestion, quizRefs } from '../../src/lib/topicDrill.ts'
import type { McQuestion, OrderQuestion, Question, Txt, TypeQuestion } from '../../src/lib/types.ts'
import { OUT, bare, hira, loadAllLevels, loadGuide, loadTopics, writeJson, type LevelData } from './lib/data.ts'
import { auditExams } from './lib/exams.ts'
import { entriesFor, entryOf, glossSet, isRareKanjiForm, jmGroup, loadJm, normGloss, normZh, readingsOfWritten, type JmEntry } from './lib/jm.ts'
import { buildKanjiReadings, chunk, judge, shareReading, typedMutations, type Verdict } from './lib/seg.ts'

const SEEDS = [1, 7, 42, 2026]
const t0 = Date.now()

// ---------- bookkeeping ----------

const issues: Record<string, unknown[]> = {}
const issueCount: Record<string, number> = {}
/** Record a problem. `key` is `<area>.<what>`; at most `cap` examples are kept per key and level. */
const perKeyLevel: Record<string, number> = {}
export function add(key: string, level: string, item: Record<string, unknown>, cap = 100000): void {
  issueCount[key] = (issueCount[key] ?? 0) + 1
  const k = `${key}|${level}`
  perKeyLevel[k] = (perKeyLevel[k] ?? 0) + 1
  if (perKeyLevel[k] > cap) return
  ;(issues[key] ??= []).push({ level, ...item })
}
const counts: Record<string, Record<string, number>> = {}
export function count(level: string, gen: string, n = 1): void {
  ;(counts[level] ??= {})[gen] = (counts[level][gen] ?? 0) + n
}
const stats: Record<string, unknown> = {}

const levels = loadAllLevels()
const guide = loadGuide()
const topics = loadTopics()
const jm = loadJm()
const K = buildKanjiReadings(levels.flatMap((l) => l.kanji))
console.log(`loaded data and JMdict in ${Date.now() - t0} ms`)

// ---------- generic structure checks ----------

function shown(t: Txt): string[] {
  return t.t === 'ja' ? [t.furi] : [t.text.en, t.text.zhHant]
}

/** Duplicates among strings: returns the repeated values. */
function dups(list: readonly string[]): string[] {
  const seen = new Set<string>()
  const out = new Set<string>()
  for (const s of list) {
    if (seen.has(s)) out.add(s)
    seen.add(s)
  }
  return [...out]
}

export function checkMc(level: string, where: string, q: McQuestion, expect: number | [number, number]): void {
  const n = q.options.length
  const [lo, hi] = typeof expect === 'number' ? [expect, expect] : expect
  if (n < lo || n > hi) add('structure.optionCount', level, { where, variant: q.variant, n, expect })
  if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < n)) add('structure.answerRange', level, { where, variant: q.variant, answer: q.answer, n })
  const kinds = new Set(q.options.map((o) => o.t))
  if (kinds.size > 1) add('structure.mixedOptionKinds', level, { where, variant: q.variant })
  if (q.options[0]?.t === 'ja') {
    const furi = q.options.map((o) => (o as { furi: string }).furi)
    const d1 = dups(furi)
    if (d1.length) add('structure.dupShown', level, { where, variant: q.variant, dup: d1 })
    const d2 = dups(furi.map(stripFurigana))
    if (d2.length && !d1.length) add('structure.dupPlain', level, { where, variant: q.variant, dup: d2, options: furi })
    const d3 = dups(furi.map((f) => hira(readingOf(f))))
    if (d3.length && !d1.length) add('structure.dupReading', level, { where, variant: q.variant, dup: d3, options: furi })
  } else {
    const en = q.options.map((o) => (o as { text: { en: string } }).text.en)
    const zh = q.options.map((o) => (o as { text: { zhHant: string } }).text.zhHant)
    const d1 = dups(en)
    const d2 = dups(zh)
    if (d1.length) add('structure.dupShown', level, { where, variant: q.variant, lang: 'en', dup: d1 })
    if (d2.length) add('structure.dupShown', level, { where, variant: q.variant, lang: 'zhHant', dup: d2, en })
  }
  if (q.prompt?.t === 'ja' && q.prompt.mark) {
    const len = stripFurigana(q.prompt.furi).length
    const { start, end } = q.prompt.mark
    if (!(start >= 0 && end > start && end <= len)) add('structure.markRange', level, { where, variant: q.variant, mark: q.prompt.mark, len })
  }
}

function checkOrder(level: string, where: string, q: OrderQuestion, src: { pieces: string[]; prefix: string; suffix: string }): void {
  if (q.pieces.length !== 4) add('structure.optionCount', level, { where, variant: 'order', n: q.pieces.length })
  if (!(q.answer >= 0 && q.answer < 4)) add('structure.answerRange', level, { where, variant: 'order', answer: q.answer })
  const d = dups(q.pieces)
  if (d.length) add('structure.dupShown', level, { where, variant: 'order', dup: d })
  const d2 = dups(q.pieces.map(stripFurigana))
  if (d2.length && !d.length) add('structure.dupPlain', level, { where, variant: 'order', dup: d2 })
  const rebuilt = q.correct.map((i) => q.pieces[i])
  if (rebuilt.join('|') !== src.pieces.join('|')) add('key.order', level, { where, rebuilt, source: src.pieces })
  if (q.pieces[q.answer] !== src.pieces[q.starSlot]) add('key.order', level, { where, star: q.starSlot, answer: q.pieces[q.answer], expected: src.pieces[q.starSlot] })
  if (q.starSlot !== 1 && q.starSlot !== 2) add('structure.starSlot', level, { where, star: q.starSlot })
}

const optText = (q: McQuestion, i: number): string => {
  const o = q.options[i]
  return o.t === 'ja' ? o.furi : `${o.text.en} / ${o.text.zhHant}`
}

// ---------- synonym candidates (vocabulary) ----------

interface PairInfo {
  reasons: string[]
  strength: number
}

interface LevelIndex {
  entry: Map<string, JmEntry | undefined>
  gloss: Map<string, Set<string>>
  /** `${targetId}|${distractorId}` → why the distractor might also be right */
  pairs: Map<string, PairInfo>
}

function sharesMeaning(a: VocabItem, b: VocabItem): boolean {
  return a.meanings.en.some((m) => b.meanings.en.includes(m)) || a.meanings.zhHant.some((m) => b.meanings.zhHant.includes(m))
}

const STOP_GLOSS = new Set(['', 'thing', 'one', 'it', 'do', 'be', 'that', 'this', 'way', 'time', 'place', 'person'])

function wordsContain(longer: string, shorter: string): boolean {
  if (longer === shorter) return false
  return ` ${longer} `.includes(` ${shorter} `)
}

function buildIndex(data: LevelData): LevelIndex {
  const entry = new Map<string, JmEntry | undefined>()
  const gloss = new Map<string, Set<string>>()
  for (const v of data.vocab) {
    const e = entryOf(jm, v)
    entry.set(v.id, e)
    gloss.set(v.id, glossSet(e, 2))
  }
  const pairs = new Map<string, PairInfo>()
  const note = (a: VocabItem, b: VocabItem, reason: string, strength: number) => {
    const key = `${a.id}|${b.id}`
    const p = pairs.get(key) ?? { reasons: [], strength: 0 }
    if (!p.reasons.includes(reason)) {
      p.reasons.push(reason)
      p.strength += strength
    }
    pairs.set(key, p)
  }
  // indexes
  const byEn = new Map<string, VocabItem[]>()
  const byZh = new Map<string, VocabItem[]>()
  const byJm = new Map<string, VocabItem[]>()
  const push = (m: Map<string, VocabItem[]>, k: string, v: VocabItem) => {
    if (!k) return
    const l = m.get(k)
    if (l) {
      if (!l.includes(v)) l.push(v)
    } else m.set(k, [v])
  }
  for (const v of data.vocab) {
    for (const g of v.meanings.en) push(byEn, normGloss(g), v)
    for (const g of v.meanings.zhHant) push(byZh, normZh(g), v)
    for (const g of gloss.get(v.id)!) push(byJm, g, v)
  }
  const usable = (a: VocabItem, b: VocabItem) => a.id !== b.id && a.word !== b.word && a.reading !== b.reading && !sharesMeaning(a, b)
  // same normalised gloss (the app compares the raw strings)
  for (const [g, list] of byEn) {
    if (STOP_GLOSS.has(g) || list.length < 2) continue
    for (const a of list) for (const b of list) if (usable(a, b)) note(a, b, `en≈"${g}"`, 3)
  }
  for (const [g, list] of byZh) {
    if (list.length < 2) continue
    for (const a of list) for (const b of list) if (usable(a, b)) note(a, b, `zh≈「${g}」`, 3)
  }
  // the distractor's first gloss is a dictionary meaning of the target (JMdict, first two senses)
  for (const b of data.vocab) {
    const g0 = normGloss(b.meanings.en[0])
    if (STOP_GLOSS.has(g0)) continue
    for (const a of byJm.get(g0) ?? []) {
      if (!usable(a, b)) continue
      note(a, b, `jm(${bare(a.word)}) has "${g0}"`, 2)
      // and the other way round: mutual
      const a0 = normGloss(a.meanings.en[0])
      if (gloss.get(b.id)!.has(a0)) note(a, b, 'mutual', 2)
    }
  }
  // same JMdict entry (spelling / reading variants), or listed as `alt`
  const byEntry = new Map<string, VocabItem[]>()
  for (const v of data.vocab) {
    const e = entry.get(v.id)
    if (e) {
      const l = byEntry.get(e.id) ?? []
      l.push(v)
      byEntry.set(e.id, l)
    }
  }
  for (const list of byEntry.values()) {
    if (list.length < 2) continue
    for (const a of list) for (const b of list) if (a.id !== b.id) note(a, b, 'same JMdict entry', usable(a, b) ? 5 : 0)
  }
  for (const a of data.vocab) {
    for (const b of data.vocab) {
      if (a.id === b.id) continue
      if ((a.alt ?? []).includes(b.word) || (a.alt ?? []).includes(b.reading)) note(a, b, 'alt', usable(a, b) ? 5 : 0)
    }
  }
  // containment (weak): one gloss inside another, whole words / ≥2 Chinese characters
  for (const [g, list] of byEn) {
    if (STOP_GLOSS.has(g) || g.length < 4) continue
    for (const [g2, list2] of byEn) {
      if (g2.length <= g.length || !wordsContain(g2, g)) continue
      if (g2.split(' ').length - g.split(' ').length > 1) continue
      for (const a of list) for (const b of list2) if (usable(a, b)) {
        note(a, b, `en "${g}" ⊂ "${g2}"`, 1)
        note(b, a, `en "${g}" ⊂ "${g2}"`, 1)
      }
    }
  }
  for (const [g, list] of byZh) {
    if ([...g].length < 2) continue
    for (const [g2, list2] of byZh) {
      if (g2 === g || !g2.includes(g) || [...g2].length - [...g].length > 1) continue
      for (const a of list) for (const b of list2) if (usable(a, b)) {
        note(a, b, `zh 「${g}」 ⊂ 「${g2}」`, 1)
        note(b, a, `zh 「${g}」 ⊂ 「${g2}」`, 1)
      }
    }
  }
  return { entry, gloss, pairs }
}

// ---------- kanji reading / writing audits ----------

interface Target {
  start: number
  end: number
  before: Seg[]
  mid: Seg[]
  after: Seg[]
}

function findTarget(v: VocabItem): Target | undefined {
  const start = v.example.ja.indexOf(v.example.target)
  if (start < 0) return undefined
  const end = start + v.example.target.length
  return { start, end, ...splitAt(parseFurigana(v.example.furigana), start, end) }
}

/** The target's reading if the dictionary word were read `R` instead of its listed reading. */
function mapReading(W: string, R0: string, R: string, mid: Seg[]): string | undefined {
  const s0 = parseFurigana(wordFurigana(W, R0)).filter((s) => s.rt !== undefined)
  const s1 = parseFurigana(wordFurigana(W, R)).filter((s) => s.rt !== undefined)
  if (s0.length !== s1.length) return undefined
  let ok = true
  const out = mid.map((s) => {
    if (s.rt === undefined) return s.base
    const k = s0.findIndex((x) => x.base === s.base)
    if (k < 0 || s1[k].base !== s.base) {
      ok = false
      return s.rt
    }
    return s1[k].rt!
  })
  return ok ? hira(out.join('')) : undefined
}

const stemCache = new Map<string, { word: string; reading: string }[]>()
function inflections(form: string, reading: string, group: 1 | 2 | 3 | 'i'): { word: string; reading: string }[] {
  const key = `${form}|${reading}|${group}`
  let list = stemCache.get(key)
  if (!list) {
    list = []
    for (const { result } of conjugateAll(form, reading, group)) {
      for (const r of [result, ...result.alt]) list.push({ word: r.word, reading: hira(r.reading) })
    }
    const cutEnd = (f: ConjForm, tail: string) => {
      const r = conjugate(form, reading, group, f)
      if (r && r.word.endsWith(tail) && r.reading.endsWith(tail)) list!.push({ word: r.word.slice(0, -tail.length), reading: hira(r.reading.slice(0, -tail.length)) })
    }
    if (isVerbGroup(group)) {
      cutEnd('masu', 'ます')
      cutEnd('nai', 'ない')
      cutEnd('te', 'て')
      cutEnd('te', 'で')
    } else {
      cutEnd('adverb', 'く')
    }
    stemCache.set(key, list)
  }
  return list
}

const homographCache = new Map<string, string | undefined>()
/** Another dictionary word whose inflected form is written `T` and read `d`. */
function homographInflected(T: string, d: string, ownEntries: ReadonlySet<string>): string | undefined {
  const key = `${T}|${d}`
  if (homographCache.has(key)) return homographCache.get(key)
  let found: string | undefined
  const first = [...T][0]
  outer: for (const { e, form } of jm.byFirst.get(first) ?? []) {
    if (ownEntries.has(e.id)) continue
    if (form.length > T.length + 2) continue
    const group = jmGroup(e)
    if (!group) continue
    const kForm = e.kanji.find((k) => k.text === form)!
    if (isRareKanjiForm(kForm.tags)) continue
    for (const k of e.kana) {
      if (!(k.appliesToKanji.includes('*') || k.appliesToKanji.includes(form))) continue
      if (k.tags.some((t) => ['sk', 'ok', 'ik', 'rk'].includes(t))) continue
      for (const s of inflections(form, hira(k.text), group)) {
        if (s.word.length < 2) continue
        if (s.word === T ? s.reading === d : T.startsWith(s.word) && d.startsWith(s.reading) && T.slice(s.word.length) === d.slice(s.reading.length) && !KANJI_RE.test(T.slice(s.word.length))) {
          found = `${form}（${hira(k.text)}）`
          break outer
        }
      }
    }
  }
  homographCache.set(key, found)
  return found
}

const readStats = {
  questions: 0,
  distractors: 0,
  byType: {} as Record<string, number>,
  byVerdict: { ok: 0, 'native-odd': 0, impossible: 0, fallback: 0 } as Record<string, number>,
  questionsWithImpossible: 0,
  questionsAllImplausible: 0,
  longAdd: { total: 0, ok: 0, 'native-odd': 0, impossible: 0 } as Record<string, number>,
  sokuonAdd: { total: 0, ok: 0, 'native-odd': 0, impossible: 0 } as Record<string, number>,
}
const readStatsByLevel: Record<string, typeof readStats> = {}
const seenImpossible = new Set<string>()

function classifyRead(t: Target, d: string): { kind: string; verdict: Verdict | 'fallback' } {
  const hits: { type: string; verdict: Verdict }[] = []
  t.mid.forEach((s, i) => {
    if (s.rt === undefined) return
    let chunks: ReturnType<typeof chunk> | undefined
    for (const m of typedMutations(s.rt)) {
      const cand = segsReading(t.mid.map((x, j) => (j === i ? { ...x, rt: m.s } : x)))
      if (cand !== d) continue
      chunks ??= chunk(s.base, s.rt, K)
      hits.push({ type: m.type, verdict: judge(chunks, m) })
    }
  })
  if (hits.length === 0) return { kind: 'fallback', verdict: 'fallback' }
  const order: Verdict[] = ['ok', 'native-odd', 'impossible']
  hits.sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict))
  return { kind: hits[0].type, verdict: hits[0].verdict }
}

function auditKanjiRead(level: string, v: VocabItem, q: McQuestion, where: string, collect = true): void {
  const t = findTarget(v)
  if (!t) return
  const correct = segsReading(t.mid)
  const opts = q.options.map((o) => (o as { furi: string }).furi)
  if (opts[q.answer] !== correct) add('key.kanjiRead', level, { where, id: v.id, answer: opts[q.answer], expected: correct })
  const T = segsText(t.mid)
  const W = bare(v.word)
  const R0 = hira(bare(v.reading))
  const own = new Set(entriesFor(jm, W, R0).map((x) => x.entry.id))
  if (T === W && hira(correct) !== R0) {
    add('kanjiRead.exampleReadingDiffers', level, { id: v.id, word: v.word, listed: v.reading, inExample: correct, sentence: v.example.furigana }, 100000)
  }
  // the reading shown elsewhere in the sentence
  const outside = [...t.before, ...t.after]
  const leaked = t.mid.filter((s) => s.rt !== undefined && outside.some((o) => o.rt !== undefined && o.base === s.base && o.rt === s.rt))
  if (leaked.length) add('kanjiRead.readingLeaked', level, { id: v.id, word: v.word, sentence: v.example.furigana, leaked: leaked.map((s) => `${s.base}=${s.rt}`) })
  const s = (readStatsByLevel[level] ??= JSON.parse(JSON.stringify(readStats)))
  let impossible = 0
  let implausible = 0
  opts.forEach((d, i) => {
    if (i === q.answer) return
    const dh = hira(d)
    if (T === W) {
      if (dh === R0) add('kanjiRead.distractorIsListedReading', level, { where, id: v.id, word: v.word, listed: v.reading, key: correct, sentence: v.example.furigana })
      const infos = readingsOfWritten(jm, W).filter((x) => x.reading === dh)
      if (infos.length) {
        add('kanjiRead.distractorValidReading', level, {
          where,
          id: v.id,
          word: v.word,
          key: correct,
          distractor: d,
          sameEntry: infos.some((x) => own.has(x.entry.id)),
          common: infos.some((x) => x.common),
          gloss: infos[0].entry.sense[0]?.gloss.slice(0, 3).map((g) => g.text),
          sentence: v.example.ja,
        })
      }
    } else {
      for (const info of readingsOfWritten(jm, W)) {
        if (info.reading === R0) continue
        if (mapReading(W, R0, info.reading, t.mid) === dh) {
          add('kanjiRead.distractorValidReading', level, {
            where,
            id: v.id,
            word: v.word,
            target: T,
            key: correct,
            distractor: d,
            sameEntry: own.has(info.entry.id),
            common: info.common,
            gloss: info.entry.sense[0]?.gloss.slice(0, 3).map((g) => g.text),
            sentence: v.example.ja,
          })
          break
        }
      }
      const other = homographInflected(T, dh, own)
      if (other) add('kanjiRead.distractorHomograph', level, { where, id: v.id, word: v.word, target: T, key: correct, distractor: d, otherWord: other, sentence: v.example.ja })
    }
    if (!collect) return
    const c = classifyRead(t, d)
    s.distractors++
    s.byType[c.kind] = (s.byType[c.kind] ?? 0) + 1
    s.byVerdict[c.verdict]++
    if (c.kind === 'longAdd' || c.kind === 'sokuonAdd') {
      s[c.kind].total++
      s[c.kind][c.verdict]++
    }
    if (c.verdict === 'impossible') impossible++
    if (c.verdict === 'impossible' || c.verdict === 'native-odd') implausible++
    if (c.verdict !== 'ok' && c.verdict !== 'fallback') {
      const k = `${v.id}|${d}`
      if (!seenImpossible.has(k)) {
        seenImpossible.add(k)
        add(`kanjiRead.implausible.${c.verdict}`, level, { id: v.id, word: T, key: correct, distractor: d, how: c.kind })
      }
    }
  })
  if (collect) {
    s.questions++
    if (impossible > 0) s.questionsWithImpossible++
    if (implausible === 3) s.questionsAllImplausible++
  }
}

const writeStatsByLevel: Record<string, { questions: number; distractors: number; homophone: number; random: number; compoundQuestions: number; compoundRandom: number; compoundDistractors: number }> = {}

function auditKanjiWrite(level: string, v: VocabItem, q: McQuestion, where: string, collect = true): void {
  const t = findTarget(v)
  if (!t) return
  const T = segsText(t.mid)
  const opts = q.options.map((o) => (o as { furi: string }).furi)
  if (opts[q.answer] !== T) add('key.kanjiWrite', level, { where, id: v.id, answer: opts[q.answer], expected: T })
  const W = bare(v.word)
  const R0 = hira(bare(v.reading))
  const own = new Set(entriesFor(jm, W, R0).map((x) => x.entry.id))
  // the kanji is printed elsewhere in the sentence
  const rest = segsText(t.before) + segsText(t.after)
  const visible = [...T].filter((c) => KANJI_RE.test(c) && rest.includes(c))
  if (visible.length) {
    const sameGroup = t.mid.some((s) => s.rt !== undefined && [...t.before, ...t.after].some((o) => o.base === s.base && o.rt === s.rt))
    add('kanjiWrite.kanjiVisibleElsewhere', level, { id: v.id, word: v.word, visible, sameGroup, sentence: v.example.furigana })
  }
  const s = (writeStatsByLevel[level] ??= { questions: 0, distractors: 0, homophone: 0, random: 0, compoundQuestions: 0, compoundRandom: 0, compoundDistractors: 0 })
  const kanjiInT = [...T].filter((c) => KANJI_RE.test(c)).length
  const compound = kanjiInT >= 2
  if (collect) {
    s.questions++
    if (compound) s.compoundQuestions++
  }
  opts.forEach((d, i) => {
    if (i === q.answer) return
    const a = [...T]
    const b = [...d]
    if (a.length !== b.length) {
      add('kanjiWrite.oddDistractor', level, { where, id: v.id, key: T, distractor: d })
      return
    }
    const diff = a.map((c, k) => (c === b[k] ? -1 : k)).filter((k) => k >= 0)
    if (diff.length !== 1) return
    const p = diff[0]
    const w = [...W]
    const dictVariant = T === W ? d : w[p] === a[p] ? [...w.slice(0, p), b[p], ...w.slice(p + 1)].join('') : undefined
    if (dictVariant) {
      if ((v.alt ?? []).includes(dictVariant)) add('kanjiWrite.distractorIsAlt', level, { where, id: v.id, word: v.word, key: T, distractor: d, alt: v.alt })
      const es = entriesFor(jm, dictVariant, R0)
      if (es.length) {
        add('kanjiWrite.distractorValidSpelling', level, {
          where,
          id: v.id,
          word: v.word,
          reading: v.reading,
          key: T,
          distractor: d,
          asWord: dictVariant,
          sameEntry: es.some((x) => own.has(x.entry.id)),
          rareForm: es.every((x) => isRareKanjiForm(x.tags)),
          common: es.some((x) => x.common),
          gloss: es[0].entry.sense[0]?.gloss.slice(0, 3).map((g) => g.text),
          sentence: v.example.ja,
        })
      }
    }
    if (collect) {
      s.distractors++
      const homo = shareReading(a[p], b[p], K)
      if (homo) s.homophone++
      else s.random++
      if (compound) {
        s.compoundDistractors++
        if (!homo) s.compoundRandom++
      }
    }
  })
}

// ---------- per level ----------

function lookupFor(data: LevelData): ItemLookup {
  return {
    vocab: data.vocabById,
    grammar: data.grammarById,
    vocabPool: () => data.vocab,
    other: (id, rng) => {
      const k = data.kanjiById.get(id)
      if (k) return kanjiQuestionForId(k, data.kanji, data.vocabById, rng)
      for (const file of topics) {
        const ref = quizRefs(file, data.level).find((r) => r.quiz.id === id)
        if (ref) return quizQuestion(ref, rng)
      }
      return undefined
    },
  }
}

const pairLists: Record<string, unknown[]> = {}
const contextSamples: Record<string, unknown[]> = {}
const typedReport: Record<string, unknown[]> = {}

function auditLevel(data: LevelData): void {
  const level = data.level
  const L = level as string
  const tl = Date.now()
  const { vocab, grammar } = data
  const index = buildIndex(data)
  const pairOf = (a: VocabItem, b: VocabItem) => index.pairs.get(`${a.id}|${b.id}`)
  const byMeaning = new Map(vocab.map((v) => [`${meaningText(v).en} / ${meaningText(v).zhHant}`, v]))
  const byWordFuri = new Map<string, VocabItem[]>()
  for (const v of vocab) {
    const k = wordFurigana(v.word, v.reading)
    byWordFuri.set(k, [...(byWordFuri.get(k) ?? []), v])
  }
  const hitPairs = new Map<string, { variant: string; n: number }>()
  const noteHit = (variant: string, a: VocabItem, b: VocabItem) => {
    const p = pairOf(a, b)
    if (!p || p.strength < 2) return
    const key = `${variant}|${a.id}|${b.id}`
    const h = hitPairs.get(key) ?? { variant, n: 0 }
    h.n++
    hitPairs.set(key, h)
  }

  // ----- vocabulary: meaning (both directions), listening, typed reading -----
  for (const v of vocab) {
    for (const seed of SEEDS) {
      for (const dir of ['ja2m', 'm2ja'] as const) {
        const q = vocabMeaningQuestion(v, vocab, dir, mulberry32(seed * 1000 + 1))
        count(L, dir)
        checkMc(L, `${v.id} ${dir}`, q, 4)
        const expected = dir === 'ja2m' ? `${meaningText(v).en} / ${meaningText(v).zhHant}` : wordFurigana(v.word, v.reading)
        if (optText(q, q.answer) !== expected) add('key.vocabMeaning', L, { id: v.id, dir, answer: optText(q, q.answer), expected })
        q.options.forEach((o, i) => {
          if (i === q.answer) return
          const other = dir === 'ja2m' ? byMeaning.get(optText(q, i)) : (byWordFuri.get(optText(q, i)) ?? [])[0]
          if (!other) return
          if (posGroup(other.pos) !== posGroup(v.pos)) add('vocab.distractorOtherPos', L, { id: v.id, word: v.word, distractor: other.word }, 50)
          noteHit(dir, v, other)
        })
      }
      const ql = vocabListenQuestion(v, vocab, mulberry32(seed * 1000 + 2))
      count(L, 'listen')
      checkMc(L, `${v.id} listen`, ql, 4)
      if (ql.audio !== v.reading) add('key.listen', L, { id: v.id })
      if (optText(ql, ql.answer) !== `${meaningText(v).en} / ${meaningText(v).zhHant}`) add('key.listen', L, { id: v.id })
    }
  }

  // listening: several words of the level sound the same (the question plays only the reading)
  const byReading = new Map<string, VocabItem[]>()
  for (const v of vocab) byReading.set(hira(bare(v.reading)), [...(byReading.get(hira(bare(v.reading))) ?? []), v])
  for (const [r, list] of byReading) {
    if (list.length > 1) add('listen.homophonesInLevel', L, { reading: r, words: list.map((v) => `${v.word}=${v.meanings.en[0]}`) })
  }

  // ----- typed reading -----
  const typed: Record<string, unknown>[] = []
  for (const v of vocab) {
    if (!canTypeReading(v)) continue
    const q = vocabTypeQuestion(v)
    count(L, 'type')
    const accept = q.accept ?? [q.word]
    const ok = (input: string) => checkReading(input, q.reading, accept)
    const R = bare(v.reading)
    const problems: string[] = []
    const P = (code: string, detail: string) => {
      problems.push(detail)
      add('typed.vocab.' + code, L, { id: v.id, word: v.word, reading: v.reading, detail })
    }
    if (!/^[぀-ゟ゠-ヿー〜]+$/.test(v.reading)) P('readingNotKana', `reading is not kana: ${v.reading}`)
    if (!ok(R)) P('rejectsOwnReading', 'rejects its own reading')
    if (!ok(hira(R))) P('rejectsHiragana', `rejects hiragana ${hira(R)}`)
    if (!ok(toKatakana(R))) P('rejectsKatakana', `rejects katakana ${toKatakana(R)}`)
    if (!ok(v.word)) P('rejectsWord', 'rejects the word itself')
    if (!ok(bare(v.word))) P('rejectsWordWithoutTilde', 'rejects the word without 〜')
    const roma = toRomaji(R)
    if (!ok(roma)) P('rejectsSiteRomaji', `rejects the romaji the site shows (${roma} → ${normalizeKana(roma)})`)
    // Hepburn without the apostrophe after ん
    if (roma.includes("'") && !ok(roma.replace(/'/g, ''))) P('needsApostrophe', `needs the apostrophe: ${roma.replace(/'/g, '')} → ${normalizeKana(roma.replace(/'/g, ''))}`)
    if (/ー/.test(R)) {
      // a learner who types the long vowel as a doubled vowel
      const doubled = toRomaji(hira(R)).replace(/([aiueo])-/g, '$1$1')
      if (!ok(doubled)) P('longVowelMarkDoubled', `long vowel mark: ${doubled} → ${normalizeKana(doubled)} rejected`)
    }
    for (const a of v.alt ?? []) if (!ok(a)) P('rejectsAltSpelling', `rejects alt spelling ${a}`)
    // other readings of the same written word
    const W = bare(v.word)
    const R0 = hira(R)
    const own = new Set(entriesFor(jm, W, R0).map((x) => x.entry.id))
    const ownGloss = new Set([...own].flatMap((id) => (jm.byKanji.get(W) ?? []).filter((e) => e.id === id).flatMap((e) => e.sense[0]?.gloss.map((g) => normGloss(g.text)) ?? [])))
    const siteGloss = new Set(v.meanings.en.map(normGloss))
    const alts: { reading: string; same: boolean; common: boolean; why: string }[] = []
    for (const info of readingsOfWritten(jm, W)) {
      if (info.reading === R0 || ok(info.reading)) continue
      const same = own.has(info.entry.id)
      const g = (info.entry.sense[0]?.gloss ?? []).map((x) => normGloss(x.text))
      const sameMeaning = g.some((x) => ownGloss.has(x) || siteGloss.has(x))
      if (!same && !sameMeaning) continue
      if ((info.entry.sense[0]?.misc ?? []).some((m) => ['arch', 'obs', 'dated', 'rare', 'fem', 'male', 'col', 'sl', 'vulg', 'derog', 'chn', 'hum', 'pol', 'fam', 'ksb', 'poet'].includes(m))) continue
      if (!alts.some((x) => x.reading === info.reading)) alts.push({ reading: info.reading, same, common: info.common, why: same ? 'same JMdict entry' : `same meaning (${g.slice(0, 2).join(', ')})` })
    }
    if (problems.length || alts.length) typed.push({ id: v.id, word: v.word, reading: v.reading, meaning: v.meanings.en[0], problems, rejectedReadings: alts })
    for (const a of alts) add(a.common ? 'typed.vocab.rejectsCommonAltReading' : 'typed.vocab.rejectsAltReading', L, { id: v.id, word: v.word, reading: v.reading, alt: a.reading, why: a.why, meaning: v.meanings.en.join('; ') })
    // づ / ぢ typed in Hepburn
    if (/[づぢ]/.test(R0)) {
      const hep = toRomaji(R0.replace(/づ/g, 'ず').replace(/ぢ/g, 'じ'))
      if (!ok(hep)) add('typed.vocab.rejectsHepburnZuJi', L, { id: v.id, word: v.word, reading: v.reading, typed: hep, became: normalizeKana(hep) })
    }
  }
  typedReport[L] = typed

  // ----- matching rounds and whole vocabulary sessions -----
  const lessons = [...new Set(vocab.map((v) => v.lesson))].sort((a, b) => a - b)
  for (const lesson of lessons) {
    const items = vocab.filter((v) => v.lesson === lesson)
    for (const seed of SEEDS) {
      const m = matchQuestion(items, mulberry32(seed * 1000 + lesson))
      count(L, 'match')
      if (m.pairs.length < Math.min(5, items.length)) add('match.fewPairs', L, { lesson, n: m.pairs.length, items: items.length }, 50)
      const left = m.pairs.map((p) => (p.left as { furi: string }).furi)
      const en = m.pairs.map((p) => (p.right as { text: { en: string } }).text.en)
      const zh = m.pairs.map((p) => (p.right as { text: { zhHant: string } }).text.zhHant)
      for (const [what, list] of [['left', left], ['left-plain', left.map(stripFurigana)], ['left-reading', left.map((x) => hira(readingOf(x)))], ['right-en', en], ['right-zh', zh]] as const) {
        const d = dups(list as string[])
        if (d.length) add(`match.dup.${what}`, L, { lesson, seed, dup: d, words: m.itemIds.map((id) => data.vocabById.get(id)!.word) })
      }
      const its = m.itemIds.map((id) => data.vocabById.get(id)!)
      for (const a of its) for (const b of its) if (a.id < b.id) {
        const p = pairOf(a, b) ?? pairOf(b, a)
        if (p && p.strength >= 3) add('match.nearSynonyms', L, { lesson, a: `${a.word}=${meaningText(a).en}｜${meaningText(a).zhHant}`, b: `${b.word}=${meaningText(b).en}｜${meaningText(b).zhHant}`, why: p.reasons })
      }
      for (const listen of [true, false]) {
        const qs = buildVocabSession(items, vocab, { listen }, mulberry32(seed * 77 + lesson))
        count(L, 'vocabSession')
        if (qs.length < 10 || qs.length > 15) add('session.vocabSize', L, { lesson, n: qs.length })
        if (!listen && qs.some((q) => q.kind === 'mc' && q.variant === 'listen')) add('session.listenWithoutVoice', L, { lesson })
        const asked = new Set(qs.flatMap((q) => q.itemIds))
        const missing = items.filter((v) => !asked.has(v.id)).length
        if (seed === SEEDS[0] && listen) (stats[`vocabSession.uncovered.${L}`] as number[] | undefined)?.push(missing) ?? (stats[`vocabSession.uncovered.${L}`] = [missing])
        if (dups(qs.map((q) => q.qid)).length) add('session.dupQid', L, { lesson, kind: 'vocab' })
      }
    }
  }

  // ----- grammar -----
  for (const p of grammar) {
    for (const seed of SEEDS) {
      p.fill.forEach((f, fi) => {
        const q = grammarFillQuestion(p, f, mulberry32(seed * 31 + fi))
        count(L, 'grammarFill')
        checkMc(L, `${p.id} fill ${fi}`, q, 4)
        if (optText(q, q.answer) !== f.options[f.answer]) add('key.grammarFill', L, { id: p.id, fi })
        const blanks = (q.prompt as { furi: string }).furi.split(BLANK).length - 1
        if (blanks !== 1) add('grammarFill.blankCount', L, { id: p.id, fi, blanks, sentence: f.furigana })
        if (q.variant !== (f.kind === 'particle' ? 'particle' : 'fill')) add('grammarFill.variant', L, { id: p.id, fi })
      })
      p.order.forEach((o, oi) => {
        const q = grammarOrderQuestion(p, o, mulberry32(seed * 37 + oi))
        count(L, 'grammarOrder')
        checkOrder(L, `${p.id} order ${oi}`, q, o)
      })
      const q = grammarPatternQuestion(p, grammar, mulberry32(seed * 41))
      count(L, 'grammarPattern')
      checkMc(L, `${p.id} pattern`, q, 4)
      if (optText(q, q.answer) !== `${p.meaning.en} / ${p.meaning.zhHant}`) add('key.grammarPattern', L, { id: p.id })
    }
  }
  // pattern questions: every pair of points that can meet in one question
  const gPairs: Record<string, unknown>[] = []
  for (const a of grammar) {
    for (const b of grammar) {
      if (a.id === b.id) continue
      const eligible = b.meaning.en !== a.meaning.en && !a.similar.includes(b.id)
      if (!eligible) continue
      const reasons: string[] = []
      if (a.pattern === b.pattern) reasons.push('same pattern text')
      else if (a.pattern.replace(/[〜～\s]/g, '') === b.pattern.replace(/[〜～\s]/g, '')) reasons.push('same pattern (ignoring 〜)')
      if (a.meaning.zhHant === b.meaning.zhHant) reasons.push('same Chinese meaning')
      else if (normZh(a.meaning.zhHant) === normZh(b.meaning.zhHant)) reasons.push('same Chinese meaning (normalised)')
      if (normGloss(a.meaning.en) === normGloss(b.meaning.en)) reasons.push('same English meaning (normalised)')
      const partsA = a.meaning.en.split(/[;,/]| or /).map(normGloss).filter((x) => x.length > 2)
      const partsB = b.meaning.en.split(/[;,/]| or /).map(normGloss).filter((x) => x.length > 2)
      const sharedEn = partsA.filter((x) => partsB.includes(x))
      if (sharedEn.length) reasons.push(`shared English gloss: ${sharedEn.join(' | ')}`)
      const zhA = a.meaning.zhHant.split(/[；;、，,／/]/).map(normZh).filter((x) => x.length > 1)
      const zhB = b.meaning.zhHant.split(/[；;、，,／/]/).map(normZh).filter((x) => x.length > 1)
      const sharedZh = zhA.filter((x) => zhB.includes(x))
      if (sharedZh.length) reasons.push(`shared Chinese gloss: ${sharedZh.join(' | ')}`)
      if (b.similar.includes(a.id)) reasons.push('listed as similar only on the other point')
      if (reasons.length) gPairs.push({ prompt: `${a.id} ${a.pattern}`, key: `${a.meaning.en}｜${a.meaning.zhHant}`, distractor: `${b.id} ${b.pattern}`, option: `${b.meaning.en}｜${b.meaning.zhHant}`, reasons })
    }
  }
  for (const g of gPairs) add('grammarPattern.overlap', L, g)
  const glessons = [...new Set(grammar.map((p) => p.lesson))].sort((a, b) => a - b)
  const repeatPerSession: number[] = []
  for (const lesson of glessons) {
    const pts = grammar.filter((p) => p.lesson === lesson)
    for (const seed of SEEDS) {
      const qs = buildGrammarSession(pts, grammar, {}, mulberry32(seed * 91 + lesson))
      count(L, 'grammarSession')
      if (qs.length < Math.min(10, pts.length) || qs.length > 15) add('session.grammarSize', L, { lesson, n: qs.length, points: pts.length })
      const asked = new Map<string, number>()
      for (const q of qs) for (const id of q.itemIds) asked.set(id, (asked.get(id) ?? 0) + 1)
      for (const p of pts) if (!asked.has(p.id)) add('session.grammarPointNotAsked', L, { lesson, id: p.id })
      repeatPerSession.push(Math.max(...asked.values()))
      if (dups(qs.map((q) => q.qid)).length) add('session.dupQid', L, { lesson, kind: 'grammar' })
    }
  }
  stats[`grammarSession.maxAnswersForOnePoint.${L}`] = { max: Math.max(...repeatPerSession), mean: +(repeatPerSession.reduce((a, b) => a + b, 0) / repeatPerSession.length).toFixed(2) }

  // ----- kanji reading / writing / context for every word -----
  const cands = new Set(kanjiCandidates(vocab).map((v) => v.id))
  const kanjiPool = [...kanjiCounts(vocab).keys()]
  const homophones = homophoneKanji(vocab)
  stats[`kanjiCandidates.${L}`] = { candidates: cands.size, wordsWithKanji: vocab.filter((v) => hasKanji(v.word)).length }
  let noRead = 0
  let noWrite = 0
  let ctxMade = 0
  const ctxAll: McQuestion[] = []
  for (const v of vocab) {
    if (hasKanji(v.word)) {
      let madeR = false
      let madeW = false
      for (const seed of SEEDS) {
        const qr = kanjiReadingQuestion(v, vocab, mulberry32(seed * 13 + 5))
        if (qr) {
          madeR = true
          count(L, 'kanjiRead')
          checkMc(L, `${v.id} kanjiRead`, qr, 4)
          auditKanjiRead(L, v, qr, `${v.id} seed ${seed}${cands.has(v.id) ? '' : ' (kanji drill only)'}`)
        }
        const qw = kanjiWritingQuestion(v, kanjiPool, homophones, mulberry32(seed * 17 + 3))
        if (qw) {
          madeW = true
          count(L, 'kanjiWrite')
          checkMc(L, `${v.id} kanjiWrite`, qw, 4)
          auditKanjiWrite(L, v, qw, `${v.id} seed ${seed}${cands.has(v.id) ? '' : ' (kanji drill only)'}`)
        }
      }
      if (!madeR && cands.has(v.id)) noRead++
      if (!madeW && cands.has(v.id)) noWrite++
    }
    for (const seed of SEEDS) {
      const q = contextQuestion(v, vocab, mulberry32(seed * 19 + 9))
      if (!q) continue
      if (seed === SEEDS[0]) {
        ctxMade++
        ctxAll.push(q)
      }
      count(L, 'context')
      checkMc(L, `${v.id} context`, q, 4)
      const key = wordFurigana(v.word, v.reading)
      if (optText(q, q.answer) !== key) add('key.context', L, { id: v.id, answer: optText(q, q.answer), expected: key })
      const prompt = (q.prompt as { furi: string }).furi
      const blanks = prompt.split(BLANK).length - 1
      if (blanks !== 1) add('context.blankCount', L, { id: v.id, blanks, prompt })
      const completed = prompt.replace(BLANK, key)
      if (stripFurigana(completed) !== v.example.ja) add('key.contextSentence', L, { id: v.id, completed: stripFurigana(completed), source: v.example.ja })
      else if (hira(readingOf(completed)) !== hira(readingOf(v.example.furigana))) {
        add('context.readingDiffersFromExample', L, { id: v.id, word: v.word, listed: v.reading, example: v.example.furigana })
      }
      if (stripFurigana(prompt).includes(bare(v.word))) add('context.answerVisibleInSentence', L, { id: v.id, word: v.word, prompt: stripFurigana(prompt) })
      q.options.forEach((o, i) => {
        if (i === q.answer) return
        const other = (byWordFuri.get(optText(q, i)) ?? [])[0]
        if (!other) return
        const p = pairOf(v, other)
        if (p && p.strength >= 2) {
          const k = `context|${v.id}|${other.id}`
          const h = hitPairs.get(k) ?? { variant: 'context', n: 0 }
          h.n++
          hitPairs.set(k, h)
        }
      })
    }
  }
  stats[`checkpointSupply.${L}`] = { kanjiCandidatesWithoutReadingQuestion: noRead, kanjiCandidatesWithoutWritingQuestion: noWrite, contextQuestions: ctxMade }
  // a fixed sample of context questions for hand review
  {
    const rng = mulberry32(99)
    const sample = ctxAll.map((q) => ({ q, r: rng() })).sort((a, b) => a.r - b.r).slice(0, 40).map(({ q }) => q)
    contextSamples[L] = sample.map((q) => ({
      id: q.itemIds[0],
      sentence: stripFurigana((q.prompt as { furi: string }).furi),
      options: q.options.map((o) => stripFurigana((o as { furi: string }).furi)),
      answer: q.answer,
      translation: q.translation?.en,
    }))
  }

  // ----- all eligible "possibly also correct" pairs of the level -----
  const groupOf = new Map(vocab.map((v) => [v.id, posGroup(v.pos)]))
  const list: Record<string, unknown>[] = []
  for (const [key, p] of index.pairs) {
    const [aId, bId] = key.split('|')
    const a = data.vocabById.get(aId)!
    const b = data.vocabById.get(bId)!
    if (p.strength < 2) continue
    if (a.word === b.word || a.reading === b.reading || sharesMeaning(a, b)) continue
    const sameGroup = groupOf.get(aId) === groupOf.get(bId)
    if (!sameGroup) continue
    const ctxEligible = !b.tags.some((t) => a.tags.includes(t))
    list.push({
      strength: p.strength,
      target: `${a.id} ${a.word}（${a.reading}）`,
      targetMeaning: `${a.meanings.en.join('; ')}｜${a.meanings.zhHant.join('；')}`,
      distractor: `${b.id} ${b.word}（${b.reading}）`,
      distractorMeaning: `${b.meanings.en.join('; ')}｜${b.meanings.zhHant.join('；')}`,
      reasons: p.reasons,
      contextEligible: ctxEligible,
      sentence: ctxEligible ? a.example.ja : undefined,
      seenInGenerated: ['ja2m', 'm2ja', 'context'].filter((vr) => hitPairs.has(`${vr}|${aId}|${bId}`)),
    })
  }
  list.sort((x, y) => (y.strength as number) - (x.strength as number))
  pairLists[L] = list
  stats[`vocabPairs.${L}`] = {
    eligiblePairsStrength2plus: list.length,
    strength4plus: list.filter((x) => (x.strength as number) >= 4).length,
    generatedHits: hitPairs.size,
  }

  // ----- checkpoint data items -----
  const cp = data.checkpoint
  for (const seed of SEEDS) {
    for (const p of cp?.paraphrase ?? []) {
      const q = paraphraseQuestion(p, mulberry32(seed * 3 + 1))
      count(L, 'paraphrase')
      checkMc(L, `${p.id}`, q, 4)
      if (optText(q, q.answer) !== p.options[p.answer]) add('key.paraphrase', L, { id: p.id })
    }
    for (const u of cp?.usage ?? []) {
      const w = data.vocabById.get(u.word)
      if (!w) add('usage.unknownWord', L, { id: u.id, word: u.word })
      const q = usageQuestion(u, w, mulberry32(seed * 5 + 1))
      count(L, 'usage')
      checkMc(L, `${u.id}`, q, 4)
      if (optText(q, q.answer) !== u.options[u.answer]) add('key.usage', L, { id: u.id })
    }
    for (const w of cp?.wordFormation ?? []) {
      const q = wordFormationQuestion(w, mulberry32(seed * 7 + 1))
      count(L, 'wordFormation')
      checkMc(L, `${w.id}`, q, 4)
      if (optText(q, q.answer) !== w.options[w.answer]) add('key.wordFormation', L, { id: w.id })
      const prompt = (q.prompt as { furi: string }).furi
      if (prompt.split(BLANK).length - 1 !== 1) add('wordFormation.blankCount', L, { id: w.id, prompt })
      if (w.options[w.answer] !== w.affix) add('wordFormation.answerIsNotAffix', L, { id: w.id })
      if (stripFurigana(prompt).includes(w.affix + stripFurigana(wordFurigana(w.word, w.reading)).replace(w.affix, '')) && false) add('wordFormation.leak', L, { id: w.id })
    }
    for (const p of cp?.passages ?? []) {
      p.questions.forEach((pq, i) => {
        count(L, 'checkpointReading')
        if (dups(pq.options).length || dups(pq.options.map(stripFurigana)).length) add('structure.dupShown', L, { where: `${p.id}-${i}`, variant: 'reading' })
        if (pq.answer >= pq.options.length) add('structure.answerRange', L, { where: `${p.id}-${i}` })
      })
    }
    for (const p of data.reading?.passages ?? []) {
      const qs = passageQuestions(p, mulberry32(seed * 11 + 1))
      qs.forEach((q, i) => {
        count(L, 'reading')
        checkMc(L, `${p.id}-${i}`, q, 4)
        if (optText(q, q.answer) !== p.questions[i].options[p.questions[i].answer]) add('key.reading', L, { id: p.id, i })
      })
    }
    for (const c of data.reading?.cloze ?? []) {
      const qs = clozeQuestions(c, mulberry32(seed * 11 + 2))
      const text = c.text.join('\n')
      qs.forEach((q, i) => {
        count(L, 'cloze')
        checkMc(L, `${c.id}-${i + 1}`, q, 4)
        if (optText(q, q.answer) !== c.blanks[i].options[c.blanks[i].answer]) add('key.cloze', L, { id: c.id, i })
        const mark = (q.prompt as { furi: string }).furi
        if (text.split(mark).length - 1 !== 1) add('cloze.markCount', L, { id: c.id, mark, n: text.split(mark).length - 1 })
      })
    }
  }
  for (const it of data.listening) {
    const q = listeningQuestion(it)
    count(L, 'listening')
    checkMc(L, it.id, q, [3, 4])
    if (it.answer >= it.options.length) add('structure.answerRange', L, { where: it.id, variant: 'listening' })
    if (q.clip?.spokenOptions && it.options.length !== 3 && it.format !== 'summary') add('listening.spokenOptionCount', L, { id: it.id, format: it.format, n: it.options.length }, 20)
  }

  // ----- kanji drills -----
  const kById = data.kanjiById
  let kNoWord = 0
  let fillLeak = 0
  for (const k of data.kanji) {
    let any = false
    for (const seed of SEEDS) {
      const qm = kanjiMeaningQuestion(k, data.kanji, mulberry32(seed * 23 + 1))
      if (qm) {
        count(L, 'kanjiMeaning')
        checkMc(L, `${k.id} kanjiMeaning`, qm, 4)
        if (optText(qm, qm.answer) !== `${kanjiMeaning(k).en} / ${kanjiMeaning(k).zhHant}`) add('key.kanjiMeaning', L, { id: k.id })
      } else add('kanjiDrill.noMeaningQuestion', L, { id: k.id })
      const qr = kanjiInWordReadingQuestion(k, data.vocabById, mulberry32(seed * 23 + 2))
      if (qr) {
        any = true
        count(L, 'kanjiInWordRead')
        checkMc(L, `${k.id} kanjiInWordRead`, qr, 4)
        const vid = qr.qid.split('-').slice(-3).join('-')
        const v = data.vocabById.get(vid)
        if (v) auditKanjiRead(L, v, qr, `${k.id} in-word reading`, false)
        if (v && !v.word.includes(k.char)) add('kanjiDrill.wordWithoutKanji', L, { id: k.id, word: v.word })
      }
      if (seed === SEEDS[0] || seed === SEEDS[1]) {
        const qw = kanjiInWordWritingQuestion(k, data.vocabById, mulberry32(seed * 23 + 3))
        if (qw) {
          any = true
          count(L, 'kanjiInWordWrite')
          checkMc(L, `${k.id} kanjiInWordWrite`, qw, 4)
          const vid = qw.qid.split('-').slice(-3).join('-')
          const v = data.vocabById.get(vid)
          if (v) {
            auditKanjiWrite(L, v, qw, `${k.id} in-word writing`, false)
            // the kanji being drilled may not be the one that was swapped
            const t = findTarget(v)
            const T = t ? segsText(t.mid) : ''
            const tests = qw.options.filter((_, i) => i !== qw.answer).filter((o) => {
              const d = [...(o as { furi: string }).furi]
              const a = [...T]
              return a.some((c, i) => c === k.char && d[i] !== c)
            }).length
            if (seed === SEEDS[0]) {
              const s = (stats[`kanjiInWordWrite.${L}`] ??= { questions: 0, noDistractorTouchesTheKanji: 0, kanjiNotInTarget: 0 }) as Record<string, number>
              s.questions++
              if (tests === 0) s.noDistractorTouchesTheKanji++
              if (!T.includes(k.char)) s.kanjiNotInTarget++
            }
          }
        }
      }
      const qf = kanjiFillQuestion(k, data.kanji, data.vocabById, mulberry32(seed * 23 + 4))
      if (qf) {
        any = true
        count(L, 'kanjiFill')
        checkMc(L, `${k.id} kanjiFill`, qf, 4)
        if (optText(qf, qf.answer) !== k.char) add('key.kanjiFill', L, { id: k.id })
        const vid = qf.qid.split('-').slice(-3).join('-')
        const v = data.vocabById.get(vid)!
        const prompt = (qf.prompt as { furi: string }).furi
        if (prompt.includes(k.char)) {
          fillLeak++
          add('kanjiFill.answerVisible', L, { id: k.id, char: k.char, word: v.word, prompt })
        }
        if (!/^\{[^{}|]+\|[^{}|]+\}$/.test(prompt)) add('kanjiFill.badMarkup', L, { id: k.id, prompt })
        qf.options.forEach((o, i) => {
          if (i === qf.answer) return
          const c = (o as { furi: string }).furi
          const w2 = v.word.replace(k.char, c)
          const es = entriesFor(jm, w2, v.reading)
          if (es.length) add('kanjiFill.distractorMakesWord', L, { id: k.id, char: k.char, word: v.word, reading: v.reading, distractor: c, makes: w2, common: es.some((x) => x.common), rare: es.every((x) => isRareKanjiForm(x.tags)) })
        })
      }
      const qa = kanjiQuestionForId(k, data.kanji, data.vocabById, mulberry32(seed * 23 + 5))
      if (!qa) add('kanjiDrill.noQuestionForId', L, { id: k.id, char: k.char })
    }
    if (!any) kNoWord++
  }
  stats[`kanjiDrill.${L}`] = { kanji: data.kanji.length, kanjiWithoutAnyWordQuestion: kNoWord, fillQuestionsShowingTheAnswer: fillLeak }
  // meaning questions: every pair of kanji that can meet in one question and share a gloss
  {
    const pairs: Record<string, unknown>[] = []
    const affected = new Map<string, number>()
    for (const a of data.kanji) {
      for (const b of data.kanji) {
        if (a.id === b.id || b.meanings.en[0] === a.meanings.en[0]) continue
        const en = a.meanings.en.map(normGloss).filter((x) => b.meanings.en.map(normGloss).includes(x))
        const zh = a.meanings.zhHant.filter((x) => b.meanings.zhHant.includes(x))
        const zhSame = a.meanings.zhHant.join('、') === b.meanings.zhHant.join('、')
        if (en.length || zh.length) {
          affected.set(a.id, (affected.get(a.id) ?? 0) + 1)
          if (a.id < b.id) pairs.push({ a: `${a.char} ${a.meanings.en.join(', ')}｜${a.meanings.zhHant.join('、')}`, b: `${b.char} ${b.meanings.en.join(', ')}｜${b.meanings.zhHant.join('、')}`, sharedEn: en, sharedZh: zh, identicalZh: zhSame })
        }
      }
    }
    const n = data.kanji.length
    // chance that a meaning question for a kanji includes at least one overlapping distractor
    let expected = 0
    for (const m of affected.values()) {
      const none = ((n - 1 - m) / (n - 1)) * ((n - 2 - m) / (n - 2)) * ((n - 3 - m) / (n - 3))
      expected += 1 - none
    }
    for (const p of pairs) add('kanjiMeaning.overlap', L, p)
    stats[`kanjiMeaning.${L}`] = {
      kanji: n,
      kanjiWithAnOverlappingPartner: affected.size,
      overlappingPairs: pairs.length,
      identicalChinesePairs: pairs.filter((p) => p.identicalZh).length,
      expectedShareOfQuestionsWithTwoRightOptions: +(expected / n).toFixed(4),
    }
  }
  const klessons = [...new Set(data.kanji.map((k) => k.lesson))]
  for (const lesson of klessons) {
    const ks = data.kanji.filter((k) => k.lesson === lesson)
    const qs = buildKanjiPractice(ks, data.vocabById, {}, mulberry32(lesson))
    count(L, 'kanjiSession')
    const asked = new Set(qs.flatMap((q) => q.itemIds))
    for (const k of ks) if (!asked.has(k.id)) add('session.kanjiNotAsked', L, { lesson, id: k.id })
    if (dups(qs.map((q) => q.qid)).length) add('session.dupQid', L, { lesson, kind: 'kanji', dup: dups(qs.map((q) => q.qid)) })
  }

  // ----- conjugation -----
  const pool = drillPool(vocab)
  const conjTyped: Record<string, unknown>[] = []
  for (const e of [...pool.verbs, ...pool.adjs]) {
    const forms: readonly ConjForm[] = isVerbGroup(e.c.group) ? VERB_FORMS : ADJ_FORMS
    for (const form of forms) {
      const answer = drillAnswer(e.c, form)
      if (!answer) continue
      const accepted = [answer, ...answer.alt]
      for (const seed of SEEDS.slice(0, 2)) {
        const q = conjMcQuestion(e.v, e.c, form, mulberry32(seed * 29 + 1))
        if (!q) {
          if (seed === SEEDS[0]) add('conj.noMcQuestion', L, { id: e.v.id, word: e.c.word, form }, 200)
          continue
        }
        count(L, 'conjMc')
        checkMc(L, `${e.v.id}#${form}`, q, 4)
        const inKana = e.c.group === 3 && e.c.reading.endsWith('くる')
        const key = inKana ? answer.reading : wordFurigana(answer.word, answer.reading)
        if (optText(q, q.answer) !== key) add('key.conj', L, { id: e.v.id, form, answer: optText(q, q.answer), expected: key })
        q.options.forEach((o, i) => {
          if (i === q.answer) return
          const f = (o as { furi: string }).furi
          const w = stripFurigana(f)
          const r = hira(readingOf(f))
          if (accepted.some((a) => a.word === w || hira(a.reading) === r)) add('conj.distractorIsAcceptedForm', L, { id: e.v.id, word: e.c.word, form, distractor: w })
          // forms that are in real use although the drill does not list them
          const liberal: string[] = []
          if (form === 'potential' && e.c.group === 2) liberal.push(e.c.reading.slice(0, -1) + 'れる')
          if (form === 'potential' && inKana) liberal.push(e.c.reading.slice(0, -2) + 'これる')
          if (form === 'potential' && e.c.group === 1) {
            const pas = conjugate(e.c.word, e.c.reading, 1, 'passive')
            if (pas) liberal.push(hira(pas.reading))
          }
          if (form === 'causative') {
            const ca = hira(answer.reading)
            if (ca.endsWith('せる')) liberal.push(ca.slice(0, -2) + 'す')
          }
          if ((form === 'negative' || form === 'pastNegative') && (e.c.group === 'na')) {
            liberal.push(hira(e.c.reading) + (form === 'negative' ? 'でない' : 'でなかった'))
          }
          if (liberal.includes(r)) add('conj.distractorIsAlsoUsed', L, { id: e.v.id, word: e.c.word, form, key: answer.word, distractor: w })
        })
      }
      const qt = conjTypeQuestion(e.v, e.c, form)
      if (qt) {
        count(L, 'conjType')
        const ok = (input: string) => checkReading(input, qt.reading, qt.accept ?? [qt.word])
        const problems: string[] = []
        const P = (code: string, detail: string) => {
          problems.push(detail)
          add('typed.conj.' + code, L, { id: e.v.id, word: e.c.word, form, answer: answer.reading, detail })
        }
        if (!ok(answer.reading)) P('rejectsReading', 'rejects the reading')
        if (!ok(answer.word)) P('rejectsWritten', 'rejects the written form')
        const roma = toRomaji(hira(answer.reading))
        if (!ok(roma)) P('rejectsSiteRomaji', `rejects romaji ${roma} → ${normalizeKana(roma)}`)
        for (const a of answer.alt) if (!ok(a.reading) || !ok(a.word)) P('rejectsAlt', `rejects alt ${a.word}`)
        if (/[づぢ]/.test(answer.reading)) {
          const hep = toRomaji(hira(answer.reading).replace(/づ/g, 'ず').replace(/ぢ/g, 'じ'))
          if (!ok(hep)) P('rejectsHepburnZuJi', `rejects Hepburn ${hep} → ${normalizeKana(hep)}`)
        }
        // the written form with the kanji spelling of a kana word (出来る for できる)
        if (problems.length) {
          conjTyped.push({ id: e.v.id, word: e.c.word, form, answer: answer.word, problems })
        }
        if (!isConjItem(conjId(e.v.id, form), data.vocabById)) add('conj.idNotRecognised', L, { id: conjId(e.v.id, form) })
      }
    }
    if (isVerbGroup(e.c.group)) {
      const qg = conjGroupQuestion(e.v, e.c)
      if (qg) {
        count(L, 'conjGroup')
        checkMc(L, `${e.v.id}#group`, qg, 3)
        if (qg.answer !== e.c.group - 1) add('key.conjGroup', L, { id: e.v.id })
      }
    }
  }
  typedReport[`${L}.conj`] = conjTyped
  stats[`conjPool.${L}`] = { verbs: pool.verbs.length, adjectives: pool.adjs.length, adjFormsDrilled: DRILL_ADJ_FORMS.length }

  // ----- review and mistakes sessions over every id of the level -----
  {
    const lookup = lookupFor(data)
    const quizIds = topics.flatMap((f) => quizRefs(f, level).map((r) => r.quiz.id))
    const ids = [...vocab.map((v) => v.id), ...grammar.map((g) => g.id), ...data.kanji.map((k) => k.id), ...quizIds]
    const rev = buildReviewSession(ids, lookup, mulberry32(5), ids.length + 10)
    count(L, 'review', rev.length)
    const revIds = new Set(rev.flatMap((q) => q.itemIds))
    for (const id of ids) if (!revIds.has(id)) add('review.noQuestionForId', L, { id })
    for (const seed of SEEDS.slice(0, 2)) {
      for (const listen of [true, false]) {
        const mis = buildMistakesSession(ids, lookup, { listen }, mulberry32(seed * 3), ids.length + 10)
        count(L, 'mistakes', mis.length)
        const misIds = new Set(mis.flatMap((q) => q.itemIds))
        for (const id of ids) if (!misIds.has(id)) add('mistakes.noQuestionForId', L, { id, listen })
        for (const q of mis) {
          if (q.kind === 'flash' || q.kind === 'match') add('mistakes.passiveQuestion', L, { kind: q.kind })
          if (!listen && q.kind === 'mc' && q.variant === 'listen') add('mistakes.listenWithoutVoice', L, {})
          if (q.itemIds.length !== 1) add('mistakes.itemIds', L, { qid: q.qid, itemIds: q.itemIds })
        }
      }
    }
    // default limits
    const lim = buildReviewSession(ids, lookup, mulberry32(5))
    if (lim.length !== Math.min(20, ids.length)) add('review.limit', L, { n: lim.length })
    const lim2 = buildMistakesSession(ids, lookup, { listen: true }, mulberry32(5))
    if (lim2.length !== Math.min(15, ids.length)) add('mistakes.limit', L, { n: lim2.length })
  }
  console.log(`  ${L}: ${Object.values(counts[L]).reduce((a, b) => a + b, 0)} questions in ${((Date.now() - tl) / 1000).toFixed(1)} s`)
}

// ---------- topics and kana (not tied to one vocabulary level) ----------

function auditTopics(): void {
  for (const file of topics) {
    for (const lv of file.levels) {
      const refs = quizRefs(file, lv.level)
      const ids = refs.map((r) => r.quiz.id)
      if (dups(ids).length) add('topic.dupQuizId', lv.level, { topic: file.id, dup: dups(ids) })
      for (const ref of refs) {
        const z = ref.quiz
        if (z.answer >= z.options.length) add('structure.answerRange', lv.level, { where: z.id, variant: 'topic', answer: z.answer, n: z.options.length })
        if (!z.ask && !z.ja) add('topic.noPrompt', lv.level, { id: z.id })
        if (z.ja && z.ja.split(BLANK).length - 1 > 1) add('topic.blankCount', lv.level, { id: z.id })
        for (const seed of SEEDS) {
          const q = quizQuestion(ref, mulberry32(seed))
          count(lv.level, 'topic')
          checkMc(lv.level, z.id, q, [2, 4])
          const src = z.options[z.answer]
          const expected = typeof src === 'string' ? src : `${src.en} / ${src.zhHant}`
          if (optText(q, q.answer) !== expected) add('key.topic', lv.level, { id: z.id })
        }
        if (z.options.length < 4) add('topic.fewerThanFourOptions', lv.level, { id: z.id, n: z.options.length }, 500)
      }
      const s = buildTopicSession(file, lv.level, mulberry32(3))
      if (s.length !== refs.length) add('topic.sessionSize', lv.level, { topic: file.id })
    }
  }
}

function auditKana(): void {
  for (const script of ['hiragana', 'katakana'] as const) {
    const pool = kanaList(script)
    for (const e of pool) {
      for (const seed of SEEDS) {
        for (const [name, make] of [['kanaRead', kanaReadQuestion], ['kanaPick', kanaPickQuestion], ['kanaListen', kanaListenQuestion]] as const) {
          const q = make(e, pool, mulberry32(seed * 3 + 1))
          count('kana', name)
          checkMc('kana', `${e.char} ${name}`, q, 4)
          const expected = name === 'kanaRead' ? `${e.romaji} / ${e.romaji}` : e.char
          if (optText(q, q.answer) !== expected) add('key.kana', 'kana', { char: e.char, name })
          // no option may sound like the answer
          const sounds = q.options.map((o) => {
            const text = o.t === 'ja' ? o.furi : o.text.en
            const entry = pool.find((x) => (name === 'kanaRead' ? x.romaji === text : x.char === text))
            return entry ? soundOf(entry) : text
          })
          if (dups(sounds).length) add('kana.sameSound', 'kana', { char: e.char, name, sounds })
        }
      }
      const t = kanaTypeQuestion(e)
      count('kana', 'kanaType')
      const ok = (input: string) => checkReading(input, t.reading, t.accept ?? [t.word])
      if (['seion', 'dakuon', 'handakuon', 'yoon'].includes(e.group)) {
        if (!ok(e.romaji)) add('typed.kana.rejectsRomaji', 'kana', { char: e.char, romaji: e.romaji })
        // the romaji of every other kana must be rejected, unless it sounds the same
        for (const o of pool) {
          if (o.char === e.char || soundOf(o) === soundOf(e)) continue
          if (ok(o.romaji)) add('typed.kana.acceptsOtherKana', 'kana', { char: e.char, other: o.char, romaji: o.romaji })
        }
      }
    }
  }
  for (const seed of SEEDS) {
    const test = buildKanaSkipTest(mulberry32(seed))
    count('kana', 'kanaSkipTest', test.length)
    if (test.length !== 20) add('kana.skipTestSize', 'kana', { n: test.length })
    if (dups(test.map((q) => q.qid)).length) add('kana.skipTestDup', 'kana', { dup: dups(test.map((q) => q.qid)) })
    for (const mode of ['read', 'pick', 'listen', 'type'] as const) {
      const s = buildKanaSession({ scripts: ['hiragana', 'katakana'], groups: ['seion', 'dakuon', 'handakuon', 'yoon', 'sokuon', 'choon', 'extended'], mode, size: 20 }, mulberry32(seed))
      if (s.length !== 20) add('kana.sessionSize', 'kana', { mode, n: s.length })
    }
  }
}

// ---------- run ----------

console.log('auditing generators …')
for (const data of levels) {
  if (data.vocab.length === 0) continue
  auditLevel(data)
}
auditTopics()
auditKana()

// sanity: the labelled mutations are the same strings as mutateReading
{
  let diff = 0
  for (const data of levels) {
    for (const v of data.vocab) {
      for (const s of parseFurigana(v.example.furigana)) {
        if (s.rt === undefined) continue
        const a = new Set(mutateReading(s.rt))
        const b = new Set(typedMutations(s.rt).map((m) => m.s))
        if (a.size !== b.size || [...a].some((x) => !b.has(x))) diff++
      }
    }
  }
  stats['mutationLabelsMatchMutateReading'] = diff === 0
}
stats['kanjiReadDistractors'] = readStatsByLevel
stats['kanjiWriteDistractors'] = writeStatsByLevel

console.log('auditing mock exams, checkpoints and placement …')
auditExams(levels, guide, { add, count, checkMc, stats })

// ---------- output ----------

const totals: Record<string, number> = {}
for (const [level, c] of Object.entries(counts)) totals[level] = Object.values(c).reduce((a, b) => a + b, 0)

writeJson(join(OUT, 'questions.json'), {
  generatedAt: new Date().toISOString(),
  seeds: SEEDS,
  questionsGenerated: { totals, byGenerator: counts },
  stats,
  issueCounts: issueCount,
  issues,
  vocabPossiblyAlsoCorrectPairs: pairLists,
  contextSamplesForHandReview: contextSamples,
  typedAnswers: typedReport,
})

console.log('\n===== questions generated =====')
for (const [level, n] of Object.entries(totals)) console.log(`${level.padEnd(5)} ${String(n).padStart(8)}  ${Object.entries(counts[level]).map(([k, v]) => `${k}:${v}`).join(' ')}`)
console.log('\n===== issue counts (heuristics included; see the JSON for the items) =====')
for (const key of Object.keys(issueCount).sort()) {
  const byLevel: Record<string, number> = {}
  for (const k of Object.keys(perKeyLevel)) if (k.startsWith(key + '|')) byLevel[k.slice(key.length + 1)] = perKeyLevel[k]
  console.log(`${key.padEnd(52)} ${String(issueCount[key]).padStart(7)}  ${Object.entries(byLevel).map(([l, n]) => `${l}:${n}`).join(' ')}`)
}
console.log('\n===== statistics =====')
for (const [k, v] of Object.entries(stats)) console.log(k, JSON.stringify(v))
console.log(`\ndetails: scripts/review/out/questions.json  (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
