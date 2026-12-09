/**
 * Question generators for practice sessions. Pure functions: all randomness
 * comes from the `rng` argument.
 */
import type { GrammarFill, GrammarOrder, GrammarPoint, Localized, Pos, VocabItem } from '../data/schema.ts'
import { conjQuestionForId, isConjItem } from './conjDrill.ts'
import { NEVER_PAIRS } from './confusable.ts'
import { hasKanji, wordFurigana } from './furigana.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import {
  ja,
  loc,
  type FlashQuestion,
  type MatchQuestion,
  type McQuestion,
  type OrderQuestion,
  type Question,
  type Txt,
  type TypeQuestion,
} from './types.ts'

export function meaningText(v: VocabItem): Localized {
  // A Chinese gloss that is just the Japanese word again (午後: 下午；午後) gives the answer away in a
  // meaning-to-word question and teaches nothing: leave it out when another gloss remains.
  const own = new Set([v.word, v.reading, ...(v.alt ?? [])])
  const zh = v.meanings.zhHant.filter((m) => !own.has(m))
  return { en: v.meanings.en.join('; '), zhHant: (zh.length > 0 ? zh : v.meanings.zhHant).join('；') }
}

export function wordTxt(v: VocabItem): Txt {
  return ja(wordFurigana(v.word, v.reading))
}

export type PosGroup = 'verb' | 'adj' | 'noun' | 'adv' | 'other'

export function posGroup(pos: readonly Pos[]): PosGroup {
  if (pos.some((p) => p === 'v1' || p === 'v5' || p === 'vk' || p === 'vz') || (pos.includes('vs') && !pos.includes('n'))) return 'verb'
  if (pos.some((p) => p === 'adj-i' || p === 'adj-na' || p === 'adj-pn')) return 'adj'
  if (pos.some((p) => p === 'n' || p === 'pn' || p === 'num' || p === 'ctr' || p === 'adj-no')) return 'noun'
  if (pos.includes('adv')) return 'adv'
  return 'other'
}

/** A gloss without bracketed notes, a leading "to" or article, in lower case: "(my) wife" → "wife". */
function plainGlosses(glosses: readonly string[]): string[] {
  const out: string[] = []
  for (const g of glosses) {
    const bare = g.toLowerCase().replace(/[(（[［][^)）\]］]*[)）\]］]/g, ' ')
    for (const part of bare.split(/[;,、；，]/)) {
      const clean = part.replace(/^\s*(to|the|a|an)\s+/, '').replace(/\s+/g, ' ').trim()
      if (clean) out.push(clean)
    }
  }
  return out
}

const glossCache = new WeakMap<VocabItem, { en: string[]; zh: string[] }>()
function glossesOf(v: VocabItem): { en: string[]; zh: string[] } {
  let g = glossCache.get(v)
  if (!g) glossCache.set(v, (g = { en: plainGlosses(v.meanings.en), zh: plainGlosses(v.meanings.zhHant) }))
  return g
}

/** Pairs a teacher would accept for each other's meaning that the gloss rule cannot see (M-050 … M-054). */
const NEVER_PAIR: ReadonlySet<string> = new Set(NEVER_PAIRS.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]))

/** The old rule: one gloss string is exactly the same. */
function sharesExactGloss(a: VocabItem, b: VocabItem): boolean {
  return a.meanings.en.some((m) => b.meanings.en.includes(m)) || a.meanings.zhHant.some((m) => b.meanings.zhHant.includes(m))
}

/**
 * Could the meaning of one word also be taken for the other? True when a gloss is the same after
 * the bracketed notes, "to" and the separators are removed ("wife" and "(my) wife"), in English or
 * in Chinese, or when the pair is on the reviewed list.
 */
export function sharesMeaning(a: VocabItem, b: VocabItem): boolean {
  if (sharesExactGloss(a, b) || NEVER_PAIR.has(`${a.id}|${b.id}`)) return true
  const x = glossesOf(a)
  const y = glossesOf(b)
  return x.en.some((m) => y.en.includes(m)) || x.zh.some((m) => y.zh.includes(m))
}

