/**
 * Generators for the practice question types beyond the original ones: dictation, sentence building,
 * error spotting, typed cloze, odd one out, best reply, sentence transformation, numbers by ear, minimal
 * pairs and paraphrase (closest meaning).
 *
 * Taught before use: every generator works from a step context (a level's path and a position in it). Words
 * come from the vocabulary lessons at or before the step (and easier levels); sentences only from the grammar
 * exercises of grammar lessons at or before it, which `npm run validate` checks word by word; a changed verb
 * only takes a form whose lesson is at or before the step. tests/fuzz-questions.test.ts checks every
 * generator against these rules and its own invariants.
 */
import type { Reader } from './readerPath.ts'
import { BLANK, LEVELS, type GrammarFill, type GrammarOrder, type GrammarPoint, type Level, type ListeningItem, type Localized, type PathFile, type VocabItem } from '../data/schema.ts'
import { both } from '../i18n/both.ts'
import type { Key } from '../i18n/index.ts'
import { conjId, drillable } from './conjDrill.ts'
import { conjugate, isVerbGroup, type ConjForm, type Conjugated } from './conjugate.ts'
import { CONJ_LESSONS, LESSON_LEVEL, LESSON_TARGETS } from './conjLessons.ts'
import { MIN_WRONG } from './checked.ts'
import { readingOf, stripFurigana, wordFurigana } from './furigana.ts'
import { checkReading, normalizeKana } from './kana.ts'
import { pathStepKey } from './path.ts'
import { arrange, wordTxt } from './questions.ts'
import { shuffle, type Rng } from './rng.ts'
import { otherTens } from './ten.ts'
import { ja, type BuildQuestion, type McQuestion, type NumberKind, type SpotQuestion, type TypeQuestion } from './types.ts'
import type { Conjugable } from './wordClass.ts'

let counter = 0
const qid = (prefix: string) => `${prefix}-${++counter}`
const rank = (l: Level) => LEVELS.indexOf(l)

// ---------- the step context ----------

/** A level's content, as much as the generators need. */
export interface CtxLevel {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  listening: readonly ListeningItem[]
  path: PathFile | null
}

/** Where in the course a question is asked: everything at or before `pos` of `data.path` is taught. */
export interface StepCtx {
  level: Level
  data: CtxLevel
  /** Position in the level's path (0-based step index); content at or before it is taught. */
  pos: number
  /** Easier levels: all of their content is taught. */
  easier?: readonly CtxLevel[]
}

const posCache = new WeakMap<PathFile, Map<string, number>>()
/** Position of a step in a path; a lesson that is not on it counts as after every step. */
export function positionIn(path: PathFile | null, key: string): number {
  if (!path) return Number.MAX_SAFE_INTEGER
  let m = posCache.get(path)
  if (!m) {
    m = new Map()
    let i = 0
    for (const s of path.stages) for (const step of s.steps) m.set(pathStepKey(step), i++)
    posCache.set(path, m)
  }
  return m.get(key) ?? Number.MAX_SAFE_INTEGER
}

/** The context of a lesson's own step (its practice may use what the lesson itself teaches). */
export function lessonCtx(data: CtxLevel, kind: string, lesson: number | string, easier?: readonly CtxLevel[]): StepCtx {
  const pos = positionIn(data.path, `${kind}:${lesson}`)
  return { level: data.level, data, pos: pos === Number.MAX_SAFE_INTEGER ? lastPos(data.path) : pos, easier }
}

const lastPos = (path: PathFile | null) => (path ? path.stages.reduce((n, s) => n + s.steps.length, 0) - 1 : 0)

/** The whole level is taught (its checkpoint): for mistakes and reviews of a level that is done. */
export function levelCtx(data: CtxLevel, easier?: readonly CtxLevel[]): StepCtx {
  return { level: data.level, data, pos: lastPos(data.path), easier }
}

const taughtHere = (ctx: StepCtx, key: string) => positionIn(ctx.data.path, key) <= ctx.pos

/** Words taught at or before the step. */
export function taughtWords(ctx: StepCtx): VocabItem[] {
  return [...(ctx.easier ?? []).flatMap((d) => d.vocab), ...ctx.data.vocab.filter((v) => taughtHere(ctx, `vocab:${v.lesson}`))]
}

/** Grammar points taught at or before the step. */
export function taughtPoints(ctx: StepCtx): GrammarPoint[] {
  return [...(ctx.easier ?? []).flatMap((d) => d.grammar), ...ctx.data.grammar.filter((p) => taughtHere(ctx, `grammar:${p.lesson}`))]
}

/** Is a conjugated form taught by the step (its conjugation lesson is at or before it, or at an easier level)? */
export function formTaught(ctx: StepCtx, form: ConjForm): boolean {
  const lesson = CONJ_LESSONS.find((l) => LESSON_TARGETS[l].some((t) => t.form === form))
  if (!lesson) return false
  const at = LESSON_LEVEL[lesson]
  if (rank(at) < rank(ctx.level)) return true
  if (at !== ctx.level) return false
  return taughtHere(ctx, `conjugation:${lesson}`)
}

/** Is a topic page taught by the step (at this level, or any page at an easier level)? */
export function topicTaught(ctx: StepCtx, topic: string): boolean {
  return taughtHere(ctx, `topic:${topic}`) || (ctx.easier ?? []).some((d) => positionIn(d.path, `topic:${topic}`) < Number.MAX_SAFE_INTEGER)
}

// ---------- the sentence bank ----------

