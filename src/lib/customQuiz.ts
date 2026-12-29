/**
 * Custom quiz (自訂測驗): the learner picks sources (lessons, topics, conjugation forms, reading and
 * listening sets, their mistakes or due cards), the question types and the size, and gets a quiz
 * spread evenly over the sources. Pure functions: all randomness comes from the seed, so a shared
 * link (selection + seed) gives a friend exactly the same questions, for any size. New quizzes are planned in
 * quizDeck.ts, which makes the questions in chunks as they are reached; `buildQuiz` below makes a short quiz at once
 * (path reviews, and links from before the long quizzes).
 *
 * Taught before use: every question is made only from what the path has taught by its source's
 * step. A word question's wrong options are words of the same or earlier lessons, a kanji
 * question uses only words and kanji taught by then, a conjugation question only words taught
 * before the level's drill step (or at an easier level). The authored questions (grammar, topics,
 * reading, listening) are checked for this by `npm run validate`.
 */
import type { Cloze, ConjLessonId, Drill, GrammarPoint, Kanji, Level, ListeningItem, PathFile, PathStep, ReadingFile, StrokeFile, TopicFile, TopicId, VocabItem } from '../data/schema.ts'
import { newGrammarLessons } from '../data/movedIds.ts'
import { DRILL_KINDS, LEVELS, TOPICS } from '../data/schema.ts'
import { VERB_FORMS, isVerbGroup, type AdjForm, type VerbForm } from './conjugate.ts'
import {
  DRILL_ADJ_FORMS,
  GROUP_KEY,
  checkpointVerbForms,
  conjGroupQuestion,
  conjId,
  conjMcQuestion,
  conjTypeQuestion,
  drillAnswer,
  drillable,
  isConjItem,
  parseConjId,
  representatives,
  type ConjTarget,
} from './conjDrill.ts'
import { lessonForms, lessonOfForm } from './conjLessons.ts'
import { drillQuestion } from './drills.ts'
import { fnv } from './fnv.ts'
import { KANJI_RE, hasKanji } from './furigana.ts'
import { readingWords, type AskedWords, kanjiFillQuestion, kanjiInWordReadingQuestion, kanjiInWordWritingQuestion, kanjiMeaningQuestion, kanjiOwnReadingQuestion, kanjiTypedReadingQuestion } from './kanjiDrill.ts'
import { kanjiWriteQuestion, partsQuestion, type KanjiParts } from './kanjiPractice.ts'
import { pathStepKey, scoreOf, type Score, type Tally } from './path.ts'
import {
  canTypeReading,
  grammarFillQuestion,
  grammarOrderQuestion,
  grammarPatternQuestion,
  vocabListenQuestion,
  vocabMeaningQuestion,
  vocabTypeQuestion,
} from './questions.ts'
import { clozeQuestions, listeningQuestion, passageQuestions } from './reading.ts'
import { mulberry32, shuffle, type Rng } from './rng.ts'
import { topicOfQuizId } from './dataScope.ts'
import { kanjiLessons, meaningKnown, readingsOnly, type Reader } from './readerPath.ts'
import { falseFriend, kanjiKindFits, patternFits, vocabKindFits } from './readerRules.ts'
import { quizQuestion, quizRefs, type QuizRef } from './topicDrill.ts'
import { topicFor } from './topicReader.ts'
import type { Question } from './types.ts'
import { NUMBER_KINDS, isNumberId, lessonCtx, levelCtx, numberQuestion, replyQuestion, type StepCtx } from './practiceGen.ts'
import { genEnv, grammarQuestionOf, vocabQuestionOf, type GrammarKind, type VocabKind } from './practiceSession.ts'
import { mixBy, practiceType, type PracticeType } from './practiceTypes.ts'

export { fnv }

// ---------- question types ----------

export const QTYPES = [
  'meaning',
  'kanjiReading',
  'kanjiWriting',
  'context',
  'wordListen',
  'typedReading',
  'grammarFill',
  'order',
  'pattern',
  'kanji',
  'topic',
  'conjChoice',
  'conjTyped',
  'reading',
  'listening',
  'dictation',
  'odd',
  'synonym',
  'minimalPair',
  'typedCloze',
  'build',
  'spot',
  'transform',
  'reply',
  'numbers',
  'parts',
  'write',
  // The written questions of the lessons (lib/drills.ts).
  'mistake',
  'similar',
  'usage',
  'partner',
  'sameKanji',
  'life',
] as const
export type QType = (typeof QTYPES)[number]

/** Types answered by typing, tapping pieces or drawing (graded at the end in Test mode, like the others). */
export const TYPED: ReadonlySet<QType> = new Set(['typedReading', 'conjTyped', 'dictation', 'typedCloze', 'build', 'spot', 'transform', 'numbers', 'parts', 'write'])
/** Types that need the device's Japanese voice to be heard (without one the text is shown). */
export const NEEDS_VOICE: ReadonlySet<QType> = new Set(['wordListen', 'dictation', 'minimalPair', 'numbers'])

/** The practice kind of a quiz type (practiceTypes.ts), for the Settings switches. */
export function practiceKindOf(t: QType): PracticeType {
  switch (t) {
    case 'wordListen':
      return 'listen'
    case 'grammarFill':
      return 'fill'
    case 'conjChoice':
    case 'conjTyped':
      return 'conj'
    default:
      return t
  }
}

// ---------- sources ----------

export const SOURCE_KINDS = ['vocab', 'grammar', 'kanji', 'topic', 'conj', 'reading', 'listening'] as const
export type SourceKind = (typeof SOURCE_KINDS)[number]

/** The learner's own lists. A quiz that is run or shared carries the item ids behind them (`lists`). */
export const PERSONAL = ['mistakes', 'due'] as const
export type Personal = (typeof PERSONAL)[number]
export const isPersonal = (key: string): key is Personal => (PERSONAL as readonly string[]).includes(key)

export interface SourceRef {
  kind: SourceKind
  level: Level
  /** Lesson number, topic id, conjugation form or reading / listening format. */
  id: string
}

export function sourceKey(s: SourceRef): string {
  return `${s.kind}:${s.level}:${s.id}`
}

export function parseSource(key: string): SourceRef | undefined {
  const [kind, level, ...rest] = key.split(':')
  const id = rest.join(':')
  if (!(SOURCE_KINDS as readonly string[]).includes(kind) || !(LEVELS as readonly string[]).includes(level) || !id) return undefined
  return { kind: kind as SourceKind, level: level as Level, id }
}

