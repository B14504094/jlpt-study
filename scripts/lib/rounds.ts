/** A learner who practises a lesson again and again and gets everything right: what is asked twice (scripts/repeat-rate.ts, tests). */
import { join } from 'node:path'
import { LEVELS, type Drill, type ExtraFile, type Level } from '../../src/data/schema.ts'
import { MAX_ASKED, askedSigs, memoryOf, withAsked, type AskedMap } from '../../src/lib/asked.ts'
import { foldKanji, vocabOrder } from '../../src/lib/foldedKanji.ts'
import { lessonCtx, positionIn } from '../../src/lib/practiceGen.ts'
import { signature } from '../../src/lib/practiceMix.ts'
import { buildGrammarPractice, buildVocabPractice, grammarCandidates, vocabCandidates, type PracticeOptions } from '../../src/lib/practiceSession.ts'
import { typePrefs } from '../../src/lib/practiceTypes.ts'
import type { Reader } from '../../src/lib/readerPath.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import type { Question } from '../../src/lib/types.ts'
import { DATA, existsSync, lower, readJson } from './paths.ts'
import { quizLevel } from './pool.ts'

export type LessonKind = 'vocab' | 'grammar'

const levels = new Map(LEVELS.map((l) => [l, quizLevel(l)] as const))
let folded: ReturnType<typeof foldKanji> | undefined
const drills = new Map<Level, Drill[]>()
const drillsAt = (l: Level): Drill[] => {
  const file = join(DATA, 'drills', `${lower(l)}.json`)
  if (!drills.has(l)) drills.set(l, existsSync(file) ? readJson<Drill[]>(file) : [])
  return drills.get(l)!
}

export const lessonsOf = (level: Level, kind: LessonKind): number[] => [...new Set((levels.get(level)![kind] as readonly { lesson: number }[]).map((x) => x.lesson))].sort((a, b) => a - b)

const extras = new Map<Level, ExtraFile>()
/** The further sentences and the talk of a lesson that can be read when it is studied; `all`: when the level is done. */
function extraAt(level: Level, kind: LessonKind, lesson: number, all: boolean): ExtraFile {
  const file = join(DATA, 'extra', `${lower(level)}.json`)
  if (!extras.has(level)) extras.set(level, existsSync(file) ? readJson<ExtraFile>(file) : { sentences: [], dialogues: [] })
  const { sentences, dialogues } = extras.get(level)!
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

/** The different questions a lesson has (its game at the end is one of many). */
export function lessonSize(level: Level, kind: LessonKind, lesson: number, reader: Reader): Set<string> {
  const d = levels.get(level)!
  const opts = lessonOptions(level, kind, lesson, reader)
  const all = kind === 'vocab' ? vocabCandidates(d.vocab.filter((v) => v.lesson === lesson), opts, mulberry32(1)) : grammarCandidates(d.grammar.filter((p) => p.lesson === lesson), opts, mulberry32(1))
  return new Set(all.map((c) => c.sig))
}

export interface RoundResult {
  questions: Question[]
  /** Asked in an earlier round. */
  repeats: number
  /** Every question of the lesson was asked by the end of this round. */
  over: boolean
}

/** `answer`: how a question goes (right, if not given). `forget`: as it was before the app remembered. */
export function rounds(level: Level, kind: LessonKind, lesson: number, reader: Reader, n = 6, { answer = () => true, forget = false, seed = 1 }: { answer?: (q: Question, round: number) => boolean; forget?: boolean; seed?: number } = {}): RoundResult[] {
  const d = levels.get(level)!
  const opts = lessonOptions(level, kind, lesson, reader)
  const all = lessonSize(level, kind, lesson, reader)
  const seen = new Set<string>()
  let map: AskedMap = {}
  return Array.from({ length: n }, (_, i) => {
    const rng = mulberry32(seed * 7919 + i * 1000 + lesson)
    const o = { ...opts, memory: forget ? undefined : memoryOf(map) }
    const questions = kind === 'vocab' ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), o, rng) : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), o, rng)
    const repeats = questions.filter((q) => seen.has(signature(q))).length
    for (const q of questions) {
      seen.add(signature(q))
      map = withAsked(map, askedSigs(q), { round: 30_000_000 + i, result: answer(q, i) ? 'right' : 'wrong' }, MAX_ASKED)
    }
    return { questions, repeats, over: [...all].every((s) => seen.has(s)) }
  })
}
