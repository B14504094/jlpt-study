/** Kanji drills: meaning, reading in a word, choosing the kanji, and completing a compound. */
import type { Kanji, Localized, VocabItem } from '../data/schema.ts'
import { kanjiReadingQuestion, kanjiWritingQuestion, readerWritingQuestion } from './checkpoint.ts'
import { MIN_WRONG } from './checked.ts'
import { arrange } from './questions.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { meaningKnown, readingsOnly, type Reader } from './readerPath.ts'
import { kanjiKindFits } from './readerRules.ts'
import { ja, loc, type McQuestion, type Question, type TypeQuestion } from './types.ts'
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

/**
 * Type a reading of the kanji (音讀 or 訓讀): any of its readings counts, a kun reading with or without its
 * okurigana (た.べる: た or たべる). For readers of Chinese, who know the kanji and learn only how it is read.
 */
export function kanjiTypedReadingQuestion(k: Pick<Kanji, 'id' | 'char' | 'on' | 'kun'>): TypeQuestion | undefined {
  const all = [
    ...k.on.map((r) => toHiragana(r.replace(/-/g, ''))),
    ...k.kun.flatMap((r) => {
      const bare = r.replace(/-/g, '')
      return bare.includes('.') ? [bare.split('.')[0], bare.replace('.', '')] : [bare]
    }),
  ].filter(Boolean)
  const readings = [...new Set(all)]
  if (!readings.length) return undefined
  return {
    kind: 'type',
    variant: 'kanjiReading',
    qid: `kt-${k.id}`,
    key: `kt:${k.id}`,
    itemIds: [k.id],
    word: k.char,
    reading: readings[0],
    accept: readings.slice(1),
    answer: [...k.on, ...k.kun.map((r) => r.replace(/-/g, '').replace(/\./g, '・'))].join('、'),
  }
}

/** Words of the level that contain the kanji (from `compounds`). */
function compoundsOf(k: Kanji, vocab: ReadonlyMap<string, VocabItem>): VocabItem[] {
  return k.compounds.map((id) => vocab.get(id)).filter((v): v is VocabItem => !!v)
}

/** Words (as written) whose reading is asked elsewhere in the same quiz: the same word is not asked about twice. */
export type AskedWords = ReadonlySet<string>

/** The words a question on the kanji's reading can use. */
export function readingWords(k: Kanji, vocab: ReadonlyMap<string, VocabItem>): string[] {
  return [...new Set(compoundsOf(k, vocab).filter((v) => kanjiReadingQuestion(v, () => 0)).map((v) => v.word))]
}

/** How a word containing the kanji is read, in its example sentence. */
export function kanjiInWordReadingQuestion(
  k: Kanji,
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
  asked?: AskedWords,
): McQuestion | undefined {
  for (const v of shuffle(compoundsOf(k, vocab), rng)) {
    if (asked?.has(v.word)) continue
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
  reader?: Reader,
): McQuestion | undefined {
  const words = shuffle(compoundsOf(k, vocab), rng)
  if (reader === 'chinese') {
    for (const v of words) {
      const q = readerWritingQuestion(v, rng, k.char)
      if (q) return { ...q, qid: `kz-${k.id}-${v.id}`, itemIds: [k.id], section: undefined }
    }
    return undefined
  }
  // A word whose wrong spellings replace this kanji first: the question is about it.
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

/** Typed readings of a single kanji in one lesson: words, not lone characters, are what is worth typing. */
export const TYPED_KANJI_MAX = 1

/** One meaning question per kanji, plus one question that uses the kanji in a word. */
export function buildKanjiSession(
  lesson: readonly Kanji[],
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
  reader: Reader = 'other',
): Question[] {
  const out: Question[] = []
  // The word of each reading question, so that two kanji are not both asked in 友達.
  const asked = new Set<string>()
  const inWordReading = (k: Kanji) => {
    const q = kanjiInWordReadingQuestion(k, vocab, rng, asked)
    const word = q && wordAsked(q, vocab)
    if (word) asked.add(word)
    return q
  }
  const known = lesson.filter((k) => meaningKnown(k, reader))
  out.push(...shuffle(known, rng).flatMap((k) => kanjiTypedReadingQuestion(k) ?? []).slice(0, TYPED_KANJI_MAX))
  for (const k of lesson) {
    // A reader of Chinese who knows the kanji: how it is read in a word; in another form also its Japanese
    // spelling in a word.
    if (known.includes(k)) {
      const inWord = inWordReading(k) ?? kanjiOwnReadingQuestion(k, rng)
      if (inWord) out.push(inWord)
      if (!readingsOnly(k, reader)) {
        const spelling = kanjiInWordWritingQuestion(k, vocab, rng, reader)
        if (spelling) out.push(spelling)
      }
      continue
    }
    const meaning = kanjiKindFits('m', k, reader) ? kanjiMeaningQuestion(k, rng) : undefined
    if (meaning) out.push(meaning)
    const makers = shuffle(
      [
        () => inWordReading(k),
        () => kanjiInWordWritingQuestion(k, vocab, rng, reader),
        () => (kanjiKindFits('f', k, reader) ? kanjiFillQuestion(k, vocab, rng) : undefined),
      ],
      rng,
    )
    // A kanji with no usable compound gets a question on its own readings instead.
    let asked = false
    for (const make of makers) {
      const q = make()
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

/** The word whose reading a kanji question asks, if it does. */
export function wordAsked(q: Question, vocab: ReadonlyMap<string, VocabItem>): string | undefined {
  return q.kind === 'mc' && q.key?.startsWith('kr:') ? vocab.get(q.key.slice(3))?.word : undefined
}

/** A question for one kanji id (review and mistakes). `asked`: words whose reading the session asks already. */
export function kanjiQuestionForId(k: Kanji, vocab: ReadonlyMap<string, VocabItem>, rng: Rng, reader: Reader = 'other', asked?: AskedWords): Question | undefined {
  const inWordReading = () => kanjiInWordReadingQuestion(k, vocab, rng, asked)
  if (meaningKnown(k, reader)) {
    if (!readingsOnly(k, reader) && rng() < 0.3) {
      const spelling = kanjiInWordWritingQuestion(k, vocab, rng, reader)
      if (spelling) return spelling
    }
    return rng() < 0.6 ? (inWordReading() ?? kanjiOwnReadingQuestion(k, rng) ?? kanjiTypedReadingQuestion(k)) : (kanjiTypedReadingQuestion(k) ?? inWordReading())
  }
  const meaning = () => (kanjiKindFits('m', k, reader) ? kanjiMeaningQuestion(k, rng) : undefined)
  const rest = () => kanjiOwnReadingQuestion(k, rng) ?? meaning() ?? kanjiTypedReadingQuestion(k)
  const r = rng()
  if (r < 0.4) return meaning() ?? inWordReading() ?? rest()
  if (r < 0.7) return inWordReading() ?? rest()
  return (kanjiKindFits('f', k, reader) ? kanjiFillQuestion(k, vocab, rng) : undefined) ?? rest()
}
