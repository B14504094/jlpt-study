/**
 * Question generators for practice sessions. Pure functions: all randomness
 * comes from the `rng` argument.
 */
import type { GrammarFill, GrammarOrder, GrammarPoint, Pos, VocabItem } from '../data/schema.ts'
import { conjQuestionForId, isConjItem } from './conjDrill.ts'
import { NEVER_PAIRS } from './confusable.ts'
import { hasKanji, wordFurigana } from './furigana.ts'
import { meaningText } from './meaning.ts'
import { MIN_WRONG, type FalseFriendTrap, type WordOption } from './checked.ts'
import type { Reader } from './readerPath.ts'
import { falseFriend } from './readerRules.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { findTarget, withSentence } from './target.ts'
import {
  ja,
  loc,
  type FlashQuestion,
  type MatchPair,
  type MatchQuestion,
  type McQuestion,
  type OrderQuestion,
  type Question,
  type Txt,
  type TypeQuestion,
} from './types.ts'

export { meaningText } from './meaning.ts'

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

/** Put the answer among the distractors at a random position. */
export function arrange<T>(answer: T, distractors: T[], rng: Rng): { options: T[]; answer: number } {
  const options = shuffle([answer, ...distractors], rng)
  return { options, answer: options.indexOf(answer) }
}

let counter = 0
const qid = (prefix: string) => `${prefix}-${++counter}`

/** The answer among three of its judged wrong options. */
function arrangeChecked<T>(answer: T, checked: readonly T[] | undefined, rng: Rng) {
  return checked && checked.length >= MIN_WRONG ? arrange(answer, sample(checked, MIN_WRONG, rng), rng) : undefined
}

// ---------- vocabulary ----------

/**
 * A false friend for a reader of Chinese: its meaning, with what its characters mean in Chinese always among the wrong
 * options.
 */
function falseFriendQuestion(item: VocabItem, { s: inSentence, a: here, en, zhHant }: FalseFriendTrap, rng: Rng): McQuestion | undefined {
  const wrong = (item.checked?.m ?? []).map((o) => o.meaning)
  if (wrong.length < MIN_WRONG - 1) return undefined
  const a = arrange(here ?? meaningText(item), [{ en, zhHant }, ...sample(wrong, MIN_WRONG - 1, rng)], rng)
  const { example } = withSentence(item, inSentence)
  const at = inSentence && findTarget({ ...item, example })
  if (inSentence && !at) return undefined
  const variant = at ? 'meaningIn' : 'ja2m'
  return {
    kind: 'mc',
    qid: qid(variant),
    key: `ff:${item.id}`,
    variant,
    itemIds: [item.id],
    prompt: at ? ja(example.furigana, { start: at.start, end: at.end, mode: 'underline' }) : wordTxt(item),
    options: a.options.map((o) => loc(o)),
    answer: a.answer,
    ...(at && { translation: { en: example.en, zhHant: example.zhHant } }),
  }
}

/** A word and its meaning, or a meaning and its word: the wrong options are the judged ones. */
export function vocabMeaningQuestion(item: VocabItem, dir: 'ja2m' | 'm2ja', rng: Rng, reader?: Reader): McQuestion | undefined {
  if (falseFriend(item, reader) && item.checked?.ff) return falseFriendQuestion(item, item.checked.ff, rng)
  const self: WordOption = { ja: wordFurigana(item.word, item.reading), meaning: meaningText(item) }
  const arranged = arrangeChecked(self, item.checked?.m, rng)
  return (
    arranged && {
      kind: 'mc',
      qid: qid(dir),
      key: `m:${item.id}`,
      variant: dir,
      itemIds: [item.id],
      prompt: dir === 'ja2m' ? wordTxt(item) : loc(meaningText(item)),
      options: arranged.options.map((o) => (dir === 'ja2m' ? loc(o.meaning) : ja(o.ja))),
      answer: arranged.answer,
    }
  )
}

export function vocabListenQuestion(item: VocabItem, rng: Rng): McQuestion | undefined {
  const arranged = arrangeChecked(meaningText(item), item.checked?.m.map((o) => o.meaning), rng)
  return (
    arranged && {
      kind: 'mc',
      qid: qid('listen'),
      key: `m:${item.id}`,
      variant: 'listen',
      itemIds: [item.id],
      audio: item.reading,
      say: wordFurigana(item.word, item.reading),
      options: arranged.options.map((o) => loc(o)),
      answer: arranged.answer,
    }
  )
}

export function canTypeReading(item: VocabItem): boolean {
  return hasKanji(item.word)
}