/**
 * The finer word class of an entry: い-adjective, な-adjective, pre-noun adjective, pronoun, number,
 * counter, noun, verb, adverb. Fill-in-the-blank options must match the answer in it, or grammar
 * alone rules them out.
 */
export function fineClass(pos: readonly Pos[]): string {
  const group = posGroup(pos)
  if (group === 'adj') return pos.includes('adj-i') ? 'adj-i' : pos.includes('adj-na') ? 'adj-na' : 'adj-pn'
  if (group === 'noun') {
    if (pos.includes('n')) return 'noun'
    return pos.includes('pn') ? 'pronoun' : pos.includes('num') ? 'num' : pos.includes('ctr') ? 'counter' : 'adj-no'
  }
  return group
}

/**
 * Wrong choices for a vocabulary question: same level pool, same part-of-speech
 * group, never a synonym or homograph of the answer. With `sameClass` (blanks in a sentence) the
 * options also share the finer word class and are never affixes (〜滴).
 */
export function pickDistractors(
  item: VocabItem,
  pool: readonly VocabItem[],
  n: number,
  rng: Rng,
  opts: { differentTopic?: boolean; sameClass?: boolean } = {},
): VocabItem[] {
  const group = posGroup(item.pos)
  const base = pool.filter(
    (c) =>
      c.id !== item.id &&
      c.word !== item.word &&
      c.reading !== item.reading &&
      (!opts.sameClass || item.word.includes('〜') || !c.word.includes('〜')),
  )
  const usable = base.filter((c) => !sharesMeaning(c, item))
  const sameGroup = usable.filter((c) => posGroup(c.pos) === group)
  const otherTopic = (c: VocabItem) => !c.tags.some((t) => item.tags.includes(t))
  const tiers: VocabItem[][] = []
  if (opts.sameClass) {
    const cls = fineClass(item.pos)
    const sameFine = sameGroup.filter((c) => fineClass(c.pos) === cls)
    if (opts.differentTopic) tiers.push(sameFine.filter(otherTopic))
    tiers.push(sameFine)
  }
  if (opts.differentTopic) tiers.push(sameGroup.filter(otherTopic))
  tiers.push(sameGroup, usable)
  const out: VocabItem[] = []
  const fill = (tier: readonly VocabItem[], clash: (a: VocabItem, b: VocabItem) => boolean) => {
    for (const c of shuffle(tier, rng)) {
      if (out.length >= n) break
      if (!out.includes(c) && !out.some((o) => clash(o, c) || o.word === c.word)) out.push(c)
    }
  }
  for (const tier of tiers) {
    fill(tier, sharesMeaning)
    if (out.length >= n) break
  }
  // A small pool: better a pair with one shared gloss word than a question with fewer options.
  if (out.length < n) fill(base.filter((c) => !sharesExactGloss(c, item) && posGroup(c.pos) === group), sharesExactGloss)
  if (out.length < n) fill(base.filter((c) => !sharesExactGloss(c, item)), sharesExactGloss)
  return out
}

/** Put the answer among the distractors at a random position. */
export function arrange<T>(answer: T, distractors: T[], rng: Rng): { options: T[]; answer: number } {
  const options = shuffle([answer, ...distractors], rng)
  return { options, answer: options.indexOf(answer) }
}

let counter = 0
const qid = (prefix: string) => `${prefix}-${++counter}`

// ---------- vocabulary ----------

export function vocabMeaningQuestion(item: VocabItem, pool: readonly VocabItem[], dir: 'ja2m' | 'm2ja', rng: Rng): McQuestion {
  const arranged = arrange(item, pickDistractors(item, pool, 3, rng), rng)
  return {
    kind: 'mc',
    qid: qid(dir),
    variant: dir,
    itemIds: [item.id],
    prompt: dir === 'ja2m' ? wordTxt(item) : loc(meaningText(item)),
    options: arranged.options.map((o) => (dir === 'ja2m' ? loc(meaningText(o)) : wordTxt(o))),
    answer: arranged.answer,
  }
}