/** Types a source can give. (用法 is asked from N4 on, as in the exam.) */
export function sourceTypes(kind: SourceKind | 'item', level?: Level): readonly QType[] {
  const written = DRILL_KINDS.filter((k) => k !== 'usage' || level !== 'N5')
  switch (kind) {
    case 'vocab':
      return [...VOCAB_QTYPES, ...written]
    case 'grammar':
      return [...GRAMMAR_QTYPES, ...written]
    case 'kanji':
      return ['kanjiReading', 'kanjiWriting', 'kanji', 'parts', 'write']
    case 'topic':
      return ['topic', 'numbers']
    case 'conj':
      return ['conjChoice', 'conjTyped']
    case 'reading':
      return ['reading']
    case 'listening':
      return ['listening', 'reply']
    case 'item':
      return [...VOCAB_QTYPES, ...GRAMMAR_QTYPES, 'kanji', 'parts', 'write', 'topic', 'conjChoice', 'conjTyped', 'listening', 'reply', 'numbers']
  }
}

/**
 * Conjugation sources of a level: the forms of its checkpoint (and of its path lessons or drill step), every
 * adjective form, and at N5 the verb groups.
 */
export function conjFormsAt(level: Level): ConjTarget[] {
  return [
    ...(level === 'N5' ? [GROUP_KEY as ConjTarget] : []),
    ...checkpointVerbForms(level),
    ...DRILL_ADJ_FORMS.filter((f) => !(VERB_FORMS as readonly string[]).includes(f)),
  ]
}

/** The path step that teaches a conjugation source: the level's lesson for the form, or its drill step. */
export function conjStepKey(level: Level, form: ConjTarget, path?: PathFile | null): string {
  const lesson = conjLessonIn(level, form, path)
  return lesson ? `conjugation:${lesson}` : 'conjugation'
}

/** The lesson step that teaches `form`, when the level's path has one (else the form belongs to the drill step). */
export function conjLessonIn(level: Level, form: ConjTarget, path?: PathFile | null): ConjLessonId | undefined {
  const lesson = lessonOfForm(level, form)
  if (!lesson || path === undefined) return lesson
  return path?.stages.some((s) => s.steps.some((x) => x.kind === 'conjugation' && x.lesson === lesson)) ? lesson : undefined
}

const sourceOrder = (key: string): number[] => {
  const s = parseSource(key)
  if (!s) return [-1, PERSONAL.indexOf(key as Personal)]
  const n = Number(s.id)
  return [LEVELS.indexOf(s.level), SOURCE_KINDS.indexOf(s.kind), Number.isFinite(n) ? n : 0]
}

/** Sources in a fixed order (level, kind, lesson), so the same selection always samples the same way. */
export function canonicalSources(keys: readonly string[]): string[] {
  const valid = [...new Set(keys)].filter((k) => parseSource(k) || isPersonal(k))
  return valid.sort((a, b) => {
    const x = sourceOrder(a)
    const y = sourceOrder(b)
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] ?? 0) - (y[i] ?? 0)
      if (d) return d
    }
    return a < b ? -1 : a > b ? 1 : 0
  })
}

// ---------- config ----------

export type QuizMode = 'practice' | 'test'
export type QuizOrder = 'mixed' | 'grouped'

/** How many questions: a number, or everything the sources have, each once. */
export type QuizCount = number | 'all'

/** `endless` is what the first long quizzes had for "until the learner stops": such links and saves go through all once. */
export const asCount = <T>(count: T | 'endless'): T | 'all' => (count === 'endless' ? 'all' : (count as T))

export interface QuizConfig {
  /** Source keys (`vocab:N5:3` …), `mistakes` and `due`. */
  sources: string[]
  /** The item ids behind `mistakes` and `due`, frozen when the quiz is run or shared. */
  lists?: Partial<Record<Personal, string[]>>
  types: QType[]
  count: QuizCount
  order: QuizOrder
  mode: QuizMode
  /** Test mode countdown for the whole quiz, in minutes; none when 0 or undefined. */
  minutes?: number
  /** Test mode countdown for each question, in seconds (instead of `minutes`). */
  perQuestion?: number
  /**
   * 3: planned by quizDeck.ts. 2: also, before the rules for readers of Chinese and the few verbs of each kind; without
   * it the quiz is from before the long quizzes. Those keep their old questions, but for the ones not asked any more.
   */
  v?: 2 | 3
  /** Conjugation: every verb and adjective taught, instead of a few of each kind. */
  allVerbs?: boolean
  /** The learner's mistakes and due cards do not come first: last when sorted by source (new quizzes since 2026-12-29). */
  personalLater?: boolean
  /** Whose questions these are (QuizContent.reader), frozen when the quiz is run or shared. */
  reader?: Reader
  /**
   * The questions of a quiz with a number of them (`v` 3), when some of its sources' were asked before: `PICK_WIDTH`
   * characters each, a hash of the item and the type (quizDeck.ts: pickUnseen).
   */
  pick?: string
}
/** 5 characters for the item, 1 for the type. */
export const PICK_WIDTH = 6
/** Above this many questions a link would get too long. */
export const PICK_MAX = 200
export const isPick = (x: string) => x.length > 0 && x.length % PICK_WIDTH === 0 && x.length <= PICK_WIDTH * PICK_MAX && /^[0-9a-z]+$/.test(x)

export const COUNT_CHOICES = [10, 20, 50, 100, 200, 500] as const
/** Only to refuse nonsense in a link or a save: above everything the app has. */
export const MAX_COUNT = 100_000
/** The most `buildQuiz` makes, and an old link can ask for. */
export const SHORT_MAX = 200
export const MAX_MINUTES = 200_000
export const SECONDS_CHOICES = [10, 20, 30, 45, 60, 90, 120] as const
export const MAX_SECONDS = 600

/** Types that can be asked in this mode: every type, in either (Test mode grades the typed ones at the end too). */
export function typesForMode(types: readonly QType[], _mode: QuizMode): QType[] {
  return [...types]
}

// ---------- content ----------

/** What the sampler needs: the levels and topics the sources come from. */
export interface QuizContent {
  levels: ReadonlyMap<Level, QuizLevel>
  topics: ReadonlyMap<TopicId, TopicFile>
  /** The words of the lessons loaded, by id, and those that questions of these lessons are about. */
  words: ReadonlyMap<string, VocabItem>
  /** Grammar points of other lessons that written questions of these lessons are about. */
  points?: readonly GrammarPoint[]
  /** The words under the kanji, by id: what a question on a kanji uses of them. Without it they are in `words`. */
  under?: ReadonlyMap<string, VocabItem>
  /** The written questions of the lessons asked about, by source key (`vocab:N5:3`). */
  drills?: ReadonlyMap<string, readonly Drill[]>
  /** Kanji parts (building a kanji) and the strokes of the kanji asked about (tracing), when loaded. */
  parts?: KanjiParts
  strokes?: StrokeFile
  /**
   * The verbs and adjectives of the easier levels a conjugation source needs (all it uses of them): those levels
   * are not loaded whole. A level in `levels` is used from there.
   */
  easierVocab?: ReadonlyMap<Level, readonly VocabItem[]>
  /** Whose questions (lib/readerPath.ts): a reader of Chinese gets no meaning questions on kanji they know. */
  reader?: Reader
  /** The rules of an old quiz (`v` 2 or none): which questions it had when it was made. */
  legacy?: boolean
  /** QuizConfig.allVerbs. */
  allVerbs?: boolean
  /** A path review for a reader of Chinese: a kanji lesson is only its kanji that differ from Chinese, as on the path. */
  pathReview?: boolean
}

