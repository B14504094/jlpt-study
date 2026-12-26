/**
 * Mock exams in the format of the JLPT: test sections with their official times,
 * item types in the official order, and a score report per scoring section.
 * The number of questions per item type is this site's own choice (the official
 * pages do not publish one); it is in the guide data (`levels[].mock`).
 * Pure functions: randomness comes from `rng`.
 */
import {
  ITEM_TYPES,
  type CheckpointData,
  type Guide,
  type GrammarPoint,
  type ItemType,
  type Kanji,
  type Level,
  type ListeningFormat,
  type ListeningItem,
  type ReadingFile,
  type ReadingFormat,
  type TestSection,
  type TextSet,
  type VocabItem,
} from '../data/schema.ts'
import {
  contextQuestion,
  kanjiCandidates,
  kanjiReadingQuestion,
  kanjiWritingQuestion,
  paraphraseQuestion,
  usageQuestion,
  wordFormationQuestion,
} from './checkpoint.ts'
import { grammarFillQuestion, grammarOrderQuestion } from './questions.ts'
import { clozeQuestions, listeningQuestion, passageQuestions } from './reading.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { NEVER_SEEN, unseenFirst, type SeenAt } from './seenTexts.ts'
import type { ChoiceQuestion } from './types.ts'

export type GuideLevel = Guide['levels'][number]
export type Skill = Guide['itemTypes'][number]['section']
export type ScoringSection = GuideLevel['scoring'][number]['id']

/** The skill each item type tests (the same as `section` in the guide's item types). */
export const ITEM_SKILL: Record<ItemType, Skill> = {
  kanjiReading: 'vocab',
  orthography: 'vocab',
  wordFormation: 'vocab',
  context: 'vocab',
  paraphrase: 'vocab',
  usage: 'vocab',
  grammarForm: 'grammar',
  sentenceOrder: 'grammar',
  textGrammar: 'grammar',
  readShort: 'reading',
  readMedium: 'reading',
  readLong: 'reading',
  readIntegrated: 'reading',
  readThematic: 'reading',
  readInfo: 'reading',
  listenTask: 'listening',
  listenPoint: 'listening',
  listenSummary: 'listening',
  listenUtterance: 'listening',
  listenQuick: 'listening',
  listenIntegrated: 'listening',
}

/** Item types counted in passages (each passage has one or more questions). */
export const PASSAGE_FORMAT: Partial<Record<ItemType, ReadingFormat | 'cloze'>> = {
  textGrammar: 'cloze',
  readShort: 'short',
  readMedium: 'medium',
  readLong: 'long',
  readIntegrated: 'integrated',
  readThematic: 'thematic',
  readInfo: 'info',
}

export const LISTENING_FORMAT: Partial<Record<ItemType, ListeningFormat>> = {
  listenTask: 'task',
  listenPoint: 'point',
  listenSummary: 'summary',
  listenUtterance: 'utterance',
  listenQuick: 'quick',
  listenIntegrated: 'integrated',
}

/** The timed test section an item type belongs to at a level. */
export function testSectionOf(level: Level, t: ItemType): TestSection {
  const skill = ITEM_SKILL[t]
  if (skill === 'listening') return 'listening'
  if (level === 'N1' || level === 'N2') return 'languageReading'
  return skill === 'vocab' ? 'vocab' : 'grammarReading'
}

/** The scoring section an item type counts towards at a level. */
export function scoringSectionOf(level: Level, t: ItemType): ScoringSection {
  const skill = ITEM_SKILL[t]
  if (skill === 'listening') return 'listening'
  if (level === 'N5' || level === 'N4') return 'languageReading'
  return skill === 'reading' ? 'reading' : 'language'
}

export interface MockContent {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  checkpoint: CheckpointData | null
  reading: ReadingFile | null
  listening: readonly ListeningItem[]
  /** Texts that only exams show, one set for each of the first exams. */
  exams?: readonly TextSet[] | null
  /** Extra practice beside the study path (「再練一組」). */
  more?: TextSet | null
  /** Kanji of this level and the easier ones (readings for the kanji-writing options). */
  kanji?: readonly Kanji[]
}