/**
 * Typed reading: the stored reading is the model answer, but every other reading that fits the meaning shown (`readings`,
 * `also`) and the word itself or one of its alt spellings (typed with a Japanese keyboard) count as correct. A reading
 * that the same characters have for another word (`others`) is not wrong either: the learner is told, and tries again.
 */
export function vocabTypeQuestion(item: VocabItem): TypeQuestion {
  const accept = [...new Set([item.word, ...(item.alt ?? []), ...(item.readings ?? []), ...(item.also ?? [])])].filter((a) => a !== item.reading)
  return {
    kind: 'type',
    qid: qid('type'),
    itemIds: [item.id],
    word: item.word,
    reading: item.reading,
    accept,
    meaning: meaningText(item),
    ...(item.others && { others: item.others }),
  }
}

export function flashQuestion(itemId: string): FlashQuestion {
  return { kind: 'flash', qid: qid('flash'), itemIds: [itemId] }
}

/** Fewest pairs in a game. */
export const MIN_PAIRS = 4
const MAX_PAIRS = 5

/** How many characters of the word are also in the text (the kana of 食べる in たべる). */
export function sharedLetters(word: string, text: string): number {
  const has = new Set(text)
  return [...new Set(word)].filter((c) => has.has(c) && /[\p{L}ー]/u.test(c)).length
}

/** Pairs that can be matched by their characters: the right card shares more of them with its word than any other card. */
const givenAway = (xs: readonly VocabItem[]) =>
  xs.filter((x) => {
    const own = sharedLetters(x.word, x.reading)
    return own > 0 && xs.every((o) => o === x || sharedLetters(x.word, o.reading) < own)
  })

/** Every reading a word is known by. */
const readingsOf = (v: VocabItem) => [v.reading, ...(v.readings ?? []), ...(v.homographs ?? [])]

/**
 * A game for a reader of Chinese: words in kanji go with their reading (the kanji show the meaning), words in kana
 * only with their meaning. No word goes with its card by the kana they share.
 */
function readerPairs(items: readonly VocabItem[], rng: Rng): MatchPair[] {
  const mixed = shuffle(items.filter((v) => !v.word.includes('〜')), rng)
  const [inKanji, inKana] = [mixed.filter((v) => hasKanji(v.word)), mixed.filter((v) => !hasKanji(v.word))]
  const differ = (a: VocabItem, b: VocabItem) => a.word !== b.word && !readingsOf(a).includes(b.reading) && !readingsOf(b).includes(a.reading)
  const chosen: VocabItem[] = []
  const add = (pool: readonly VocabItem[]) => {
    for (const v of pool) if (chosen.length < MAX_PAIRS && !chosen.includes(v) && chosen.every((c) => differ(c, v))) chosen.push(v)
  }
  add(inKanji)
  for (let i = 0; i < 20; i++) {
    const [free] = givenAway(chosen)
    if (!free) break
    // Another word with as many of the same kana (たべる, くらべる), in the place of one that has none.
    const own = sharedLetters(free.word, free.reading)
    const twin = inKanji.find((v) => !chosen.includes(v) && sharedLetters(free.word, v.reading) >= own && chosen.every((c) => differ(c, v)))
    const spare = chosen.findIndex((c) => c !== free && sharedLetters(c.word, c.reading) === 0)
    if (twin && spare >= 0) chosen.splice(spare, 1, twin)
    else chosen.splice(chosen.indexOf(free), 1)
  }
  for (let free = givenAway(chosen); free.length; free = givenAway(chosen)) chosen.splice(chosen.indexOf(free[0]), 1)
  const pairs = chosen.map((c): MatchPair => ({ itemId: c.id, left: ja(c.word), right: ja(c.reading) }))
  const meanings = meaningPairs(inKana, rng)
  if (pairs.length < MIN_PAIRS) return meanings.length >= MIN_PAIRS ? meanings : [...pairs, ...meanings].slice(0, MAX_PAIRS)
  // A lesson with both: each word is as likely to be in the game.
  return meanings.length >= MIN_PAIRS && rng() * mixed.length < inKana.length ? meanings : pairs
}

function meaningPairs(items: readonly VocabItem[], rng: Rng): MatchPair[] {
  const chosen: VocabItem[] = []
  for (const it of shuffle(items, rng)) {
    if (chosen.length >= MAX_PAIRS) break
    // Words two judges found easy to mix up, and words that share a gloss, are never in one game.
    if (!chosen.some((c) => sharesMeaning(c, it) || c.word === it.word || !!c.checked?.clash?.includes(it.id) || !!it.checked?.clash?.includes(c.id))) chosen.push(it)
  }
  return chosen.map((c) => ({ itemId: c.id, left: wordTxt(c), right: loc(meaningText(c)) }))
}