export interface QuizLevel {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  kanji: readonly Kanji[]
  reading: Pick<ReadingFile, 'passages' | 'cloze'> | null
  listening: readonly ListeningItem[]
  path: PathFile | null
}

/** Where each step sits in a level's path (step key → index). */
const stepIndexCache = new WeakMap<QuizLevel, Map<string, number>>()
function stepIndex(data: QuizLevel): Map<string, number> {
  let m = stepIndexCache.get(data)
  if (!m) {
    m = new Map()
    let i = 0
    for (const stage of data.path?.stages ?? []) for (const step of stage.steps) m.set(pathStepKey(step), i++)
    stepIndexCache.set(data, m)
  }
  return m
}

/**
 * Position of a step in the level's path. A level without a path (or a step it lacks) falls back to
 * lesson order, with topics, the drill and the skills after every lesson.
 */
export function stepPosition(data: QuizLevel, key: string): number {
  const at = stepIndex(data).get(key)
  if (at !== undefined) return at
  const [kind, n] = key.split(':')
  const lesson = Number(n)
  if ((kind === 'vocab' || kind === 'grammar' || kind === 'kanji') && Number.isFinite(lesson)) return 100_000 + lesson
  return 1_000_000
}

const levelRank = (l: Level) => LEVELS.indexOf(l)

/** Words of a level taught at or before the step at `pos` (by their vocabulary lesson's place in the path). */
export function wordsTaughtBy(data: QuizLevel, pos: number, inclusive = true): VocabItem[] {
  return data.vocab.filter((v) => {
    const p = stepPosition(data, `vocab:${v.lesson}`)
    return inclusive ? p <= pos : p < pos
  })
}

/** Is this word (from any level) taught by the step at `pos` of `level`? Easier levels count as taught. */
export function wordTaught(content: QuizContent, word: Pick<VocabItem, 'level' | 'lesson'>, level: Level, pos: number): boolean {
  if (levelRank(word.level) < levelRank(level)) return true
  if (word.level !== level) return false
  const data = content.levels.get(level)
  return !!data && stepPosition(data, `vocab:${word.lesson}`) <= pos
}

// ---------- units: one question each ----------

/** One thing to ask about (a word, a grammar point, a kanji, a topic question …), with the types it can be asked as. */
export interface Unit {
  /** Unique across a quiz: the same word from two sources is asked once. */
  key: string
  source: string
  types: readonly QType[]
  /** The type to ask it as whenever that type is chosen: the meaning of a false friend. */
  prefer?: QType
  /** `asked`: words whose reading another question of the quiz asks (`readingsApart`). */
  make: (type: QType, rng: Rng, asked?: AskedWords) => Question | undefined
  /** Kanji: the words it can ask the reading of. Words: itself, when a question can ask its reading. */
  reads?: () => readonly string[]
}

const VOCAB_QTYPES: readonly QType[] = ['meaning', 'kanjiReading', 'kanjiWriting', 'context', 'wordListen', 'typedReading', 'dictation', 'odd', 'synonym', 'minimalPair', 'typedCloze']
const GRAMMAR_QTYPES: readonly QType[] = ['grammarFill', 'order', 'pattern', 'build', 'spot', 'typedCloze', 'transform', 'dictation']

/** The step of a lesson as the practice generators see it: this level up to the step, and every easier level. */
function stepCtx(content: QuizContent, data: QuizLevel, key: string): StepCtx {
  const easier = [...content.levels.values()].filter((d) => levelRank(d.level) < levelRank(data.level))
  // A level without a path: the whole level counts as taught (as the lesson order does above).
  return data.path ? lessonCtx(data, key.split(':')[0], key.split(':')[1], easier) : levelCtx(data, easier)
}

const VOCAB_KIND: Partial<Record<QType, VocabKind>> = {
  dictation: 'dictation',
  odd: 'odd',
  synonym: 'synonym',
  minimalPair: 'minimalPair',
  typedCloze: 'typedCloze',
  kanjiReading: 'kanjiReading',
  kanjiWriting: 'kanjiWriting',
  context: 'context',
}

/** The exam's word questions need a word in kanji (漢字読み, 表記) or an example sentence with the word itself (文脈規定). */
function examFormatFits(v: VocabItem, t: QType): boolean {
  if (t === 'kanjiReading' || t === 'kanjiWriting') return KANJI_RE.test(v.word)
  if (t === 'context') return !v.word.includes('〜') && v.example.target === v.word
  return true
}

function vocabUnit(v: VocabItem, source: string, content: Pick<QuizContent, 'reader' | 'legacy'>): Unit {
  const { legacy } = content
  const reader = legacy ? undefined : content.reader
  const types = VOCAB_QTYPES.filter((t) => (t !== 'typedReading' || canTypeReading(v)) && (examFormatFits(v, t) || (reader === 'chinese' && !!v.checked?.ax?.[t === 'context' ? 'fill' : 'read'] && (t === 'context' || t === 'kanjiReading'))))
  return {
    key: v.id,
    source,
    // A reader of Chinese gets nothing they can answer without Japanese (the old rule: no meaning when it is the same).
    types: legacy ? types.filter((t) => t !== 'meaning' || content.reader !== 'chinese' || v.zh !== 'same') : types.filter((t) => vocabKindFits(t, v, reader)),
    ...(falseFriend(v, reader) && { prefer: 'meaning' as const }),
    reads: () => (hasKanji(v.word) ? [v.word] : []),
    make: (type, rng) => {
      if (type === 'meaning') return vocabMeaningQuestion(v, rng() < 0.5 ? 'ja2m' : 'm2ja', rng, reader)
      if (type === 'wordListen') return vocabListenQuestion(v, rng)
      if (type === 'typedReading' && canTypeReading(v)) return vocabTypeQuestion(v)
      const kind = VOCAB_KIND[type]
      return kind && vocabQuestionOf(kind, v, rng, reader)
    },
  }
}

const GRAMMAR_KIND: Partial<Record<QType, GrammarKind>> = { build: 'build', spot: 'spot', typedCloze: 'typedCloze', transform: 'transform', dictation: 'dictation' }

function grammarUnit(p: GrammarPoint, data: QuizLevel, content: QuizContent, source: string): Unit {
  const types: QType[] = []
  if (p.fill.length) types.push('grammarFill', 'spot', 'typedCloze')
  if (p.order.length) types.push('order', 'build')
  if (p.checked?.pattern && (content.legacy || patternFits(p, content.reader))) types.push('pattern')
  types.push('transform', 'dictation')
  const env = () => genEnv(stepCtx(content, data, `grammar:${p.lesson}`))
  return {
    key: p.id,
    source,
    types,
    make: (type, rng) => {
      if (type === 'grammarFill' && p.fill.length) return grammarFillQuestion(p, p.fill[Math.floor(rng() * p.fill.length)], rng)
      if (type === 'order' && p.order.length) return grammarOrderQuestion(p, p.order[Math.floor(rng() * p.order.length)], rng)
      if (type === 'pattern') return grammarPatternQuestion(p, rng)
      const kind = GRAMMAR_KIND[type]
      return kind && grammarQuestionOf(kind, p, env(), rng)
    },
  }
}

