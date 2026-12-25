/** A learner who practises a lesson again and again and gets everything right: what is asked twice (scripts/repeat-rate.ts, tests). */
import { join } from 'node:path'
import { LEVELS, type Drill, type ExtraFile, type Level, type StrokeFile, type VocabItem } from '../../src/data/schema.ts'
import { MAX_ASKED, askedSigs, memoryOf, withAsked, type AskedMap, type Memory } from '../../src/lib/asked.ts'
import type { KanjiExtra } from '../../src/lib/extra.ts'
import { foldKanji, vocabOrder } from '../../src/lib/foldedKanji.ts'
import type { Candidate } from '../../src/lib/freshPick.ts'
import { buildKanjiPractice, kanjiCandidates, type KanjiParts, type KanjiPracticeOptions } from '../../src/lib/kanjiPractice.ts'
import { lessonCtx, positionIn } from '../../src/lib/practiceGen.ts'
import { signature } from '../../src/lib/practiceMix.ts'
import { buildGrammarPractice, buildVocabPractice, grammarCandidates, vocabCandidates, type PracticeOptions } from '../../src/lib/practiceSession.ts'
import { typePrefs } from '../../src/lib/practiceTypes.ts'
import { kanjiLessons, readerPath, stepKanji, type Reader } from '../../src/lib/readerPath.ts'
import { mulberry32, type Rng } from '../../src/lib/rng.ts'
import type { Question } from '../../src/lib/types.ts'
import { kanjiExtra } from './kanjiExtra.ts'
import { DATA, existsSync, lower, readJson } from './paths.ts'
import { quizLevel } from './pool.ts'

export type LessonKind = 'vocab' | 'grammar' | 'kanji'
/** A lesson, or a step of several kanji lessons for a reader of Chinese (lib/readerPath.ts). */
export type Lesson = number | { lesson: number; to?: number; read?: true }

const levels = new Map(LEVELS.map((l) => [l, quizLevel(l)] as const))
let folded: ReturnType<typeof foldKanji> | undefined
const drills = new Map<Level, Drill[]>()
const drillsAt = (l: Level): Drill[] => {
  const file = join(DATA, 'drills', `${lower(l)}.json`)
  if (!drills.has(l)) drills.set(l, existsSync(file) ? readJson<Drill[]>(file) : [])
  return drills.get(l)!
}

export const lessonsOf = (level: Level, kind: LessonKind): number[] => [...new Set((levels.get(level)![kind] as readonly { lesson: number }[]).map((x) => x.lesson))].sort((a, b) => a - b)

/** The kanji steps on the path of this reader. */
export const kanjiSteps = (level: Level, reader: Reader): Lesson[] => readerPath(levels.get(level)!.path!, reader).stages.flatMap((s) => s.steps).filter((s) => s.kind === 'kanji')

const extras = new Map<Level, ExtraFile>()
const extraFile = (level: Level): ExtraFile => {
  const file = join(DATA, 'extra', `${lower(level)}.json`)
  if (!extras.has(level)) extras.set(level, existsSync(file) ? readJson<ExtraFile>(file) : { sentences: [], dialogues: [] })
  return extras.get(level)!
}
/** The further sentences and the talk of a lesson that can be read when it is studied; `all`: when the level is done. */
function extraAt(level: Level, kind: LessonKind, lesson: number, all: boolean): ExtraFile {
  const { sentences, dialogues } = extraFile(level)
  const d = levels.get(level)!
  const ids = new Set((d[kind] as readonly { id: string; lesson: number }[]).filter((x) => x.lesson === lesson).map((x) => x.id))
  const ok = (x: { step: string }) => all || positionIn(d.path!, x.step) <= positionIn(d.path!, `${kind}:${lesson}`)
  return { sentences: sentences.filter((s) => ids.has(s.item) && ok(s)), dialogues: dialogues.filter((x) => x.lesson === `${kind}:${lesson}` && ok(x)) }
}

/** What the app gives a lesson's practice for a learner of this kind, with a voice and every type on. */
export function lessonOptions(level: Level, kind: LessonKind, lesson: number, reader: Reader, all = false): PracticeOptions {
  folded ??= foldKanji([...levels.values()].map((d) => ({ level: d.level, vocab: d.vocab, kanji: d.kanji, lessons: vocabOrder(d.path!) })))
  return {
    prefs: typePrefs([], {}, true),
    ctx: lessonCtx(levels.get(level)! as never, kind, lesson),
    reader,
    folded: reader === 'chinese' && kind === 'vocab' ? (folded.get(level)?.[lesson] ?? []) : [],
    drills: drillsAt(level).filter((x) => x.step === `${kind}:${lesson}`),
    extra: extraAt(level, kind, lesson, all),
  }
}

let parts: KanjiParts | undefined
let words: Map<string, VocabItem> | undefined
const strokes = new Map<Level, StrokeFile>()
const kanjiExtras = new Map<string, KanjiExtra>()
export const allWords = (): ReadonlyMap<string, VocabItem> => (words ??= new Map([...levels.values()].flatMap((d) => d.vocab.map((v) => [v.id, v] as const))))