/** A whole sentence the learner has met in a grammar exercise (checked to use only taught words). */
export interface BankSentence {
  /** Furigana markup. */
  markup: string
  translation: Localized
  /** The grammar point it is an exercise of. */
  pointId: string
  /** Unique: `<point id> fill 2`. */
  key: string
}

export const filledSentence = (f: GrammarFill) => f.furigana.replace(BLANK, f.options[f.answer])
export const orderSentence = (o: GrammarOrder) => o.prefix + o.pieces.join('') + o.suffix

/** The sentences of a grammar point's exercises. */
export function pointSentences(p: GrammarPoint): BankSentence[] {
  return [
    ...p.fill.map((f, k) => ({ markup: filledSentence(f), translation: { en: f.en, zhHant: f.zhHant }, pointId: p.id, key: `${p.id} fill ${k + 1}` })),
    ...p.order.map((o, k) => ({ markup: orderSentence(o), translation: { en: o.en, zhHant: o.zhHant }, pointId: p.id, key: `${p.id} order ${k + 1}` })),
  ]
}

const DIGITS_OR_LATIN = /[0-9０-９A-Za-zＡ-Ｚａ-ｚ]/

// ---------- answer checks ----------

const PARTICLE_SOUND: Record<string, string> = { は: 'わ', へ: 'え', を: 'お' }

/**
 * Dictation: the kana heard. A particle は / へ / を may be typed as it sounds (わ / え / お); everything else
 * as written (katakana and hiragana count the same, punctuation and spaces are ignored).
 */
export function checkHeard(input: string, reading: string, alsoAccept: readonly string[] = []): boolean {
  if (checkReading(input, reading, [...alsoAccept])) return true
  const typed = normalizeKana(input)
  const want = normalizeKana(reading)
  if (typed.length !== want.length || !typed) return false
  return [...want].every((c, i) => typed[i] === c || PARTICLE_SOUND[c] === typed[i])
}

/** Numbers: the digit groups typed (3:15, 3時15分 and 3 15 are all [3, 15]); thousands separators are ignored. */
export function checkDigits(input: string, digits: readonly number[]): boolean {
  const groups = (input.normalize('NFKC').replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+/g) ?? []).map(Number)
  return groups.length === digits.length && groups.every((g, i) => g === digits[i])
}

/** Is a typed answer right, for every kind of typed question? */
export function checkTyped(q: TypeQuestion, input: string): boolean {
  if (q.variant === 'number' && q.digits) return checkDigits(input, q.digits)
  const word = q.word.includes('{') ? q.word : `{${q.word}|${q.reading}}`
  if (q.variant === 'dictation') return [q.reading, ...otherTens(word)].some((r) => checkHeard(input, r, q.accept ?? []))
  // (十 has the readings ジュウ and ジュッ in its entry; ジッ is as right.)
  const also = q.variant === 'kanjiReading' && q.word === '十' ? ['じっ'] : otherTens(word)
  return checkReading(input, q.reading, [...(q.accept ?? [q.word]), ...also])
}

/** Not the reading asked for, but one that the same characters have as another word (後 ご for あと). */
export const isOtherReading = (q: TypeQuestion, input: string): boolean => !!q.others?.length && !checkTyped(q, input) && checkReading(input, q.others[0], q.others.slice(1))

// ---------- 1. dictation ----------

/** Hear a word, type it in kana. */
export function dictationWordQuestion(v: VocabItem): TypeQuestion | undefined {
  if (/[〜~]/.test(v.word) || DIGITS_OR_LATIN.test(v.word) || normalizeKana(v.reading).length < 2) return undefined
  return {
    kind: 'type',
    variant: 'dictation',
    qid: qid('dictation'),
    itemIds: [v.id],
    audio: v.reading,
    word: wordFurigana(v.word, v.reading),
    answer: wordFurigana(v.word, v.reading),
    reading: v.reading,
    accept: [v.word, ...(v.alt ?? []), ...(v.readings ?? [])],
  }
}

/** Longest sentence to write from dictation, in kana. */
export const DICTATION_MAX = 18

/** Hear a short sentence, type it in kana. */
export function dictationSentenceQuestion(s: BankSentence): TypeQuestion | undefined {
  const plain = stripFurigana(s.markup)
  const reading = readingOf(s.markup)
  const kana = normalizeKana(reading)
  if (DIGITS_OR_LATIN.test(plain) || kana.length < 4 || kana.length > DICTATION_MAX || /[「」『』（）()]/.test(plain)) return undefined
  return {
    kind: 'type',
    variant: 'dictation',
    qid: qid('dictation'),
    itemIds: [s.pointId],
    audio: plain,
    word: s.markup,
    answer: s.markup,
    reading,
    accept: [plain],
    explain: s.translation,
  }
}

// ---------- 2. sentence building ----------

/** Endings of a phrase that can move before the verb (〜を, 〜に, 〜で …): its own bit of the sentence. */
const CASE_ENDINGS = ['から', 'まで', 'を', 'に', 'で', 'へ', 'が', 'は', 'も']
/** Clause endings that look like a particle but are not one (ので, のに, ために …): they do not move. */
const NOT_A_PHRASE = /(ので|のに|ために|ように|までに|には|では|とは)$/

function movable(tile: string): boolean {
  const plain = stripFurigana(tile)
  if (NOT_A_PHRASE.test(plain)) return false
  return CASE_ENDINGS.some((p) => plain.endsWith(p) && plain.length > p.length)
}