/** Numbers by ear (the numbers topic): one unit per kind, at the topic's level. */
function numberUnits(level: Level, source: string): Unit[] {
  return NUMBER_KINDS.map((kind) => ({ key: `num:${kind}`, source, types: ['numbers'] as const, make: (_t: QType, rng: Rng) => numberQuestion(kind, level, rng) }))
}

/**
 * The words a kanji question may show: its own words that are taught by this kanji lesson (easier levels count), and
 * the word of its missing-kanji question. Only these: a map of every word of the level for each kanji took most of
 * the time of counting a big quiz.
 */
function kanjiWords(k: Kanji, data: QuizLevel, content: QuizContent): Map<string, VocabItem> {
  const pos = stepPosition(data, `kanji:${k.lesson}`)
  const taught = new Map<string, VocabItem>()
  const words = content.under ?? content.words
  for (const id of k.compounds) {
    const v = words.get(id)
    if (v && wordTaught(content, v, data.level, pos)) taught.set(id, v)
  }
  const fill = k.checked?.fill && words.get(k.checked.fill.id)
  if (fill?.level === data.level && wordTaught(content, fill, data.level, pos)) taught.set(fill.id, fill)
  return taught
}

function kanjiUnit(k: Kanji, data: QuizLevel, content: QuizContent, source: string): Unit {
  let words: Map<string, VocabItem> | undefined
  const { parts, strokes } = content
  const reader = content.reader ?? 'other'
  const { legacy } = content
  const rules = legacy ? 'other' : reader
  // A reader of Chinese: only the readings of a kanji that is the same in Chinese; a kanji in another form also
  // its Japanese spelling and handwriting. Every other kanji gets every kind.
  const types: QType[] = readingsOnly(k, reader)
    ? ['kanjiReading']
    : meaningKnown(k, reader)
      ? ['kanjiReading', 'kanjiWriting', ...(strokes?.[k.char] ? (['write'] as const) : [])]
      : ['kanjiReading', 'kanjiWriting', 'kanji', ...(parts?.[k.char] ? (['parts'] as const) : []), ...(strokes?.[k.char] ? (['write'] as const) : [])]
  return {
    key: k.id,
    source,
    types,
    reads: () => readingWords(k, (words ??= kanjiWords(k, data, content))),
    make: (type, rng, asked) => {
      const taught = (words ??= kanjiWords(k, data, content))
      if (type === 'parts') return parts && partsQuestion(k, parts, rng)
      if (type === 'write') return strokes && kanjiWriteQuestion(k, strokes)
      // The exam's 漢字読み and 表記, on a word with the kanji taught by this lesson.
      if (type === 'kanjiReading') return kanjiInWordReadingQuestion(k, taught, rng, asked) ?? (!legacy || meaningKnown(k, reader) ? kanjiOwnReadingQuestion(k, rng) ?? kanjiTypedReadingQuestion(k) : undefined)
      if (type === 'kanjiWriting') return kanjiInWordWritingQuestion(k, taught, rng, rules)
      const r = rng()
      const inWord =
        r < 0.35
          ? kanjiInWordReadingQuestion(k, taught, rng, asked)
          : r < 0.6
            ? kanjiInWordWritingQuestion(k, taught, rng, rules)
            : r < 0.8 && kanjiKindFits('f', k, rules)
              ? kanjiFillQuestion(k, taught, rng)
              : undefined
      return inWord ?? (kanjiKindFits('m', k, rules) ? kanjiMeaningQuestion(k, rng) : undefined) ?? kanjiOwnReadingQuestion(k, rng) ?? (legacy ? undefined : kanjiTypedReadingQuestion(k))
    },
  }
}

/** The written questions of a lesson: each is asked once, as its own kind. */
const drillUnits = (content: QuizContent, source: string): Unit[] =>
  (content.drills?.get(source) ?? []).map((d) => ({ key: d.id, source, types: [d.kind], make: (_t, rng) => drillQuestion(d, rng) }))

function topicUnit(ref: QuizRef, source: string): Unit {
  return { key: ref.quiz.id, source, types: ['topic'], make: (_t, rng) => quizQuestion(ref, rng) }
}

/** The words of every easier level, in level order: from the loaded levels, or the verbs and adjectives loaded for conjugation. */
function easierWords(content: QuizContent, level: Level): VocabItem[] {
  return LEVELS.filter((l) => levelRank(l) < levelRank(level)).flatMap((l) => content.levels.get(l)?.vocab ?? content.easierVocab?.get(l) ?? [])
}

/** Drillable words for a conjugation source: easier levels, and this level's lessons before the step teaching it. */
function conjWords(content: QuizContent, level: Level, form: ConjTarget): VocabItem[] {
  const out = easierWords(content, level)
  const data = content.levels.get(level)
  if (data) out.push(...wordsTaughtBy(data, stepPosition(data, conjStepKey(level, form, data.path ?? null)), false))
  return out.filter((v) => drillable(v))
}

/** The words a conjugation lesson may use: every easier level's, and this level's taught before the lesson's step. */
export function taughtBefore(content: QuizContent, level: Level, lesson: ConjLessonId): VocabItem[] {
  const out = easierWords(content, level)
  const data = content.levels.get(level)
  if (data) out.push(...wordsTaughtBy(data, stepPosition(data, `conjugation:${lesson}`), false))
  // Easier levels first, then this level in lesson order: the everyday words come up first in the examples.
  return out.sort((a, b) => levelRank(a.level) - levelRank(b.level) || a.lesson - b.lesson)
}

function conjUnit(v: VocabItem, form: ConjTarget, source: string): Unit | undefined {
  if (form === GROUP_KEY) {
    const c = drillable(v, 'verb')
    const q = c && isVerbGroup(c.group) ? conjGroupQuestion(v, c) : undefined
    return q && c ? { key: conjId(v.id, GROUP_KEY), source, types: ['conjChoice'], make: () => conjGroupQuestion(v, c)! } : undefined
  }
  const c = drillable(v)
  if (!c || !drillAnswer(c, form)) return undefined
  return {
    key: conjId(v.id, form),
    source,
    types: ['conjChoice', 'conjTyped'],
    make: (type, rng) => (type === 'conjTyped' ? conjTypeQuestion(v, c, form) : conjMcQuestion(v, c, form, rng)),
  }
}

const isVerbForm = (f: string): f is VerbForm => (VERB_FORMS as readonly string[]).includes(f)

