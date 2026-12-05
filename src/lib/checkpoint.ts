/**
 * Checkpoint tests (JLPT-style sections built from one level's content) and
 * the placement test. Pure functions: randomness comes from `rng`.
 */
import { conjCheckpointQuestions } from './conjDrill.ts'
import {
  BLANK,
  type CheckpointData,
  type GrammarPoint,
  type Level,
  type Paraphrase,
  type Usage,
  type VocabItem,
  type WordFormation,
} from '../data/schema.ts'
import {
  KANJI_RE,
  hasKanji,
  parseFurigana,
  replaceRange,
  segsReading,
  segsText,
  splitAt,
  wordFurigana,
  type Seg,
} from './furigana.ts'
import {
  arrange,
  grammarFillQuestion,
  grammarOrderQuestion,
  pickDistractors,
  posGroup,
  vocabMeaningQuestion,
  wordTxt,
} from './questions.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { SECTIONS, ja, type ChoiceQuestion, type McQuestion, type SectionId } from './types.ts'

export const PASS_MARK = 70

export interface LevelContent {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  checkpoint: CheckpointData | null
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

// ---------- reading distractors ----------

const VOICED: Record<string, string> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
}
const UNVOICED: Record<string, string> = Object.fromEntries(Object.entries(VOICED).map(([a, b]) => [b, a]))
const LONG_O = 'おこそとのほもよろごぞどぼぽょ'
const LONG_U = 'うくすつぬふむゆるぐずぶぷゅ'
const DOUBLES = 'かきくけこさしすせそたちつてとぱぴぷぺぽ'
const SWAPS: [string, string][] = [['ょ', 'ゅ'], ['ゅ', 'ょ'], ['じ', 'ち'], ['つ', 'す'], ['し', 'ち'], ['え', 'い'], ['ば', 'ま'], ['な', 'ら']]

/** Plausible wrong readings of a kana string: voicing, vowel length, small っ, look-alike kana. */
export function mutateReading(reading: string): string[] {
  const out = new Set<string>()
  const chars = [...reading]
  const put = (arr: string[]) => {
    const s = arr.join('')
    if (s && s !== reading) out.add(s)
  }
  chars.forEach((ch, i) => {
    const swapVoice = VOICED[ch] ?? UNVOICED[ch]
    if (swapVoice) put([...chars.slice(0, i), swapVoice, ...chars.slice(i + 1)])
    const prev = chars[i - 1]
    // long vowel removed / added
    if (ch === 'う' && prev && (LONG_O.includes(prev) || LONG_U.includes(prev))) put([...chars.slice(0, i), ...chars.slice(i + 1)])
    if ((LONG_O.includes(ch) || LONG_U.includes(ch)) && chars[i + 1] !== 'う' && ch !== 'う') {
      put([...chars.slice(0, i + 1), 'う', ...chars.slice(i + 1)])
    }
    if (ch === 'い' && prev && 'えけせてねへめれげぜでべ'.includes(prev)) put([...chars.slice(0, i), ...chars.slice(i + 1)])
    // small っ removed / added
    if (ch === 'っ') put([...chars.slice(0, i), ...chars.slice(i + 1)])
    if (i > 0 && DOUBLES.includes(ch) && prev !== 'っ' && prev !== 'ん') put([...chars.slice(0, i), 'っ', ...chars.slice(i)])
    if (ch === 'ん' && chars.length > 2) put([...chars.slice(0, i), ...chars.slice(i + 1)])
    for (const [a, b] of SWAPS) if (ch === a) put([...chars.slice(0, i), b, ...chars.slice(i + 1)])
  })
  return [...out]
}

interface Target {
  start: number
  end: number
  before: Seg[]
  mid: Seg[]
  after: Seg[]
}