export function vocabListenQuestion(item: VocabItem, pool: readonly VocabItem[], rng: Rng): McQuestion {
  const arranged = arrange(item, pickDistractors(item, pool, 3, rng), rng)
  return {
    kind: 'mc',
    qid: qid('listen'),
    variant: 'listen',
    itemIds: [item.id],
    audio: item.reading,
    options: arranged.options.map((o) => loc(meaningText(o))),
    answer: arranged.answer,
  }
}

export function canTypeReading(item: VocabItem): boolean {
  return hasKanji(item.word)
}

/**
 * Typed reading: the stored reading is the model answer, but every other standard reading of the
 * word (`readings`, which includes the readings of other items with the same word) and the word
 * itself or one of its alt spellings (typed with a Japanese keyboard) count as correct.
 */
export function vocabTypeQuestion(item: VocabItem): TypeQuestion {
  const accept = [...new Set([item.word, ...(item.alt ?? []), ...(item.readings ?? [])])].filter((a) => a !== item.reading)
  return { kind: 'type', qid: qid('type'), itemIds: [item.id], word: item.word, reading: item.reading, accept }
}

export function flashQuestion(itemId: string): FlashQuestion {
  return { kind: 'flash', qid: qid('flash'), itemIds: [itemId] }
}

export function matchQuestion(items: readonly VocabItem[], rng: Rng, seconds = 60): MatchQuestion {
  const chosen: VocabItem[] = []
  for (const it of shuffle(items, rng)) {
    if (chosen.length >= 5) break
    if (!chosen.some((c) => sharesMeaning(c, it) || c.word === it.word)) chosen.push(it)
  }
  return {
    kind: 'match',
    qid: qid('match'),
    itemIds: chosen.map((c) => c.id),
    pairs: chosen.map((c) => ({ itemId: c.id, left: wordTxt(c), right: loc(meaningText(c)) })),
    seconds,
  }
}

export interface VocabSessionOptions {
  /** Number of questions (10–15). */
  size?: number
  /** Whether the device can speak Japanese (listening questions). */
  listen: boolean
  /** Ids the learner already knows; other words are asked first. */
  known?: ReadonlySet<string>
}

const VOCAB_ROTATION = ['ja2m', 'type', 'm2ja', 'flash', 'listen', 'ja2m', 'm2ja', 'type', 'listen', 'ja2m', 'flash', 'm2ja'] as const

export function buildVocabSession(
  lesson: readonly VocabItem[],
  pool: readonly VocabItem[],
  opts: VocabSessionOptions,
  rng: Rng,
): Question[] {
  if (lesson.length === 0) return []
  const size = Math.min(15, Math.max(10, opts.size ?? 13))
  const known = opts.known ?? new Set<string>()
  const order = [
    ...shuffle(lesson.filter((v) => !known.has(v.id)), rng),
    ...shuffle(lesson.filter((v) => known.has(v.id)), rng),
  ]
  const questions: Question[] = []
  const wantMatch = lesson.length >= 4
  const target = wantMatch ? size - 1 : size
  for (let i = 0; questions.length < target; i++) {
    const item = order[i % order.length]
    let made: Question | undefined
    for (let k = 0; k < VOCAB_ROTATION.length && !made; k++) {
      const kind = VOCAB_ROTATION[(i + k) % VOCAB_ROTATION.length]
      if (kind === 'type' && canTypeReading(item)) made = vocabTypeQuestion(item)
      else if (kind === 'listen' && opts.listen) made = vocabListenQuestion(item, pool, rng)
      else if (kind === 'flash') made = flashQuestion(item.id)
      else if (kind === 'ja2m' || kind === 'm2ja') made = vocabMeaningQuestion(item, pool, kind, rng)
    }
    questions.push(made ?? vocabMeaningQuestion(item, pool, 'ja2m', rng))
  }
  if (wantMatch) questions.push(matchQuestion(lesson, rng))
  return questions
}