function conjUnits(content: QuizContent, level: Level, form: ConjTarget, source: string): Unit[] {
  // A few words of each kind, the level's own first: 300 nouns with する are one verb.
  const levels = LEVELS.filter((l) => levelRank(l) <= levelRank(level)).reverse()
  const some = (vs: readonly VocabItem[]) => {
    if (content.legacy || content.allVerbs) return vs
    const entries = vs.flatMap((v) => {
      const c = drillable(v, form === GROUP_KEY ? 'verb' : 'any')
      return c ? [{ v, c }] : []
    })
    return representatives(entries, form, level, levels).map((e) => e.v)
  }
  if (form === GROUP_KEY) return some(conjWords(content, level, form)).map((v) => conjUnit(v, form, source)).filter((u): u is Unit => !!u)
  const words = conjWords(content, level, form).filter((v) => {
    const c = drillable(v)!
    // A verb form needs a verb, an adjective form an adjective (the forms named alike, such as te, are asked of both).
    const verb = c.group === 1 || c.group === 2 || c.group === 3
    return verb ? isVerbForm(form) : (DRILL_ADJ_FORMS as readonly string[]).includes(form as AdjForm)
  })
  return some(words).map((v) => conjUnit(v, form, source)).filter((u): u is Unit => !!u)
}

function readingUnits(data: QuizLevel, format: string, source: string): Unit[] {
  if (!data.reading) return []
  if (format === 'cloze') {
    return data.reading.cloze.flatMap((c: Cloze) =>
      c.blanks.map((_, i) => ({
        key: `${c.id}#${i + 1}`,
        source,
        types: ['reading'] as const,
        make: (_t: QType, rng: Rng) => clozeQuestions(c, rng)[i],
      })),
    )
  }
  return data.reading.passages
    .filter((p) => p.format === format)
    .flatMap((p) =>
      p.questions.map((_, i) => ({
        key: `${p.id}#${i + 1}`,
        source,
        types: ['reading'] as const,
        make: (_t: QType, rng: Rng) => passageQuestions(p, rng)[i],
      })),
    )
}

function listeningUnit(it: ListeningItem, source: string): Unit {
  // A quick-response item can also be read: the line, then which reply is natural.
  return {
    key: it.id,
    source,
    types: it.format === 'quick' ? ['listening', 'reply'] : ['listening'],
    make: (type) => (type === 'reply' ? replyQuestion(it) : listeningQuestion(it)),
  }
}

function listeningUnits(data: QuizLevel, format: string, source: string): Unit[] {
  return data.listening.filter((it) => it.format === format).map((it) => listeningUnit(it, source))
}

/** A topic question by id, anywhere. */
function findQuiz(content: QuizContent, id: string): QuizRef | undefined {
  // Ids are `<level>-q-<topic>-NN`; look in that topic first.
  const topic = topicOfQuizId(id)
  const files = topic && content.topics.get(topic) ? [content.topics.get(topic)!] : [...content.topics.values()]
  for (const f of files) {
    const ref = quizRefs(f).find((r) => r.quiz.id === id)
    if (ref) return ref
  }
  return undefined
}

/** A unit for one item id (a mistake or a due card): asked as at its own step. */
export function itemUnit(id: string, content: QuizContent, source: string): Unit | undefined {
  const parsed = parseConjId(id)
  if (parsed && isConjItem(id, content.words as ReadonlyMap<string, VocabItem>)) {
    const v = content.words.get(parsed.vocabId)
    return v ? conjUnit(v, parsed.target, source) : undefined
  }
  const level = id.slice(0, 2).toUpperCase() as Level
  const data = content.levels.get(level)
  if (data) {
    const v = data.vocab.find((x) => x.id === id)
    if (v) return vocabUnit(v, source, content)
    const g = data.grammar.find((x) => x.id === id)
    if (g) return grammarUnit(g, data, content, source)
    const k = data.kanji.find((x) => x.id === id)
    if (k) return kanjiUnit(k, data, content, source)
    const it = data.listening.find((x) => x.id === id)
    if (it) return listeningUnit(it, source)
  }
  if (isNumberId(id)) return numberUnits('N5', source).find((u) => u.key === id)
  const ref = findQuiz(content, id)
  return ref ? topicUnit(ref, source) : undefined
}

/** Every unit of a source. `lists` gives the ids behind `mistakes` and `due`. */
export function sourceUnits(key: string, content: QuizContent, lists: QuizConfig['lists'] = {}): Unit[] {
  if (isPersonal(key)) return (lists[key] ?? []).map((id) => itemUnit(id, content, key)).filter((u): u is Unit => !!u)
  const s = parseSource(key)
  const data = s && content.levels.get(s.level)
  if (!s || !data) return []
  const lesson = Number(s.id)
  switch (s.kind) {
    case 'vocab':
      return [...data.vocab.filter((v) => v.lesson === lesson).map((v) => vocabUnit(v, key, content)), ...drillUnits(content, key)]
    case 'grammar':
      return [...data.grammar.filter((p) => p.lesson === lesson).map((p) => grammarUnit(p, data, content, key)), ...drillUnits(content, key)]
    case 'kanji':
      return data.kanji.filter((k) => k.lesson === lesson && !(content.pathReview && readingsOnly(k, content.reader ?? 'other'))).map((k) => kanjiUnit(k, data, content, key))
    case 'topic': {
      const file = content.topics.get(s.id as TopicId)
      return file ? [...quizRefs(topicFor(file, content.legacy ? 'other' : (content.reader ?? 'other')), s.level).filter((r) => !r.quiz.hear).map((r) => topicUnit(r, key)), ...(s.id === 'numbers' ? numberUnits(s.level, key) : [])] : []
    }
    case 'conj':
      return conjUnits(content, s.level, s.id as ConjTarget, key)
    case 'reading':
      return readingUnits(data, s.id, key)
    case 'listening':
      return listeningUnits(data, s.id, key)
  }
}

// ---------- sampling ----------

export interface QuizQuestion {
  q: Question
  source: string
  type: QType
  /** The item it asks about (Unit.key). */
  unit?: string
}

/** Units of every source that can be asked with the chosen types, without repeats (first source wins). */
export function availableUnits(config: Pick<QuizConfig, 'sources' | 'lists' | 'types' | 'mode'>, content: QuizContent): Map<string, Unit[]> {
  const types = new Set(typesForMode(config.types, config.mode))
  const seen = new Set<string>()
  // 開く is two words, ひらく and あく: "type the reading" is the same question for both, and is asked of the first.
  const typed = new Set<string>()
  const typedOnce = (u: Unit): Unit => {
    if (content.legacy || !u.key.includes('-v-') || !types.has('typedReading') || !u.types.includes('typedReading')) return u
    const word = u.reads?.()[0]
    if (!word || !typed.has(word)) {
      if (word) typed.add(word)
      return u
    }
    return { ...u, types: u.types.filter((t) => t !== 'typedReading') }
  }
  const out = new Map<string, Unit[]>()
  for (const key of canonicalSources(config.sources)) {
    const units: Unit[] = []
    for (const x of sourceUnits(key, content, config.lists)) {
      if (seen.has(x.key)) continue
      const u = typedOnce(x)
      if (!u.types.some((t) => types.has(t))) continue
      seen.add(u.key)
      units.push(u)
    }
    out.set(key, units)
  }
  return out
}

