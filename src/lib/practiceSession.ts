/**
 * Practice sessions that mix every kind of question a lesson's content allows: each question's kind is
 * picked by weight (the kinds the learner makes mistakes in come up more, kinds switched off in Settings
 * never), then the session is ordered so no kind comes more than twice in a row.
 */
import type { Reader } from './readerPath.ts'
import { falseFriend, patternFits, vocabKindFits } from './readerRules.ts'
import type { FoldedKanji } from './foldedKanji.ts'
import { NO_MEMORY, oldestFirst, type Memory } from './asked.ts'
import { Round, allAsked, candidate, freshGame, type Candidate } from './freshPick.ts'
import { drillAllowed, drillQuestion } from './drills.ts'
import { dialogueQuestions, extraQuestions } from './extra.ts'
import { kanjiQuestionForId, kanjiTypedReadingQuestion, TYPED_KANJI_MAX, wordAsked } from './kanjiDrill.ts'
import type { Drill, ExtraFile, GrammarPoint, Kanji, ListeningItem, StrokeFile, VocabItem } from '../data/schema.ts'
import { affixQuestion, contextQuestion, kanjiReadingQuestion, kanjiWritingQuestion, readerWritingQuestion } from './checkpoint.ts'
import { conjQuestionForId, drillable, qid } from './conjDrill.ts'
import {
  buildQuestion,
  dictationSentenceQuestion,
  dictationWordQuestion,
  isNumberId,
  minimalPairQuestion,
  numberQuestion,
  NUMBER_KINDS,
  oddQuestion,
  pointSentences,
  replyQuestion,
  spotQuestion,
  synonymQuestion,
  taughtWords,
  rewriteOf,
  rewriteQuestion,
  typedClozeQuestion,
  vocabClozeQuestion,
  type CtxLevel,
  type StepCtx,
} from './practiceGen.ts'
import { mixOf, READING_KINDS, SENTENCE_KINDS, signature } from './practiceMix.ts'
import { mixTypes, pickType, practiceType, typeAllowed, type PracticeType, type TypePrefs } from './practiceTypes.ts'
import {
  canTypeReading,
  flashQuestion,
  grammarFillQuestion,
  grammarOrderQuestion,
  grammarPatternQuestion,
  MIN_PAIRS,
  matchQuestion,
  vocabListenQuestion,
  vocabMeaningQuestion,
  vocabTypeQuestion,
  type ItemLookup,
} from './questions.ts'
import { mulberry32, shuffle, type Rng } from './rng.ts'
import type { NumberKind, Question } from './types.ts'
import type { Conjugable } from './wordClass.ts'
import { kanjiWriteQuestion, partsQuestion, pickGame, vocabMemoryQuestion, type KanjiParts } from './kanjiPractice.ts'

// ---------- what a step has taught ----------

/** The material of one step, worked out once: taught words and verbs. */
export interface GenEnv {
  ctx: StepCtx
  words: VocabItem[]
  verbs: { v: VocabItem; c: Conjugable }[]
}

const envCache = new WeakMap<CtxLevel, Map<string, GenEnv>>()

export function genEnv(ctx: StepCtx): GenEnv {
  let byPos = envCache.get(ctx.data)
  if (!byPos) envCache.set(ctx.data, (byPos = new Map()))
  const key = `${ctx.pos}|${(ctx.easier ?? []).map((d) => d.level).join(',')}`
  const hit = byPos.get(key)
  if (hit) return hit
  const words = taughtWords(ctx)
  const env: GenEnv = {
    ctx,
    words,
    verbs: words.flatMap((v) => {
      const c = drillable(v, 'verb')
      return c ? [{ v, c }] : []
    }),
  }
  byPos.set(key, env)
  return env
}

const pick = <T>(xs: readonly T[], rng: Rng): T | undefined => (xs.length ? xs[Math.floor(rng() * xs.length)] : undefined)
const firstOf = <T, R>(xs: readonly T[], rng: Rng, make: (x: T) => R | undefined): R | undefined => {
  for (const x of shuffle(xs, rng)) {
    const r = make(x)
    if (r) return r
  }
  return undefined
}

// ---------- one question of a kind ----------

export const VOCAB_KINDS = ['meaning', 'listen', 'typedReading', 'flash', 'dictation', 'odd', 'synonym', 'kanjiReading', 'kanjiWriting', 'context', 'minimalPair', 'typedCloze'] as const
export type VocabKind = (typeof VOCAB_KINDS)[number]

