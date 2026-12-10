/**
 * Hands-on question kinds: tracing a kana or kanji stroke by stroke (KanjiVG strokes), building a kanji from its
 * parts, and memory pairs (word ↔ meaning, kanji ↔ reading). Also the kanji lesson's practice, which mixes them
 * with the kanji drill's questions.
 */
import { toHiragana } from 'wanakana'
import type { Kanji, Localized, StrokeFile, VocabItem } from '../data/schema.ts'
import { buildKanjiSession, kanjiInWordReadingQuestion, kanjiInWordWritingQuestion, kanjiMeaning, kanjiReadings } from './kanjiDrill.ts'
import { mixTypes, pickType, practiceType, typeAllowed, type PracticeType, type TypePrefs } from './practiceTypes.ts'
import { matchQuestion } from './questions.ts'
import { shuffle, type Rng } from './rng.ts'
import { ja, type MatchPair, type McQuestion, type MemoryQuestion, type PartsQuestion, type Question, type WriteQuestion } from './types.ts'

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

/** Common parts, for wrong choices when the kanji taught so far do not give enough. */
const COMMON_PARTS = ['亻', '氵', '扌', '木', '口', '日', '月', '言', '女', '子', '土', '糸', '艹', '心', '火', '金', '目', '田', '力', '大', '小', '寸', '又', '貝', '門', '車', '馬', '食', '石', '耳']

/** How many tiles a parts question shows. */
export const PARTS_TILES = 6

/**
 * Build 休 from its parts: the meaning and readings are shown with six tiles; the learner picks the kanji's parts
 * (in any order). Wrong tiles are parts of other kanji taught by then (or common parts), never one of the answer's.
 */
export function partsQuestion(k: Kanji, parts: KanjiParts, taught: readonly Kanji[], rng: Rng): PartsQuestion | undefined {
  const own = parts[k.char]
  if (!own || own.length < 2 || own.length >= PARTS_TILES) return undefined
  const fromTaught = [...new Set(taught.filter((o) => o.char !== k.char).flatMap((o) => parts[o.char] ?? []))]
  const others = [...shuffle(fromTaught, rng), ...shuffle(COMMON_PARTS, rng)].filter((p, i, all) => !own.includes(p) && p !== k.char && all.indexOf(p) === i)
  if (others.length < PARTS_TILES - own.length) return undefined
  const tiles = shuffle([...own, ...others.slice(0, PARTS_TILES - own.length)], rng)
  return {
    kind: 'parts',
    qid: qid('parts', k.id),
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
export function vocabMemoryQuestion(items: readonly VocabItem[], rng: Rng): MemoryQuestion | undefined {
  // The same five pairs the matching game would take.
  const pairs = matchQuestion(items, rng).pairs
  if (pairs.length < 4) return undefined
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
  /** Kanji taught at or before this lesson (wrong parts come from them). Default: the pool. */
  taught?: readonly Kanji[]
}

/**
 * A kanji lesson's practice: the kanji drill's questions (a meaning question and a question with a word for each
 * kanji), some of the word questions swapped for tracing or building the kanji, mixed (never three of a kind in
 * a row where the kinds allow it), then memory pairs.
 */
export function buildKanjiPractice(
  lesson: readonly Kanji[],
  pool: readonly Kanji[],
  vocab: ReadonlyMap<string, VocabItem>,
  opts: KanjiPracticeOptions,
  rng: Rng,
): Question[] {
  // The drill's questions of the kinds that are on (only the exam's 漢字読み and 表記 when only JLPT types are wanted).
  const all = buildKanjiSession(lesson, pool, vocab, rng)
  const base = all.filter((q) => typeAllowed(practiceType(q), opts.prefs))
  // A kanji whose word question was of a kind that is off gets a 漢字読み or 表記 question instead, if those are on.
  if (base.length < all.length) {
    const asked = new Set(base.filter((q) => practiceType(q) !== 'kanji').flatMap((q) => q.itemIds))
    for (const k of lesson) {
      if (asked.has(k.id)) continue
      const makers = shuffle(
        [
          typeAllowed('kanjiReading', opts.prefs) && (() => kanjiInWordReadingQuestion(k, vocab, rng)),
          typeAllowed('kanjiWriting', opts.prefs) && (() => kanjiInWordWritingQuestion(k, vocab, rng, pool)),
        ].filter((m): m is () => McQuestion | undefined => !!m),
        rng,
      )
      for (const make of makers) {
        const q = make()
        if (q) {
          base.push(q)
          break
        }
      }
    }
  }
  const used = new Map<PracticeType, number>([['kanji', 0]])
  const extra: Question[] = []
  // About one kanji in two also gets a hands-on question, picked by weight like the other kinds.
  for (const k of shuffle(lesson, rng).slice(0, Math.max(1, Math.ceil(lesson.length / 2)))) {
    const kinds = (['write', 'parts'] as const).filter((t) => (t === 'write' ? !!opts.strokes?.[k.char] : !!opts.parts?.[k.char]))
    const kind = pickType(kinds, used, opts.prefs, rng)
    const q =
      kind === 'write' ? kanjiWriteQuestion(k, opts.strokes!) : kind === 'parts' ? partsQuestion(k, opts.parts!, opts.taught ?? pool, rng) : undefined
    if (q && kind) {
      extra.push(q)
      used.set(kind, (used.get(kind) ?? 0) + 1)
    }
  }
  const game = lesson.length >= 4 && typeAllowed('memory', opts.prefs) ? kanjiMemoryQuestion(lesson, rng) : undefined
  return [...mixTypes([...base, ...extra], rng), ...(game ? [game] : [])]
}