function findTarget(v: VocabItem): Target | undefined {
  const start = v.example.ja.indexOf(v.example.target)
  if (start < 0) return undefined
  const end = start + v.example.target.length
  return { start, end, ...splitAt(parseFurigana(v.example.furigana), start, end) }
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

export function kanjiReadingQuestion(v: VocabItem, pool: readonly VocabItem[], rng: Rng): McQuestion | undefined {
  const t = findTarget(v)
  if (!t) return undefined
  const rubyIndexes = t.mid.map((s, i) => (s.rt !== undefined ? i : -1)).filter((i) => i >= 0)
  if (rubyIndexes.length === 0) return undefined
  const correct = segsReading(t.mid)
  const wrong = new Set<string>()
  for (const i of shuffle(rubyIndexes, rng)) {
    for (const m of shuffle(mutateReading(t.mid[i].rt!), rng)) {
      const candidate = segsReading(t.mid.map((s, j) => (j === i ? { ...s, rt: m } : s)))
      if (candidate !== correct) wrong.add(candidate)
      if (wrong.size >= 6) break
    }
  }
  // A short reading has few variants: fall back to the same kanji read another way elsewhere in
  // the level (入 → い in 入れる), then to readings of other kanji of the same length.
  if (wrong.size < 3) {
    const i = rubyIndexes[0]
    const seg = t.mid[i]
    const same = new Set<string>()
    const similar = new Set<string>()
    for (const o of pool) {
      if (o.id === v.id) continue
      for (const s of parseFurigana(o.example.furigana)) {
        if (s.rt === undefined || s.rt === seg.rt) continue
        if (s.base === seg.base) same.add(s.rt)
        else if ([...s.base].length === [...seg.base].length && [...s.rt].length === [...seg.rt!].length) similar.add(s.rt)
      }
    }
    for (const r of [...shuffle([...same], rng), ...shuffle([...similar], rng)]) {
      if (wrong.size >= 3) break
      const candidate = segsReading(t.mid.map((s, j) => (j === i ? { ...s, rt: r } : s)))
      if (candidate !== correct) wrong.add(candidate)
    }
  }
  if (wrong.size < 3) return undefined
  const arranged = arrange(correct, sample([...wrong], 3, rng), rng)
  return {
    kind: 'mc',
    qid: `kr-${v.id}`,
    variant: 'kanjiRead',
    section: 'kanjiReading',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'nofuri' }),
    options: arranged.options.map((o) => ja(o)),
    answer: arranged.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

export function kanjiWritingQuestion(
  v: VocabItem,
  kanjiPool: readonly string[],
  sameReading: ReadonlyMap<string, string[]>,
  rng: Rng,
): McQuestion | undefined {
  const t = findTarget(v)
  if (!t) return undefined
  const surface = segsText(t.mid)
  const positions = [...surface].map((c, i) => (KANJI_RE.test(c) ? i : -1)).filter((i) => i >= 0)
  if (positions.length === 0 || kanjiPool.length < 8) return undefined
  // Reading of each single-kanji ruby group, so homophone kanji can be offered first.
  const readingAt = new Map<number, string>()
  let offset = 0
  for (const s of t.mid) {
    if (s.rt !== undefined && [...s.base].length === 1) readingAt.set(offset, s.rt)
    offset += [...s.base].length
  }
  const wrong = new Set<string>()
  let guard = 0
  while (wrong.size < 3 && guard++ < 200) {
    const pos = positions[Math.floor(rng() * positions.length)]
    const chars = [...surface]
    const homophones = (sameReading.get(readingAt.get(pos) ?? '') ?? []).filter((k) => k !== chars[pos])
    const source = homophones.length && rng() < 0.7 ? homophones : kanjiPool
    const replacement = source[Math.floor(rng() * source.length)]
    if (replacement === chars[pos]) continue
    chars[pos] = replacement
    wrong.add(chars.join(''))
  }
  if (wrong.size < 3) return undefined
  const arranged = arrange(surface, [...wrong], rng)
  return {
    kind: 'mc',
    qid: `kw-${v.id}`,
    variant: 'kanjiWrite',
    section: 'kanjiWriting',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'kana' }),
    options: arranged.options.map((o) => ja(o)),
    answer: arranged.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/** kana reading → kanji that are read that way on their own somewhere in the level's examples. */
export function homophoneKanji(vocab: readonly VocabItem[]): Map<string, string[]> {
  const map = new Map<string, Set<string>>()
  for (const v of vocab) {
    for (const s of parseFurigana(v.example.furigana)) {
      if (s.rt === undefined || [...s.base].length !== 1) continue
      const set = map.get(s.rt) ?? new Set<string>()
      set.add(s.base)
      map.set(s.rt, set)
    }
  }
  return new Map([...map].map(([k, v]) => [k, [...v]]))
}

export function contextQuestion(v: VocabItem, pool: readonly VocabItem[], rng: Rng): McQuestion | undefined {
  const bare = v.word.replace(/〜/g, '')
  if (v.example.target !== bare) return undefined
  const group = posGroup(v.pos)
  if (group === 'other' || v.word.includes('〜')) return undefined
  const t = findTarget(v)
  // The blank must cover exactly the word: not a larger furigana group such as {三万円|さんまんえん} for 万.
  if (!t || segsText(t.mid) !== v.example.target) return undefined
  const distractors = pickDistractors(v, pool, 3, rng, { differentTopic: true })
  if (distractors.length < 3) return undefined
  const arranged = arrange(v, distractors, rng)
  return {
    kind: 'mc',
    qid: `cx-${v.id}`,
    variant: 'context',
    section: 'context',
    itemIds: [v.id],
    prompt: ja(replaceRange(v.example.furigana, t.start, t.end, BLANK)),
    options: arranged.options.map((o) => wordTxt(o)),
    answer: arranged.answer,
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

/** Build one checkpoint test from a level's content. */
export function buildCheckpoint(content: LevelContent, rng: Rng, counts: SectionCounts = DEFAULT_COUNTS): ChoiceQuestion[] {
  const { vocab, grammar, checkpoint } = content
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
  take(kanjiWords, counts.kanjiReading, (v) => kanjiReadingQuestion(v, vocab, rng))

  const kanjiPool = [...kanjiCounts(vocab).keys()]
  const homophones = homophoneKanji(vocab)
  take(kanjiWords, counts.kanjiWriting, (v) => kanjiWritingQuestion(v, kanjiPool, homophones, rng))

  for (const w of sample(checkpoint?.wordFormation ?? [], counts.wordFormation, rng)) out.push(wordFormationQuestion(w, rng))

  take(vocab, counts.context, (v) => contextQuestion(v, vocab, rng))

  for (const p of sample(checkpoint?.paraphrase ?? [], counts.paraphrase, rng)) out.push(paraphraseQuestion(p, rng))

  const byId = new Map(vocab.map((v) => [v.id, v]))
  for (const u of sample(checkpoint?.usage ?? [], counts.usage, rng)) out.push(usageQuestion(u, byId.get(u.word), rng))

  const fills = shuffle(grammar.flatMap((p) => p.fill.map((f) => ({ p, f }))), rng)
  const seenPoints = new Set<string>()
  for (const { p, f } of fills) {
    if (seenPoints.size >= counts.grammar) break
    if (seenPoints.has(p.id)) continue
    seenPoints.add(p.id)
    out.push({ ...grammarFillQuestion(p, f, rng), section: 'grammar' })
  }

  // Conjugation: the basic forms at N5, every form from N4 on.
  out.push(...conjCheckpointQuestions(vocab, content.level, counts.conjugation, rng))

  const orders = shuffle(grammar.flatMap((p) => p.order.map((o) => ({ p, o }))), rng)
  const orderPoints = new Set<string>()
  for (const { p, o } of orders) {
    if (orderPoints.size >= counts.order) break
    if (orderPoints.has(p.id) || seenPoints.has(p.id)) continue
    orderPoints.add(p.id)
    out.push({ ...grammarOrderQuestion(p, o, rng), section: 'order' })
  }

  for (const passage of sample(checkpoint?.passages ?? [], counts.reading, rng)) {
    passage.questions.forEach((q, i) => {
      const o = shuffledOptions(q.options, q.answer, rng)
      out.push({
        kind: 'mc',
        qid: `${passage.id}-${i}`,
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

export interface CheckpointResult {
  total: number
  correct: number
  /** 0–100, rounded down. */
  percent: number
  passed: boolean
  sections: SectionScore[]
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
  let correct = 0
  questions.forEach((q, i) => {
    const id = q.section ?? 'grammar'
    const s = sections.get(id) ?? { id, correct: 0, total: 0 }
    s.total++
    if (answers[i] === q.answer) {
      s.correct++
      correct++
    } else for (const item of q.itemIds) weak.add(item)
    sections.set(id, s)
  })
  const total = questions.length
  const percent = total === 0 ? 0 : Math.floor((correct / total) * 100)
  return {
    total,
    correct,
    percent,
    passed: total > 0 && percent >= passMark,
    sections: SECTIONS.filter((id) => sections.has(id)).map((id) => sections.get(id)!),
    weakIds: [...weak],
  }
}

// ---------- placement ----------

export const PLACEMENT_PER_LEVEL = 10

/** A short mixed quiz per level, easiest level first. */
export function buildPlacement(levels: readonly LevelContent[], rng: Rng, perLevel = PLACEMENT_PER_LEVEL): ChoiceQuestion[] {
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
      const q = kanjiReadingQuestion(v, content.vocab, rng)
      if (q) {
        qs.push(q)
        used.add(v.id)
      }
    }
    for (const v of shuffle(content.vocab, rng)) {
      if (qs.length >= nKanji + nVocab) break
      if (!used.has(v.id)) qs.push(vocabMeaningQuestion(v, content.vocab, 'ja2m', rng))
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
    const percent = Math.floor((s.correct / s.total) * 100)
    return { level, ...s, percent, passed: percent >= passMark }
  })
  const firstFail = levels.find((l) => !l.passed)
  return {
    levels,
    recommended: firstFail?.level ?? levels[levels.length - 1]?.level,
    clearedAll: levels.length > 0 && !firstFail,
  }
}