/** The exam generators name a question after its word: a session asking about a word twice needs two names. */
const fresh = <Q extends { qid: string }>(q: Q | undefined): Q | undefined => q && { ...q, qid: qid(q.qid) }

/**
 * A question of one kind about a word, or undefined when the word or the step does not allow it, or a reader of Chinese
 * could answer it without any Japanese.
 */
export function vocabQuestionOf(kind: VocabKind, item: VocabItem, rng: Rng, reader?: Reader): Question | undefined {
  if (!vocabKindFits(kind, item, reader)) return undefined
  switch (kind) {
    case 'meaning':
      return vocabMeaningQuestion(item, rng() < 0.5 ? 'ja2m' : 'm2ja', rng, reader)
    case 'listen':
      return vocabListenQuestion(item, rng)
    case 'typedReading':
      return canTypeReading(item) ? vocabTypeQuestion(item) : undefined
    case 'flash':
      return flashQuestion(item.id)
    case 'dictation':
      return dictationWordQuestion(item)
    case 'odd':
      return oddQuestion(item, rng, reader)
    case 'synonym':
      return synonymQuestion(item, rng)
    // The exam's word questions, on the word's example sentence: 漢字読み, 表記, 文脈規定.
    case 'kanjiReading':
      return fresh((reader === 'chinese' ? affixQuestion(item, 'read', rng) : undefined) ?? kanjiReadingQuestion(item, rng))
    case 'kanjiWriting':
      return fresh(reader === 'chinese' ? readerWritingQuestion(item, rng) : kanjiWritingQuestion(item, rng))
    case 'context':
      if (reader === 'chinese' && item.checked?.ax?.fill) return fresh(affixQuestion(item, 'fill', rng))
      return item.checked?.late ? undefined : fresh(contextQuestion(item, rng))
    case 'minimalPair':
      return minimalPairQuestion(item, rng)
    case 'typedCloze':
      return vocabClozeQuestion(item)
  }
}

export const GRAMMAR_KINDS = ['fill', 'order', 'pattern', 'build', 'spot', 'typedCloze', 'transform', 'dictation'] as const
export type GrammarKind = (typeof GRAMMAR_KINDS)[number]

/** A question of one kind about a grammar point, from the point's own exercises. */
export function grammarQuestionOf(kind: GrammarKind, p: GrammarPoint, env: GenEnv | undefined, rng: Rng, reader?: Reader): Question | undefined {
  switch (kind) {
    case 'fill': {
      const f = pick(p.fill, rng)
      return f && grammarFillQuestion(p, f, rng)
    }
    case 'order':
      return firstOf(p.order, rng, (o) => grammarOrderQuestion(p, o, rng))
    case 'pattern':
      return patternFits(p, reader) ? grammarPatternQuestion(p, rng) : undefined
    case 'build':
      return firstOf(p.order, rng, (o) => buildQuestion(p, o, rng))
    case 'spot':
      return firstOf(p.fill, rng, (f) => spotQuestion(p, f, rng))
    case 'typedCloze':
      return firstOf(p.fill, rng, (f) => typedClozeQuestion(p, f))
    case 'transform':
      return env && rewriteQuestion(p, env.ctx, env.verbs, rng)
    case 'dictation':
      return firstOf(pointSentences(p), rng, dictationSentenceQuestion)
  }
}

/** A question about any item of a step, by id (words, grammar points, listening items, numbers). */
type Maker = (kind: PracticeType) => Question | undefined

/**
 * Fills `size` slots: for each, picks a kind among those left for the item (weighted, see pickType) and
 * tries to make it; a kind that cannot be made for the item is dropped for that slot.
 */