/** Every order of a run of 2–4 tiles. */
function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]]
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]))
}

/**
 * The orders a sentence's tiles may take: the one in the book, and the same with phrases marked by a case
 * particle (〜は, 〜を, 〜に, 〜で …) in another order before the verb, as Japanese allows (私は 毎日 → 毎日 私は
 * is not, but 学校で 友達に → 友達に 学校で is). A phrase only moves when it starts a phrase (the tile before
 * it is one too, or it is first), and the last tile (the verb) never moves.
 */
export function acceptedOrders(tiles: readonly string[]): number[][] {
  const idx = tiles.map((_, i) => i)
  const isPhrase = tiles.map((t, i) => i < tiles.length - 1 && movable(t) && (i === 0 || movable(tiles[i - 1]) || /、$/.test(stripFurigana(tiles[i - 1]))))
  let orders: number[][] = [idx]
  for (let i = 0; i < tiles.length; ) {
    if (!isPhrase[i]) {
      i++
      continue
    }
    let j = i
    while (j < tiles.length && isPhrase[j]) j++
    const run = idx.slice(i, Math.min(j, i + 4))
    if (run.length >= 2) orders = orders.flatMap((o) => permutations(run).map((p) => [...o.slice(0, i), ...p, ...o.slice(i + run.length)]))
    i = j
  }
  // Two tiles that read the same make the same sentence either way: keep one of each.
  const seen = new Set<string>()
  return orders.filter((o) => {
    const k = o.map((n) => stripFurigana(tiles[n])).join('|')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * Put the sentence together from its pieces: the book's four pieces (made to fit in one order only) between
 * the sentence's start and end, which are shown in place. Asked from the meaning, not from the Japanese.
 */
export function buildQuestion(point: GrammarPoint, order: GrammarOrder, rng: Rng): BuildQuestion | undefined {
  const canon = order.pieces
  if (canon.length < 3) return undefined
  const at0 = point.order.indexOf(order)
  const judged = point.checked?.order?.[at0]
  if (!judged) return undefined
  const orders = [canon.map((_, i) => i), ...(judged.also ?? [])]
  const accepted = new Set(orders.map((o) => o.map((n) => stripFurigana(canon[n])).join('|')))
  // Shown in an order that is not already an answer.
  let perm = shuffle(canon.map((_, i) => i), rng)
  for (let k = 0; k < 20 && accepted.has(perm.map((n) => stripFurigana(canon[n])).join('|')); k++) perm = shuffle(perm, rng)
  const at = (n: number) => perm.indexOf(n)
  return {
    kind: 'build',
    qid: qid('build'),
    key: `order:${point.id}:${at0}`,
    itemIds: [point.id],
    start: order.prefix,
    tiles: perm.map((n) => canon[n]),
    orders: orders.map((o) => o.map(at)),
    end: order.suffix,
    translation: { en: order.en, zhHant: order.zhHant },
  }
}

/** Is this order of tiles (indexes into `q.tiles`) one of the accepted sentences? */
export function buildCorrect(q: BuildQuestion, picked: readonly number[]): boolean {
  const text = (o: readonly number[]) => o.map((n) => stripFurigana(q.tiles[n])).join('')
  const mine = text(picked)
  return picked.length === q.tiles.length && q.orders.some((o) => text(o) === mine)
}

// ---------- 3. error spotting ----------

const PARTICLES = new Set(['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の'])
const KANJI_OR_KATA = /[一-鿿々ァ-ヺー]/

/** Splits furigana markup into units: a {kanji|reading} group or one character. */
function units(markup: string): string[] {
  return markup.match(/\{[^}]*\}|./gu) ?? []
}

/**
 * Splits a sentence into the parts a learner taps: words with their particles split off (a particle after a
 * word written in kanji or katakana, before something that is not more kana of the same word), and a
 * comma ends a part.
 */
export function sentenceParts(markup: string): string[] {
  const us = units(markup)
  const parts: string[] = []
  let cur = ''
  const flush = () => {
    if (cur) parts.push(cur)
    cur = ''
  }
  us.forEach((u, i) => {
    const prev = us[i - 1]
    const next = us[i + 1]
    const afterWord = !!prev && (prev.startsWith('{') || KANJI_OR_KATA.test(prev))
    const beforeNew = !next || next.startsWith('{') || KANJI_OR_KATA.test(next) || /[、。？！「」]/.test(next)
    if (PARTICLES.has(u) && afterWord && beforeNew) {
      flush()
      parts.push(u)
      return
    }
    if (u === '「') flush()
    cur += u
    if (/^[、，」]$/.test(u)) flush()
  })
  flush()
  // A lone 。 joins the part before it.
  if (parts.length > 1 && /^[。？！]+$/.test(parts[parts.length - 1])) parts.splice(-2, 2, parts[parts.length - 2] + parts[parts.length - 1])
  return parts
}

/**
 * Particles that can stand in for each other in many sentences (私は / 私が, 学校に / 学校へ, 日本語を / 日本語が
 * 話せる): a wrong choice of the exercise may still be grammatical in the sentence once it is the only one,
 * so these are never the "mistake" to find. は and も can replace most particles (contrast, "also").
 */
const SWAPPABLE: readonly (readonly [string, string])[] = [
  ['に', 'へ'],
  ['を', 'が'],
  ['で', 'に'],
  ['と', 'や'],
  ['から', 'より'],
  ['の', 'が'],
  ['まで', 'までに'],
]
const ALWAYS_FITS = new Set(['は', 'も'])

/** Could `wrong` in place of `right` still make a correct sentence? */
export function mayAlsoFit(right: string, wrong: string, kind: GrammarFill['kind']): boolean {
  if (kind !== 'particle') return false
  if (ALWAYS_FITS.has(wrong)) return true
  return SWAPPABLE.some(([a, b]) => (a === right && b === wrong) || (a === wrong && b === right))
}

/** Joins a part made only of punctuation to the part before it and a lone opening bracket to the part after. */
function tidyParts(parts: string[], marked: number): { parts: string[]; marked: number } {
  const out: string[] = []
  let m = -1
  let carry = ''
  parts.forEach((p, i) => {
    if (/^[「『（(]+$/.test(p) && i !== marked && i < parts.length - 1) {
      carry += p
      return
    }
    if (/^[、。？！」』）)]+$/.test(p) && out.length && i !== marked) {
      out[out.length - 1] += p
      return
    }
    out.push(carry + p)
    if (i === marked) m = out.length - 1
    carry = ''
  })
  return { parts: out, marked: m }
}

/** The wrong choices of an exercise that clearly make a mistake once they are in the sentence. */
export function spotChoices(fill: GrammarFill): number[] {
  const right = stripFurigana(fill.options[fill.answer])
  return fill.options.flatMap((o, i) => {
    const w = stripFurigana(o)
    return i !== fill.answer && w !== right && w.length > 0 && !mayAlsoFit(right, w, fill.kind) ? [i] : []
  })
}

/** A grammar exercise with one of its wrong choices in the blank: tap the wrong part. */
export function spotQuestion(point: GrammarPoint, fill: GrammarFill, rng: Rng): SpotQuestion | undefined {
  const judged = point.checked?.spot?.[point.fill.indexOf(fill)]
  return judged?.length ? spotWith(point, fill, fill.options[judged[Math.floor(rng() * judged.length)]]) : undefined
}

/** The same with a given wrong choice. */
export function spotWith(point: GrammarPoint, fill: GrammarFill, wrong: string): SpotQuestion | undefined {
  const [before, after] = fill.furigana.split(BLANK)
  if (after === undefined) return undefined
  const right = fill.options[fill.answer]
  const plainRight = stripFurigana(right)
  const head = sentenceParts(before)
  const tail = sentenceParts(after)
  const tidy = tidyParts([...head, wrong, ...tail], head.length)
  const part = tidy.parts[tidy.marked]
  // What the tapped part becomes once fixed: the right choice in place of the wrong one, with what was joined to it.
  const at = part.indexOf(wrong)
  const fix = part.slice(0, at) + right + part.slice(at + wrong.length)
  const plainWrong = stripFurigana(wrong)
  const sameWord = plainRight[0] === plainWrong[0] || (plainRight.length > 2 && plainRight.slice(-2) === plainWrong.slice(-2))
  return {
    kind: 'spot',
    qid: qid('spot'),
    key: `spot:${point.id}:${point.fill.indexOf(fill)}`,
    itemIds: [point.id],
    parts: tidy.parts,
    answer: tidy.marked,
    fix,
    translation: { en: fill.en, zhHant: fill.zhHant },
    mistake: fill.kind === 'particle' ? 'particle' : sameWord ? 'form' : 'word',
  }
}

// ---------- 4. typed cloze ----------

/**
 * A blank to type: the exercises whose answer is a form of one word (not a particle, where more than one may
 * fit once the choices are gone). Shown with the word to change, the grammar point and the meaning of the
 * whole sentence, so one answer is right: 行く + 〜のに + "How long does it take to get to the station?" → 行くのに.
 */
export function typedClozeQuestion(point: GrammarPoint, fill: GrammarFill): TypeQuestion | undefined {
  const judged = point.checked?.typed?.[point.fill.indexOf(fill)]
  return judged && typedClozeWith(point, fill, judged.base, judged.accept)
}

/** The same before judging: the word to change, and the other answers accepted. */
export function typedClozeWith(point: GrammarPoint, fill: GrammarFill, base: string | undefined, accept: readonly string[] = []): TypeQuestion | undefined {
  if (fill.kind !== 'form' || !base) return undefined
  const answer = fill.options[fill.answer]
  const reading = readingOf(answer)
  const plain = stripFurigana(answer)
  if (DIGITS_OR_LATIN.test(plain) || normalizeKana(reading).length > 12 || !normalizeKana(reading)) return undefined
  // A particle inside the answer (本を読みます) makes it a phrase with other words in it, not a form.
  if (/[一-鿿々ァ-ヺー][をがにでへとはも]/.test(plain)) return undefined
  // Two choices that are typed the same could not be told apart.
  if (fill.options.some((o, i) => i !== fill.answer && normalizeKana(readingOf(o)) === normalizeKana(reading))) return undefined
  return {
    kind: 'type',
    variant: 'cloze',
    qid: qid('cloze'),
    key: `typed:${point.id}:${point.fill.indexOf(fill)}`,
    itemIds: [point.id],
    word: answer,
    answer,
    reading,
    accept: [plain, ...accept],
    sentence: ja(fill.furigana),
    hint: { en: fill.en, zhHant: fill.zhHant },
    base,
    pattern: point.pattern,
  }
}

const ALL_FORMS: readonly ConjForm[] = ['masu', 'te', 'ta', 'nai', 'nakatta', 'dict', 'potential', 'volitional', 'ba', 'tara', 'passive', 'causative', 'causativePassive', 'imperative', 'past', 'negative', 'pastNegative', 'present', 'adverb']

/** The taught word whose form the answer is, when all the choices start like it (食べる for 食べて / 食べた / 食べない). */
export function baseOfChoices(fill: GrammarFill, words: readonly VocabItem[]): string | undefined {
  const plain = stripFurigana(fill.options[fill.answer])
  const reading = normalizeKana(readingOf(fill.options[fill.answer]))
  if (new Set(fill.options.map((o) => stripFurigana(o)[0])).size !== 1) return undefined
  let best: { c: Conjugable; length: number } | undefined
  for (const v of words) {
    const c = drillable(v)
    if (!c) continue
    // Written with the answer's own kanji; a word in kana (わかる) only when the dictionary also writes it so (分かる).
    const spellings = [c.word, ...(v.alt ?? [])]
    if (hasKanjiText(plain[0]) ? !spellings.some((s) => s[0] === plain[0]) : hasKanjiText(c.word[0])) continue
    // The form found in the answer may be followed by more (行く + のに), so the longest one tells the word:
    // しまった is しまう, not し of する. Of two, the longer word: できる itself before the potential of する.
    const length = Math.max(0, ...stemsOf(v, c).filter((f) => `${reading}$`.startsWith(f) && (f.length > 1 || AFTER_STEM.test(reading.slice(1)))).map((f) => f.length))
    if (length && (!best || length > best.length || (length === best.length && c.reading.length > best.c.reading.length))) best = { c, length }
  }
  return best && wordFurigana(best.c.word, best.c.reading)
}

/** What can follow the one-kana stem of する or 来る (しながら, しかねます), so that しまう is not read as し + まう. */
const AFTER_STEM = /^(?:かね|ながら|つつ|すぎ|そう|た[いくかが]|やす|にく|はじめ|つづけ|おわ|なおし|がち|しだい|える|うる)/

const hasKanjiText = (t: string) => /[一-鿿々]/.test(t)

const stemCache = new WeakMap<VocabItem, string[]>()
/**
 * The readings of every form of a word, and the ones more can be added to: 食べ, 食べられ, 食べなく, 高 (高すぎる).
 * `$` marks one that nothing may follow in the answer (払わ before ず). Worked out once per word.
 */
function stemsOf(v: VocabItem, c: Conjugable): string[] {
  let s = stemCache.get(v)
  if (!s) {
    const of = (f: ConjForm) => {
      const r = conjugate(c.word, c.reading, c.group, f)
      return r ? [r, ...r.alt].map((x) => normalizeKana(x.reading)) : []
    }
    const cut = (f: ConjForm, n: number) => of(f).map((x) => x.slice(0, -n))
    s = [normalizeKana(c.reading), ...ALL_FORMS.flatMap(of)]
    if (isVerbGroup(c.group)) s.push(...cut('masu', 2), ...cut('nai', 1), ...cut('nai', 2).flatMap((x) => [`${x}$`, `${x}ず`, `${x}ざる`, `${x}ねば`]), ...cut('te', 1), ...cut('potential', 1), ...cut('passive', 1), ...cut('causative', 1), ...cut('causativePassive', 1))
    else s.push(...cut('negative', 1))
    if (c.group === 'i') s.push(normalizeKana(c.reading).slice(0, -1))
    s = [...new Set(s.filter(Boolean))]
    stemCache.set(v, s)
  }
  return s
}

/** A lesson word left out of a sentence the learner has met: type it, with its meaning as the hint. */
export function vocabClozeQuestion(v: VocabItem): TypeQuestion | undefined {
  const z = v.checked?.cz
  if (!z) return undefined
  return {
    kind: 'type',
    variant: 'cloze',
    qid: qid('cloze'),
    key: `cz:${v.id}`,
    itemIds: [v.id],
    word: wordFurigana(v.word, v.reading),
    answer: wordFurigana(v.word, v.reading),
    reading: v.reading,
    accept: [v.word, ...(v.alt ?? []), ...(v.readings ?? []), ...(z.accept ?? [])],
    sentence: ja(z.s),
    hint: { en: v.meanings.en.slice(0, 2).join('; '), zhHant: v.meanings.zhHant.slice(0, 2).join('；') },
    explain: { en: z.en, zhHant: z.zhHant },
  }
}

// ---------- 5. odd one out ----------

/**
 * Four words, three of one category: which one does not belong? The category is named in the question (家族, 食べ物 …),
 * so a word is either in it or not and there is no other way to sort the four.
 */
export function oddQuestion(item: VocabItem, rng: Rng, reader?: Reader): McQuestion | undefined {
  // For a reader of Chinese all the words are in kana.
  const o = reader === 'chinese' ? item.checked?.odk : item.checked?.odd
  if (!o || o.in.length < 2 || !o.out.length) return undefined
  const odd = o.out[Math.floor(rng() * o.out.length)]
  const { options, answer } = arrange(odd, [wordFurigana(item.word, item.reading), ...shuffle(o.in, rng).slice(0, 2)], rng)
  const category = both(`tag.${o.tag}` as Key)
  return {
    kind: 'mc',
    qid: qid('odd'),
    key: `${reader === 'chinese' ? 'odk' : 'odd'}:${item.id}`,
    variant: 'odd',
    itemIds: [item.id],
    ask: both('q.odd.ask', { category }),
    options: options.map((x) => ja(x)),
    answer,
    explain: both('q.odd.why', { word: stripFurigana(odd), category }),
  }
}

// ---------- 6. best reply ----------

/** A line from a quick-response listening item, read: which reply is natural? */
export function replyQuestion(it: ListeningItem): McQuestion | undefined {
  if (it.format !== 'quick' || !it.script.length) return undefined
  return {
    kind: 'mc',
    qid: qid('reply'),
    key: `listen:${it.id}`,
    variant: 'reply',
    itemIds: [it.id],
    prompt: ja(it.script.map((l) => l.ja).join('　')),
    options: it.options.map((o) => ja(o)),
    answer: it.answer,
    translation: it.translation,
    explain: it.explain,
  }
}

// ---------- 7. sentence transformation ----------

/** The forms a sentence's last verb may be rewritten into. */
export type TransformTarget = 'dict' | 'masu' | 'masen' | 'mashita' | 'nai' | 'ta' | 'potential'
const TARGET_FORM: Record<TransformTarget, ConjForm> = { dict: 'dict', masu: 'masu', masen: 'masu', mashita: 'masu', nai: 'nai', ta: 'ta', potential: 'potential' }
const TARGET_NAME: Record<TransformTarget, Key> = {
  dict: 'q.transform.dict',
  masu: 'q.transform.masu',
  masen: 'q.transform.masen',
  mashita: 'q.transform.mashita',
  nai: 'q.transform.nai',
  ta: 'q.transform.ta',
  potential: 'q.transform.potential',
}

interface Written {
  word: string
  reading: string
}

/** The verb at the end of a sentence (in the ます-form or the dictionary form), with how it is written there. */
export function lastVerb(markup: string, verbs: readonly { v: VocabItem; c: Conjugable }[]): { v: VocabItem; c: Conjugable; from: 'masu' | 'dict'; shown: string } | undefined {
  const plain = stripFurigana(markup)
  if (!plain.endsWith('。')) return undefined
  const body = plain.slice(0, -1)
  let best: { v: VocabItem; c: Conjugable; from: 'masu' | 'dict'; shown: string } | undefined
  for (const { v, c } of verbs) {
    const masu = conjugate(c.word, c.reading, c.group, 'masu')
    const cands: [string, 'masu' | 'dict'][] = [
      [c.word, 'dict'],
      [c.reading, 'dict'],
      ...(masu ? ([[masu.word, 'masu'], [masu.reading, 'masu']] as [string, 'masu'][]) : []),
    ]
    for (const [shown, from] of cands) {
      if (shown.length < 2 || !body.endsWith(shown)) continue
      // The verb is a word of its own: written in kana, it does not continue a word written in kanji
      // (きます in 行きます is not 来ます).
      const before = body[body.length - shown.length - 1]
      if (!hasKanjiText(shown[0]) && before && /[一-鿿々ァ-ヺー]/.test(before)) continue
      if (!best || shown.length > best.shown.length || (shown.length === best.shown.length && hasKanjiText(shown))) best = { v, c, from, shown }
    }
  }
  return best
}

function targetOf(c: Conjugable, t: TransformTarget): Conjugated | undefined {
  const r = (f: ConjForm) => conjugate(c.word, c.reading, c.group, f) ?? undefined
  const swap = (w: Conjugated | undefined, a: string, b: string): Conjugated | undefined =>
    w && { word: w.word.replace(new RegExp(`${a}$`), b), reading: w.reading.replace(new RegExp(`${a}$`), b), alt: [] }
  switch (t) {
    case 'dict':
      return { word: c.word, reading: c.reading, alt: [] }
    case 'masu':
      return r('masu')
    case 'masen':
      return swap(r('masu'), 'ます', 'ません')
    case 'mashita':
      return swap(r('masu'), 'ます', 'ました')
    case 'nai':
      return r('nai')
    case 'ta':
      return r('ta')
    case 'potential':
      return swap(r('potential'), 'る', 'ます')
  }
}

/** Words that tie a sentence to the future (明日 …) or the past (昨日 …): its tense cannot change. */
const FUTURE_WORDS = /明日|あした|あす|来週|来月|来年|今度|あとで|後で|これから|将来|いつか|もうすぐ|そのうち/
const PAST_WORDS = /昨日|きのう|先週|先月|去年|昨年|さっき|この前|以前|昔/

/** The forms the last verb of a sentence can be rewritten into at this step. */
export function transformTargets(s: BankSentence, ctx: StepCtx, verbs: readonly { v: VocabItem; c: Conjugable }[]): TransformTarget[] {
  const found = lastVerb(s.markup, verbs)
  if (!found) return []
  const plainAll = stripFurigana(s.markup)
  if (PAST_WORDS.test(plainAll)) return []
  const { c, from } = found
  const future = FUTURE_WORDS.test(plainAll)
  const targets = (from === 'masu' ? (['dict', 'masen', 'mashita', 'potential'] as const) : (['masu', 'nai', 'ta'] as const)).filter(
    (t): t is TransformTarget => !(future && (t === 'mashita' || t === 'ta')),
  )
  return targets.filter((t) => formTaught(ctx, TARGET_FORM[t]) && (t !== 'potential' || c.group !== 3 || c.word === 'する' || c.word === '来る' || c.word === 'くる'))
}

/** A judged rewriting of one of a point's sentences, once the form is taught. */
export function rewriteQuestion(p: GrammarPoint, ctx: StepCtx, verbs: readonly { v: VocabItem; c: Conjugable }[], rng: Rng): TypeQuestion | undefined {
  for (const s of shuffle(pointSentences(p), rng)) {
    const q = rewriteOf(p, s, ctx, verbs)
    if (q) return q
  }
  return undefined
}

/** The judged rewriting of one sentence, once the form is taught. */
export function rewriteOf(p: GrammarPoint, s: BankSentence, ctx: StepCtx, verbs: readonly { v: VocabItem; c: Conjugable }[]): TypeQuestion | undefined {
  const r = p.checked?.rewrite?.[s.key.slice(p.id.length + 1)]
  const verb = r && formTaught(ctx, TARGET_FORM[r.t as TransformTarget]) ? verbs.find((x) => x.v.id === r.v) : undefined
  return verb && transformQuestion(s, r!.t as TransformTarget, verb)
}

/** Rewrite the marked verb at the end of a sentence (`verb`) into another form, typed. */
export function transformQuestion(s: BankSentence, t: TransformTarget, verb: { v: VocabItem; c: Conjugable }): TypeQuestion | undefined {
  const found = lastVerb(s.markup, [verb])
  if (!found) return undefined
  const { v, c, shown } = found
  const answer = targetOf(c, t)
  if (!answer) return undefined
  // Keep what comes before the verb (勉強 of 勉強します) and write the answer the way the sentence does.
  const kanaShown = shown === c.reading || shown === conjugate(c.word, c.reading, c.group, 'masu')?.reading
  const ans: Written = kanaShown ? { word: answer.reading, reading: answer.reading } : answer
  const plain = stripFurigana(s.markup)
  const start = plain.length - 1 - shown.length
  return {
    kind: 'type',
    variant: 'transform',
    qid: qid('transform'),
    key: `rewrite:${s.pointId}:${s.key.slice(s.pointId.length + 1)}`,
    itemIds: [conjId(v.id, TARGET_FORM[t])],
    word: wordFurigana(ans.word, ans.reading),
    answer: wordFurigana(ans.word, ans.reading),
    reading: ans.reading,
    accept: [ans.word, answer.word, ...answer.alt.flatMap((a) => [a.word, a.reading])],
    sentence: ja(s.markup, { start, end: start + shown.length, mode: 'highlight' }),
    target: both(TARGET_NAME[t]),
    hint: s.translation,
  }
}

// ---------- 8. numbers and minimal pairs by ear ----------

const upTo = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i))

