/**
 * Practice sessions that mix every kind of question a lesson's content allows: each question's kind is
 * picked by weight (the kinds the learner makes mistakes in come up more, kinds switched off in Settings
 * never), then the session is ordered so no kind comes more than twice in a row.
 */
import type { GrammarPoint, Kanji, ListeningItem, StrokeFile, VocabItem } from '../data/schema.ts'
import { contextQuestion, homophoneKanji, kanjiCounts, kanjiReadingQuestion, kanjiWritingQuestion } from './checkpoint.ts'
import { conjQuestionForId, drillable, qid } from './conjDrill.ts'
import {
  buildQuestion,
  dictationSentenceQuestion,
  dictationWordQuestion,
  hearables,
  isNumberId,
  minimalPairQuestion,
  minimalPairs,
  numberQuestion,
  NUMBER_KINDS,
  oddQuestion,
  pointSentences,
  replyQuestion,
  spotQuestion,
  synonymQuestion,
  taughtPoints,
  taughtWords,
  transformQuestion,
  typedClozeQuestion,
  baseOfChoices,
  vocabClozeQuestion,
  type BankSentence,
  type CtxLevel,
  type Hearable,
  type StepCtx,
} from './practiceGen.ts'
import { mixTypes, pickType, typeAllowed, type PracticeType, type TypePrefs } from './practiceTypes.ts'
import {
  canTypeReading,
  flashQuestion,
  grammarFillQuestion,
  grammarOrderQuestion,
  grammarPatternQuestion,
  matchQuestion,
  vocabListenQuestion,
  vocabMeaningQuestion,
  vocabTypeQuestion,
  type ItemLookup,
} from './questions.ts'
import { shuffle, type Rng } from './rng.ts'
import type { NumberKind, Question } from './types.ts'
import type { Conjugable } from './wordClass.ts'
import { kanjiWriteQuestion, partsQuestion, pickGame, vocabMemoryQuestion, type KanjiParts } from './kanjiPractice.ts'

// ---------- what a step has taught ----------

/** The material of one step, worked out once: taught words, sentences, verbs and minimal pairs. */
export interface GenEnv {
  ctx: StepCtx
  words: VocabItem[]
  bank: BankSentence[]
  verbs: { v: VocabItem; c: Conjugable }[]
  pairs: () => [Hearable, Hearable][]
}

const envCache = new WeakMap<CtxLevel, Map<string, GenEnv>>()