function fillSlots(slots: number, itemAt: (i: number) => { kinds: readonly PracticeType[]; make: Maker } | undefined, prefs: TypePrefs | undefined, used: Map<PracticeType, number>, rng: Rng, memory: Memory = NO_MEMORY): Question[] {
  const out: Question[] = []
  for (let i = 0; out.length < slots && i < slots * 4; i++) {
    const it = itemAt(i)
    if (!it) break
    let kinds = [...it.kinds]
    let best: { q: Question; kind: PracticeType; round: number } | undefined
    for (;;) {
      const kind = pickType(kinds, used, prefs, rng)
      if (!kind) break
      // Asked before: another sentence or another kind, or else the one asked longest ago.
      for (let n = 0; n < (memory === NO_MEMORY ? 1 : 4) && best?.round !== 0; n++) {
        const q = it.make(kind)
        if (!q) break
        const round = memory.of(signature(q))?.round ?? 0
        if (!best || round < best.round) best = { q, kind, round }
      }
      if (best?.round === 0) break
      kinds = kinds.filter((k) => k !== kind)
    }
    if (best) {
      out.push(best.q)
      used.set(best.kind, (used.get(best.kind) ?? 0) + 1)
    }
  }
  return out
}

// ---------- lesson practice ----------

export interface PracticeOptions {
  /** Number of questions (10–15). */
  size?: number
  /** Word ids the learner already knows; other words are asked first. */
  known?: ReadonlySet<string>
  /** Kinds switched off, weak-spot weights, whether there is a Japanese voice. */
  prefs?: TypePrefs
  /** The lesson's step: what may be used. Without it only the lesson's own words and exercises are. */
  ctx?: StepCtx
  /** A reader of Chinese: words that mean what they mean in Chinese get reading questions, not meaning ones. */
  reader?: Reader
  /** The kanji a reader of Chinese meets in this lesson (lib/foldedKanji.ts): some get a question on their readings. */
  folded?: readonly FoldedKanji[]
  /** The written questions of the lesson (lib/drills.ts): some of them in every session. */
  drills?: readonly Drill[]
  /** More sentences and a short talk, those the learner can read by now (lib/extra.ts: reachedExtra). */
  extra?: ExtraFile
  /** What the learner was asked before (lib/asked.ts): new questions come first. */
  memory?: Memory
}

/** Questions in one session. */
const SESSION_MAX = 15

/** Written questions in one session: a third of it, where the lesson has that many. */
export const DRILLS_MAX = Math.ceil(SESSION_MAX / 3)

/** Questions on the kanji a reader of Chinese meets in a word lesson, in one session. */
export const FOLDED_MAX = TYPED_KANJI_MAX

/** Of a lesson of `n` questions, at most this many ask how something is read, in whatever way. */
export const readingMax = (n: number) => Math.floor(n / 3)

/** Word questions without a sentence (what it means, what was heard …) in one session, while there are sentences to ask. */
const BARE_MAX = 2

/** How much more often a word is asked in a sentence than in another way. */
const SENTENCE_WEIGHT = 2.5

// ---------- everything a lesson can ask ----------

/** Every question on the words of a lesson, of the kinds that are on: its words, its kanji for a reader of Chinese, its written ones. */
export function vocabCandidates(lesson: readonly VocabItem[], opts: PracticeOptions, rng: Rng): Candidate[] {
  const out: Candidate[] = []
  for (const v of lesson)
    for (const kind of VOCAB_KINDS) {
      if (!typeAllowed(kind, opts.prefs)) continue
      // A word may be in several pairs that differ in one sound.
      const pairs = kind === 'minimalPair' ? (v.checked?.mp ?? []).map((o) => ({ ...v, checked: { ...v.checked!, mp: [o] } })) : [v]
      for (const item of pairs) {
        const q = vocabQuestionOf(kind, item, rng, opts.reader)
        if (q) out.push(candidate(q, v.id, { sentence: SENTENCE_KINDS.includes(kind) || kind === 'kanjiReading' ? (kind === 'typedCloze' ? `cz:${v.id}` : q.key?.startsWith('ax:') ? q.key : `ex:${v.id}`) : undefined, reads: READING_KINDS.includes(kind) ? v.word : undefined }))
      }
    }
  if (typeAllowed('kanjiReading', opts.prefs) && lesson.length)
    for (const k of opts.folded ?? []) {
      const q = kanjiTypedReadingQuestion(k)
      // A kanji of the lesson's own level is learned by its answer. One of another level counts for its word instead: a
      // card of it would make every review load that whole level.
      if (q) out.push(candidate(k.id.startsWith(`${lesson[0].level.toLowerCase()}-`) ? q : { ...q, itemIds: [k.word] }, k.id))
    }
  return [...out, ...extraCandidates(lesson, opts, rng), ...drillCandidates(opts, rng)]
}