/**
 * The numbers, times, dates and prices that are asked by ear: the same ones every time, spread over their range, because
 * each has a recording (scripts/lib/spoken.ts). N5 numbers go up to 9,999, later levels to 99,999,999 (万 and 億 are N4).
 */
export function heardNumbers(kind: NumberKind, level: Level): { spoken: string; digits: number[] }[] {
  const later = rank(level) >= 1
  switch (kind) {
    case 'time':
      return upTo(12, (i) => i + 1).flatMap((h) => [...new Set([0, 5, 10, 15, 20, 30, 40, 45, 50, (h * 23 + 7) % 60, (h * 11 + 3) % 60])].map((m) => ({ spoken: m === 0 ? `${h}時` : `${h}時${m}分`, digits: [h, m] })))
    case 'date':
      return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].flatMap((days, mo) => upTo(days, (d) => ({ spoken: `${mo + 1}月${d + 1}日`, digits: [mo + 1, d + 1] })))
    case 'price':
      return upTo(120, (i) => 10 * (((i + 1) * 7919) % (later ? 9999 : 999)) + 10).map((yen) => ({ spoken: `${yen}円`, digits: [yen] }))
    default:
      return upTo(120, (i) => 10 + (((i + 1) * (later ? 74_207_281 : 6173)) % (later ? 99_999_990 : 9990))).map((n) => ({ spoken: String(n), digits: [n] }))
  }
}

