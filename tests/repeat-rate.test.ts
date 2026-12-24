/**
 * Practising a lesson again and again (scripts/repeat-rate.ts): 6 rounds of every lesson of every level, right answers. A
 * question is a repeat when it asks the same of the same item in the same sentence; other wrong options do not make it new.
 */
import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/data/schema.ts'
import { mixOf } from '../src/lib/practiceMix.ts'
import { lessonSize, lessonsOf, rounds } from '../scripts/lib/rounds.ts'

/** In the sixth round. N5 waits for its new sentences (PROGRESS.md, part 2): four short lessons run out before that. */
const SIXTH: Partial<Record<(typeof LEVELS)[number], number>> = { N5: 0.13 }

describe.each(LEVELS)('questions asked before, at %s', (level) => {
  it.each(['chinese', 'other'] as const)('words: few in the second round and the sixth (%s)', (reader) => {
    const all = lessonsOf(level, 'vocab').map((lesson) => rounds(level, 'vocab', lesson, reader))
    const share = (i: number) => all.reduce((n, rs) => n + rs[i].repeats, 0) / all.reduce((n, rs) => n + rs[i].questions.length, 0)
    expect(share(1)).toBeLessThanOrEqual(0.05)
    expect(share(5)).toBeLessThanOrEqual(SIXTH[level] ?? 0.1)
    // Before a lesson runs out, hardly any: only what the limits of the mix leave no other choice for.
    const left = all.flatMap((rs) => rs.slice(1).filter((r) => !r.over))
    expect(left.reduce((n, r) => n + r.repeats, 0) / left.reduce((n, r) => n + r.questions.length, 0)).toBeLessThanOrEqual(0.02)
    for (const rs of all) for (const r of rs) expect(r.questions.length).toBeGreaterThanOrEqual(10)
  })

  it.each(['chinese', 'other'] as const)('grammar: none until the questions of the lesson run out (%s)', (reader) => {
    for (const lesson of lessonsOf(level, 'grammar')) {
      const rs = rounds(level, 'grammar', lesson, reader)
      rs.forEach((r, i) => expect(r.repeats === 0 || r.over, `lesson ${lesson}, round ${i + 1}`).toBe(true))
      expect(rs[0].questions.length).toBeGreaterThanOrEqual(10)
    }
  })
})

describe('the rounds after the first', () => {
  it('keep the mix: readings at most a third, and the size', () => {
    for (const lesson of lessonsOf('N5', 'vocab'))
      for (const [i, r] of rounds('N5', 'vocab', lesson, 'chinese').entries()) {
        const readings = r.questions.filter((q) => mixOf(q).reading).length
        expect(readings, `lesson ${lesson}, round ${i + 1}`).toBeLessThanOrEqual(Math.floor(r.questions.length / 3))
        expect(r.questions.length).toBeLessThanOrEqual(15)
        expect(new Set(r.questions.map((q) => q.qid)).size).toBe(r.questions.length)
      }
  })

  it('a lesson has a fixed number of different questions', () => {
    expect(lessonSize('N5', 'vocab', 6, 'other').size).toBe(lessonSize('N5', 'vocab', 6, 'other').size)
    expect(lessonSize('N5', 'grammar', 3, 'other').size).toBeGreaterThan(40)
  })
})
