/**
 * Hands-on question kinds: tracing a kana or kanji stroke by stroke (KanjiVG strokes), building a kanji from its
 * parts, and memory pairs (word ↔ meaning, kanji ↔ reading). Also the kanji lesson's practice, which mixes them
 * with the kanji drill's questions.
 */
import { toHiragana } from 'wanakana'
import type { Kanji, Localized, StrokeFile, VocabItem } from '../data/schema.ts'
import { NO_MEMORY, type Memory } from './asked.ts'
import { MIN_WRONG } from './checked.ts'
import { extraReading, type KanjiExtra, type ReadSentence } from './extra.ts'
import { Round, allAsked, candidate, freshGame, type Candidate } from './freshPick.ts'
import {
  compoundsOf,
  kanjiFillQuestion,
  kanjiMeaning,
  kanjiMeaningQuestion,
  kanjiOwnReadingQuestion,
  kanjiReadings,
  kanjiTypedReadingQuestion,
  TYPED_KANJI_MAX,
  wordReading,
  wordWriting,
} from './kanjiDrill.ts'
import { signature } from './practiceMix.ts'
import { mixTypes, pickType, practiceType, typeAllowed, type TypePrefs } from './practiceTypes.ts'
import { canTypeReading, MIN_PAIRS, matchQuestion, vocabTypeQuestion } from './questions.ts'
import { meaningKnown, readingsOnly, type Reader } from './readerPath.ts'
import { kanjiKindFits } from './readerRules.ts'
import { mulberry32, shuffle, type Rng } from './rng.ts'
import { ja, type MatchPair, type MemoryQuestion, type PartsQuestion, type Question, type WriteQuestion } from './types.ts'

let counter = 0
const qid = (kind: string, key: string) => `${kind}-${key}-${++counter}`

/** Parts of each kanji that has them (src/data/kanjiParts.json). */
export type KanjiParts = Readonly<Record<string, readonly string[]>>

/** Trace a kanji: its meaning and readings are shown, its outline is traced stroke by stroke. */
export function kanjiWriteQuestion(k: Kanji, strokes: StrokeFile): WriteQuestion | undefined {
  const paths = strokes[k.char]
  if (!paths?.length) return undefined
  return { kind: 'write', qid: qid('write', k.id), itemIds: [k.id], char: k.char, strokes: [...paths], meaning: kanjiMeaning(k), readings: [...k.on, ...k.kun] }
}

/** How many tiles a parts question shows. */
export const PARTS_TILES = 6

/**
 * Build 休 from its parts: the meaning and readings are shown with six tiles; the learner picks the kanji's parts
 * (in any order). Wrong tiles are judged ones: they are nowhere in the kanji, not even inside one of its parts.
 */
export function partsQuestion(k: Kanji, parts: KanjiParts, rng: Rng): PartsQuestion | undefined {
  const own = parts[k.char]
  const others = k.checked?.parts
  if (!own || own.length < 2 || !others || others.length < MIN_WRONG) return undefined
  const tiles = shuffle([...own, ...shuffle(others, rng).slice(0, Math.max(MIN_WRONG, PARTS_TILES - own.length))], rng)
  return {
    kind: 'parts',
    qid: qid('parts', k.id),
    key: `parts:${k.id}`,
    itemIds: [k.id],
    char: k.char,
    meaning: maskedMeaning(k),
    readings: [...k.on, ...k.kun],
    tiles,
    answer: own.map((p) => tiles.indexOf(p)),
  }
}

/**
 * The kanji's meaning with the kanji itself (and its Taiwan form) hidden: a Chinese gloss often contains the
 * character (間: 之間、空間), which would show what is being built.
 */
export function maskedMeaning(k: Kanji): Localized {
  const m = kanjiMeaning(k)
  const hide = (s: string) => [k.char, k.tw].filter((c): c is string => !!c).reduce((x, c) => x.split(c).join('○'), s)
  return { en: hide(m.en), zhHant: hide(m.zhHant) }
}

/** The picked tiles are exactly the kanji's parts (any order). */
export function partsCorrect(q: PartsQuestion, picked: readonly number[]): boolean {
  const want = new Set(q.answer)
  const got = new Set(picked)
  return got.size === want.size && [...got].every((i) => want.has(i))
}

/** Pairs in a memory game. */
export const MEMORY_PAIRS = 6

/** Memory pairs of words and their meanings (no two words that share a meaning, as in the matching game). */
export function vocabMemoryQuestion(items: readonly VocabItem[], rng: Rng, reader?: Reader): MemoryQuestion | undefined {
  // The same five pairs the matching game would take.
  const pairs = matchQuestion(items, rng, undefined, reader).pairs
  if (pairs.length < MIN_PAIRS) return undefined
  return { kind: 'memory', qid: qid('memory', 'vocab'), itemIds: pairs.map((p) => p.itemId), pairs }
}

