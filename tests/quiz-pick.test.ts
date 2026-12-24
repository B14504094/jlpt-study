/** A new custom quiz with a number of questions asks what the learner was not asked yet (lib/quizDeck.ts: pickUnseen). */
import { describe, expect, it } from 'vitest'
import { askedSigs, memoryOf, withAsked, type AskedMap } from '../src/lib/asked.ts'
import { PICK_MAX, PICK_WIDTH, QTYPES, decodeQuiz, encodeQuiz, type QuizConfig, type QuizContent } from '../src/lib/customQuiz.ts'
import { pickUnseen, quizDeck, type QuizDeck } from '../src/lib/quizDeck.ts'
import { longRuns } from '../src/lib/practiceTypes.ts'
import { signature } from '../src/lib/practiceMix.ts'
import { cleanQuizzes, useQuizzes } from '../src/store/quizzes.ts'
import { quizContents } from '../scripts/lib/pool.ts'

const content: QuizContent = quizContents().other
const SOURCES = ['vocab:N5:5', 'vocab:N5:6', 'grammar:N5:3']
const config = (patch: Partial<QuizConfig> = {}): QuizConfig => ({ sources: SOURCES, types: [...QTYPES], count: 20, order: 'mixed', mode: 'practice', v: 3, reader: 'other', ...patch })
const asked = (d: QuizDeck) => Array.from({ length: d.total }, (_, i) => d.at(i)!)
const after = (map: AskedMap, d: QuizDeck, round: number) => asked(d).reduce((m, x) => withAsked(m, askedSigs(x.q), { round, result: 'right' }), map)

describe('a new quiz with a number of questions', () => {
  it('stays as it was when nothing of it was asked before', () => {
    expect(pickUnseen(config(), content, 7, memoryOf({}))).toBeUndefined()
    expect(pickUnseen(config(), content, 7, memoryOf(withAsked({}, ['something else'], { round: 1, result: 'right' })))).toBeUndefined()
  })

  it('asks other questions, round after round', () => {
    let map: AskedMap = {}
    const seen = new Set<string>()
    for (let r = 0; r < 4; r++) {
      const pick = pickUnseen(config(), content, 100 + r, memoryOf(map))
      expect(!!pick).toBe(r > 0)
      const deck = quizDeck(config({ pick }), content, 100 + r)
      expect(deck.total).toBe(20)
      const qs = asked(deck)
      expect(qs.every(Boolean)).toBe(true)
      expect(new Set(qs.map((x) => x.q.qid)).size).toBe(20)
      const again = qs.filter((x) => seen.has(signature(x.q)))
      expect(again.map((x) => signature(x.q)), `round ${r + 1}`).toEqual([])
      // Still a quiz like the others: from every source, and mixed.
      expect(new Set(qs.map((x) => x.source)).size).toBe(SOURCES.length)
      expect(longRuns(qs.map((x) => x.q))).toBeLessThanOrEqual(1)
      for (const x of qs) seen.add(signature(x.q))
      map = after(map, deck, 1000 + r)
    }
  })

  it('then those asked longest ago', () => {
    const one = config({ sources: ['vocab:N5:5'], types: ['meaning'], count: 8 })
    const every = quizDeck({ ...one, count: 'all' }, content, 1)
    let map: AskedMap = {}
    asked(every).forEach((x, i) => (map = withAsked(map, askedSigs(x.q), { round: 100 + i, result: 'right' })))
    const deck = quizDeck({ ...one, pick: pickUnseen(one, content, 5, memoryOf(map)) }, content, 5)
    expect(new Set(asked(deck).map((x) => signature(x.q)))).toEqual(new Set(asked(every).slice(0, 8).map((x) => signature(x.q))))
  })

  it('leaves "go through all", big quizzes and quizzes with a pick alone', () => {
    const map = memoryOf(after({}, quizDeck(config({ count: 'all' }), content, 1), 10))
    expect(pickUnseen(config({ count: 'all' }), content, 1, map)).toBeUndefined()
    expect(pickUnseen(config({ count: PICK_MAX + 1 }), content, 1, map)).toBeUndefined()
    expect(pickUnseen(config({ pick: '000000' }), content, 1, map)).toBeUndefined()
    expect(pickUnseen(config({ v: 2 }), content, 1, map)).toBeUndefined()
    expect(pickUnseen(config(), content, 1, map)).toBeDefined()
  })

  it('a link and a saved quiz keep the questions; links without a pick are what they were', () => {
    const map = after({}, quizDeck(config(), content, 1), 10)
    const quiz = config({ pick: pickUnseen(config(), content, 2, memoryOf(map)) })
    const link = decodeQuiz(encodeQuiz({ config: quiz, seed: 2 }))!
    expect(link.config.pick).toBe(quiz.pick)
    expect(quizDeck(link.config, content, 2).fingerprint()).toBe(quizDeck(quiz, content, 2).fingerprint())
    expect(encodeQuiz({ config: config(), seed: 2 })).not.toContain('pick')
    expect(quizDeck(config(), content, 2).fingerprint()).not.toBe(quizDeck(quiz, content, 2).fingerprint())
    useQuizzes.getState().addRecent(quiz, 2)
    expect(cleanQuizzes(JSON.parse(JSON.stringify(useQuizzes.getState()))).recent[0].config.pick).toBe(quiz.pick)
    // A saved choice of lessons is for new quizzes: it has no questions of its own.
    useQuizzes.getState().savePreset('mine', quiz)
    expect(useQuizzes.getState().presets[0].config.pick).toBeUndefined()
  })

  it('a broken or old pick still gives a full quiz', () => {
    for (const pick of ['zzzzzz'.repeat(5), '0'.repeat(PICK_WIDTH)]) {
      const deck = quizDeck(config({ pick }), content, 3)
      expect(deck.total).toBe(20)
      expect(asked(deck).every(Boolean)).toBe(true)
    }
    const text = encodeQuiz({ config: config(), seed: 1 })
    expect(decodeQuiz(`${text}&pick=abc`)!.config.pick).toBeUndefined()
    expect(decodeQuiz(`${text}&pick=${'%3Cb%3E'}`)!.config.pick).toBeUndefined()
  })
})