/** The questions on more sentences of these items, and those on the lesson's talk. */
function extraCandidates(lesson: readonly (VocabItem | GrammarPoint)[], opts: PracticeOptions, rng: Rng): Candidate[] {
  if (!opts.extra) return []
  const items = new Map(lesson.map((x) => [x.id, x]))
  const out: Candidate[] = []
  for (const s of opts.extra.sentences) {
    const item = items.get(s.item)
    if (item) for (const q of extraQuestions(s, item, rng)) if (typeAllowed(practiceType(q), opts.prefs)) out.push(candidate(q, item.id, { sentence: s.id, reads: READING_KINDS.includes(practiceType(q)) ? item.id : undefined }))
  }
  for (const d of opts.extra.dialogues) for (const q of dialogueQuestions(d, rng)) if (typeAllowed(practiceType(q), opts.prefs)) out.push(candidate(q, d.id, { sentence: d.id }))
  return out
}

/** One talk at most in a round, with its questions. */
const talkOf = (round: Round) => (c: Candidate) => c.group === 'talk' && round.out.every((x) => x.group !== 'talk' || x.sentence === c.sentence)
const TALK_MAX = 2

/** The questions mixed, those on the talk one after the other: its text stays on the screen. */
function mixRound(qs: readonly Question[], rng: Rng): Question[] {
  const talk = qs.filter((q) => mixOf(q).group === 'talk').sort((a, b) => (a.qid < b.qid ? -1 : 1))
  const out = mixTypes(shuffle(qs.filter((q) => !talk.includes(q)), rng), rng)
  if (!talk.length) return out
  // Not beside another question on daily life, where there is a place.
  const life = (q: Question | undefined) => !!q && practiceType(q) === 'life'
  const places = Array.from({ length: out.length + 1 }, (_, i) => i)
  const good = places.filter((i) => !life(out[i - 1]) && !life(out[i]))
  out.splice(pick(good.length ? good : places, rng) ?? 0, 0, ...talk)
  return out
}

const drillCandidates = (opts: PracticeOptions, rng: Rng): Candidate[] => (opts.drills ?? []).filter((d) => drillAllowed(d, opts.prefs)).map((d) => candidate(drillQuestion(d, rng), d.items[0]))

/** Every question on the points of a grammar lesson, of the kinds that are on: each of its sentences in each way, and its written ones. */
export function grammarCandidates(lesson: readonly GrammarPoint[], opts: PracticeOptions, rng: Rng): Candidate[] {
  const env = opts.ctx && genEnv(opts.ctx)
  const out: Candidate[] = []
  for (const p of lesson) {
    const add = (q: Question | undefined, sentence?: string) => {
      if (q && typeAllowed(practiceType(q), opts.prefs)) out.push(candidate(q, p.id, { sentence }))
    }
    p.fill.forEach((f, k) => {
      const at = `${p.id} fill ${k + 1}`
      add(grammarFillQuestion(p, f, rng), at)
      add(spotQuestion(p, f, rng), at)
      add(typedClozeQuestion(p, f), at)
    })
    p.order.forEach((o, k) => {
      const at = `${p.id} order ${k + 1}`
      add(grammarOrderQuestion(p, o, rng), at)
      add(buildQuestion(p, o, rng), at)
    })
    if (patternFits(p, opts.reader)) add(grammarPatternQuestion(p, rng))
    for (const s of pointSentences(p)) {
      add(dictationSentenceQuestion(s), s.key)
      if (env) add(rewriteOf(p, s, env.ctx, env.verbs), s.key)
    }
  }
  return [...out, ...extraCandidates(lesson, opts, rng), ...drillCandidates(opts, rng)]
}

// ---------- a round ----------

/** The game at the end, with words that were not in the last ones. */
function lastGame(lesson: readonly VocabItem[], opts: PracticeOptions, memory: Memory, rng: Rng): Question | undefined {
  const kind = lesson.length >= 4 ? pickGame(opts.prefs, rng) : undefined
  if (!kind) return undefined
  return freshGame(() => {
    const q = kind === 'memory' ? vocabMemoryQuestion(lesson, rng, opts.reader) : matchQuestion(lesson, rng, undefined, opts.reader)
    return q && q.pairs.length >= MIN_PAIRS ? q : undefined
  }, memory)
}

