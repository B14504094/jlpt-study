/**
 * Checkpoint tests (JLPT-style sections built from one level's content) and
 * the placement test. Pure functions: randomness comes from `rng`.
 */
import { conjCheckpointQuestions } from './conjDrill.ts'
import {
  BLANK,
  type CheckpointData,
  type GrammarPoint,
  type Kanji,
  type Level,
  type Paraphrase,
  type Usage,
  type VocabItem,
  type WordFormation,
} from '../data/schema.ts'
import {
  KANJI_RE,
  hasKanji,
  replaceRange,
  segsReading,
  segsText,
  wordFurigana,
} from './furigana.ts'
import {
  arrange,
  grammarFillQuestion,
  grammarOrderQuestion,
  vocabMeaningQuestion,
} from './questions.ts'
import { MIN_WRONG } from './checked.ts'
import { findTarget, withSentence, type Target } from './target.ts'
import type { Reader } from './readerPath.ts'
import { meaningObvious } from './readerRules.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { SECTIONS, ja, type ChoiceQuestion, type McQuestion, type SectionId } from './types.ts'

export { findTarget, type Target }

export const PASS_MARK = 70

/**
 * The checkpoints with a conjugation section: N5→N4 and N4→N3. Conjugation is not a JLPT question type, so it is
 * scored on its own and both parts need the pass mark. Every form is taught by N4; from N3 on the grammar sections
 * already ask for them, and the section is left out.
 */
export const CONJ_CHECKPOINT_LEVELS: readonly Level[] = ['N5', 'N4']
export const hasConjSection = (level: Level): boolean => CONJ_CHECKPOINT_LEVELS.includes(level)

export interface LevelContent {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  checkpoint: CheckpointData | null
  /** Kanji of this level and the easier ones: their readings give kanji-writing questions per-kanji homophones. */
  kanji?: readonly Kanji[]
}

export type SectionCounts = Record<Exclude<SectionId, 'reading'>, number> & { reading: number }

/** Questions per section; `reading` is the number of passages. 37–40 questions in total (語形成 only at N2). */
export const DEFAULT_COUNTS: SectionCounts = {
  kanjiReading: 6,
  kanjiWriting: 5,
  wordFormation: 2,
  context: 6,
  paraphrase: 4,
  usage: 3,
  grammar: 6,
  conjugation: 4,
  order: 4,
  reading: 1,
}

/** How many of them ask about the level below (none at N5): the test is as long as before. */
export const BELOW_COUNTS = { kanjiReading: 1, context: 1, grammar: 2 } as const satisfies Partial<SectionCounts>

/**
 * The example says the target again (関西 … 関西弁), or another furigana group has the same kanji as one of
 * the target's: the second occurrence shows the reading or the word that the question asks for.
 */
export function repeatsTarget(v: VocabItem, t: Target): boolean {
  const { ja: text, target } = v.example
  if (target && text.split(target).length > 2) return true
  const bases = new Set(t.mid.filter((s) => s.rt !== undefined).map((s) => s.base))
  return [...t.before, ...t.after].some((s) => s.rt !== undefined && bases.has(s.base))
}

export const bareOf = (s: string) => s.replace(/〜/g, '')
const KANA_TAIL = /[^㐀-䶿一-鿿豈-﫿々〆]*$/u

/**
 * Every accepted reading of the target as it is written in the sentence: the listed reading and the
 * word's other accepted readings, with the okurigana of the sentence (描く かく → 描いて かいて).
 */
export function acceptedTargetReadings(v: VocabItem, surface: string): Set<string> {
  const word = bareOf(v.word)
  // homographs too: in a sentence, 一日 may be read ついたち even where the item is いちにち
  const all = [bareOf(v.reading), ...[...(v.readings ?? []), ...(v.homographs ?? [])].map(bareOf)]
  if (surface === word) return new Set(all)
  const tail = KANA_TAIL.exec(word)?.[0] ?? ''
  const surfaceTail = KANA_TAIL.exec(surface)?.[0] ?? ''
  const out = new Set<string>()
  for (const r of all) {
    out.add(r)
    if (r.endsWith(tail) && surface.startsWith(word.slice(0, word.length - tail.length))) {
      out.add(r.slice(0, r.length - tail.length) + surfaceTail)
    }
  }
  return out
}