/** Types that ask how a word is read. */
const READING_QTYPES: readonly QType[] = ['kanjiReading', 'typedReading']

/**
 * No word's reading is asked twice in a quiz: a word that is a question of its own (友達 in a word lesson) is not used
 * by a kanji question, and two kanji do not ask about the same word. Gives each kanji the words it may not use. It
 * depends on everything the quiz could ask, not on how many questions it has, so a question is the same in any size.
 */
export function readingsApart(units: readonly Unit[], types: ReadonlySet<QType>, rngFor: (key: string) => Rng): Map<string, AskedWords> {
  const out = new Map<string, AskedWords>()
  const kanji = units.filter((u) => u.key.includes('-k-'))
  if (!kanji.length || !(types.has('kanjiReading') || types.has('kanji'))) return out
  const taken = new Set(units.filter((u) => u.key.includes('-v-') && !u.key.includes('#') && READING_QTYPES.some((t) => types.has(t) && u.types.includes(t))).flatMap((u) => u.reads?.() ?? []))
  for (const u of kanji) {
    const words = u.reads?.() ?? []
    const mine = shuffle(words.filter((w) => !taken.has(w)), rngFor(u.key))[0]
    out.set(u.key, new Set(words.filter((w) => w !== mine)))
    if (mine) taken.add(mine)
  }
  return out
}

export function availableCount(config: Pick<QuizConfig, 'sources' | 'lists' | 'types' | 'mode'>, content: QuizContent): number {
  let n = 0
  for (const units of availableUnits(config, content).values()) n += units.length
  return n
}

/**
 * Build the quiz. Sources take turns (round robin, in a fixed order), so questions spread evenly; a
 * source that runs out leaves its turns to the others. Each source cycles through the chosen types
 * it can give, so the types spread evenly too. Nothing is asked twice.
 */
export function buildQuiz(config: QuizConfig, content: QuizContent, seed: number, first?: ReadonlyMap<string, number>): QuizQuestion[] {
  const count = typeof config.count === 'number' ? config.count : SHORT_MAX
  const rng = mulberry32(seed)
  const types = typesForMode(config.types, config.mode)
  const bySource = availableUnits(config, content)
  const asked = content.legacy ? undefined : readingsApart([...bySource.values()].flat(), new Set(types), (key) => mulberry32(fnv(`${seed}|word|${key}`)))
  const queues = [...bySource.entries()].map(([source, units]) => ({
    source,
    units: shuffle(units, rng),
    // The source's types in a random order, taken in turn.
    rotation: shuffle(
      types.filter((t) => units.some((u) => u.types.includes(t))),
      rng,
    ),
    turn: 0,
    picked: [] as QuizQuestion[],
  }))
  if (first?.size) {
    const rank = (u: Unit | undefined) => (u && first.get(u.key)) ?? Infinity
    const by = (a: number, b: number) => (a === b ? 0 : a - b)
    for (const q of queues) q.units.sort((a, b) => by(rank(a), rank(b)))
    // (Which sources go without, when there are more of them than questions, is chance.)
    queues.splice(0, queues.length, ...shuffle(queues, rng).sort((a, b) => by(rank(a.units[0]), rank(b.units[0]))))
  }
  const want = Math.max(0, Math.min(count, SHORT_MAX))
  let total = 0
  let progress = true
  while (total < want && progress) {
    progress = false
    for (const queue of queues) {
      if (total >= want) break
      // Take the next unit that gives a question in one of the chosen types.
      while (queue.units.length) {
        const unit = queue.units.shift()!
        let made: QuizQuestion | undefined
        const turn = queue.rotation.map((_, k) => queue.rotation[(queue.turn + k) % queue.rotation.length])
        for (const type of unit.prefer && turn.includes(unit.prefer) ? [unit.prefer, ...turn] : turn) {
          if (made || !unit.types.includes(type)) continue
          const q = unit.make(type, rng, asked?.get(unit.key))
          if (q) made = { q, source: queue.source, type, unit: unit.key }
        }
        if (made) {
          queue.turn++
          queue.picked.push(made)
          total++
          progress = true
          break
        }
      }
    }
  }
  // Mixed: never more than two questions of one kind in a row.
  const picked = config.order === 'grouped' ? queues.flatMap((q) => q.picked) : mixBy(shuffle(queues.flatMap((q) => q.picked), rng), (x) => practiceType(x.q), rng)
  // Question ids from the generators count up across a session; give each a stable one.
  return picked.map((x, i) => ({ ...x, q: { ...x.q, qid: `cq${i + 1}-${x.q.itemIds[0] ?? x.type}` } }))
}

// ---------- results ----------

export interface QuizScore {
  overall: Tally
  /** Not answered (skipped, or blank when a test ended). */
  skipped: number
  bySource: Map<string, Score>
  byType: Map<QType, Score>
}

/** `answers[i]`: true right, false wrong, null skipped (which counts for nothing but `skipped`). */
export function scoreQuiz(questions: readonly Pick<QuizQuestion, 'source' | 'type'>[], answers: readonly (boolean | null)[]): QuizScore {
  const add = <K>(m: Map<K, Score>, k: K, a: boolean | null) => {
    const { correct, total, skipped } = m.get(k) ?? { correct: 0, total: 0, skipped: 0 }
    m.set(k, a === null ? { correct, total, skipped: skipped + 1 } : { correct: correct + (a ? 1 : 0), total: total + 1, skipped })
  }
  const bySource = new Map<string, Score>()
  const byType = new Map<QType, Score>()
  const all = questions.map((_, i) => answers[i] ?? null)
  questions.forEach((x, i) => {
    add(bySource, x.source, all[i])
    add(byType, x.type, all[i])
  })
  const { skipped, ...overall } = scoreOf(all)
  return { overall, skipped, bySource, byType }
}

/** How a score compares with the friend's who shared the quiz (by share right, so a shorter run compares fairly). */
export function compareScores(mine: Tally, theirs: Tally): 'ahead' | 'tie' | 'behind' {
  const a = mine.total ? mine.correct / mine.total : 0
  const b = theirs.total ? theirs.correct / theirs.total : 0
  return Math.abs(a - b) < 1e-9 ? 'tie' : a > b ? 'ahead' : 'behind'
}

// ---------- share links ----------

/**
 * A short fingerprint of a quiz's questions (items, types, options and answers). A shared link
 * carries it, so a friend's app can tell when its content differs and the questions would not match.
 */
