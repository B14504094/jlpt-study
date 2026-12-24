/**
 * Practice sessions that mix every kind of question a lesson's content allows: each question's kind is
 * picked by weight (the kinds the learner makes mistakes in come up more, kinds switched off in Settings
 * never), then the session is ordered so no kind comes more than twice in a row.
 */
import type { Reader } from './readerPath.ts'
import { falseFriend, patternFits, vocabKindFits } from './readerRules.ts'
import type { FoldedKanji } from './foldedKanji.ts'
import { drillAllowed, drillQuestion, pickDrills } from './drills.ts'
import { kanjiQuestionForId, kanjiTypedReadingQuestion, TYPED_KANJI_MAX, wordAsked } from './kanjiDrill.ts'
import type { Drill, GrammarPoint, Kanji, Level, ListeningItem, StrokeFile, VocabItem } from '../data/schema.ts'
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
  rewriteQuestion,
  typedClozeQuestion,
  vocabClozeQuestion,
  type CtxLevel,
  type StepCtx,
} from './practiceGen.ts'
import { mixOf, READING_KINDS, SENTENCE_KINDS, signature } from './practiceMix.ts'
import { mixTypes, pickType, typeAllowed, type PracticeType, type TypePrefs } from './practiceTypes.ts'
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
import { shuffle, type Rng } from './rng.ts'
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
  /** A reader of Chinese: words that mean what they mean in Chinese get reading questions, not meaning ones. */
  reader?: Reader
  /** The kanji a reader of Chinese meets in this lesson (lib/foldedKanji.ts): some get a question on their readings. */
  folded?: readonly FoldedKanji[]
  /** The written questions of the lesson (lib/drills.ts): some of them in every session. */
  drills?: readonly Drill[]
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

/**
 * Typed readings of the lesson's kanji, the ones not known yet first. A kanji of the lesson's own level is learned
 * by its answer. One of another level counts for its word instead: a card of it would make every review load that
 * whole level.
 */
export function foldedQuestions(folded: readonly FoldedKanji[], level: Level, known: ReadonlySet<string>, rng: Rng): Question[] {
  const own = (k: FoldedKanji) => k.id.startsWith(`${level.toLowerCase()}-`)
  const rank = (k: FoldedKanji) => (known.has(own(k) ? k.id : k.word) ? 2 : own(k) ? 0 : 1)
  return shuffle(folded, rng)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, FOLDED_MAX)
    .flatMap((k) => {
      const q = kanjiTypedReadingQuestion(k)
      return q ? [own(k) ? q : { ...q, itemIds: [k.word] }] : []
    })
}

/**
 * A vocabulary lesson's practice, 10 to 15 questions: a third written ones where the lesson has them, at most a third on
 * readings (one of them a single kanji), and words in sentences for the rest. It ends with a game.
 */