/** The other words and the further sentences of a kanji lesson, as its file has them. */
export function kanjiExtraAt(level: Level, lesson: number): KanjiExtra {
  const key = `${level}:${lesson}`
  if (!kanjiExtras.has(key)) kanjiExtras.set(key, kanjiExtra(level, lesson, levels.get(level)!.kanji, [...levels.values()].map((d) => ({ level: d.level, vocab: d.vocab, grammar: d.grammar, path: d.path!, extra: extraFile(d.level) }))))
  return kanjiExtras.get(key)!
}

/** What the app gives the practice of a kanji lesson. */
export function kanjiOptions(level: Level, step: Lesson, reader: Reader, all = false): KanjiPracticeOptions {
  const s = typeof step === 'number' ? { lesson: step } : step
  const { path } = levels.get(level)!
  if (!strokes.has(level)) strokes.set(level, readJson<StrokeFile>(join(DATA, 'strokes', `${lower(level)}.json`)))
  parts ??= readJson<KanjiParts>(join(DATA, 'kanjiParts.json'))
  const ok = (x: { step: string }) => all || positionIn(path!, x.step) <= positionIn(path!, `kanji:${s.to ?? s.lesson}`)
  const files = kanjiLessons(s).map((l) => kanjiExtraAt(level, l))
  const once = <T extends { id: string }>(xs: T[]) => [...new Map(xs.filter((x) => ok(x as never)).map((x) => [x.id, x])).values()]
  return { prefs: typePrefs([], {}, true), reader, strokes: strokes.get(level), parts, extra: { words: once(files.flatMap((f) => f.words)), sentences: once(files.flatMap((f) => f.sentences)) } }
}

/** What a lesson can ask, and how a round of it is built. */
function lessonAt(level: Level, kind: LessonKind, step: Lesson, reader: Reader): { all: (rng: Rng) => Candidate[]; round: (memory: Memory | undefined, rng: Rng) => Question[] } {
  const d = levels.get(level)!
  if (kind === 'kanji') {
    const mine = stepKanji(typeof step === 'number' ? { lesson: step } : step, d.kanji)
    const opts = kanjiOptions(level, step, reader)
    return {
      // (Of the single kanji to type one a round is asked, whatever else is left: a round does not wait for them.)
      all: (rng) => kanjiCandidates(mine, allWords(), opts, rng).filter((c) => c.group !== 'typedKanji'),
      round: (memory, rng) => buildKanjiPractice(mine, allWords(), { ...opts, memory }, rng),
    }
  }
  const lesson = typeof step === 'number' ? step : step.lesson
  const opts = lessonOptions(level, kind, lesson, reader)
  if (kind === 'vocab') {
    const mine = d.vocab.filter((v) => v.lesson === lesson)
    return { all: (rng) => vocabCandidates(mine, opts, rng), round: (memory, rng) => buildVocabPractice(mine, { ...opts, memory }, rng) }
  }
  const mine = d.grammar.filter((p) => p.lesson === lesson)
  return { all: (rng) => grammarCandidates(mine, opts, rng), round: (memory, rng) => buildGrammarPractice(mine, { ...opts, memory }, rng) }
}

/** The different questions a lesson has (its game at the end is one of many). */
export const lessonSize = (level: Level, kind: LessonKind, lesson: Lesson, reader: Reader): Set<string> => new Set(lessonAt(level, kind, lesson, reader).all(mulberry32(1)).map((c) => c.sig))

export interface RoundResult {
  questions: Question[]
  /** Asked in an earlier round. */
  repeats: number
  /** Every question of the lesson was asked by the end of this round. */
  over: boolean
}

/** `answer`: how a question goes (right, if not given). `forget`: as it was before the app remembered. */
export function rounds(level: Level, kind: LessonKind, lesson: Lesson, reader: Reader, n = 6, { answer = () => true, forget = false, seed = 1 }: { answer?: (q: Question, round: number) => boolean; forget?: boolean; seed?: number } = {}): RoundResult[] {
  const it = lessonAt(level, kind, lesson, reader)
  const all = new Set(it.all(mulberry32(1)).map((c) => c.sig))
  const seen = new Set<string>()
  let map: AskedMap = {}
  return Array.from({ length: n }, (_, i) => {
    const questions = it.round(forget ? undefined : memoryOf(map), mulberry32(seed * 7919 + i * 1000 + (typeof lesson === 'number' ? lesson : lesson.lesson)))
    const repeats = questions.filter((q) => seen.has(signature(q))).length
    for (const q of questions) {
      seen.add(signature(q))
      map = withAsked(map, askedSigs(q), { round: 30_000_000 + i, result: answer(q, i) ? 'right' : 'wrong' }, MAX_ASKED)
    }
    return { questions, repeats, over: [...all].every((s) => seen.has(s)) }
  })
}