/** Hear a number, a time, a date or a price; type the digits. */
export function numberQuestion(kind: NumberKind, level: Level, rng: Rng): TypeQuestion {
  const all = heardNumbers(kind, level)
  const { spoken, digits } = all[Math.floor(rng() * all.length)]
  return {
    kind: 'type',
    variant: 'number',
    qid: qid('number'),
    itemIds: [`num:${kind}`],
    audio: spoken,
    word: spoken,
    reading: digits.join(kind === 'time' ? ':' : kind === 'date' ? '/' : ''),
    digits,
    numberKind: kind,
    input: 'digits',
  }
}

export const NUMBER_KINDS: readonly NumberKind[] = ['number', 'time', 'date', 'price']

/** Is `id` one of the number-listening items (`num:time`)? */
export const isNumberId = (id: string): id is `num:${NumberKind}` => /^num:(number|time|date|price)$/.test(id)

const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
const VOWEL_ROWS: Record<string, string> = {
  あ: 'あかさたなはまやらわがざだばぱゃ',
  い: 'いきしちにひみりぎじぢびぴ',
  う: 'うくすつぬふむゆるぐずづぶぷゅ',
  え: 'えけせてねへめれげぜでべぺ',
  お: 'おこそとのほもよろごぞどぼぽょ',
}
const VOICED: Record<string, string> = Object.fromEntries(
  [...'かきくけこさしすせそたちつてとはひふへほ'].map((c) => [c, String.fromCharCode(c.charCodeAt(0) + 1)]),
)
const SMALL: Record<string, string> = { や: 'ゃ', ゆ: 'ゅ', よ: 'ょ' }