/**
 * A vocabulary lesson's practice, 10 to 15 questions: a third written ones where the lesson has them, at most a third on
 * readings (one of them a single kanji), and words in sentences for the rest. It ends with a game. New questions come
 * first (lib/freshPick.ts).
 */
export function buildVocabPractice(lesson: readonly VocabItem[], opts: PracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const memory = opts.memory ?? NO_MEMORY
  const round = new Round(
    vocabCandidates(lesson, opts, rng),
    memory,
    // Of the kinds a word allows, a sentence comes up more often than the rest.
    { prefs: opts.prefs, known: opts.known, weight: (t) => (SENTENCE_KINDS.includes(t) ? SENTENCE_WEIGHT : 1) },
    rng,
  )
  const written = (c: Candidate) => c.group === 'written' && round.count((x) => x.group === 'written') < DRILLS_MAX && (c.type !== 'sameKanji' || round.count((x) => x.type === 'sameKanji') < 2)
  const kanji = (c: Candidate) => c.group === 'typedKanji' && round.count((x) => x.group === 'typedKanji') < FOLDED_MAX
  round.take(FOLDED_MAX, kanji)
  round.take(DRILLS_MAX, written)
  round.take(TALK_MAX, talkOf(round))
  // 10 to 15 questions with the kanji's and the written ones.
  const size = Math.min(SESSION_MAX, Math.max(10, opts.size ?? 13) + round.out.length)
  const end = lastGame(lesson, opts, memory, rng)
  const slots = end ? size - 1 : size
  const readings = readingMax(size) - (end && mixOf(end).reading ? 1 : 0)
  const readOk = (c: Candidate) => !c.reading || round.count((x) => x.reading) < readings
  const left = () => slots - round.out.length
  // A false friend's meaning is always asked, until it is known.
  const traps = new Set(lesson.filter((v) => falseFriend(v, opts.reader)).map((v) => v.id))
  round.take(left(), (c) => traps.has(c.item) && c.type === 'meaning')
  // Words in sentences, some readings and a few other kinds; then whatever is left to ask.
  const plain = (c: Candidate) => c.group !== 'written' && c.group !== 'typedKanji' && c.group !== 'talk' && readOk(c)
  // Some of the words are learned and some are not: those that are not each get a question, also one without a sentence.
  const learned = lesson.filter((v) => opts.known?.has(v.id)).length
  if (learned > 0 && learned < lesson.length) for (const v of shuffle(lesson, rng)) if (!opts.known!.has(v.id) && left() > 0 && !round.out.some((c) => c.item === v.id)) round.take(1, (c) => c.item === v.id && plain(c))
  round.take(left(), (c) => plain(c) && (c.group !== 'other' || round.count((x) => x.group === 'other') < BARE_MAX))
  round.take(left(), plain)
  // All asked: again, those from longest ago first.
  const talk = talkOf(round)
  round.again(left(), (c) => plain(c) || talk(c) || (readOk(c) && (written(c) || kanji(c))))
  const qs = round.out.map((c) => c.q)
  // Never short: a meaning question for each slot no kind could fill (unless meaning questions are off: only the
  // exam's types were chosen, and the session is shorter).
  const seen = new Set(round.out.map((c) => c.sig))
  if (typeAllowed('meaning', opts.prefs))
    for (const item of shuffle(lesson, rng)) {
      if (qs.length >= slots) break
      // (A reader of Chinese hears a word whose meaning they can see.)
      const q = (vocabKindFits('meaning', item, opts.reader) ? vocabMeaningQuestion(item, 'ja2m', rng, opts.reader) : vocabListenQuestion(item, rng)) ?? flashQuestion(item.id)
      if (!seen.has(signature(q))) qs.push(q)
      seen.add(signature(q))
    }
  return [...mixRound(qs, rng), ...(end ? [end] : [])]
}