export function genEnv(ctx: StepCtx): GenEnv {
  let byPos = envCache.get(ctx.data)
  if (!byPos) envCache.set(ctx.data, (byPos = new Map()))
  const key = `${ctx.pos}|${(ctx.easier ?? []).map((d) => d.level).join(',')}`
  const hit = byPos.get(key)
  if (hit) return hit
  const words = taughtWords(ctx)
  let pairs: [Hearable, Hearable][] | undefined
  const env: GenEnv = {
    ctx,
    words,
    bank: taughtPoints(ctx).flatMap(pointSentences),
    verbs: words.flatMap((v) => {
      const c = drillable(v, 'verb')
      return c ? [{ v, c }] : []
    }),
    pairs: () => (pairs ??= minimalPairs(hearables(ctx))),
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

/** The kanji of a set of words and the kana readings several of them share (for 表記 questions), worked out once per set. */
const writingPools = new WeakMap<readonly VocabItem[], { kanji: string[]; homophones: Map<string, string[]> }>()
function writingPool(pool: readonly VocabItem[]) {
  let p = writingPools.get(pool)
  if (!p) writingPools.set(pool, (p = { kanji: [...kanjiCounts(pool).keys()], homophones: homophoneKanji(pool) }))
  return p
}

/** The exam generators name a question after its word: a session asking about a word twice needs two names. */
const fresh = <Q extends { qid: string }>(q: Q | undefined): Q | undefined => q && { ...q, qid: qid(q.qid) }

/** A question of one kind about a word, or undefined when the word or the step does not allow it. */
export function vocabQuestionOf(kind: VocabKind, item: VocabItem, pool: readonly VocabItem[], env: GenEnv | undefined, rng: Rng): Question | undefined {
  switch (kind) {
    case 'meaning':
      return vocabMeaningQuestion(item, pool, rng() < 0.5 ? 'ja2m' : 'm2ja', rng)
    case 'listen':
      return vocabListenQuestion(item, pool, rng)
    case 'typedReading':
      return canTypeReading(item) ? vocabTypeQuestion(item) : undefined
    case 'flash':
      return flashQuestion(item.id)
    case 'dictation':
      return dictationWordQuestion(item)
    case 'odd':
      return env && oddQuestion(item, env.words, rng)
    case 'synonym':
      return env && synonymQuestion(item, env.words, rng)
    // The exam's word questions, on the word's example sentence: 漢字読み, 表記, 文脈規定 (wrong choices from
    // the words taught so far).
    case 'kanjiReading':
      return fresh(kanjiReadingQuestion(item, env?.words ?? pool, rng))
    case 'kanjiWriting': {
      const w = writingPool(env?.words ?? pool)
      return fresh(kanjiWritingQuestion(item, w.kanji, w.homophones, rng))
    }
    case 'context':
      return fresh(contextQuestion(item, env?.words ?? pool, rng))
    case 'minimalPair': {
      if (!env) return undefined
      const mine = env.pairs().filter(([a, b]) => a.itemId === item.id || b.itemId === item.id)
      const pair = pick(mine, rng)
      return pair && minimalPairQuestion(pair, rng, pair[0].itemId === item.id ? 0 : 1)
    }
    case 'typedCloze':
      return env && vocabClozeQuestion(item, env.bank, rng)
  }
}

export const GRAMMAR_KINDS = ['fill', 'order', 'pattern', 'build', 'spot', 'typedCloze', 'transform', 'dictation'] as const
export type GrammarKind = (typeof GRAMMAR_KINDS)[number]

/** A question of one kind about a grammar point, from the point's own exercises. */
export function grammarQuestionOf(kind: GrammarKind, p: GrammarPoint, pool: readonly GrammarPoint[], env: GenEnv | undefined, rng: Rng): Question | undefined {
  switch (kind) {
    case 'fill': {
      const f = pick(p.fill, rng)
      return f && grammarFillQuestion(p, f, rng)
    }
    case 'order': {
      const o = pick(p.order, rng)
      return o && grammarOrderQuestion(p, o, rng)
    }
    case 'pattern':
      return pool.length >= 4 ? grammarPatternQuestion(p, pool, rng) : undefined
    case 'build':
      return firstOf(p.order, rng, (o) => buildQuestion(p, o, rng))
    case 'spot':
      return firstOf(p.fill, rng, (f) => spotQuestion(p, f, rng))
    case 'typedCloze':
      return firstOf(p.fill, rng, (f) => typedClozeQuestion(p, f, env && baseOfChoices(f, env.words)))
    case 'transform':
      return env && firstOf(pointSentences(p), rng, (s) => transformQuestion(s, env.ctx, env.verbs, rng))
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
function fillSlots(slots: number, itemAt: (i: number) => { kinds: readonly PracticeType[]; make: Maker } | undefined, prefs: TypePrefs | undefined, used: Map<PracticeType, number>, rng: Rng): Question[] {
  const out: Question[] = []
  for (let i = 0; out.length < slots && i < slots * 4; i++) {
    const it = itemAt(i)
    if (!it) break
    let kinds = [...it.kinds]
    for (;;) {
      const kind = pickType(kinds, used, prefs, rng)
      if (!kind) break
      const q = it.make(kind)
      if (q) {
        out.push(q)
        used.set(kind, (used.get(kind) ?? 0) + 1)
        break
      }
      kinds = kinds.filter((k) => k !== kind)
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
}

/** A vocabulary lesson's practice: every kind of word question, mixed, then a matching round. */
export function buildVocabPractice(lesson: readonly VocabItem[], pool: readonly VocabItem[], opts: PracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const size = Math.min(15, Math.max(10, opts.size ?? 13))
  const known = opts.known ?? new Set<string>()
  const order = [...shuffle(lesson.filter((v) => !known.has(v.id)), rng), ...shuffle(lesson.filter((v) => known.has(v.id)), rng)]
  const env = opts.ctx && genEnv(opts.ctx)
  // The session ends with a game: the matching game or memory pairs.
  const game = lesson.length >= 4 ? pickGame(opts.prefs, rng) : undefined
  const end = game === 'memory' ? vocabMemoryQuestion(lesson, rng) : game === 'match' ? matchQuestion(lesson, rng) : undefined
  const wantMatch = !!end
  const used = new Map<PracticeType, number>()
  const qs = fillSlots(
    wantMatch ? size - 1 : size,
    (i) => {
      const item = order[i % order.length]
      return { kinds: VOCAB_KINDS, make: (k) => vocabQuestionOf(k as VocabKind, item, pool, env, rng) }
    },
    opts.prefs,
    used,
    rng,
  )
  // Never short: a meaning question for each slot no kind could fill (unless meaning questions are off: only the
  // exam's types were chosen, and the session is shorter).
  if (typeAllowed('meaning', opts.prefs))
    for (let i = 0; qs.length < (wantMatch ? size - 1 : size); i++) qs.push(vocabMeaningQuestion(order[i % order.length], pool, 'ja2m', rng))
  return [...mixTypes(qs, rng), ...(end ? [end] : [])]
}

/** A grammar lesson's practice: a blank for every point first, then every kind of sentence question, mixed. */
export function buildGrammarPractice(lesson: readonly GrammarPoint[], pool: readonly GrammarPoint[], opts: PracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const size = Math.min(15, Math.max(10, opts.size ?? 12))
  const env = opts.ctx && genEnv(opts.ctx)
  const used = new Map<PracticeType, number>()
  const qs: Question[] = []
  for (const p of lesson.slice(0, size)) {
    const f = pick(p.fill, rng)
    if (f) qs.push(grammarFillQuestion(p, f, rng))
  }
  used.set('fill', qs.length)
  const points = shuffle(lesson, rng)
  const seen = new Set<string>()
  qs.push(
    ...fillSlots(
      size - qs.length,
      (i) => {
        const p = points[i % points.length]
        // Two "what does it mean" questions at most: they ask about the pattern, not a sentence.
        const kinds = GRAMMAR_KINDS.filter((k) => k !== 'pattern' || (used.get('pattern') ?? 0) < 2)
        return {
          kinds,
          make: (k) => {
            const q = grammarQuestionOf(k as GrammarKind, p, pool, env, rng)
            // The same sentence in the same kind twice is a repeat, not practice.
            const sig = q && `${k}|${JSON.stringify(q.kind === 'type' ? q.sentence ?? q.word : q.kind === 'build' ? [...q.tiles].sort() : q.kind === 'spot' ? q.fix + q.parts.join('') : q.kind === 'mc' ? q.prompt : q.kind === 'order' ? q.pieces : q.qid)}`
            if (!q || !sig || seen.has(sig)) return undefined
            seen.add(sig)
            return q
          },
        }
      },
      opts.prefs,
      used,
      rng,
    ),
  )
  return mixTypes(qs.slice(0, size), rng)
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
}

/** Re-test missed items with every kind of active question their content allows, mixed. */
export function buildMistakesPractice(ids: readonly string[], lookup: ItemLookup, opts: MistakesOptions, rng: Rng, limit = 15): Question[] {
  const order = shuffle(ids, rng)
  const used = new Map<PracticeType, number>()
  const qs = fillSlots(
    Math.min(limit, order.length),
    (i) => {
      const id = order[i]
      if (id === undefined) return undefined
      const v = lookup.vocab.get(id)
      if (v) {
        const ctx = opts.ctxOf?.(id)
        const env = ctx && genEnv(ctx)
        // Flashcards and matching are not tests: a mistake is re-tested actively.
        const kinds = VOCAB_KINDS.filter((k) => k !== 'flash')
        return { kinds, make: (k) => vocabQuestionOf(k as VocabKind, v, lookup.vocabPool(v), env, rng) }
      }
      const p = lookup.grammar.get(id)
      if (p) {
        const ctx = opts.ctxOf?.(id)
        const env = ctx && genEnv(ctx)
        const kinds = GRAMMAR_KINDS.filter((k) => k !== 'pattern' && k !== 'transform')
        return { kinds, make: (k) => grammarQuestionOf(k as GrammarKind, p, [], env, rng) }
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
              ? opts.parts && partsQuestion(k, opts.parts, kanji.taught, rng)
              : kind === 'write'
                ? opts.strokes && kanjiWriteQuestion(k, opts.strokes)
                : lookup.other?.(id, rng),
        }
      }
      const other = conjQuestionForId(id, lookup.vocab, rng) ?? lookup.other?.(id, rng)
      return other ? { kinds: ['meaning'], make: () => other } : { kinds: [], make: () => undefined }
    },
    // A kind switched off still re-tests a mistake that has no other kind: `meaning` is never off.
    opts.prefs,
    used,
    rng,
  )
  return mixTypes(qs, rng)
}