/** Do two readings differ in one sound a beginner mixes up: a long vowel, a small っ, a ゛, a small ゃゅょ or ん? */
export function minimalDifference(a0: string, b0: string): 'long' | 'double' | 'voiced' | 'small' | 'n' | undefined {
  let [a, b] = [toHira(a0), toHira(b0)]
  if (a === b) return undefined
  if (a.length > b.length) [a, b] = [b, a]
  if (b.length === a.length + 1) {
    for (let i = 1; i < b.length; i++) {
      if (b.slice(0, i) + b.slice(i + 1) !== a) continue
      const c = b[i]
      const prev = b[i - 1]
      if (c === 'っ') return 'double'
      if (c === 'ん') return 'n'
      if (c === 'ー' || (VOWEL_ROWS[c]?.includes(prev) ?? false) || (c === 'う' && VOWEL_ROWS['お'].includes(prev)) || (c === 'い' && VOWEL_ROWS['え'].includes(prev))) return 'long'
    }
    return undefined
  }
  if (a.length !== b.length) return undefined
  const diff = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0)
  if (diff.length !== 1) return undefined
  const [x, y] = [a[diff[0]], b[diff[0]]]
  if (VOICED[x] === y || VOICED[y] === x) return 'voiced'
  if (SMALL[x] === y || SMALL[y] === x) return 'small'
  return undefined
}

