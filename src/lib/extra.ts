/**
 * More sentences for the words and points of a lesson, and its short talk (content/extra, scripts/extra.ts): for practice
 * only, so that a lesson practised again has something new. A sentence may use what a later lesson teaches: it waits
 * until the learner has come that far, and then turns up in the old lesson.
 */
import { BLANK, type Dialogue, type ExtraFile, type ExtraSentence, type GrammarPoint, type PathFile, type VocabItem } from '../data/schema.ts'
import { kanjiReadingQuestion } from './checkpoint.ts'
import { readingOf, stripFurigana } from './furigana.ts'
import { meaningText } from './meaning.ts'
import { dictationSentenceQuestion, positionIn } from './practiceGen.ts'
import { arrange } from './questions.ts'
import { sample, type Rng } from './rng.ts'
import { isLearned, type Card } from './srs.ts'
import { ja, loc, type McQuestion, type Question, type TypeQuestion } from './types.ts'

/** By the lesson something waits for (`vocab:12`): its items, and how many items are taught by the end of it. */
export type Later = Readonly<Record<string, { ids: readonly string[]; taught: number }>>

/** What a lesson's file has: its sentences and talks, and what the learner has to know for those that wait. */
export interface LessonExtra extends ExtraFile {
  later?: Later
}
export const NO_EXTRA: LessonExtra = { sentences: [], dialogues: [] }

/** A sentence to read a word in: without the choices of the question on the word itself. */
export type ReadSentence = Omit<ExtraSentence, 'wrong' | 'typed'>

/** What a kanji lesson's file has beside the words under its kanji (scripts/lib/kanjiExtra.ts). */
export interface KanjiExtra {
  /** Other words with one of its kanji, and the lesson from which on they are known. */
  words: readonly { id: string; step: string }[]
  /** Further sentences of all these words. */
  sentences: readonly ReadSentence[]
  later?: Later
}

export interface Studied {
  cards: Readonly<Record<string, Card>>
  skipped?: Readonly<Record<string, unknown>>
}
/** So much of a lesson has to be learned to have come that far (as on the study path). */
const SHARE = 0.8

/** Has the learner come to the lesson something waits for? Always when it is no later than their own (`vocab:3`). */
function reached(later: Later | undefined, path: PathFile | null, step: string, { cards, skipped = {} }: Studied): (x: { step: string }) => boolean {
  const here = positionIn(path, step)
  const level = path?.level ?? ''
  const code = `${level.toLowerCase()}-`
  let known: number | undefined
  const count = () => {
    // Words and points of the level; a skipped lesson is known, too (about twenty words).
    known ??=
      Object.keys(cards).filter((id) => /^n\d-[vg]-/.test(id) && id.startsWith(code) && isLearned(cards[id])).length +
      Object.keys(skipped).filter((k) => k.startsWith(`${level}:vocab:`) || k.startsWith(`${level}:grammar:`)).length * 20
    return known
  }
  const open = new Map<string, boolean>()
  return (x) => {
    if (positionIn(path, x.step) <= here) return true
    let r = open.get(x.step)
    if (r === undefined) {
      const l = later?.[x.step]
      r = !!l && (`${level}:${x.step}` in skipped || l.ids.filter((id) => isLearned(cards[id])).length >= Math.ceil(l.ids.length * SHARE)) && count() >= l.taught * SHARE
      open.set(x.step, r)
    }
    return r
  }
}

/** The sentences and talks the learner can read in this lesson by now. */
export function reachedExtra(extra: LessonExtra, path: PathFile | null, step: string, studied: Studied): LessonExtra {
  const ok = reached(extra.later, path, step, studied)
  return { ...extra, sentences: extra.sentences.filter(ok), dialogues: extra.dialogues.filter(ok) }
}

/** The further words and sentences for a kanji lesson that the learner can read by now. */
export function reachedKanjiExtra(extra: KanjiExtra, path: PathFile | null, step: string, studied: Studied): KanjiExtra {
  const ok = reached(extra.later, path, step, studied)
  return { ...extra, words: extra.words.filter(ok), sentences: extra.sentences.filter(ok) }
}