export function quizFingerprint(questions: readonly QuizQuestion[]): string {
  const text = questions
    .map((x) => {
      const q = x.q
      const body =
        q.kind === 'mc'
          ? `${q.variant}|${JSON.stringify(q.prompt ?? q.audio ?? '')}|${JSON.stringify(q.options)}|${q.answer}`
          : q.kind === 'order'
            ? `${q.pieces.join('/')}|${q.answer}`
            : q.kind === 'type'
              ? `${q.word}|${q.form ?? ''}${q.variant ? `|${q.variant}|${q.audio ?? ''}|${JSON.stringify(q.sentence ?? '')}` : ''}`
              : q.kind === 'build'
                ? `${q.tiles.join('/')}|${JSON.stringify(q.orders)}`
                : q.kind === 'spot'
                  ? `${q.parts.join('/')}|${q.answer}`
                  : q.kind === 'parts'
                    ? `${q.char}|${q.tiles.join('/')}`
                    : q.kind === 'write'
                      ? q.char
                      : q.kind
      return `${x.source}|${x.type}|${q.itemIds.join(',')}|${body}`
    })
    .join('\n')
  return fnv(text).toString(36)
}

export interface SharedQuiz {
  config: QuizConfig
  seed: number
  /** The sharer's question fingerprint, when the link has one. */
  fingerprint?: string
  /** The sharer's score, when they shared from their results (for the friend to beat). */
  vs?: Tally
}

/** Kinds whose sources are numbered lessons: a run of lessons is one entry in a link (`1-46`). */
const LESSON_KINDS: ReadonlySet<string> = new Set(['vocab', 'grammar', 'kanji'])
const MAX_LESSONS = 500

/**
 * Canonical sources for a link: those of one kind and level are one entry, with a run of lessons as a range
 * (`vocab:N5:1-12.14,topic:N5:numbers.counters`), so that a link to a whole level stays short.
 */
export function packSources(keys: readonly string[]): string[] {
  const out: string[] = []
  const groups = new Map<string, string[]>()
  for (const key of keys) {
    const s = parseSource(key)
    if (!s) {
      out.push(key)
      continue
    }
    const prefix = sourceKey({ ...s, id: '' })
    const ids = groups.get(prefix)
    if (ids) ids.push(s.id)
    else groups.set(prefix, [s.id])
  }
  for (const [prefix, ids] of groups) {
    const parts: string[] = []
    for (let i = 0; i < ids.length; i++) {
      let j = i
      if (LESSON_KINDS.has(prefix.split(':')[0])) while (j + 1 < ids.length && Number(ids[j + 1]) === Number(ids[j]) + 1) j++
      parts.push(j > i ? `${ids[i]}-${ids[j]}` : ids[i])
      i = j
    }
    out.push(prefix + parts.join('.'))
  }
  return out
}

export function unpackSources(entries: readonly string[]): string[] {
  return entries.flatMap((entry) => {
    const s = parseSource(entry)
    if (!s) return [entry]
    return s.id.split('.').flatMap((id) => {
      const range = LESSON_KINDS.has(s.kind) && /^(\d{1,4})-(\d{1,4})$/.exec(id)
      if (!range) return id ? [sourceKey({ ...s, id })] : []
      const from = Math.max(1, Number(range[1]))
      const to = Math.min(MAX_LESSONS, Number(range[2]))
      return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => sourceKey({ ...s, id: String(from + i) }))
    })
  })
}

/** An N4 grammar lesson whose number changed. */
const isMovedGrammar = (key: string): boolean => {
  const s = parseSource(key)
  return s?.kind === 'grammar' && s.level === 'N4' && Number(s.id) >= 8
}

/** The query string of a quiz link (`src=…&types=…&n=20&order=mixed&mode=test&min=10&v=3&seed=…&fp=…`). */
export function encodeQuiz({ config, seed, fingerprint, vs }: SharedQuiz): string {
  const p = new URLSearchParams()
  p.set('src', packSources(canonicalSources(config.sources)).join(','))
  // The N4 grammar lessons as they are numbered now (data/movedIds.ts newGrammarLessons).
  if (config.sources.some(isMovedGrammar)) p.set('g', '2')
  for (const list of PERSONAL) if (config.sources.includes(list) && config.lists?.[list]?.length) p.set(list, config.lists[list]!.join(','))
  p.set('types', QTYPES.filter((t) => config.types.includes(t)).join(','))
  p.set('n', String(config.count))
  p.set('order', config.order)
  p.set('mode', config.mode)
  if (config.mode === 'test' && config.perQuestion) p.set('sec', String(config.perQuestion))
  else if (config.mode === 'test' && config.minutes) p.set('min', String(config.minutes))
  if (config.v) p.set('v', String(config.v))
  if (config.allVerbs) p.set('av', '1')
  if (config.personalLater) p.set('pl', '1')
  if (config.reader) p.set('rd', config.reader)
  if (config.v === 3 && config.pick) p.set('pick', config.pick)
  p.set('seed', String(seed >>> 0))
  if (fingerprint) p.set('fp', fingerprint)
  if (vs) p.set('vs', `${vs.correct}-${vs.total}`)
  return p.toString()
}

const clampInt = (s: string | null, lo: number, hi: number): number | undefined => {
  if (s === null || !/^\d+$/.test(s)) return undefined
  const n = Number(s)
  return n >= lo && n <= hi ? n : undefined
}

