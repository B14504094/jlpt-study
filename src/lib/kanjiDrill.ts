/** Kanji drills: meaning, reading in a word, choosing the kanji, and completing a compound. */
import type { Kanji, Localized, VocabItem } from '../data/schema.ts'
import { kanjiReadingQuestion, kanjiWritingQuestion } from './checkpoint.ts'
import { MIN_WRONG } from './checked.ts'
import { arrange } from './questions.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { ja, loc, type McQuestion, type Question } from './types.ts'
import { toHiragana } from 'wanakana'

export function kanjiMeaning(k: Kanji): Localized {
  return { en: k.meanings.en.join(', '), zhHant: k.meanings.zhHant.join('、') }
}

/** On readings in hiragana, kun readings without the okurigana dot, for comparing with word readings. */
export function kanjiReadings(k: Kanji): string[] {
  return [...k.on.map((r) => toHiragana(r)), ...k.kun.map((r) => r.replace(/[.-]/g, ''))]
}

/** 学 → "study, learning" */
export function kanjiMeaningQuestion(k: Kanji, rng: Rng): McQuestion | undefined {
  const wrong = k.checked?.m
  if (!wrong || wrong.length < MIN_WRONG) return undefined
  const a = arrange(kanjiMeaning(k), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `km-${k.id}`,
    key: `km:${k.id}`,
    variant: 'kanjiMeaning',
    itemIds: [k.id],
    prompt: ja(k.char),
    options: a.options.map((o) => loc(o)),
    answer: a.answer,
  }
}

/**
 * One of the kanji's own readings, for a kanji with no compound to ask about in a word:
 * without this such a kanji (most of N1) would only ever get a meaning question.
 */
export function kanjiOwnReadingQuestion(k: Kanji, rng: Rng): McQuestion | undefined {
  const own = k.checked?.own
  if (!own || own.w.length < MIN_WRONG) return undefined
  const a = arrange(own.a, sample(own.w, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `ko-${k.id}`,
    key: `ko:${k.id}`,
    variant: 'kanjiOwnReading',
    itemIds: [k.id],
    prompt: ja(k.char),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
  }
}

/** Words of the level that contain the kanji (from `compounds`). */
function compoundsOf(k: Kanji, vocab: ReadonlyMap<string, VocabItem>): VocabItem[] {
  return k.compounds.map((id) => vocab.get(id)).filter((v): v is VocabItem => !!v)
}

/** How a word containing the kanji is read, in its example sentence. */
export function kanjiInWordReadingQuestion(
  k: Kanji,
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
): McQuestion | undefined {
  for (const v of shuffle(compoundsOf(k, vocab), rng)) {
    const q = kanjiReadingQuestion(v, rng)
    if (q) return { ...q, qid: `kr-${k.id}-${v.id}`, itemIds: [k.id], section: undefined }
  }
  return undefined
}

/** A word containing the kanji written in kana: choose how it is written. */
export function kanjiInWordWritingQuestion(
  k: Kanji,
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
): McQuestion | undefined {
  // A word whose wrong spellings replace this kanji first: the question is about it.
  const words = shuffle(compoundsOf(k, vocab), rng)
  const about = (v: VocabItem) => (v.checked?.kw ?? []).filter((w) => !w.includes(k.char)).length
  for (const v of words.sort((a, b) => about(b) - about(a))) {
    const q = kanjiWritingQuestion(v, rng, k.char)
    if (q) return { ...q, qid: `kw-${k.id}-${v.id}`, itemIds: [k.id], section: undefined }
  }
  return undefined
}

/** {〇校|がっこう} (school) → 学, once the word is taught. */
export function kanjiFillQuestion(k: Kanji, vocab: ReadonlyMap<string, unknown>, rng: Rng): McQuestion | undefined {
  const f = k.checked?.fill
  if (!f || f.w.length < MIN_WRONG || !vocab.has(f.id)) return undefined
  const a = arrange(k.char, sample(f.w, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `kf-${k.id}`,
    key: `kf:${k.id}`,
    variant: 'kanjiFill',
    itemIds: [k.id],
    prompt: ja(`{${f.word.replace(k.char, '〇')}|${f.reading}}`),
    hint: f.meaning,
    options: a.options.map((c) => ja(c)),
    answer: a.answer,
  }
}

/** One meaning question per kanji, plus one question that uses the kanji in a word. */
export function buildKanjiSession(
  lesson: readonly Kanji[],
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
): Question[] {
  const out: Question[] = []
  for (const k of lesson) {
    const meaning = kanjiMeaningQuestion(k, rng)
    if (meaning) out.push(meaning)
    const makers = shuffle(
      [
        kanjiInWordReadingQuestion,
        kanjiInWordWritingQuestion,
        kanjiFillQuestion,
      ],
      rng,
    )
    // A kanji with no usable compound gets a question on its own readings instead.
    let asked = false
    for (const make of makers) {
      const q = make(k, vocab, rng)
      if (q) {
        out.push(q)
        asked = true
        break
      }
    }
    if (!asked) {
      const own = kanjiOwnReadingQuestion(k, rng)
      if (own) out.push(own)
    }
  }
  return shuffle(out, rng)
}

/** A question for one kanji id (review and mistakes). */
export function kanjiQuestionForId(k: Kanji, vocab: ReadonlyMap<string, VocabItem>, rng: Rng): McQuestion | undefined {
  const rest = () => kanjiOwnReadingQuestion(k, rng) ?? kanjiMeaningQuestion(k, rng)
  const r = rng()
  if (r < 0.4) return kanjiMeaningQuestion(k, rng) ?? kanjiInWordReadingQuestion(k, vocab, rng) ?? rest()
  if (r < 0.7) return kanjiInWordReadingQuestion(k, vocab, rng) ?? rest()
  return kanjiFillQuestion(k, vocab, rng) ?? rest()
}