/** The reading a kanji's memory card shows: its first on reading, else its first kun reading (た.べる → たべる). */
export function cardReading(k: Kanji): string | undefined {
  return k.on[0] ?? k.kun[0]?.replace(/[.-]/g, '')
}

/**
 * Memory pairs of kanji and readings. A card's reading may not be a reading of any other kanji in the game, so
 * each reading card has one kanji to go with.
 */
export function kanjiMemoryQuestion(kanji: readonly Kanji[], rng: Rng, size = MEMORY_PAIRS): MemoryQuestion | undefined {
  const chosen: Kanji[] = []
  for (const k of shuffle(kanji, rng)) {
    if (chosen.length >= size) break
    const r = cardReading(k)
    if (!r) continue
    const clash = chosen.some((c) => c.char === k.char || kanjiReadings(c).includes(toHiragana(r)) || kanjiReadings(k).includes(toHiragana(cardReading(c)!)))
    if (!clash) chosen.push(k)
  }
  if (chosen.length < 4) return undefined
  const pairs: MatchPair[] = chosen.map((k) => ({ itemId: k.id, left: ja(k.char), right: ja(cardReading(k)!) }))
  return { kind: 'memory', qid: qid('memory', 'kanji'), itemIds: pairs.map((p) => p.itemId), pairs }
}

/**
 * The game a practice session ends with: the matching game or memory pairs, whichever the learner has on
 * (weighted by their weak spots when both are).
 */
export function pickGame(prefs: TypePrefs | undefined, rng: Rng): 'match' | 'memory' | undefined {
  return pickType<'match' | 'memory'>(['match', 'memory'], new Map(), prefs, rng)
}

export interface KanjiPracticeOptions {
  prefs?: TypePrefs
  /** Stroke paths of the lesson's kanji (tracing questions need them). */
  strokes?: StrokeFile
  /** Parts of the kanji (building questions need them). */
  parts?: KanjiParts
  /** A reader of Chinese gets no meaning or building questions on kanji they know (lib/readerPath.ts). */
  reader?: Reader
  /**
   * More words with the kanji, and more sentences, those the learner can read by now (lib/extra.ts: reachedKanjiExtra).
   * An offline copy saved before there were any has none: then only the words on the kanji pages are asked about.
   */
  extra?: KanjiExtra
  /** Kanji the learner already knows. */
  known?: ReadonlySet<string>
  /** What the learner was asked before (lib/asked.ts): new questions come first. */
  memory?: Memory
}

// ---------- everything a kanji lesson can ask ----------

/** Every question on these kanji, of the kinds that are on: on the kanji itself, and on each word with it in each of its sentences. */
export function kanjiCandidates(lesson: readonly Kanji[], vocab: ReadonlyMap<string, VocabItem>, opts: KanjiPracticeOptions, rng: Rng): Candidate[] {
  const reader = opts.reader ?? 'other'
  const others = opts.extra?.words.flatMap((w) => vocab.get(w.id) ?? []) ?? []
  const sentences = new Map<string, ReadSentence[]>()
  for (const s of opts.extra?.sentences ?? []) sentences.set(s.item, [...(sentences.get(s.item) ?? []), s])
  const out: Candidate[] = []
  for (const k of lesson) {
    const add = (q: Question | undefined, more: Pick<Candidate, 'sentence' | 'reads' | 'tier'> = {}) => {
      if (q && typeAllowed(practiceType(q), opts.prefs)) out.push(candidate(q, k.id, more))
    }
    // A reader of Chinese who knows the kanji: how it is read, and its Japanese form when it has another one.
    if (meaningKnown(k, reader)) add(kanjiTypedReadingQuestion(k), { tier: 4 })
    else {
      if (kanjiKindFits('m', k, reader)) add(kanjiMeaningQuestion(k, rng), { tier: 1 })
      if (kanjiKindFits('f', k, reader)) add(kanjiFillQuestion(k, vocab, rng), { tier: 3, sentence: k.checked?.fill && `ex:${k.checked.fill.id}` })
      if (opts.parts) add(partsQuestion(k, opts.parts, rng), { tier: 3 })
    }
    add(kanjiOwnReadingQuestion(k, rng))
    const written = !readingsOnly(k, reader)
    if (written && opts.strokes) add(kanjiWriteQuestion(k, opts.strokes))
    for (const v of new Set([...compoundsOf(k, vocab), ...others.filter((x) => x.word.includes(k.char))])) {
      const example = `ex:${v.id}`
      add(wordReading(k, v, rng), { sentence: example, reads: v.word })
      if (written) add(wordWriting(k, v, rng, reader), { sentence: example, tier: 3 })
      // Its reading, typed: the question the word's own lesson asks. (The other readings it accepts come with `extra`.)
      if (opts.extra && canTypeReading(v)) {
        const q = vocabTypeQuestion(v)
        add({ ...q, key: signature(q), itemIds: [k.id] }, { reads: v.word })
      }
      for (const s of sentences.get(v.id) ?? []) {
        const q = extraReading(s, v, rng)
        add(q && { ...q, itemIds: [k.id] }, { sentence: s.id, reads: v.word })
      }
    }
  }
  return out
}