/** A word to hear in a minimal pair: a taught word, or the て-form of a taught verb once the て-form is taught. */
export interface Hearable {
  itemId: string
  word: string
  reading: string
}

export function hearables(ctx: StepCtx): Hearable[] {
  const words = taughtWords(ctx).filter((v) => !/[〜~]/.test(v.word))
  const out: Hearable[] = words.map((v) => ({ itemId: v.id, word: v.word, reading: v.reading }))
  if (formTaught(ctx, 'te'))
    for (const v of words) {
      const c = drillable(v, 'verb')
      const te = c && conjugate(c.word, c.reading, c.group, 'te')
      if (te) out.push({ itemId: conjId(v.id, 'te'), word: te.word, reading: te.reading })
    }
  return out
}

/** Pairs of hearable words that differ in one confusable sound, by the reading of the first. */
export function minimalPairs(words: readonly Hearable[]): [Hearable, Hearable][] {
  const out: [Hearable, Hearable][] = []
  // One word per reading (homophones sound the same: they are not a pair).
  const byReading = new Map<string, Hearable>()
  for (const w of words) if (!byReading.has(toHira(w.reading))) byReading.set(toHira(w.reading), w)
  // Same length (a ゛ or a small ゃゅょ apart): words whose readings match once those are taken away.
  const plainKey = (r: string) => [...r].map((c) => UNVOICED[c] ?? LARGE[c] ?? c).join('')
  const groups = new Map<string, string[]>()
  for (const r of byReading.keys()) groups.set(plainKey(r), [...(groups.get(plainKey(r)) ?? []), r])
  for (const rs of groups.values())
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) if (minimalDifference(rs[i], rs[j])) out.push([byReading.get(rs[i])!, byReading.get(rs[j])!])
  // One sound longer (a long vowel, a small っ, an ん): the longer reading with one sound taken out.
  for (const [b, wb] of byReading) {
    const shorter = new Set<string>()
    for (let i = 1; i < b.length; i++) shorter.add(b.slice(0, i) + b.slice(i + 1))
    for (const a of shorter) {
      const wa = byReading.get(a)
      if (wa && minimalDifference(a, b)) out.push([wa, wb])
    }
  }
  return out
}