export function buildVocabPractice(lesson: readonly VocabItem[], opts: PracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const known = opts.known ?? new Set<string>()
  const kanji = opts.folded?.length && typeAllowed('kanjiReading', opts.prefs) ? foldedQuestions(opts.folded, lesson[0].level, known, rng) : []
  const drills = pickDrills(opts.drills ?? [], DRILLS_MAX, opts.prefs, rng, known, { sameKanji: 2 })
  // 10 to 15 questions with the kanji's and the written ones.
  const size = Math.min(SESSION_MAX - kanji.length - drills.length, Math.max(10, opts.size ?? 13))
  const order = [...shuffle(lesson.filter((v) => !known.has(v.id)), rng), ...shuffle(lesson.filter((v) => known.has(v.id)), rng)]
  // The session ends with a game: the matching game or memory pairs.
  const game = lesson.length >= 4 ? pickGame(opts.prefs, rng) : undefined
  const made = game === 'memory' ? vocabMemoryQuestion(lesson, rng, opts.reader) : game === 'match' ? matchQuestion(lesson, rng, undefined, opts.reader) : undefined
  const end = made && (made.kind !== 'match' || made.pairs.length >= MIN_PAIRS) ? made : undefined
  const wantMatch = !!end
  const slots = wantMatch ? size - 1 : size
  const used = new Map<PracticeType, number>()
  // A false friend's meaning is always asked.
  const traps = typeAllowed('meaning', opts.prefs) ? order.filter((v) => falseFriend(v, opts.reader)).slice(0, slots) : []
  const first = traps.flatMap((v) => vocabQuestionOf('meaning', v, rng, opts.reader) ?? [])
  if (first.length) used.set('meaning', first.length)
  const rest = order.filter((v) => !traps.includes(v))
  const queue = [...rest, ...traps]
  const read = new Set<string>()
  const seen = new Set<string>(first.map(signature))
  let readings = readingMax(size + kanji.length + drills.length) - [...kanji, ...drills, ...(end ? [end] : [])].filter((q) => mixOf(q).reading).length
  let bare = Math.max(0, BARE_MAX - first.length)
  const isReading = (k: PracticeType) => READING_KINDS.includes(k)
  const isSentence = (k: PracticeType) => SENTENCE_KINDS.includes(k)
  // Of the kinds a word allows, a sentence comes up more often than the rest.
  const prefs: TypePrefs = { ...opts.prefs, weights: { ...opts.prefs?.weights, ...Object.fromEntries(SENTENCE_KINDS.map((k) => [k, SENTENCE_WEIGHT * (opts.prefs?.weights?.[k] ?? 1)])) } }
  const fill = (slots: number, allowed: (k: PracticeType) => boolean) =>
    fillSlots(
      slots,
      (i) => {
        const item = queue[i % queue.length]
        return {
          kinds: VOCAB_KINDS.filter((k) => allowed(k) && (!isReading(k) || (readings > 0 && !read.has(item.word)))),
          make: (k) => {
            const q = vocabQuestionOf(k as VocabKind, item, rng, opts.reader)
            // The same question twice is a repeat, not practice.
            if (!q || seen.has(signature(q))) return undefined
            seen.add(signature(q))
            if (isReading(k)) {
              read.add(item.word)
              readings--
            } else if (!isSentence(k)) bare--
            return q
          },
        }
      },
      prefs,
      used,
      rng,
    )
  const qs = [...first]
  // Words in sentences, some readings and a few other kinds; then whatever is left to ask.
  qs.push(...fill(slots - qs.length, (k) => isReading(k) || isSentence(k) || bare > 0))
  qs.push(...fill(slots - qs.length, () => true))
  // Never short: a meaning question for each slot no kind could fill (unless meaning questions are off: only the
  // exam's types were chosen, and the session is shorter).
  if (typeAllowed('meaning', opts.prefs))
    for (let i = 0; qs.length < slots && i < queue.length; i++) {
      const item = queue[i % queue.length]
      // (A reader of Chinese hears a word whose meaning they can see.)
      const q = (vocabKindFits('meaning', item, opts.reader) ? vocabMeaningQuestion(item, 'ja2m', rng, opts.reader) : vocabListenQuestion(item, rng)) ?? flashQuestion(item.id)
      if (!seen.has(signature(q))) qs.push(q)
      seen.add(signature(q))
    }
  return [...mixTypes([...qs, ...kanji, ...drills], rng), ...(end ? [end] : [])]
}

/** A grammar lesson's practice: a blank for every point first, then every kind of sentence question, mixed. */
export function buildGrammarPractice(lesson: readonly GrammarPoint[], opts: PracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const drills = pickDrills(opts.drills ?? [], DRILLS_MAX, opts.prefs, rng, opts.known)
  const size = Math.min(SESSION_MAX, Math.max(10, opts.size ?? 12) + Math.floor(drills.length / 2)) - drills.length
  const env = opts.ctx && genEnv(opts.ctx)
  const used = new Map<PracticeType, number>()
  const qs: Question[] = []
  for (const p of lesson.slice(0, size)) {
    const f = pick(p.fill, rng)
    if (f) qs.push(grammarFillQuestion(p, f, rng))
  }
  used.set('fill', qs.length)
  const points = shuffle(lesson, rng)
  const seen = new Set<string>(qs.map(signature))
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
            const q = grammarQuestionOf(k as GrammarKind, p, env, rng, opts.reader)
            // The same sentence in the same kind twice is a repeat, not practice.
            const sig = q && signature(q)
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
  return mixTypes([...qs.slice(0, size), ...drills], rng)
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
  )
  return mixTypes(qs, rng)
}