/** Every text and recording an exam can take, and the exam it was written for (0, 1 …; those of practice come after them). */
function allTexts({ reading, listening, exams, more }: MockContent) {
  const sets = [...(exams ?? []), { passages: reading?.passages ?? [], cloze: reading?.cloze ?? [], items: listening }, ...(more ? [more] : [])]
  const order = new Map((exams ?? []).flatMap((s, i) => [...s.passages, ...s.cloze, ...s.items].map((x) => [x.id, i] as const)))
  return {
    passages: sets.flatMap((s) => s.passages),
    cloze: sets.flatMap((s) => s.cloze),
    items: sets.flatMap((s) => s.items),
    rank: (id: string) => order.get(id) ?? order.size,
  }
}

/**
 * How many units of each item type the content can supply: questions for vocabulary
 * and grammar items, passages for reading and text grammar, recordings for listening.
 */
export function mockSupply(content: MockContent): Record<ItemType, number> {
  const { vocab, grammar, checkpoint } = content
  const texts = allTexts(content)
  const kanjiWords = kanjiCandidates(vocab)
  const out = Object.fromEntries(ITEM_TYPES.map((t) => [t, 0])) as Record<ItemType, number>
  out.kanjiReading = kanjiWords.filter((v) => v.checked?.kr).length
  out.orthography = kanjiWords.filter((v) => v.checked?.kw).length
  out.context = vocab.filter((v) => v.checked?.cx).length
  out.paraphrase = checkpoint?.paraphrase.length ?? 0
  out.usage = checkpoint?.usage?.length ?? 0
  out.wordFormation = checkpoint?.wordFormation?.length ?? 0
  out.grammarForm = grammar.filter((p) => p.fill.length > 0).length
  out.sentenceOrder = grammar.filter((p) => p.order.length > 0).length
  for (const [t, format] of Object.entries(PASSAGE_FORMAT) as [ItemType, ReadingFormat | 'cloze'][]) {
    out[t] = format === 'cloze' ? texts.cloze.length : texts.passages.filter((p) => p.format === format).length
  }
  for (const [t, format] of Object.entries(LISTENING_FORMAT) as [ItemType, ListeningFormat][]) {
    out[t] = texts.items.filter((i) => i.format === format).length
  }
  return out
}

export interface MockPart {
  itemType: ItemType
  questions: ChoiceQuestion[]
}

export interface MockSection {
  id: TestSection
  minutes: number
  parts: MockPart[]
}

/**
 * Build one mock exam. Item types without enough content get fewer questions. The texts and recordings are those the
 * learner has never met (of the sets written for exams first, one set for each exam), then those met longest ago.
 */