/** Read a quiz link; undefined when it is not one we can run. Unknown sources and types are dropped. */
export function decodeQuiz(search: string | URLSearchParams): SharedQuiz | undefined {
  const p = typeof search === 'string' ? new URLSearchParams(search) : search
  const listed = unpackSources((p.get('src') ?? '').split(',').filter(Boolean))
  // A link from before the lessons after N4 grammar 8 moved up asks the lessons that hold those points now.
  const sources = canonicalSources(p.get('g') === '2' ? listed : listed.flatMap((k) => (isMovedGrammar(k) ? newGrammarLessons('N4', Number(parseSource(k)!.id)).map((id) => sourceKey({ ...parseSource(k)!, id: String(id) })) : [k])))
  const types = (p.get('types') ?? '').split(',').filter((t): t is QType => (QTYPES as readonly string[]).includes(t))
  const n = asCount(p.get('n'))
  // (v=2 or 3: a quiz of any size.)
  const v = p.get('v') === '2' ? 2 : p.get('v') === '3' ? 3 : undefined
  const v2 = v !== undefined
  const seed = clampInt(p.get('seed'), 0, 0xffffffff)
  const mode: QuizMode = p.get('mode') === 'test' ? 'test' : 'practice'
  const order: QuizOrder = p.get('order') === 'grouped' ? 'grouped' : 'mixed'
  const count = v2 && n === 'all' ? n : clampInt(n, 1, v2 ? MAX_COUNT : SHORT_MAX)
  if (!sources.length || !types.length || count === undefined || seed === undefined) return undefined
  // A link carries the items behind the sharer's mistakes and due cards; a list without them is dropped.
  const lists: Partial<Record<Personal, string[]>> = {}
  for (const list of PERSONAL) {
    const ids = (p.get(list) ?? '').split(',').filter((id) => /^[\w#.-]+$/.test(id))
    if (ids.length) lists[list] = ids
  }
  const kept = sources.filter((s) => !isPersonal(s) || lists[s])
  if (!kept.length) return undefined
  const config: QuizConfig = { sources: kept, types, count, order, mode }
  if (Object.keys(lists).length) config.lists = lists
  const minutes = clampInt(p.get('min'), 1, MAX_MINUTES)
  const seconds = clampInt(p.get('sec'), 1, MAX_SECONDS)
  if (mode === 'test' && seconds) config.perQuestion = seconds
  else if (mode === 'test' && minutes) config.minutes = minutes
  if (v) config.v = v
  if (v === 3 && p.get('av') === '1') config.allVerbs = true
  if (v === 3 && p.get('pl') === '1') config.personalLater = true
  const reader = p.get('rd')
  if (reader === 'chinese' || reader === 'other') config.reader = reader
  const pick = p.get('pick')
  if (v === 3 && typeof count === 'number' && pick && isPick(pick)) config.pick = pick
  const fp = p.get('fp')
  const vs = /^(\d{1,6})-(\d{1,6})$/.exec(p.get('vs') ?? '')
  const score = vs && { correct: Number(vs[1]), total: Number(vs[2]) }
  return {
    config,
    seed,
    ...(fp && /^[0-9a-z]{1,8}$/.test(fp) ? { fingerprint: fp } : {}),
    ...(score && score.total >= 1 && score.total <= (v2 ? MAX_COUNT : SHORT_MAX) && score.correct <= score.total ? { vs: score } : {}),
  }
}

/**
 * A config ready to run or share: `mistakes` and `due` carry the item ids behind them now (sorted, so
 * the same lists always sample the same way). A list the config already carries is kept.
 */
export function freezePersonal(config: QuizConfig, lists: Record<Personal, readonly string[]>): QuizConfig {
  const personal = config.sources.filter(isPersonal)
  if (!personal.length) return config
  const frozen: Partial<Record<Personal, string[]>> = { ...config.lists }
  for (const list of personal) frozen[list] ??= [...lists[list]].sort()
  return { ...config, lists: frozen }
}

/**
 * The levels of a quiz's sources and listed items: it uses lessons of those. (A conjugation source also needs the verbs
 * and adjectives of the easier levels: `levelsNeeded` has those too.)
 */
export function fullLevelsNeeded(config: Pick<QuizConfig, 'sources' | 'lists'>): Level[] {
  const need = new Set<Level>()
  for (const key of config.sources) {
    const s = parseSource(key)
    if (s) need.add(s.level)
  }
  for (const id of Object.values(config.lists ?? {}).flat()) {
    const l = id.slice(0, 2).toUpperCase()
    if ((LEVELS as readonly string[]).includes(l)) need.add(l as Level)
  }
  return LEVELS.filter((l) => need.has(l))
}

/** The same, with every easier level for conjugation. */
export function levelsNeeded(config: Pick<QuizConfig, 'sources' | 'lists'>): Level[] {
  const need = new Set<Level>()
  for (const key of config.sources) {
    const s = parseSource(key)
    if (!s) continue
    need.add(s.level)
    if (s.kind === 'conj') for (const l of LEVELS) if (levelRank(l) <= levelRank(s.level)) need.add(l)
  }
  for (const id of Object.values(config.lists ?? {}).flat()) {
    const l = id.slice(0, 2).toUpperCase()
    if ((LEVELS as readonly string[]).includes(l)) need.add(l as Level)
  }
  return LEVELS.filter((l) => need.has(l))
}

/** Kanji lessons a quiz asks about (their strokes are loaded for tracing): kanji sources and listed kanji ids. */
export function kanjiLessonsNeeded(config: Pick<QuizConfig, 'sources' | 'lists'>, levels: ReadonlyMap<Level, Pick<QuizLevel, 'kanji'>>): { level: Level; lesson: number }[] {
  const out = new Map<string, { level: Level; lesson: number }>()
  for (const key of config.sources) {
    const s = parseSource(key)
    const lesson = s?.kind === 'kanji' ? Number(s.id) : NaN
    if (s && Number.isInteger(lesson)) out.set(`${s.level}:${lesson}`, { level: s.level, lesson })
  }
  for (const id of Object.values(config.lists ?? {}).flat()) {
    if (!/^n[1-5]-k-/.test(id)) continue
    const level = id.slice(0, 2).toUpperCase() as Level
    const k = levels.get(level)?.kanji.find((x) => x.id === id)
    if (k) out.set(`${level}:${k.lesson}`, { level, lesson: k.lesson })
  }
  return [...out.values()]
}

/** Topics a quiz needs: topic sources, and the topics of the topic questions among the mistakes and due cards. */
export function topicsNeeded(config: Pick<QuizConfig, 'sources' | 'lists'>): TopicId[] {
  const need = new Set<TopicId>()
  for (const key of config.sources) {
    const s = parseSource(key)
    if (s?.kind === 'topic' && (TOPICS as readonly string[]).includes(s.id)) need.add(s.id as TopicId)
  }
  for (const id of Object.values(config.lists ?? {}).flat()) {
    const topic = topicOfQuizId(id)
    if (topic) need.add(topic)
  }
  return [...need]
}

// ---------- study-path reviews ----------

/** Questions in a path review: one per source, at least this many. */
export const REVIEW_MIN = 10
export const REVIEW_MAX = 15

/** The quiz sources of one path step (none for kana, the guide, the mock exam, the checkpoint and reviews). */
export function stepSources(step: PathStep, level: Level, n = 0): string[] {
  const key = (kind: SourceKind, id: string | number) => sourceKey({ kind, level, id: String(id) })
  switch (step.kind) {
    case 'vocab':
    case 'grammar':
      return [key(step.kind, step.lesson)]
    case 'kanji':
      return kanjiLessons(step).map((lesson) => key('kanji', lesson))
    case 'topic':
      return [key('topic', step.topic)]
    case 'reading':
    case 'listening':
      return [key(step.kind, step.format)]
    case 'conjugation': {
      if (step.lesson) return lessonForms(step.lesson).map((f) => key('conj', f))
      // The drill of every form (N3–N1): three forms, a different three in each review.
      const forms = conjFormsAt(level)
      return [0, 1, 2].map((k) => key('conj', forms[(n * 3 + k) % forms.length]))
    }
    default:
      return []
  }
}

/** A review of the steps since the previous one: Practice mode, mixed, every kind of question (but those switched off in Settings). */
export function reviewConfig(level: Level, covers: readonly PathStep[], n: number, off: readonly string[] = []): QuizConfig & { count: number } {
  const sources = [...new Set(covers.flatMap((s) => stepSources(s, level, n)))]
  return {
    sources,
    types: QTYPES.filter((t) => !off.includes(practiceKindOf(t))),
    count: Math.min(REVIEW_MAX, Math.max(REVIEW_MIN, sources.length)),
    order: 'mixed',
    mode: 'practice',
  }
}
