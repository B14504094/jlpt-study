import type { Cloze, ListeningItem, ReadingPassage } from '../data/schema.ts'
import { SPOKEN_OPTIONS } from '../data/schema.ts'
import { shuffle, type Rng } from './rng.ts'
import { ja, type ListeningClip, type McQuestion, type PassageView } from './types.ts'

const WIDE_DIGITS = '０１２３４５６７８９'

/** The mark of blank n in a text-grammar passage: （１）, （２）… */
export const clozeMark = (n: number) => `（${[...String(n)].map((d) => WIDE_DIGITS[Number(d)]).join('')}）`

/** Shuffle four options and return where the answer went. */
export function shuffled(options: readonly string[], answer: number, rng: Rng): { options: string[]; answer: number } {
  const idx = shuffle(options.map((_, i) => i), rng)
  return { options: idx.map((i) => options[i]), answer: idx.indexOf(answer) }
}

export function passageView(p: ReadingPassage): PassageView {
  const view: PassageView = { id: p.id, title: p.title, paragraphs: p.text, translation: p.translation }
  if (p.textB) view.textB = p.textB
  if (p.notice) view.notice = p.notice
  return view
}

/** The questions of one reading passage. */
export function passageQuestions(p: ReadingPassage, rng: Rng, shuffleOptions = true): McQuestion[] {
  const passage = passageView(p)
  return p.questions.map((q, i) => {
    const o = shuffleOptions ? shuffled(q.options, q.answer, rng) : { options: q.options, answer: q.answer }
    return {
      kind: 'mc',
      qid: `${p.id}-${i}`,
      key: `read:${p.id}:${i}`,
      variant: 'reading',
      section: 'reading',
      itemIds: [p.id],
      prompt: ja(q.q),
      options: o.options.map((x) => ja(x)),
      answer: o.answer,
      explain: q.explain,
      passage,
    }
  })
}

/** One question per numbered blank of a text-grammar passage. */
export function clozeQuestions(c: Cloze, rng: Rng, shuffleOptions = true): McQuestion[] {
  const passage: PassageView = { id: c.id, title: c.title, paragraphs: c.text, translation: c.translation }
  return c.blanks.map((b, i) => {
    const o = shuffleOptions ? shuffled(b.options, b.answer, rng) : { options: b.options, answer: b.answer }
    return {
      kind: 'mc',
      qid: `${c.id}-${i + 1}`,
      key: `cloze:${c.id}:${i}`,
      variant: 'cloze',
      itemIds: [c.id],
      prompt: ja(clozeMark(i + 1)),
      options: o.options.map((x) => ja(x)),
      answer: o.answer,
      explain: b.explain,
      passage,
    }
  })
}

export function listeningClip(it: ListeningItem): ListeningClip {
  const clip: ListeningClip = { id: it.id, format: it.format, script: it.script, spokenOptions: SPOKEN_OPTIONS.includes(it.format) }
  if (it.setup) clip.setup = it.setup
  if (it.question) clip.question = it.question
  return clip
}

/**
 * A listening item as a question. Options stay in their authored order: for formats
 * whose choices are spoken, the recording reads them as 1, 2, 3.
 */
export function listeningQuestion(it: ListeningItem): McQuestion {
  return {
    kind: 'mc',
    qid: it.id,
    key: `listen:${it.id}`,
    variant: 'listening',
    itemIds: [it.id],
    options: it.options.map((x) => ja(x)),
    answer: it.answer,
    translation: it.translation,
    explain: it.explain,
    clip: listeningClip(it),
    ...(it.gloss && { gloss: it.gloss }),
  }
}

/** Transcript lines of a listening item, in the order they are heard. */
export function transcript(it: Pick<ListeningItem, 'setup' | 'question' | 'script' | 'options' | 'format'>): { speaker: string; ja: string }[] {
  const lines: { speaker: string; ja: string }[] = []
  if (it.setup) lines.push({ speaker: 'N', ja: it.setup })
  // 概要理解 (summary): the test asks the question only after the talk.
  if (it.question && it.format !== 'summary') lines.push({ speaker: 'N', ja: it.question })
  lines.push(...it.script)
  if (it.question) lines.push({ speaker: 'N', ja: it.question })
  if (SPOKEN_OPTIONS.includes(it.format)) it.options.forEach((o, i) => lines.push({ speaker: 'N', ja: `${i + 1}. ${o}` }))
  return lines
}


/**
 * What a multiple-choice view shows for a listening clip. Choices that are only spoken are hidden
 * until the answer is revealed, and the transcript is withheld in an exam, but only when a Japanese
 * voice can play the recording: without one the numbers would stand for nothing.
 */
export function listeningView(
  clip: { spokenOptions: boolean } | undefined,
  state: { revealed: boolean; exam: boolean; hasVoice: boolean },
): { hideOptions: boolean; transcript: boolean } {
  const { revealed, exam, hasVoice } = state
  return {
    hideOptions: !!clip?.spokenOptions && !revealed && hasVoice,
    transcript: !exam || revealed || !hasVoice,
  }
}