export function buildMock(content: MockContent, guide: GuideLevel, rng: Rng, seenAt: SeenAt = NEVER_SEEN): MockSection[] {
  const { level, vocab, grammar, checkpoint } = content
  const all = allTexts(content)
  const usedWords = new Set<string>()
  const usedPoints = new Set<string>()
  const kanjiWords = kanjiCandidates(vocab)

  const fromWords = (pool: readonly VocabItem[], n: number, make: (v: VocabItem) => ChoiceQuestion | undefined) => {
    const out: ChoiceQuestion[] = []
    for (const v of shuffle(pool, rng)) {
      if (out.length >= n) break
      if (usedWords.has(v.id)) continue
      const q = make(v)
      if (!q) continue
      usedWords.add(v.id)
      out.push(q)
    }
    return out
  }
  const fromPoints = (n: number, make: (p: GrammarPoint) => ChoiceQuestion | undefined) => {
    const out: ChoiceQuestion[] = []
    for (const p of shuffle(grammar, rng)) {
      if (out.length >= n) break
      if (usedPoints.has(p.id)) continue
      const q = make(p)
      if (!q) continue
      usedPoints.add(p.id)
      out.push(q)
    }
    return out
  }
  const texts = <T extends { id: string }>(list: readonly T[], n: number) => unseenFirst(list, seenAt, rng, all.rank).slice(0, n)
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)]

  const make = (t: ItemType, n: number): ChoiceQuestion[] => {
    switch (t) {
      case 'kanjiReading':
        return fromWords(kanjiWords, n, (v) => kanjiReadingQuestion(v, rng))
      case 'orthography':
        return fromWords(kanjiWords, n, (v) => kanjiWritingQuestion(v, rng))
      case 'context':
        return fromWords(vocab, n, (v) => contextQuestion(v, rng))
      case 'paraphrase':
        return sample(checkpoint?.paraphrase ?? [], n, rng).map((p) => paraphraseQuestion(p, rng))
      case 'grammarForm':
        return fromPoints(n, (p) => (p.fill.length ? grammarFillQuestion(p, pick(p.fill), rng) : undefined))
      case 'sentenceOrder':
        return fromPoints(n, (p) => (p.order.length ? grammarOrderQuestion(p, pick(p.order), rng) : undefined))
      case 'usage': {
        const byId = new Map(vocab.map((v) => [v.id, v]))
        // A word that already has a question in this exam is not asked again.
        const fresh = (checkpoint?.usage ?? []).filter((u) => !usedWords.has(u.word))
        return sample(fresh, n, rng).map((u) => {
          usedWords.add(u.word)
          return usageQuestion(u, byId.get(u.word), rng)
        })
      }
      case 'wordFormation':
        return sample(checkpoint?.wordFormation ?? [], n, rng).map((w) => wordFormationQuestion(w, rng))
      default: {
        const passage = PASSAGE_FORMAT[t]
        if (passage === 'cloze') return texts(all.cloze, n).flatMap((c) => clozeQuestions(c, rng))
        if (passage) {
          return texts(all.passages.filter((p) => p.format === passage), n).flatMap((p) => passageQuestions(p, rng))
        }
        const format = LISTENING_FORMAT[t]
        return texts(all.items.filter((i) => i.format === format), n).map(listeningQuestion)
      }
    }
  }

  const parts: MockPart[] = ITEM_TYPES.flatMap((t) => {
    const n = guide.mock[t] ?? 0
    if (!n) return []
    const questions = make(t, n).map((q) => ({ ...q, qid: `${t}-${q.qid}`, itemType: t, section: undefined }))
    return questions.length ? [{ itemType: t, questions }] : []
  })
  return guide.sections.map((s) => ({ id: s.id, minutes: s.minutes, parts: parts.filter((p) => testSectionOf(level, p.itemType) === s.id) }))
}

export interface MockScore {
  sections: { id: ScoringSection; correct: number; total: number; max: number; pass: number; score: number; passed: boolean }[]
  parts: { itemType: ItemType; correct: number; total: number }[]
  total: { score: number; max: number; pass: number }
  passed: boolean
  /** Ids behind wrong or unanswered questions. */
  weakIds: string[]
}

/**
 * Estimated scores: each scoring section's range × the share of correct answers.
 * The real test uses scaled scores, so this is only a rough guide.
 */
export function scoreMock(
  level: Level,
  guide: GuideLevel,
  questions: readonly ChoiceQuestion[],
  answers: ReadonlyMap<string, number | null>,
): MockScore {
  const bySection = new Map<ScoringSection, { correct: number; total: number }>()
  const byPart = new Map<ItemType, { correct: number; total: number }>()
  const weak = new Set<string>()
  for (const q of questions) {
    if (!q.itemType) continue
    const right = answers.get(q.qid) === q.answer
    const s = bySection.get(scoringSectionOf(level, q.itemType)) ?? { correct: 0, total: 0 }
    const p = byPart.get(q.itemType) ?? { correct: 0, total: 0 }
    s.total++
    p.total++
    if (right) {
      s.correct++
      p.correct++
    } else for (const id of q.itemIds) weak.add(id)
    bySection.set(scoringSectionOf(level, q.itemType), s)
    byPart.set(q.itemType, p)
  }
  const sections = guide.scoring.map((sc) => {
    const s = bySection.get(sc.id) ?? { correct: 0, total: 0 }
    const score = s.total ? Math.round((sc.max * s.correct) / s.total) : 0
    return { id: sc.id, ...s, max: sc.max, pass: sc.pass, score, passed: score >= sc.pass }
  })
  const totalScore = sections.reduce((n, s) => n + s.score, 0)
  return {
    sections,
    parts: ITEM_TYPES.filter((t) => byPart.has(t)).map((t) => ({ itemType: t, ...byPart.get(t)! })),
    total: { score: totalScore, max: guide.total.max, pass: guide.total.pass },
    passed: totalScore >= guide.total.pass && sections.every((s) => s.passed),
    weakIds: [...weak],
  }
}