const UNVOICED: Record<string, string> = Object.fromEntries(Object.entries(VOICED).map(([k, v]) => [v, k]))
const LARGE: Record<string, string> = Object.fromEntries(Object.entries(SMALL).map(([k, v]) => [v, k]))

/** Which of the two did you hear: the word, or one that differs in a single sound? The options show the word and its reading. */
export function minimalPairQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const other = v.checked?.mp?.length ? v.checked.mp[Math.floor(rng() * v.checked.mp.length)] : undefined
  const why = other && minimalDifference(v.reading, other.reading)
  if (!other || !why) return undefined
  const show = (h: { word: string; reading: string }) => (h.word === h.reading ? h.word : `${wordFurigana(h.word, h.reading)}（${h.reading}）`)
  const { options, answer } = arrange(show(v), [show(other)], rng)
  return {
    kind: 'mc',
    qid: qid('pair'),
    key: `mp:${v.id}:${other.id}`,
    variant: 'minimalPair',
    itemIds: [v.id],
    audio: v.reading,
    say: wordFurigana(v.word, v.reading),
    options: options.map((x) => ja(x)),
    answer,
    explain: both(`q.minimalPair.${why}` as Key),
  }
}

// ---------- 9. paraphrase ----------

/** 言い換え: the word closest in meaning, among words that are not close to it. */
export function synonymQuestion(item: VocabItem, rng: Rng): McQuestion | undefined {
  const s = item.checked?.sy
  if (!s || s.w.length < MIN_WRONG) return undefined
  const { options, answer } = arrange(s.a, shuffle(s.w, rng).slice(0, MIN_WRONG), rng)
  return {
    kind: 'mc',
    qid: qid('synonym'),
    key: `sy:${item.id}`,
    variant: 'synonym',
    itemIds: [item.id],
    prompt: wordTxt(item),
    options: options.map((x) => ja(x)),
    answer,
    explain: both('q.synonym.why', { a: item.word, b: stripFurigana(s.a), meaning: s.meaning }),
  }
}
