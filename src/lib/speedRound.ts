/**
 * Speed round: 60 seconds of quick questions on a lesson's words or kanji — "食べる: to eat?" (yes / no) or
 * "食べる: to eat | to drink" (one of two). A reader of Chinese gets the readings of words in kanji instead: they can
 * see what those mean. The best score of each lesson is kept.
 */
import type { Kanji, VocabItem } from '../data/schema.ts'
import { kanjiMeaning } from './kanjiDrill.ts'
import { hasKanji } from './furigana.ts'
import { meaningText, sharedLetters, wordTxt } from './questions.ts'
import type { Reader } from './readerPath.ts'
import { shuffle, type Rng } from './rng.ts'
import { ja, loc, type Txt } from './types.ts'

/** Seconds in a round. */
export const SPEED_SECONDS = 60

export interface SpeedItem {
  itemId: string
  prompt: Txt
  /** What is asked for: the meaning, or how the word is read. */
  asks: 'meaning' | 'reading'
  /** Yes / no: is this it? (answer 0: yes, 1: no). */
  claim?: Txt
  /** One of two (answer: its index). */
  options?: [Txt, Txt]
  answer: 0 | 1
}

/** Where a round's best score is kept: one per lesson. */
export const speedKey = (level: string, kind: 'vocab' | 'kanji', lesson: number) => `${level}:${kind}:${lesson}`

interface Entry {
  id: string
  prompt: Txt
  asks: SpeedItem['asks']
  right: Txt
  /** Judged wrong meanings, or readings the word does not have. */
  wrong: readonly Txt[]
}

function items(all: readonly Entry[], rng: Rng, count: number): SpeedItem[] {
  const entries = all.filter((e) => e.wrong.length)
  const out: SpeedItem[] = []
  let deck: Entry[] = []
  while (out.length < count && entries.length >= 2) {
    if (!deck.length) deck = shuffle(entries, rng)
    const e = deck.pop()!
    if (out.at(-1)?.itemId === e.id) continue
    const wrong = e.wrong[Math.floor(rng() * e.wrong.length)]
    if (rng() < 0.5) {
      const yes = rng() < 0.5
      out.push({ itemId: e.id, prompt: e.prompt, asks: e.asks, claim: yes ? e.right : wrong, answer: yes ? 0 : 1 })
    } else {
      const first = rng() < 0.5
      out.push({ itemId: e.id, prompt: e.prompt, asks: e.asks, options: first ? [e.right, wrong] : [wrong, e.right], answer: first ? 0 : 1 })
    }
  }
  return out
}

/**
 * A round's questions on these words (a lesson's, with earlier lessons' when the lesson is short). The wrong meanings
 * are the word's judged ones.
 */
export function speedVocab(words: readonly VocabItem[], rng: Rng, count = 120, reader?: Reader): SpeedItem[] {
  const entry = (w: VocabItem): Entry =>
    reader === 'chinese' && hasKanji(w.word)
      ? { id: w.id, prompt: ja(w.word), asks: 'reading', right: ja(w.reading), wrong: wrongReadings(w, words).map((r) => ja(r)) }
      : { id: w.id, prompt: wordTxt(w), asks: 'meaning', right: loc(meaningText(w)), wrong: (w.checked?.m ?? []).map((o) => loc(o.meaning)) }
  return items(words.map(entry), rng, count)
}

/**
 * Readings a word does not have: its judged ones (when its example has the word as it is), else those of other words of
 * the round. Each shows as many of the word's own kana as the right one does, so the kana tell nothing.
 */
function wrongReadings(w: VocabItem, words: readonly VocabItem[]): string[] {
  const own = sharedLetters(w.word, w.reading)
  const known = new Set([w.reading, ...(w.readings ?? []), ...(w.homographs ?? [])])
  const fits = (r: string) => !known.has(r) && sharedLetters(w.word, r) >= own
  const judged = w.example.target === w.word ? (w.checked?.kr ?? []).filter(fits) : []
  return judged.length ? judged : [...new Set(words.filter((o) => hasKanji(o.word) && o.word !== w.word).map((o) => o.reading))].filter(fits)
}

/** A round's questions on these kanji: the kanji and a meaning. */
export function speedKanji(kanji: readonly Kanji[], rng: Rng, count = 120): SpeedItem[] {
  return items(kanji.map((k) => ({ id: k.id, prompt: ja(k.char), asks: 'meaning' as const, right: loc(kanjiMeaning(k)), wrong: (k.checked?.m ?? []).map((m) => loc(m)) })), rng, count)
}

/** At least this many items in a round (the lesson's, then earlier lessons', newest first). */
export const SPEED_MIN_ITEMS = 8

/** The lesson's items, topped up with earlier lessons' (in teaching order, newest first) up to SPEED_MIN_ITEMS. */
export function speedPool<T extends { lesson: number }>(all: readonly T[], lesson: number, order: (lesson: number) => number): T[] {
  const own = all.filter((x) => x.lesson === lesson)
  const at = order(lesson)
  const earlier = all.filter((x) => x.lesson !== lesson && order(x.lesson) < at).sort((a, b) => order(b.lesson) - order(a.lesson))
  return [...own, ...earlier.slice(0, Math.max(0, SPEED_MIN_ITEMS - own.length))]
}
