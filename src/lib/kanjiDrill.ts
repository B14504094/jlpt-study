/** Kanji drills: meaning, reading in a word, choosing the kanji, and completing a compound. */
import type { Kanji, Localized, VocabItem } from '../data/schema.ts'
import { homophoneKanji, kanjiCounts, kanjiReadingQuestion, kanjiWritingQuestion } from './checkpoint.ts'
import { arrange, meaningText } from './questions.ts'
import { shuffle, type Rng } from './rng.ts'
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
export function kanjiMeaningQuestion(k: Kanji, pool: readonly Kanji[], rng: Rng): McQuestion | undefined {
  // A wrong option may not share any meaning with the answer, in either language.
  const zh = k.meanings.zhHant.join('、')
  const others = shuffle(
    pool.filter(
      (o) =>
        o.id !== k.id &&
        !o.meanings.en.some((m) => k.meanings.en.includes(m)) &&
        !o.meanings.zhHant.some((m) => k.meanings.zhHant.includes(m)) &&
        o.meanings.zhHant.join('、') !== zh,
    ),
    rng,
  ).slice(0, 3)
  if (others.length < 3) return undefined
  const a = arrange(k, others, rng)
  return {
    kind: 'mc',
    qid: `km-${k.id}`,
    variant: 'kanjiMeaning',
    itemIds: [k.id],
    prompt: ja(k.char),
    options: a.options.map((o) => loc(kanjiMeaning(o))),
    answer: a.answer,
  }
}

/**
 * One of the kanji's own on / kun readings, for a kanji with no compound to ask about in a word:
 * without this such a kanji (most of N1) would only ever get a meaning question.
 */
export function kanjiOwnReadingQuestion(k: Kanji, pool: readonly Kanji[], rng: Rng): McQuestion | undefined {
  const own = kanjiReadings(k).filter(Boolean)
  if (own.length === 0) return undefined
  const answer = shuffle(own, rng)[0]
  const wrong = shuffle([...new Set(pool.filter((o) => o.id !== k.id).flatMap(kanjiReadings))].filter((r) => r && !own.includes(r)), rng).slice(0, 3)
  if (wrong.length < 3) return undefined
  const a = arrange(answer, wrong, rng)
  return {
    kind: 'mc',
    qid: `ko-${k.id}`,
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
  const pool = [...vocab.values()]
  for (const v of shuffle(compoundsOf(k, vocab), rng)) {
    const q = kanjiReadingQuestion(v, pool, rng)
    if (q) return { ...q, qid: `kr-${k.id}-${v.id}`, itemIds: [k.id], section: undefined }
  }
  return undefined
}

/** A word containing the kanji written in kana: choose how it is written. */
export function kanjiInWordWritingQuestion(
  k: Kanji,
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
  kanji?: readonly Kanji[],
): McQuestion | undefined {
  const pool = [...vocab.values()]
  const kanjiPool = [...kanjiCounts(pool).keys()]
  const homophones = homophoneKanji(pool)
  for (const v of shuffle(compoundsOf(k, vocab), rng)) {
    const q = kanjiWritingQuestion(v, kanjiPool, homophones, rng, kanji, k.char)
    if (q) return { ...q, qid: `kw-${k.id}-${v.id}`, itemIds: [k.id], section: undefined }
  }
  return undefined
}

/** {〇校|がっこう} (school) → 学 */
export function kanjiFillQuestion(
  k: Kanji,
  pool: readonly Kanji[],
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
  /** Every word known to the app: a wrong choice may not make one of them (defaults to `vocab`). */
  allWords?: ReadonlySet<string>,
): McQuestion | undefined {
  const words = allWords ?? new Set([...vocab.values()].map((v) => v.word))
  const readings = new Set(kanjiReadings(k))
  for (const v of shuffle(compoundsOf(k, vocab), rng)) {
    if ([...v.word].length < 2 || v.word.includes('〜')) continue
    const masked = v.word.replace(k.char, '〇')
    const wrong = shuffle(
      pool.filter(
        (o) =>
          o.id !== k.id &&
          !words.has(v.word.replace(k.char, o.char)) &&
          !kanjiReadings(o).some((r) => readings.has(r)),
      ),
      rng,
    ).slice(0, 3)
    // This compound has too few wrong choices: try the next one.
    if (wrong.length < 3) continue
    const a = arrange(k.char, wrong.map((o) => o.char), rng)
    return {
      kind: 'mc',
      qid: `kf-${k.id}-${v.id}`,
      variant: 'kanjiFill',
      itemIds: [k.id],
      prompt: ja(`{${masked}|${v.reading}}`),
      hint: meaningText(v),
      options: a.options.map((c) => ja(c)),
      answer: a.answer,
    }
  }
  return undefined
}

/** One meaning question per kanji, plus one question that uses the kanji in a word. */
export function buildKanjiSession(
  lesson: readonly Kanji[],
  pool: readonly Kanji[],
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
): Question[] {
  const out: Question[] = []
  for (const k of lesson) {
    const meaning = kanjiMeaningQuestion(k, pool, rng)
    if (meaning) out.push(meaning)
    const makers = shuffle(
      [
        kanjiInWordReadingQuestion,
        (x: Kanji, v: typeof vocab, r: Rng) => kanjiInWordWritingQuestion(x, v, r, pool),
        (x: Kanji, v: typeof vocab, r: Rng) => kanjiFillQuestion(x, pool, v, r),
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
      const own = kanjiOwnReadingQuestion(k, pool, rng)
      if (own) out.push(own)
    }
  }
  return shuffle(out, rng)
}

/** A question for one kanji id (review and mistakes). */
export function kanjiQuestionForId(
  k: Kanji,
  pool: readonly Kanji[],
  vocab: ReadonlyMap<string, VocabItem>,
  rng: Rng,
): McQuestion | undefined {
  const r = rng()
  if (r < 0.4) return kanjiMeaningQuestion(k, pool, rng)
  if (r < 0.7) return kanjiInWordReadingQuestion(k, vocab, rng) ?? kanjiOwnReadingQuestion(k, pool, rng) ?? kanjiMeaningQuestion(k, pool, rng)
  return kanjiFillQuestion(k, pool, vocab, rng) ?? kanjiOwnReadingQuestion(k, pool, rng) ?? kanjiMeaningQuestion(k, pool, rng)
}
