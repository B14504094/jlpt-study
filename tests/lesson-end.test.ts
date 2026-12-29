/**
 * What the end of a lesson exercise promises: 「這一課還有 4 個還沒練到」 and 「再練一輪」. The next round really brings what is
 * left, so a learner who answers right finishes any lesson within a few rounds.
 */
import { describe, expect, it } from 'vitest'
import { LEVELS, type Level } from '../src/data/schema.ts'
import { askedSigs, memoryOf, withAsked, type AskedMap } from '../src/lib/asked.ts'
import { buildKanjiPractice } from '../src/lib/kanjiPractice.ts'
import { lessonLeft } from '../src/lib/path.ts'
import { buildGrammarPractice, buildVocabPractice } from '../src/lib/practiceSession.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { review, type Card } from '../src/lib/srs.ts'
import type { Reader } from '../src/lib/readerPath.ts'
import { quizLevel } from '../scripts/lib/pool.ts'
import { allWords, kanjiOptions, lessonOptions, lessonsOf, type LessonKind } from '../scripts/lib/rounds.ts'

const itemsOf = (level: Level, kind: LessonKind, lesson: number) => (quizLevel(level)[kind] as readonly { id: string; lesson: number }[]).filter((x) => x.lesson === lesson)

/** How many items of the lesson are left after each round, when every answer is right. */
function play(level: Level, kind: LessonKind, lesson: number, reader: Reader, rounds: number): number[] {
  const items = itemsOf(level, kind, lesson)
  const cards: Record<string, Card> = {}
  let map: AskedMap = {}
  const left: number[] = []
  for (let i = 0; i < rounds && left.at(-1) !== 0; i++) {
    const rng = mulberry32(lesson * 100 + i)
    const more = { memory: memoryOf(map), known: new Set(Object.keys(cards)) }
    const qs =
      kind === 'kanji'
        ? buildKanjiPractice(items as never, allWords(), { ...kanjiOptions(level, lesson, reader), ...more }, rng)
        : (kind === 'vocab' ? buildVocabPractice : buildGrammarPractice)(items as never, { ...lessonOptions(level, kind, lesson, reader), ...more }, rng)
    for (const q of qs) {
      map = withAsked(map, askedSigs(q), { round: 30_000_000 + i, result: 'right' })
      for (const id of q.itemIds) cards[id] = review(cards[id], 4, 20_000 + i)
    }
    left.push(lessonLeft(items.map((x) => x.id), cards).left)
  }
  return left
}

describe('what is left of a lesson', () => {
  it('counts what was never learned, and knows whether some of it was asked and wrong', () => {
    const right = review(undefined, 4, 1)
    const wrong = review(undefined, 1, 1)
    expect(lessonLeft(['a', 'b', 'c'], {})).toEqual({ left: 3, missed: false })
    expect(lessonLeft(['a', 'b', 'c'], { a: right })).toEqual({ left: 2, missed: false })
    expect(lessonLeft(['a', 'b', 'c'], { a: right, b: wrong })).toEqual({ left: 2, missed: true })
    expect(lessonLeft(['a', 'b'], { a: right, b: right })).toEqual({ left: 0, missed: false })
  })

  for (const reader of ['other', 'chinese'] as Reader[])
    it.each(LEVELS.flatMap((l) => (['vocab', 'grammar', 'kanji'] as const).map((k) => [l, k] as const)))(`%s %s: another round brings what is left, and the lesson ends within three (${reader})`, (level, kind) => {
      const lessons = lessonsOf(level, kind)
      for (const lesson of lessons.filter((_, i) => i % Math.ceil(lessons.length / 25) === 0)) {
        const left = play(level, kind, lesson, reader, 4)
        const where = `${level} ${kind} ${lesson}: ${left.join(' → ')}`
        expect(left.at(-1), where).toBe(0)
        expect(left.length, where).toBeLessThanOrEqual(3)
      }
    })
})