/** "One of its readings", of the kanji alone. */
const alone = (c: Candidate) => c.q.kind === 'mc' && c.q.variant === 'kanjiOwnReading'

// ---------- a round ----------

/** Questions in a round, with the game: as many as in the other lessons, and at most four on one kanji. */
export const kanjiRoundSize = (kanji: number) => Math.min(4 * kanji, Math.min(15, Math.max(10, kanji + 3)))

/** Typed answers in a round, while there is something else to ask. */
const TYPED_MAX = 4

/**
 * A kanji lesson's practice, 10 to 15 questions: every kanji once, then more on some of them; what it means, how a word
 * with it is read and written, tracing it, building it. It ends with memory pairs. New questions come first, one that was
 * missed soon again, and nothing is asked again while the lesson has a question left (lib/freshPick.ts).
 */
export function buildKanjiPractice(lesson: readonly Kanji[], vocab: ReadonlyMap<string, VocabItem>, opts: KanjiPracticeOptions, rng: Rng): Question[] {
  if (lesson.length === 0) return []
  const reader = opts.reader ?? 'other'
  const memory = opts.memory ?? NO_MEMORY
  const all = kanjiCandidates(lesson, vocab, opts, rng)
  const round = new Round(all, memory, { prefs: opts.prefs, known: opts.known }, rng)
  // The game with the same kanji as one before is no new question.
  const game = lesson.length >= 4 && typeAllowed('memory', opts.prefs) ? freshGame(() => kanjiMemoryQuestion(lesson, rng), memory) : undefined
  const newGame = !!game && !memory.of(signature(game))
  const slots = kanjiRoundSize(lesson.length) - (newGame ? 1 : 0)
  const left = () => slots - round.out.length

  // One single kanji to type at most; and while other questions are left, few typed ones, readings for a third (a reader of
  // Chinese: half) of those on kanji that can be asked in another way, and none on the reading of a kanji alone.
  const once = (c: Candidate) => c.group !== 'typedKanji' || round.count((x) => x.group === 'typedKanji') < TYPED_KANJI_MAX
  const inWords = new Set(all.filter((c) => c.reads).map((c) => c.item))
  const onlyRead = new Set(lesson.filter((k) => readingsOnly(k, reader)).map((k) => k.id))
  const reads = (c: Candidate) => (c.reading || alone(c)) && !onlyRead.has(c.item)
  const mixed = (c: Candidate) =>
    once(c) &&
    !(alone(c) && inWords.has(c.item)) &&
    (c.q.kind !== 'type' || round.count((x) => x.q.kind === 'type') < TYPED_MAX) &&
    (!reads(c) || round.count(reads) < Math.floor(slots / (reader === 'chinese' ? 2 : 3)))

  // Every kanji once, and those missed the last time twice. A kanji whose every question was asked waits for the others.
  const on = (k: Kanji) => round.count((c) => c.item === k.id)
  const each = (kanji: readonly Kanji[]) => {
    for (const allowed of [mixed, once]) for (const k of kanji) if (left() > 0 && !on(k)) round.take(1, (c) => c.item === k.id && allowed(c))
  }
  const order = shuffle(lesson, rng)
  const missed = order.filter((k) => round.missed(k.id))
  each(missed)
  for (const k of missed) if (on(k) === 1 && left() > lesson.length - missed.length) round.take(1, (c) => c.item === k.id && mixed(c))
  each(order)
  round.take(left(), mixed)
  round.take(left(), once)
  round.take(left(), once, true)
  const end = newGame || left() > 0 ? game : undefined
  // All asked: again, those from longest ago first.
  const again = () => left() - (end && !newGame ? 1 : 0)
  round.again(again(), mixed)
  round.again(again(), once)
  return [...mixTypes(shuffle(round.out.map((c) => c.q), rng), rng), ...(end ? [end] : [])]
}

/** Has the learner answered every question of this lesson? (Single kanji to type come one a round: they are not waited for.) */
export const kanjiDone = (lesson: readonly Kanji[], vocab: ReadonlyMap<string, VocabItem>, opts: KanjiPracticeOptions, memory: Memory): boolean =>
  allAsked(
    kanjiCandidates(lesson, vocab, opts, mulberry32(1)).filter((c) => c.group !== 'typedKanji'),
    memory,
  )