/** How many words of the level contain each kanji. */
export function kanjiCounts(vocab: readonly VocabItem[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const v of vocab) {
    for (const k of new Set([...v.word].filter((c) => KANJI_RE.test(c)))) counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return counts
}

/** Words suited to kanji questions: every kanji is shared with at least one other word of the level. */
export function kanjiCandidates(vocab: readonly VocabItem[]): VocabItem[] {
  const counts = kanjiCounts(vocab)
  const ok = (v: VocabItem, min: number) =>
    hasKanji(v.word) &&
    [...v.word].filter((c) => KANJI_RE.test(c)).every((k) => (counts.get(k) ?? 0) >= min) &&
    (findTarget(v)?.mid.some((s) => s.rt !== undefined) ?? false)
  const strict = vocab.filter((v) => ok(v, 2))
  return strict.length >= 20 ? strict : vocab.filter((v) => ok(v, 1))
}

// ---------- questions on a word's example sentence ----------

/** 漢字読み: how is the word read in its example sentence? The wrong readings are the judged ones. */
export function kanjiReadingQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const wrong = v.checked?.kr
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const a = arrange(segsReading(t.mid), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `kr-${v.id}`,
    key: `kr:${v.id}`,
    variant: 'kanjiRead',
    section: 'kanjiReading',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'nofuri' }),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/** 表記: how is the word written in its example sentence? The wrong spellings are the judged ones. */
export function kanjiWritingQuestion(v: VocabItem, rng: Rng, about?: string): McQuestion | undefined {
  const wrong = v.checked?.kw
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const picked = shuffle(wrong, rng)
  // Asked about one kanji: spellings that get that kanji wrong come first, and there must be two of them.
  if (about) {
    if (picked.filter((w) => !w.includes(about)).length < 2) return undefined
    picked.sort((x, y) => Number(x.includes(about)) - Number(y.includes(about)))
  }
  const a = arrange(segsText(t.mid), picked.slice(0, MIN_WRONG), rng)
  return {
    kind: 'mc',
    qid: `kw-${v.id}`,
    key: `kw:${v.id}`,
    variant: 'kanjiWrite',
    section: 'kanjiWriting',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'kana' }),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/**
 * 表記 for a reader of Chinese (practice, not the checkpoints): the word as Taiwan writes it, or real words that sound
 * the same, are always among the options. Undefined when the spelling would be no news to them.
 */
export function readerWritingQuestion(v: VocabItem, rng: Rng, about?: string): McQuestion | undefined {
  const kz = v.checked?.kz
  const t = kz && kz.w.length >= MIN_WRONG ? findTarget(v) : undefined
  if (!kz || !t) return undefined
  // Asked about one kanji: it must be this one that is written otherwise.
  if (about && !kz.must.some((w) => !w.includes(about))) return undefined
  const must = kz.must.slice(0, MIN_WRONG)
  const a = arrange(segsText(t.mid), [...must, ...sample(kz.w.filter((w) => !must.includes(w)), MIN_WRONG - must.length, rng)], rng)
  return {
    kind: 'mc',
    qid: `kz-${v.id}`,
    key: `kz:${v.id}`,
    variant: 'kanjiWrite',
    section: 'kanjiWriting',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'kana' }),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/** 文脈規定: the example sentence with the word left out (after a cue, when the sentence alone is not enough). */
/**
 * For a reader of Chinese and a prefix, a suffix or a single kanji: which one fits the sentence (kana), or how the word
 * with it is read. (Not in the exams: they have their own kinds.)
 */