export function matchQuestion(items: readonly VocabItem[], rng: Rng, seconds = 60, reader?: Reader): MatchQuestion {
  const pairs = reader === 'chinese' ? readerPairs(items, rng) : meaningPairs(items, rng)
  return { kind: 'match', qid: qid('match'), itemIds: pairs.map((p) => p.itemId), pairs, seconds }
}

// ---------- grammar ----------

export function grammarFillQuestion(point: GrammarPoint, fill: GrammarFill, rng: Rng): McQuestion {
  const idx = shuffle([0, 1, 2, 3], rng)
  return {
    kind: 'mc',
    qid: qid('fill'),
    key: `fill:${point.id}:${point.fill.indexOf(fill)}`,
    variant: fill.kind === 'particle' ? 'particle' : 'fill',
    itemIds: [point.id],
    prompt: ja(fill.furigana),
    options: idx.map((i) => ja(fill.options[i])),
    answer: idx.indexOf(fill.answer),
    translation: { en: fill.en, zhHant: fill.zhHant },
  }
}

/** ★: the slot asked about has the same piece in every good order of the sentence. */
export function grammarOrderQuestion(point: GrammarPoint, order: GrammarOrder, rng: Rng): OrderQuestion | undefined {
  const stars = point.checked?.order?.[point.order.indexOf(order)]?.star ?? []
  if (!stars.length) return undefined
  // The exam mostly puts ★ in the middle.
  const middle = stars.filter((s) => s === 1 || s === 2)
  const idx = shuffle([0, 1, 2, 3], rng)
  // idx[k] = which correct-position piece is shown at display position k
  const correct = [0, 1, 2, 3].map((slot) => idx.indexOf(slot))
  const from = middle.length ? middle : stars
  const starSlot = from[Math.floor(rng() * from.length)]
  return {
    kind: 'order',
    qid: qid('order'),
    key: `order:${point.id}:${point.order.indexOf(order)}`,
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

export function sharesGloss(a: GrammarPoint, b: GrammarPoint): boolean {
  const shared = (x: string, y: string) => {
    const ys = glossParts(y)
    return glossParts(x).some((p) => ys.includes(p))
  }
  return shared(a.meaning.en, b.meaning.en) || shared(a.meaning.zhHant, b.meaning.zhHant)
}

/** What does the pattern mean? The wrong meanings are the judged ones. */
export function grammarPatternQuestion(point: GrammarPoint, rng: Rng): McQuestion | undefined {
  const arranged = arrangeChecked(point.meaning, point.checked?.pattern, rng)
  return (
    arranged && {
      kind: 'mc',
      qid: qid('pattern'),
      key: `pattern:${point.id}`,
      variant: 'pattern',
      itemIds: [point.id],
      prompt: ja(point.pattern),
      options: arranged.options.map((m) => loc(m)),
      answer: arranged.answer,
    }
  )
}

// ---------- review and mistakes ----------

export interface ItemLookup {
  vocab: ReadonlyMap<string, VocabItem>
  grammar: ReadonlyMap<string, GrammarPoint>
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

/** Written questions in one review, and words to type. */
export const REVIEW_DRILLS = 6
export const REVIEW_TYPED = 5

/**
 * Spaced-repetition review: flashcards for words, a blank for grammar, the form again for conjugations. `other`: another
 * question about an item (a written one of a lesson studied), for the first few items that have one. `harder`: a word
 * that was known the last time, to type. `best`: which of several questions to ask (the one asked longest ago).
 */
export function buildReviewSession(
  ids: readonly string[],
  lookup: ItemLookup,
  rng: Rng,
  limit = 20,
  other?: (id: string) => Question | undefined,
  { harder, best = (qs) => qs[0] }: { harder?: (v: VocabItem) => Question | undefined; best?: (qs: Question[]) => Question } = {},
): Question[] {
  const out: Question[] = []
  let others = 0
  let typed = 0
  for (const id of ids) {
    if (out.length >= limit) break
    const written = others < REVIEW_DRILLS ? other?.(id) : undefined
    if (written) {
      others++
      out.push(written)
    } else if (lookup.vocab.has(id)) {
      const more = typed < REVIEW_TYPED ? harder?.(lookup.vocab.get(id)!) : undefined
      if (more) typed++
      out.push(more ?? flashQuestion(id))
    } else {
      const p = lookup.grammar.get(id)
      if (p) out.push(best(shuffle(p.fill, rng).map((f) => grammarFillQuestion(p, f, rng))))
      else {
        const q = conjQuestionForId(id, lookup.vocab, rng) ?? lookup.other?.(id, rng)
        if (q) out.push(q)
      }
    }
  }
  return out
}