// ---------- grammar ----------

export function grammarFillQuestion(point: GrammarPoint, fill: GrammarFill, rng: Rng): McQuestion {
  const idx = shuffle([0, 1, 2, 3], rng)
  return {
    kind: 'mc',
    qid: qid('fill'),
    variant: fill.kind === 'particle' ? 'particle' : 'fill',
    itemIds: [point.id],
    prompt: ja(fill.furigana),
    options: idx.map((i) => ja(fill.options[i])),
    answer: idx.indexOf(fill.answer),
    translation: { en: fill.en, zhHant: fill.zhHant },
  }
}

export function grammarOrderQuestion(point: GrammarPoint, order: GrammarOrder, rng: Rng): OrderQuestion {
  const idx = shuffle([0, 1, 2, 3], rng)
  // idx[k] = which correct-position piece is shown at display position k
  const correct = [0, 1, 2, 3].map((slot) => idx.indexOf(slot))
  const starSlot = rng() < 0.5 ? 1 : 2
  return {
    kind: 'order',
    qid: qid('order'),
    itemIds: [point.id],
    prefix: order.prefix,
    suffix: order.suffix,
    pieces: idx.map((i) => order.pieces[i]),
    correct,
    starSlot,
    answer: correct[starSlot],
    translation: { en: order.en, zhHant: order.zhHant },
  }
}

/** A gloss split into its senses, without brackets and ellipses: "unless (you first) …, (you can't) …" → "unless". */
function glossParts(gloss: string): string[] {
  return gloss
    .replace(/[(（][^)）]*[)）]/g, '')
    .split(/[;；,，、]/)
    .map((p) => p.replace(/[…〜~.。\s]+/g, ' ').trim().toLowerCase())
    .filter(Boolean)
}

function sharesGloss(a: GrammarPoint, b: GrammarPoint): boolean {
  const shared = (x: string, y: string) => {
    const ys = glossParts(y)
    return glossParts(x).some((p) => ys.includes(p))
  }
  return shared(a.meaning.en, b.meaning.en) || shared(a.meaning.zhHant, b.meaning.zhHant)
}

export function grammarPatternQuestion(point: GrammarPoint, pool: readonly GrammarPoint[], rng: Rng): McQuestion {
  const linked = (p: GrammarPoint) => point.similar.includes(p.id) || p.similar.includes(point.id)
  const others0 = pool.filter((p) => p.id !== point.id && p.meaning.en !== point.meaning.en)
  // Near-synonyms (listed as similar in either direction, or sharing a gloss) would be a second right answer.
  const strict = others0.filter((p) => !linked(p) && !sharesGloss(point, p))
  const loose = others0.filter((p) => !linked(p) && !strict.includes(p))
  const others = [...shuffle(strict, rng), ...shuffle(loose, rng)].slice(0, 3)
  const arranged = arrange(point, others, rng)
  return {
    kind: 'mc',
    qid: qid('pattern'),
    variant: 'pattern',
    itemIds: [point.id],
    prompt: ja(point.pattern),
    options: arranged.options.map((p) => loc(p.meaning)),
    answer: arranged.answer,
  }
}