/** A grammar lesson's practice: a blank for every new point first, then every kind of sentence question, mixed. New questions come first. */
export function buildGrammarPractice(lesson: readonly GrammarPoint[], opts: PracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const memory = opts.memory ?? NO_MEMORY
  const all = grammarCandidates(lesson, opts, rng)
  const round = new Round(all, memory, { prefs: opts.prefs, known: opts.known, first: 'fill' }, rng)
  const written = (c: Candidate) => c.group !== 'written' || round.count((x) => x.group === 'written') < DRILLS_MAX
  round.take(DRILLS_MAX, (c) => c.group === 'written')
  const talk = talkOf(round)
  round.take(TALK_MAX, talk)
  const size = Math.min(SESSION_MAX, Math.max(10, opts.size ?? 12) + Math.floor(round.out.length / 2))
  const left = () => size - round.out.length
  const met = new Set(all.filter((c) => memory.of(c.sig)).map((c) => c.item))
  for (const p of lesson) if (!met.has(p.id) && left() > 0) round.take(1, (c) => c.item === p.id && c.type === 'fill')
  // Two "what does it mean" questions at most: they ask about the pattern, not a sentence.
  const mixed = (c: Candidate) => (c.group === 'talk' ? talk(c) : written(c)) && (c.type !== 'pattern' || round.count((x) => x.type === 'pattern') < 2)
  round.take(left(), mixed)
  // Nothing is asked again while the lesson has a question left.
  const any = (c: Candidate) => c.group !== 'talk' || talk(c)
  round.take(left(), any)
  round.again(left(), mixed)
  round.again(left(), any)
  return mixRound(round.out.map((c) => c.q), rng)
}

/**
 * A due word that was known the last time comes back with its reading to type or to write from hearing, whichever was
 * asked longest ago: turning its card over again would test the same thing.
 */
export function harderReview(v: VocabItem, prefs: TypePrefs | undefined, memory: Memory): Question | undefined {
  const flash = flashQuestion(v.id)
  if (memory.of(signature(flash))?.result !== 'right') return undefined
  const typed = [
    typeAllowed('typedReading', prefs) && canTypeReading(v) ? vocabTypeQuestion(v) : undefined,
    typeAllowed('dictation', prefs) ? dictationWordQuestion(v) : undefined,
  ].filter((q) => q !== undefined)
  const [first] = oldestFirst([...typed, flash], memory)
  return first === flash ? undefined : first
}

/** Due cards of other lessons in a lesson's practice (lib/opening.ts: spreadCards). */
export const LEAD_MAX = 3
const LEAD_KINDS: readonly VocabKind[] = ['meaning', 'listen', 'synonym', 'kanjiReading', 'context']

/** One of them: a question to choose from about a word, a point, a kanji or a verb form, one not asked lately; none when it has no such question. */
export function leadQuestion(id: string, lookup: ItemLookup, opts: Pick<PracticeOptions, 'prefs' | 'reader' | 'memory'>, rng: Rng): Question | undefined {
  const v = lookup.vocab.get(id)
  const p = lookup.grammar.get(id)
  const kinds = v && falseFriend(v, opts.reader) && typeAllowed('meaning', opts.prefs) ? LEAD_KINDS.slice(0, 1) : LEAD_KINDS
  const qs = v
    ? kinds.map((k) => vocabQuestionOf(k, v, rng, opts.reader))
    : p
      ? p.fill.map((f) => grammarFillQuestion(p, f, rng))
      : [conjQuestionForId(id, lookup.vocab, rng) ?? lookup.other?.(id, rng)]
  const [best] = oldestFirst(shuffle(qs, rng).filter((q) => q?.kind === 'mc' && typeAllowed(practiceType(q), opts.prefs)) as Question[], opts.memory ?? NO_MEMORY)
  return best && { ...best, label: 'review' }
}

/** Has the learner answered every question of this lesson? */
export function lessonDone(kind: 'vocab' | 'grammar', lesson: readonly VocabItem[] | readonly GrammarPoint[], opts: PracticeOptions, memory: Memory): boolean {
  const rng = mulberry32(1)
  return allAsked(kind === 'vocab' ? vocabCandidates(lesson as readonly VocabItem[], opts, rng) : grammarCandidates(lesson as readonly GrammarPoint[], opts, rng), memory)
}

/** Numbers by ear for the numbers topic: one of each kind the level uses, in random order. */
export function numberQuestions(level: StepCtx['level'], count: number, rng: Rng, kinds: readonly NumberKind[] = NUMBER_KINDS) {
  return Array.from({ length: count }, (_, i) => numberQuestion(kinds[i % kinds.length], level, rng))
}

// ---------- mistakes ----------