export function affixQuestion(item: VocabItem, kind: 'fill' | 'read', rng: Rng): McQuestion | undefined {
  const ax = item.checked?.ax
  const wrong = ax?.[kind]
  if (!wrong) return undefined
  const v = withSentence(item, ax.s)
  const t = findTarget(v)
  if (!t) return undefined
  const read = kind === 'read'
  const a = arrange(read ? segsReading(t.mid) : segsText(t.mid), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `ax-${v.id}`,
    key: `ax:${v.id}`,
    variant: read ? 'kanjiRead' : 'context',
    itemIds: [v.id],
    prompt: read ? ja(v.example.furigana, { start: t.start, end: t.end, mode: 'nofuri' }) : ja(replaceRange(v.example.furigana, t.start, t.end, BLANK)),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

export function contextQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const wrong = v.checked?.cx
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const a = arrange(wordFurigana(v.word, v.reading), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `cx-${v.id}`,
    key: `cx:${v.id}`,
    variant: 'context',
    section: 'context',
    itemIds: [v.id],
    prompt: ja((v.checked?.cue ?? '') + replaceRange(v.example.furigana, t.start, t.end, BLANK)),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

function shuffledOptions(options: readonly string[], answer: number, rng: Rng): { options: string[]; answer: number } {
  const idx = shuffle(options.map((_, i) => i), rng)
  return { options: idx.map((i) => options[i]), answer: idx.indexOf(answer) }
}

export function paraphraseQuestion(p: Paraphrase, rng: Rng): McQuestion {
  const o = shuffledOptions(p.options, p.answer, rng)
  return {
    kind: 'mc',
    qid: p.id,
    key: `para:${p.id}`,
    variant: 'paraphrase',
    section: 'paraphrase',
    itemIds: p.refs,
    prompt: ja(p.furigana),
    options: o.options.map((x) => ja(x)),
    answer: o.answer,
    explain: p.explain,
  }
}

/** 用法: the word is shown on its own; the learner picks the sentence that uses it correctly. */
export function usageQuestion(u: Usage, word: VocabItem | undefined, rng: Rng): McQuestion {
  const o = shuffledOptions(u.options, u.answer, rng)
  return {
    kind: 'mc',
    qid: u.id,
    key: `usage:${u.id}`,
    variant: 'usage',
    section: 'usage',
    itemIds: [u.word],
    prompt: ja(word ? wordFurigana(word.word, word.reading) : u.word),
    options: o.options.map((x) => ja(x)),
    answer: o.answer,
    translation: u.translation,
    explain: u.explain,
  }
}

/**
 * The sentence of a 語形成 item with the affix left out: {無責任|むせきにん} becomes （　）{責任|せきにん}.
 */
export function wordFormationPrompt(w: WordFormation): string {
  const prefix = w.position === 'prefix'
  const stem = prefix ? w.word.slice(w.affix.length) : w.word.slice(0, w.word.length - w.affix.length)
  const stemReading = prefix ? w.reading.slice(w.affixReading.length) : w.reading.slice(0, w.reading.length - w.affixReading.length)
  const stemMarkup = wordFurigana(stem, stemReading)
  return w.sentence.replace(`{${w.word}|${w.reading}}`, prefix ? BLANK + stemMarkup : stemMarkup + BLANK)
}

/** 語形成: the learner picks the prefix or suffix that completes the word in the sentence. */
export function wordFormationQuestion(w: WordFormation, rng: Rng): McQuestion {
  const o = shuffledOptions(w.options, w.answer, rng)
  return {
    kind: 'mc',
    qid: w.id,
    key: `wf:${w.id}`,
    variant: 'wordFormation',
    section: 'wordFormation',
    itemIds: [w.stem],
    prompt: ja(wordFormationPrompt(w)),
    options: o.options.map((x) => ja(x)),
    answer: o.answer,
    translation: w.translation,
    explain: w.explain,
  }
}

/** The questions of a checkpoint about the level below, by section. `below`: some of its lessons. */
function belowQuestions({ level, vocab, grammar }: Omit<LevelContent, 'checkpoint'>, rng: Rng): Record<keyof typeof BELOW_COUNTS, ChoiceQuestion[]> {
  const used = new Set<string>()
  const words = (candidates: readonly VocabItem[], n: number, make: (v: VocabItem, rng: Rng) => McQuestion | undefined) => {
    const made: ChoiceQuestion[] = []
    for (const v of shuffle(candidates, rng)) {
      if (made.length >= n) break
      const q = used.has(v.id) ? undefined : make(v, rng)
      if (!q) continue
      used.add(v.id)
      made.push({ ...q, label: level })
    }
    return made
  }
  const points = shuffle(grammar.filter((p) => p.fill.length), rng).slice(0, BELOW_COUNTS.grammar)
  return {
    kanjiReading: words(kanjiCandidates(vocab), BELOW_COUNTS.kanjiReading, kanjiReadingQuestion),
    context: words(vocab, BELOW_COUNTS.context, contextQuestion),
    grammar: points.map((p) => ({ ...grammarFillQuestion(p, sample(p.fill, 1, rng)[0], rng), section: 'grammar', label: level })),
  }
}

/** Build one checkpoint test from a level's content, with a few questions about the level below in the place of its own. */
export function buildCheckpoint(content: LevelContent, rng: Rng, all: SectionCounts = DEFAULT_COUNTS, below?: Omit<LevelContent, 'checkpoint'>): ChoiceQuestion[] {
  const { vocab, grammar, checkpoint } = content
  const back = below ? belowQuestions(below, rng) : { kanjiReading: [], context: [], grammar: [] }
  const counts = { ...all }
  for (const k of ['kanjiReading', 'context', 'grammar'] as const) counts[k] -= back[k].length
  const out: ChoiceQuestion[] = []
  const used = new Set<string>()
  const take = <T extends ChoiceQuestion>(
    candidates: readonly VocabItem[],
    n: number,
    make: (v: VocabItem) => T | undefined,
  ) => {
    let made = 0
    for (const v of shuffle(candidates, rng)) {
      if (made >= n) break
      if (used.has(v.id)) continue
      const q = make(v)
      if (!q) continue
      used.add(v.id)
      out.push(q)
      made++
    }
  }

  const kanjiWords = kanjiCandidates(vocab)
  take(kanjiWords, counts.kanjiReading, (v) => kanjiReadingQuestion(v, rng))
  out.push(...back.kanjiReading)

  take(kanjiWords, counts.kanjiWriting, (v) => kanjiWritingQuestion(v, rng))

  for (const w of sample(checkpoint?.wordFormation ?? [], counts.wordFormation, rng)) out.push(wordFormationQuestion(w, rng))

  take(vocab, counts.context, (v) => contextQuestion(v, rng))
  out.push(...back.context)

  for (const p of sample(checkpoint?.paraphrase ?? [], counts.paraphrase, rng)) out.push(paraphraseQuestion(p, rng))

  const byId = new Map(vocab.map((v) => [v.id, v]))
  // A word asked in one question is not asked again in another (its reading or meaning would be given away).
  for (const u of sample((checkpoint?.usage ?? []).filter((x) => !used.has(x.word)), counts.usage, rng)) {
    used.add(u.word)
    out.push(usageQuestion(u, byId.get(u.word), rng))
  }

  const fills = shuffle(grammar.flatMap((p) => p.fill.map((f) => ({ p, f }))), rng)
  const seenPoints = new Set<string>()
  for (const { p, f } of fills) {
    if (seenPoints.size >= counts.grammar) break
    if (seenPoints.has(p.id)) continue
    seenPoints.add(p.id)
    out.push({ ...grammarFillQuestion(p, f, rng), section: 'grammar' })
  }
  out.push(...back.grammar)

  // Conjugation (not a JLPT question type), at N5 and N4 only: the basic forms at N5, every form at N4.
  if (hasConjSection(content.level)) out.push(...conjCheckpointQuestions(vocab, content.level, counts.conjugation, rng, used))

  const orders = shuffle(grammar.flatMap((p) => p.order.map((o) => ({ p, o }))), rng)
  const orderPoints = new Set<string>()
  for (const { p, o } of orders) {
    if (orderPoints.size >= counts.order) break
    if (orderPoints.has(p.id) || seenPoints.has(p.id)) continue
    const q = grammarOrderQuestion(p, o, rng)
    if (!q) continue
    orderPoints.add(p.id)
    out.push({ ...q, section: 'order' })
  }

  for (const passage of sample(checkpoint?.passages ?? [], counts.reading, rng)) {
    passage.questions.forEach((q, i) => {
      const o = shuffledOptions(q.options, q.answer, rng)
      out.push({
        kind: 'mc',
        qid: `${passage.id}-${i}`,
        key: `read:${passage.id}:${i}`,
        variant: 'reading',
        section: 'reading',
        itemIds: passage.refs,
        prompt: ja(q.q),
        options: o.options.map((x) => ja(x)),
        answer: o.answer,
        explain: q.explain,
        passage: { id: passage.id, title: passage.title, paragraphs: passage.paragraphs, translation: passage.translation },
      })
    })
  }
  return out
}

export interface SectionScore {
  id: SectionId
  correct: number
  total: number
}

export interface PartScore {
  correct: number
  total: number
  /** 0–100, rounded down. */
  percent: number
}

export interface CheckpointResult {
  /** The JLPT sections (everything but conjugation). */
  total: number
  correct: number
  /** 0–100, rounded down: the JLPT sections' score, kept as the checkpoint's best. */
  percent: number
  /** The pass mark in the JLPT sections, and in the conjugation section when there is one. */
  passed: boolean
  /** The JLPT sections, in exam order. */
  sections: SectionScore[]
  /** The conjugation section (N5 and N4), scored on its own; none at the other levels. */
  conjugation?: PartScore
  /** Vocabulary / grammar ids (and `<word>#<form>` conjugation ids) behind the wrong or unanswered questions. */
  weakIds: string[]
}

export function scoreCheckpoint(
  questions: readonly ChoiceQuestion[],
  answers: readonly (number | null | undefined)[],
  passMark = PASS_MARK,
): CheckpointResult {
  const sections = new Map<SectionId, SectionScore>()
  const weak = new Set<string>()
  questions.forEach((q, i) => {
    const id = q.section ?? 'grammar'
    const s = sections.get(id) ?? { id, correct: 0, total: 0 }
    s.total++
    if (answers[i] === q.answer) s.correct++
    else for (const item of q.itemIds) weak.add(item)
    sections.set(id, s)
  })
  const part = (list: readonly SectionScore[]): PartScore => {
    const correct = list.reduce((n, s) => n + s.correct, 0)
    const total = list.reduce((n, s) => n + s.total, 0)
    return { correct, total, percent: total === 0 ? 0 : Math.floor((100 * correct) / total) }
  }
  const jlptSections = SECTIONS.filter((id) => id !== 'conjugation' && sections.has(id)).map((id) => sections.get(id)!)
  // Every question but conjugation counts, whatever its section.
  const jlpt = part([...sections.values()].filter((s) => s.id !== 'conjugation'))
  const conj = sections.get('conjugation')
  const conjugation = conj ? part([conj]) : undefined
  return {
    ...jlpt,
    passed: jlpt.total > 0 && jlpt.percent >= passMark && (!conjugation || conjugation.percent >= passMark),
    sections: jlptSections,
    ...(conjugation ? { conjugation } : {}),
    weakIds: [...weak],
  }
}

// ---------- placement ----------

export const PLACEMENT_PER_LEVEL = 10

/** Files of words, and of grammar points, that a placement test takes from each level. */
const PLACEMENT_FILES = 2

/**
 * The parts of a level that a placement test asks about, for its 10 questions: `PLACEMENT_FILES` of its files (`ranges`:
 * the first and last lesson of each), one from each half of the level, so that easy and hard lessons are both there. A
 * test on all five levels then loads a tenth of them.
 */
export function placementLessons(ranges: readonly (readonly [first: number, last: number])[], rng: Rng): number[] {
  const n = Math.min(PLACEMENT_FILES, ranges.length)
  return Array.from({ length: n }, (_, i) => {
    const part = ranges.slice(Math.floor((i * ranges.length) / n), Math.floor(((i + 1) * ranges.length) / n))
    const [first, last] = part[Math.floor(rng() * part.length)]
    return Array.from({ length: last - first + 1 }, (_, k) => first + k)
  }).flat()
}

/** Words of each level a placement test is made from: enough of both kinds that every seed gives a full test. */
const PLACEMENT_POOL = 16

/**
 * The levels with only a random handful of their words, so that the page loads the judged options of those words'
 * lessons and not of all 420 lessons.
 */
export function placementPool<T extends LevelContent>(levels: readonly T[], rng: Rng): T[] {
  return levels.map((l) => ({
    ...l,
    vocab: [...new Set([...sample(kanjiCandidates(l.vocab), PLACEMENT_POOL, rng), ...sample(l.vocab, PLACEMENT_POOL, rng)])],
  }))
}

/** A short mixed quiz per level, easiest level first. */
export function buildPlacement(levels: readonly LevelContent[], rng: Rng, perLevel = PLACEMENT_PER_LEVEL, reader?: Reader): ChoiceQuestion[] {
  const out: ChoiceQuestion[] = []
  for (const content of levels) {
    if (content.vocab.length < 8 || content.grammar.length === 0) continue
    const nGrammar = Math.round(perLevel * 0.4)
    const nKanji = Math.round(perLevel * 0.2)
    const nVocab = perLevel - nGrammar - nKanji
    const qs: ChoiceQuestion[] = []
    const used = new Set<string>()
    for (const v of shuffle(kanjiCandidates(content.vocab), rng)) {
      if (qs.length >= nKanji) break
      const q = kanjiReadingQuestion(v, rng)
      if (q) {
        qs.push(q)
        used.add(v.id)
      }
    }
    for (const v of shuffle(content.vocab, rng)) {
      if (qs.length >= nKanji + nVocab) break
      // A reader of Chinese is not asked what they can read off the kanji.
      const q = used.has(v.id) || meaningObvious(v, reader) ? undefined : vocabMeaningQuestion(v, 'ja2m', rng, reader)
      if (q) {
        qs.push(q)
        used.add(v.id)
      }
    }
    // Too few such words among these: how the others are read.
    for (const v of qs.length < nKanji + nVocab ? shuffle(content.vocab, rng) : []) {
      if (qs.length >= nKanji + nVocab) break
      const q = used.has(v.id) ? undefined : kanjiReadingQuestion(v, rng)
      if (q) {
        qs.push(q)
        used.add(v.id)
      }
    }
    for (const p of sample(content.grammar, nGrammar, rng)) {
      qs.push(grammarFillQuestion(p, p.fill[Math.floor(rng() * p.fill.length)], rng))
    }
    out.push(...qs.map((q) => ({ ...q, level: content.level, section: undefined })))
  }
  return out
}

export interface PlacementResult {
  levels: { level: Level; correct: number; total: number; percent: number; passed: boolean }[]
  /** The level to start studying: the easiest level that was not passed (or the hardest tested level). */
  recommended: Level | undefined
  /** True when every tested level was passed. */
  clearedAll: boolean
}

export function scorePlacement(
  questions: readonly ChoiceQuestion[],
  answers: readonly (number | null | undefined)[],
  passMark = PASS_MARK,
): PlacementResult {
  const byLevel = new Map<Level, { correct: number; total: number }>()
  questions.forEach((q, i) => {
    if (!q.level) return
    const s = byLevel.get(q.level) ?? { correct: 0, total: 0 }
    s.total++
    if (answers[i] === q.answer) s.correct++
    byLevel.set(q.level, s)
  })
  const levels = [...byLevel].map(([level, s]) => {
    const percent = Math.floor((100 * s.correct) / s.total)
    return { level, ...s, percent, passed: percent >= passMark }
  })
  const firstFail = levels.find((l) => !l.passed)
  return {
    levels,
    recommended: firstFail?.level ?? levels[levels.length - 1]?.level,
    clearedAll: levels.length > 0 && !firstFail,
  }
}
