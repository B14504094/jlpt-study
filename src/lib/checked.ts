/**
 * The judged option sets: which wrong options each question may show.
 *
 * Two judges read every question with every option in place, and only options that both found clearly wrong are
 * listed in src/data/checked/<level>.json (scripts/judge writes it; content/judged.json keeps what was judged). The
 * generators take their wrong options from here and from nowhere else: a question without a set is not asked.
 *
 * The files hold ids. `expand…` turns them into what a question shows, so that a lesson's options (one small file,
 * loaded by src/data/options.ts) are all its questions need, even when a wrong option is a word of another lesson.
 */
import type { GrammarPoint, Kanji, Localized, Tag, VocabItem } from '../data/schema.ts'
import { wordFurigana } from './furigana.ts'
import { closeMeaning, meaningText } from './meaning.ts'

/** Fewest wrong options a multiple-choice question may have. */
export const MIN_WRONG = 3

// ---------- as stored ----------

export interface StoredVocab {
  /** Meaning questions: words with another meaning. */
  m: string[]
  /** Fill-in sentence (文脈規定): words that do not fit the example sentence. */
  cx?: string[]
  /** Some of those are taught after the word: the question waits for the checkpoint and the mock exam. */
  late?: true
  /** A cue shown before that sentence, when the sentence alone leaves more than one answer open. */
  cue?: string
  /** Closest in meaning: the answer, and words that are not close. */
  sy?: { a: string; w: string[] }
  /** Not in the category: two or more words that are in it (with this one), and words that are not. */
  odd?: { tag: Tag; in: string[]; out: string[] }
  /** Wrong readings and wrong spellings of the word in its example sentence. */
  kr?: string[]
  kw?: string[]
  /** Typed cloze: a sentence with the word left out (furigana markup), its translation, and other answers accepted. */
  cz?: { s: string; en: string; zhHant: string; accept?: string[] }
  /** Words of the same lesson whose meaning could be mistaken for this one's (never in one matching game). */
  clash?: string[]
  /** Words that differ from this one in a single sound: the id, the word and its reading. */
  mp?: { id: string; word: string; reading: string }[]
}

export interface StoredGrammar {
  /** "What does this pattern mean?": patterns with another meaning. */
  pattern: string[]
  /** ★ questions, by exercise: the slots (0–3) whose piece is the same in every good order, and the other good orders. */
  order: { star: number[]; also?: number[][] }[]
  /** Error spotting, by exercise: the wrong options that make exactly one part of the sentence wrong. */
  spot: Record<string, number[]>
  /** Typed cloze, by exercise: the word to change (furigana markup) and other answers accepted. */
  typed: Record<string, { base: string; accept?: string[] }>
  /** Rewriting the last verb, by sentence (`fill 2`): the verb's id and the form to write. */
  rewrite: Record<string, { v: string; t: string }>
}

export interface StoredKanji {
  m: string[]
  /** One of its readings, and readings it does not have. */
  own?: { a: string; w: string[] }
  /** A word with the kanji left out, and kanji that do not complete it. */
  fill?: { v: string; w: string[] }
  /** Building it from parts: tiles that are nowhere in it. */
  parts?: string[]
}

export interface CheckedFile {
  vocab: Record<string, StoredVocab>
  grammar: Record<string, StoredGrammar>
  kanji: Record<string, StoredKanji>
}

// ---------- as used ----------

/** A word as an option: its furigana markup and its meaning. */
export interface WordOption {
  ja: string
  meaning: Localized
}

export interface CheckedVocab extends Omit<StoredVocab, 'm' | 'cx' | 'sy' | 'odd'> {
  m: WordOption[]
  cx?: string[]
  sy?: { a: string; meaning: Localized; w: string[] }
  odd?: { tag: Tag; in: string[]; out: string[] }
}
export interface CheckedGrammar extends Omit<StoredGrammar, 'pattern'> {
  pattern: Localized[]
}
export interface CheckedKanji {
  m: Localized[]
  own?: { a: string; w: string[] }
  fill?: { id: string; word: string; reading: string; meaning: Localized; w: string[] }
  parts?: string[]
}

const kanjiText = (k: Kanji): Localized => ({ en: k.meanings.en.join(', '), zhHant: k.meanings.zhHant.join('、') })

export interface Lookup {
  vocab: ReadonlyMap<string, VocabItem>
  grammar: ReadonlyMap<string, GrammarPoint>
  kanji: ReadonlyMap<string, Kanji>
}

function need<T>(map: ReadonlyMap<string, T>, id: string): T {
  const x = map.get(id)
  if (!x) throw new Error(`checked options name an unknown item: ${id}`)
  return x
}

/** `item`: the word the options belong to. */
export function expandVocab(item: VocabItem, s: StoredVocab, of: Lookup): CheckedVocab {
  const ja = (id: string) => {
    const v = need(of.vocab, id)
    return wordFurigana(v.word, v.reading)
  }
  const { m, cx, sy, odd, ...rest } = s
  return {
    ...rest,
    m: (m ?? []).map((id) => ({ ja: ja(id), meaning: meaningText(need(of.vocab, id)) })),
    ...(cx && { cx: cx.map(ja) }),
    ...(sy && { sy: { a: ja(sy.a), meaning: closeMeaning(item, need(of.vocab, sy.a)) ?? meaningText(need(of.vocab, sy.a)), w: sy.w.map(ja) } }),
    ...(odd && { odd: { tag: odd.tag, in: odd.in.map(ja), out: odd.out.map(ja) } }),
  }
}

export function expandGrammar(s: StoredGrammar, of: Lookup): CheckedGrammar {
  return { ...s, pattern: (s.pattern ?? []).map((id) => need(of.grammar, id).meaning) }
}

export function expandKanji(s: StoredKanji, of: Lookup): CheckedKanji {
  const v = s.fill && need(of.vocab, s.fill.v)
  return {
    m: (s.m ?? []).map((id) => kanjiText(need(of.kanji, id))),
    ...(s.own && { own: s.own }),
    ...(s.parts && { parts: s.parts }),
    ...(v && { fill: { id: v.id, word: v.word, reading: v.reading, meaning: meaningText(v), w: s.fill!.w } }),
  }
}