export interface MistakesOptions {
  prefs?: TypePrefs
  /** The step of an item (its own lesson): what a question about it may use. */
  ctxOf?: (id: string) => StepCtx | undefined
  /** A listening item by id (for best-reply questions). */
  listening?: (id: string) => ListeningItem | undefined
  /** A kanji by id, with the kanji taught by its lesson (for building it from parts). */
  kanji?: (id: string) => { kanji: Kanji; taught: readonly Kanji[] } | undefined
  /** Kanji parts and strokes, when loaded: a missed kanji may then be built or traced. */
  parts?: KanjiParts
  strokes?: StrokeFile
  /** A reader of Chinese: nothing they can answer without Japanese, and always the meaning of a false friend. */
  reader?: Reader
  /** Written questions about a missed item, from the lessons studied. */
  drillsOf?: ReadonlyMap<string, readonly Drill[]>
  /** What the learner was asked before: a missed item comes back in another way, when it has one. */
  memory?: Memory
}

/** Re-test missed items with every kind of active question their content allows, mixed. */
export function buildMistakesPractice(ids: readonly string[], lookup: ItemLookup, opts: MistakesOptions, rng: Rng, limit = 15): Question[] {
  const order = shuffle(ids, rng)
  const used = new Map<PracticeType, number>()
  // Words asked about here, or by a kanji's question: a kanji is not asked in the same word.
  const asked = new Set(order.flatMap((id) => lookup.vocab.get(id)?.word ?? []))
  const missedKanji = (k: Kanji) => {
    const q = kanjiQuestionForId(k, lookup.vocab, rng, opts.reader, asked)
    const word = q && wordAsked(q, lookup.vocab)
    if (word) asked.add(word)
    return q
  }
  // One written question at most for a missed item, beside the kinds every item has.
  const written = (id: string) => {
    const mine = (opts.drillsOf?.get(id) ?? []).filter((d) => drillAllowed(d, opts.prefs))
    return {
      kinds: [...new Set(mine.map((d) => d.kind))] as PracticeType[],
      of: (kind: PracticeType) => {
        const d = pick(mine.filter((x) => x.kind === kind), rng)
        return d && drillQuestion(d, rng)
      },
    }
  }
  const qs = fillSlots(
    Math.min(limit, order.length),
    (i) => {
      const id = order[i]
      if (id === undefined) return undefined
      const v = lookup.vocab.get(id)
      if (v) {
        // Flashcards and matching are not tests: a mistake is re-tested actively.
        const kinds: readonly VocabKind[] = falseFriend(v, opts.reader) && typeAllowed('meaning', opts.prefs) ? ['meaning'] : VOCAB_KINDS.filter((k) => k !== 'flash')
        const more = written(id)
        return { kinds: [...kinds, ...more.kinds], make: (k) => more.of(k) ?? vocabQuestionOf(k as VocabKind, v, rng, opts.reader) }
      }
      const p = lookup.grammar.get(id)
      if (p) {
        const ctx = opts.ctxOf?.(id)
        const env = ctx && genEnv(ctx)
        const kinds = GRAMMAR_KINDS.filter((k) => k !== 'pattern' && k !== 'transform')
        const more = written(id)
        return { kinds: [...kinds, ...more.kinds], make: (k) => more.of(k) ?? grammarQuestionOf(k as GrammarKind, p, env, rng) }
      }
      if (isNumberId(id)) {
        const kind = id.slice(4) as NumberKind
        return { kinds: ['numbers'], make: () => numberQuestion(kind, 'N5', rng) }
      }
      const it = opts.listening?.(id)
      if (it && it.format === 'quick') return { kinds: ['reply'], make: () => replyQuestion(it) }
      const kanji = opts.kanji?.(id)
      if (kanji) {
        const k = kanji.kanji
        return {
          kinds: ['kanji', 'parts', 'write'],
          make: (kind) =>
            kind === 'parts'
              ? opts.parts && partsQuestion(k, opts.parts, rng)
              : kind === 'write'
                ? opts.strokes && kanjiWriteQuestion(k, opts.strokes)
                : missedKanji(k),
        }
      }
      const other = conjQuestionForId(id, lookup.vocab, rng) ?? lookup.other?.(id, rng)
      return other ? { kinds: ['meaning'], make: () => other } : { kinds: [], make: () => undefined }
    },
    // A kind switched off still re-tests a mistake that has no other kind: `meaning` is never off.
    opts.prefs,
    used,
    rng,
    opts.memory,
  )
  return mixTypes(qs, rng)
}