export function buildGrammarSession(
  lesson: readonly GrammarPoint[],
  pool: readonly GrammarPoint[],
  opts: { size?: number },
  rng: Rng,
): Question[] {
  if (lesson.length === 0) return []
  const size = Math.min(15, Math.max(10, opts.size ?? 12))
  const fills = shuffle(lesson.flatMap((p) => p.fill.map((f) => ({ p, f }))), rng)
  const orders = shuffle(lesson.flatMap((p) => p.order.map((o) => ({ p, o }))), rng)
  const questions: Question[] = []
  // One blank per point first, so every point of the lesson is practised.
  const firstFill = lesson.map((p) => fills.find((x) => x.p.id === p.id)).filter((x) => x !== undefined)
  const restFill = fills.filter((x) => !firstFill.includes(x))
  for (const x of firstFill) questions.push(grammarFillQuestion(x.p, x.f, rng))
  const orderShare = Math.min(orders.length, Math.max(2, Math.round(size / 3)))
  for (const x of orders.slice(0, orderShare)) questions.push(grammarOrderQuestion(x.p, x.o, rng))
  if (pool.length >= 4) {
    for (const p of sample(lesson, 2, rng)) questions.push(grammarPatternQuestion(p, pool, rng))
  }
  for (const x of restFill) {
    if (questions.length >= size) break
    questions.push(grammarFillQuestion(x.p, x.f, rng))
  }
  return shuffle(questions.slice(0, size), rng)
}

// ---------- review and mistakes ----------

export interface ItemLookup {
  vocab: ReadonlyMap<string, VocabItem>
  grammar: ReadonlyMap<string, GrammarPoint>
  vocabPool: (item: VocabItem) => readonly VocabItem[]
  /** A question for an item of another kind (a kanji, a topic question); undefined if the id is not one. */
  other?: (id: string, rng: Rng) => Question | undefined
}

/** Maps that say which ids still exist. */
export interface KnownItems {
  vocab: ReadonlyMap<string, unknown>
  grammar: ReadonlyMap<string, unknown>
  kanji?: ReadonlyMap<string, unknown>
  quiz?: ReadonlyMap<string, unknown>
}

/** Is this progress id something that can still be studied (a word, grammar point, conjugation, kanji or topic question)? */
export function isKnownItem(id: string, known: KnownItems): boolean {
  return (
    known.vocab.has(id) ||
    known.grammar.has(id) ||
    !!known.kanji?.has(id) ||
    !!known.quiz?.has(id) ||
    /^num:(number|time|date|price)$/.test(id) ||
    isConjItem(id, known.vocab as ReadonlyMap<string, VocabItem>)
  )
}

/** Spaced-repetition review: flashcards for words, a blank for grammar, the form again for conjugations. */
export function buildReviewSession(ids: readonly string[], lookup: ItemLookup, rng: Rng, limit = 20): Question[] {
  const out: Question[] = []
  for (const id of ids) {
    if (out.length >= limit) break
    if (lookup.vocab.has(id)) out.push(flashQuestion(id))
    else {
      const p = lookup.grammar.get(id)
      if (p) out.push(grammarFillQuestion(p, p.fill[Math.floor(rng() * p.fill.length)], rng))
      else {
        const q = conjQuestionForId(id, lookup.vocab, rng) ?? lookup.other?.(id, rng)
        if (q) out.push(q)
      }
    }
  }
  return out
}

/** Re-test missed items with active questions. */
export function buildMistakesSession(
  ids: readonly string[],
  lookup: ItemLookup,
  opts: { listen: boolean },
  rng: Rng,
  limit = 15,
): Question[] {
  const out: Question[] = []
  for (const id of shuffle(ids, rng)) {
    if (out.length >= limit) break
    const v = lookup.vocab.get(id)
    if (v) {
      const pool = lookup.vocabPool(v)
      const r = rng()
      if (r < 0.35 && canTypeReading(v)) out.push(vocabTypeQuestion(v))
      else if (r < 0.5 && opts.listen) out.push(vocabListenQuestion(v, pool, rng))
      else out.push(vocabMeaningQuestion(v, pool, r < 0.75 ? 'ja2m' : 'm2ja', rng))
      continue
    }
    const p = lookup.grammar.get(id)
    if (p) {
      if (rng() < 0.3) out.push(grammarOrderQuestion(p, p.order[Math.floor(rng() * p.order.length)], rng))
      else out.push(grammarFillQuestion(p, p.fill[Math.floor(rng() * p.fill.length)], rng))
      continue
    }
    const q = conjQuestionForId(id, lookup.vocab, rng) ?? lookup.other?.(id, rng)
    if (q) out.push(q)
  }
  return out
}
