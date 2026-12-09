/**
 * Speed round: 60 seconds of quick questions on a lesson's words or kanji — "食べる: to eat?" (yes / no) or
 * "食べる: to eat | to drink" (one of two). The best score of each lesson is kept.
 */
import type { Kanji, Localized, VocabItem } from '../data/schema.ts'
import { kanjiMeaning } from './kanjiDrill.ts'
import { meaningText, sharesMeaning, wordTxt } from './questions.ts'
import { shuffle, type Rng } from './rng.ts'
import { ja, type Txt } from './types.ts'

/** Seconds in a round. */
export const SPEED_SECONDS = 60

export interface SpeedItem {
  itemId: string
  prompt: Txt
  /** Yes / no: is this the meaning? (answer 0: yes, 1: no). */
  claim?: Localized
  /** One of two meanings (answer: its index). */
  options?: [Localized, Localized]
  answer: 0 | 1
}

/** Where a round's best score is kept: one per lesson. */
export const speedKey = (level: string, kind: 'vocab' | 'kanji', lesson: number) => `${level}:${kind}:${lesson}`

interface Entry {
  id: string
  prompt: Txt
  meaning: Localized
}

/** Two kanji share a meaning when any of their meanings is the same, in either language. */
export function kanjiShareMeaning(a: Kanji, b: Kanji): boolean {
  return a.meanings.en.some((m) => b.meanings.en.includes(m)) || a.meanings.zhHant.some((m) => b.meanings.zhHant.includes(m))
}

function items(entries: readonly Entry[], clash: (a: string, b: string) => boolean, rng: Rng, count: number): SpeedItem[] {
  const out: SpeedItem[] = []
  let deck: Entry[] = []
  while (out.length < count && entries.length >= 2) {
    if (!deck.length) deck = shuffle(entries, rng)
    const e = deck.pop()!
    if (out.at(-1)?.itemId === e.id) continue
    const others = entries.filter((o) => o.id !== e.id && !clash(e.id, o.id))
    if (!others.length) continue
    const wrong = others[Math.floor(rng() * others.length)].meaning
    if (rng() < 0.5) {
      const yes = rng() < 0.5
      out.push({ itemId: e.id, prompt: e.prompt, claim: yes ? e.meaning : wrong, answer: yes ? 0 : 1 })
    } else {
      const first = rng() < 0.5
      out.push({ itemId: e.id, prompt: e.prompt, options: first ? [e.meaning, wrong] : [wrong, e.meaning], answer: first ? 0 : 1 })
    }
  }
  return out
}

/**
 * A round's questions on these words (a lesson's, with earlier lessons' when the lesson is short). A wrong meaning
 * is never one the word shares.
 */
export function speedVocab(words: readonly VocabItem[], rng: Rng, count = 120): SpeedItem[] {
  const byId = new Map(words.map((w) => [w.id, w]))
  const entries = words.map((w) => ({ id: w.id, prompt: wordTxt(w), meaning: meaningText(w) }))
  return items(entries, (a, b) => sharesMeaning(byId.get(a)!, byId.get(b)!) || byId.get(a)!.word === byId.get(b)!.word, rng, count)
}

/** A round's questions on these kanji: the kanji and a meaning. */
export function speedKanji(kanji: readonly Kanji[], rng: Rng, count = 120): SpeedItem[] {
  const byId = new Map(kanji.map((k) => [k.id, k]))
  const entries = kanji.map((k) => ({ id: k.id, prompt: ja(k.char), meaning: kanjiMeaning(k) }))
  return items(entries, (a, b) => kanjiShareMeaning(byId.get(a)!, byId.get(b)!), rng, count)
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