/** Choices beside the right one. */
const WRONG = 3
const whole = (s: ReadSentence) => s.ja.replace(BLANK, s.right)
const mean = (s: ReadSentence) => ({ en: s.en, zhHant: s.zhHant })

/** Which word stands in the sentence (文脈規定), or which form of the pattern (文法形式の判断)? */
export function extraChoice(s: ExtraSentence, rng: Rng): McQuestion {
  const a = arrange(s.right, sample([...s.wrong], WRONG, rng), rng)
  const word = s.item.slice(3, 4) === 'v'
  return {
    kind: 'mc',
    qid: s.id,
    key: `sent:${s.id}`,
    variant: word ? 'context' : 'fill',
    itemIds: [s.item],
    prompt: ja(s.ja),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: mean(s),
  }
}

/** The word left out, with its meaning: type it. Only where the word stands as it is in the dictionary. */
export function extraTyped(s: ExtraSentence, v: VocabItem): TypeQuestion | undefined {
  if (s.typed === false || stripFurigana(s.right) !== v.word || !/^[ぁ-んァ-ンー一-鿿々]+$/.test(v.word)) return undefined
  return {
    kind: 'type',
    variant: 'cloze',
    qid: `${s.id}-typed`,
    key: `sent:${s.id}:typed`,
    itemIds: [v.id],
    word: s.right,
    answer: s.right,
    reading: readingOf(s.right),
    accept: [v.word, v.reading, ...(v.alt ?? []), ...(v.readings ?? [])],
    sentence: ja(s.ja),
    hint: meaningText(v),
    explain: mean(s),
  }
}

/** How is the word read? With the wrong readings the judges passed for the word as it stands here. */
export function extraReading(s: ReadSentence, v: VocabItem, rng: Rng): McQuestion | undefined {
  const target = v.example.target
  if (!v.checked?.kr || stripFurigana(s.right) !== target) return undefined
  const q = kanjiReadingQuestion(v, rng)
  if (!q || (q.options[q.answer] as { furi: string }).furi !== readingOf(s.right)) return undefined
  const before = stripFurigana(s.ja.split(BLANK)[0]).length
  return { ...q, qid: `${s.id}-read`, key: `sent:${s.id}:read`, prompt: ja(whole(s), { start: before, end: before + target.length, mode: 'nofuri' }), translation: mean(s) }
}

/** Heard, and written down: a short sentence. */
export function extraDictation(s: ExtraSentence): TypeQuestion | undefined {
  const q = dictationSentenceQuestion({ markup: whole(s), translation: mean(s), pointId: s.item, key: `sent:${s.id}` })
  return q && { ...q, qid: `${s.id}-heard`, key: `sent:${s.id}:heard` }
}

/** Every question on one more sentence of a word or a point. */
export function extraQuestions(s: ExtraSentence, item: VocabItem | GrammarPoint, rng: Rng): Question[] {
  const word = 'word' in item ? item : undefined
  return [extraChoice(s, rng), word && extraTyped(s, word), word && extraReading(s, word, rng), extraDictation(s)].filter((q) => q !== undefined)
}

/** The questions on a short talk or message: it stands above them, as on the reading pages. */
export function dialogueQuestions(d: Dialogue, rng: Rng): McQuestion[] {
  const passage = { id: d.id, title: d.scene, paragraphs: d.lines.map((l) => l.ja), translation: { en: d.lines.map((l) => l.en).join('\n'), zhHant: d.lines.map((l) => l.zhHant).join('\n') } }
  return d.questions.map((q, i) => {
    const a = arrange(q.right, sample([...q.wrong], WRONG, rng), rng)
    return {
      kind: 'mc',
      qid: `${d.id}-${i}`,
      key: `talk:${d.id}:${i}`,
      variant: 'reading',
      // (Daily life: the switch of that name turns it off, and it is not in the exam's format.)
      drill: 'life',
      itemIds: [],
      ask: q.ask,
      options: a.options.map((o) => loc(o)),
      answer: a.answer,
      explain: q.why,
      passage,
    }
  })
}
