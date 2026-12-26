/**
 * What a learner meets twice in the topic chapters, in the extra practice of reading and listening and in mock exams
 * (scripts/repeat-rate.ts, tests/topic-rounds.test.ts). The lessons are in rounds.ts.
 */
import { join } from 'node:path'
import { type Guide, type Level, type ListeningFile, type MockTexts, type MoreTexts, type ReadingFile, type TextSet, type TopicFile } from '../../src/data/schema.ts'
import { askedSigs, memoryOf, withAsked, type AskedMap } from '../../src/lib/asked.ts'
import { buildMock, type MockContent } from '../../src/lib/mock.ts'
import { signature } from '../../src/lib/practiceMix.ts'
import type { Reader } from '../../src/lib/readerPath.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import { SET_SIZE, moreSet, seenTexts, textOf, type TextMap } from '../../src/lib/seenTexts.ts'
import { topicFor } from '../../src/lib/topicReader.ts'
import { quizRefs, topicRound } from '../../src/lib/topicDrill.ts'
import { DATA, existsSync, lower, readJson } from './paths.ts'
import { quizLevel } from './pool.ts'
import { loadTopics } from './taught.ts'

// ---------- topic chapters ----------

let topics: Map<string, TopicFile> | undefined
export const topicFiles = () => (topics ??= loadTopics())
export const topicsOf = (level: Level): string[] => [...topicFiles().values()].filter((f) => quizRefs(f, level).length).map((f) => f.id)

export interface Rounds {
  /** Different questions of the chapter. */
  size: number
  rounds: { asked: number; repeats: number }[]
}

/** A learner who practises one chapter again and again and gets everything right. */
export function topicRounds(id: string, level: Level, reader: Reader, n = 6): Rounds {
  const file = topicFor(topicFiles().get(id)!, reader)
  const seen = new Set<string>()
  let map: AskedMap = {}
  const rounds = Array.from({ length: n }, (_, i) => {
    const qs = topicRound(file, level, memoryOf(map), mulberry32(i * 101 + 7))
    const repeats = qs.filter((q) => seen.has(signature(q))).length
    for (const q of qs) {
      seen.add(signature(q))
      map = withAsked(map, askedSigs(q), { round: 30_000_000 + i, result: 'right' })
    }
    return { asked: qs.length, repeats }
  })
  return { size: quizRefs(file, level).length, rounds }
}

// ---------- reading and listening ----------

const optional = <T>(kind: string, level: Level): T | undefined => {
  const file = join(DATA, kind, `${lower(level)}.json`)
  return existsSync(file) ? readJson<T>(file) : undefined
}
const guide = () => readJson<Guide>(join(DATA, 'guide.json'))
export const mockContent = (level: Level): MockContent & { reading: ReadingFile } => ({
  ...quizLevel(level),
  level,
  checkpoint: null,
  reading: optional<ReadingFile>('reading', level)!,
  listening: optional<ListeningFile>('listening', level)!.items,
  exams: optional<MockTexts>('mock', level)?.sets,
  more: optional<MoreTexts>('more', level),
})
const allOf = (s: TextSet) => [...s.passages.map((p) => ({ id: p.id, skill: 'reading' as const, format: p.format as string })), ...s.cloze.map((c) => ({ id: c.id, skill: 'reading' as const, format: 'cloze' })), ...s.items.map((i) => ({ id: i.id, skill: 'listening' as const, format: i.format as string }))]

/** Everything one can practise at a level: the texts of the study path, and those of the extra practice. */
export function practiceTexts(level: Level) {
  const c = mockContent(level)
  return { path: allOf({ passages: c.reading.passages, cloze: c.reading.cloze, items: [...c.listening] } as TextSet), more: c.more ? allOf(c.more) : [] }
}

/** For every kind of text with extra practice: how many sets a learner who has done the path gets before one comes again. */
export function setsBeforeRepeat(level: Level): { skill: 'reading' | 'listening'; format: string; sets: number }[] {
  const { path, more } = practiceTexts(level)
  return [...new Set(more.map((x) => `${x.skill} ${x.format}`))].map((kind) => {
    const [skill, format] = kind.split(' ') as ['reading' | 'listening', string]
    const mine = (xs: typeof more) => xs.filter((x) => x.skill === skill && x.format === format)
    let texts: TextMap = Object.fromEntries(mine(path).map((x) => [x.id, 1]))
    let sets = 0
    for (let last: string[] = []; ; sets++) {
      const set = moreSet(mine(more), mine(path), SET_SIZE[skill][format] ?? 1, seenTexts(texts, {}), mulberry32(sets + 1), last)
      if (set.some((id) => texts[id])) return { skill, format, sets }
      texts = { ...texts, ...Object.fromEntries(set.map((id) => [id, sets + 2])) }
      last = set
    }
  })
}

/** Mock exams one after another, of a learner who has done all the practice there is (or none): texts and recordings met before. */
export function mocks(level: Level, n = 4, { practised = true, seed = 1 } = {}): { taken: string[]; before: number }[] {
  const content = mockContent(level)
  const info = guide().levels.find((x) => x.level === level)!
  const { path, more } = practiceTexts(level)
  let texts: TextMap = practised ? Object.fromEntries([...path, ...more].map((x, i) => [x.id, 1 + (i % 50)])) : {}
  return Array.from({ length: n }, (_, k) => {
    const sections = buildMock(content, info, mulberry32(seed * 1000 + k), seenTexts(texts, {}))
    const taken = [...new Set(sections.flatMap((s) => s.parts.flatMap((p) => p.questions.map(textOf))).filter((id) => id !== undefined))]
    const before = taken.filter((id) => texts[id]).length
    texts = { ...texts, ...Object.fromEntries(taken.map((id) => [id, 100 + k])) }
    return { taken, before }
  })
}

