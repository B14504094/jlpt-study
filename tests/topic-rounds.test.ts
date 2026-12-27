/** Rounds of the topic chapters, extra practice and mock exams, again and again (scripts/repeat-rate.ts, scripts/lib/textRounds.ts). */
import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/data/schema.ts'
import { NO_MEMORY, askedSigs, memoryOf, withAsked, type AskedMap } from '../src/lib/asked.ts'
import { signature } from '../src/lib/practiceMix.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { SET_SIZE } from '../src/lib/seenTexts.ts'
import { TOPIC_ROUND, quizRefs, topicRound } from '../src/lib/topicDrill.ts'
import { lessonSize, lessonsOf, rounds } from '../scripts/lib/rounds.ts'
import { mocks, practiceTexts, setsBeforeRepeat, topicFiles, topicRounds, topicsOf } from '../scripts/lib/textRounds.ts'

/** The chapters that got more questions, with how many they had. */
const MORE: [id: string, level: 'N5' | 'N4', before: number][] = [
  ['noun-clauses', 'N5', 8], ['done-and-change', 'N5', 8], ['if-forms', 'N4', 8], ['seems-heard', 'N4', 8], ['be-let-make', 'N4', 8],
  ['particles', 'N5', 9], ['particles', 'N4', 8], ['particles-place', 'N5', 9], ['particles-linking', 'N5', 11],
  ['transitivity', 'N5', 14], ['transitivity', 'N4', 13], ['giving-receiving', 'N5', 12], ['giving-receiving', 'N4', 13],
  ['counters', 'N5', 16], ['counters', 'N4', 9], ['keigo', 'N5', 8], ['keigo', 'N4', 13], ['polite-plain', 'N5', 9],
]

describe('a round of a topic chapter', () => {
  for (const level of LEVELS)
    it(`${level}: ten questions at most, none again before every one was asked`, () => {
      for (const reader of ['chinese', 'other'] as const)
        for (const id of topicsOf(level)) {
          const { size, rounds } = topicRounds(id, level, reader)
          let left = size
          for (const [i, r] of rounds.entries()) {
            const where = `${id} (${reader}), round ${i + 1}`
            expect(r.asked, where).toBe(Math.min(TOPIC_ROUND, size))
            expect(r.repeats, where).toBe(Math.max(0, r.asked - left))
            left = Math.max(0, left - r.asked)
          }
        }
    })

  it('missed ones come before those answered right, and what is heard needs a voice', () => {
    const file = topicFiles().get('particles')!
    const all = quizRefs(file, 'N5')
    const missed = new Set(all.slice(3, 7).map((r) => r.quiz.id))
    let map: AskedMap = {}
    for (const q of topicRound(file, 'N5', NO_MEMORY, mulberry32(1), true, all.length)) map = withAsked(map, askedSigs(q), { round: 30_000_000, result: missed.has(q.qid) ? 'wrong' : 'right' })
    for (let seed = 0; seed < 10; seed++) expect(new Set(topicRound(file, 'N5', memoryOf(map), mulberry32(seed)).slice(0, 4).map((q) => q.qid))).toEqual(missed)
    const sounds = topicFiles().get('pronunciation')!
    const heard = quizRefs(sounds, 'N5').filter((r) => r.quiz.hear).length
    expect(heard).toBeGreaterThan(0)
    expect(topicRound(sounds, 'N5', NO_MEMORY, mulberry32(1), true, 99).filter((q) => q.audio)).toHaveLength(heard)
    expect(topicRound(sounds, 'N5', NO_MEMORY, mulberry32(1), false, 99).filter((q) => q.audio)).toEqual([])
  })

  it('the first round has something of every section', () => {
    for (const [id, level] of MORE) {
      const file = topicFiles().get(id)!
      const sections = new Map(quizRefs(file, level).map((r) => [r.quiz.id, r.section.id]))
      for (let seed = 0; seed < 5; seed++) expect(new Set(topicRound(file, level, NO_MEMORY, mulberry32(seed)).map((q) => sections.get(q.qid))).size, `${id} ${level}`).toBe(Math.min(TOPIC_ROUND, new Set(sections.values()).size))
    }
  })

  it('two rounds of different questions in the chapters that got more, at most 24', () => {
    for (const [id, level, before] of MORE) {
      const refs = quizRefs(topicFiles().get(id)!, level)
      expect(refs.length, `${id} ${level}`).toBeGreaterThanOrEqual(2 * TOPIC_ROUND)
      expect(refs.length, `${id} ${level}`).toBeLessThanOrEqual(24)
      expect(refs.length, `${id} ${level}`).toBeGreaterThan(before)
      // Every question another one: no two with the same sentence and the same right answer.
      const same = refs.map((r) => `${r.quiz.ja ?? JSON.stringify(r.quiz.ask)} ${r.quiz.hear ?? ''} ${JSON.stringify(r.quiz.options[r.quiz.answer])}`)
      expect(new Set(same).size, `${id} ${level}`).toBe(same.length)
    }
    const ids = [...topicFiles().values()].flatMap((f) => quizRefs(f).map((r) => r.quiz.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(topicRound(topicFiles().get('keigo')!, 'N4', NO_MEMORY, mulberry32(1)).map(signature)).toHaveLength(TOPIC_ROUND)
  })
})

describe('lessons', () => {
  it('the short ones have 75 different questions or more', () => {
    for (const reader of ['chinese', 'other'] as const)
      for (const [level, kind, lesson] of [['N4', 'grammar', 8], ['N4', 'grammar', 9], ['N5', 'grammar', 13], ['N4', 'vocab', 34], ['N3', 'vocab', 106]] as const)
        expect(lessonSize(level, kind, lesson, reader).size, `${level} ${kind} ${lesson} (${reader})`).toBeGreaterThanOrEqual(75)
  })

  it('five rounds of different questions in every lesson of N5 and N4', () => {
    for (const level of ['N5', 'N4'] as const)
      for (const kind of ['vocab', 'grammar', 'kanji'] as const)
        for (const reader of ['chinese', 'other'] as const)
          for (const lesson of lessonsOf(level, kind)) {
            const { size } = lessonSize(level, kind, lesson, reader)
            const rs = rounds(level, kind, lesson, reader, 5)
            expect((size * rs.length) / rs.reduce((n, r) => n + r.questions.length, 0), `${level} ${kind} ${lesson} (${reader}): ${size} questions`).toBeGreaterThanOrEqual(5)
          }
  })
})

describe('reading, listening and mock exams', () => {
  it('at N5, N4 and N3 there is as much extra practice as there was, and a set of each kind that is new', () => {
    for (const level of ['N5', 'N4', 'N3'] as const) {
      const { path, more } = practiceTexts(level)
      expect(more.length, level).toBeGreaterThanOrEqual(path.length)
      for (const s of setsBeforeRepeat(level)) expect(s.sets, `${level} ${s.skill} ${s.format}, ${SET_SIZE[s.skill][s.format] ?? 1} a set`).toBeGreaterThanOrEqual(1)
    }
  })

  it('after all the practice, two mock exams at N5 and at N4 show nothing met before', () => {
    for (const level of ['N5', 'N4'] as const) expect(mocks(level, 2).map((m) => m.before), level).toEqual([0, 0])
  })

  it('and so does the first one at N3, N2 and N1', () => {
    for (const level of ['N3', 'N2', 'N1'] as const) expect(mocks(level, 1).map((m) => m.before), level).toEqual([0])
  })
})
