/**
 * How an exercise opens (lib/opening.ts): with its own questions, another first one every time, and the due cards of other
 * lessons later. Every lesson of every level.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { LEVELS, type Drill, type Level } from '../src/data/schema.ts'
import { decodeQuiz, encodeQuiz, type QuizConfig, type QuizContent, QTYPES } from '../src/lib/customQuiz.ts'
import { memoryOf } from '../src/lib/asked.ts'
import { buildKanjiPractice } from '../src/lib/kanjiPractice.ts'
import { MAX_STARTS, OWN_FIRST, cardsForLesson, freshStart, spreadCards, startCost, startKey } from '../src/lib/opening.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { mixOf, signature } from '../src/lib/practiceMix.ts'
import { buildGrammarPractice, buildVocabPractice, leadQuestion } from '../src/lib/practiceSession.ts'
import { isGame, longRuns, typePrefs } from '../src/lib/practiceTypes.ts'
import { flashQuestion, type ItemLookup } from '../src/lib/questions.ts'
import { allSlots, newQuiz, quizDeck } from '../src/lib/quizDeck.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { dayNumber, type Card } from '../src/lib/srs.ts'
import type { Question } from '../src/lib/types.ts'
import { cleanQuizzes } from '../src/store/quizzes.ts'
import { cleanOpened, newStart, shownToday, useOpened } from '../src/store/opened.ts'
import { EMPTY_PROGRESS, useProgress } from '../src/store/progress.ts'
import { quizContents, quizLevel } from '../scripts/lib/pool.ts'
import { dataFile } from './helpers.ts'

const levels = LEVELS.map(quizLevel)
const words = new Map(levels.flatMap((x) => x.vocab).map((v) => [v.id, v]))
const lookup: ItemLookup = { vocab: words, grammar: new Map(levels.flatMap((x) => x.grammar).map((p) => [p.id, p])) }
const drills = new Map(LEVELS.map((l) => [l, dataFile<Drill[]>(`drills/${l.toLowerCase()}.json`)] as const))
const prefs = typePrefs([], {}, true)
type Reader = 'chinese' | 'other'
type Kind = 'vocab' | 'grammar' | 'kanji'
const KINDS: readonly Kind[] = ['vocab', 'grammar', 'kanji']

const lessonsOf = (level: Level, kind: Kind) => [...new Set((levels.find((d) => d.level === level)![kind] as readonly { lesson: number; extra?: boolean }[]).filter((x) => !x.extra).map((x) => x.lesson))]
function practice(level: Level, kind: Kind, lesson: number, reader: Reader, seed: number): Question[] {
  const d = levels.find((x) => x.level === level)!
  const rng = mulberry32(seed * 977 + lesson)
  if (kind === 'kanji') return buildKanjiPractice(d.kanji.filter((k) => k.lesson === lesson), words, { prefs, reader }, rng)
  const opts = { prefs, ctx: lessonCtx(d as never, kind, lesson), reader, drills: drills.get(level)!.filter((x) => x.step === `${kind}:${lesson}`) }
  return kind === 'vocab' ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), opts, rng) : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), opts, rng)
}
/** The three greetings of the bug: they came first in every lesson. */
const GREETINGS = ['n5-v-0713', 'n5-v-0714', 'n5-v-0715']
const due = (late: number): Card => ({ ef: 2.5, iv: 1, reps: 1, due: dayNumber() - late, lapses: 0 })
const cardsOf = (n: number) => GREETINGS.slice(0, n).map((id) => leadQuestion(id, lookup, { prefs, reader: 'chinese' }, mulberry32(n))!)
const sigs = (qs: readonly Question[]) => qs.map(signature).sort()

beforeEach(() => useOpened.getState().forget())

describe.each(LEVELS)('the exercises of %s', (level) => {
  it.each(['chinese', 'other'] as const)('begin with four of their own, the due cards spread after them (%s)', (reader) => {
    for (const kind of KINDS)
      for (const lesson of lessonsOf(level, kind)) {
        const own = practice(level, kind, lesson, reader, 1)
        for (const n of [0, 1, 2, 3]) {
          const cards = cardsOf(n)
          const all = spreadCards(own, cards)
          const where = `${kind} ${lesson}, ${n} due`
          expect(all.filter((q) => !q.label), where).toEqual(own)
          expect(all.length, where).toBe(own.length + n)
          const at = all.flatMap((q, i) => (q.label === 'review' ? [i] : []))
          for (const i of at) {
            expect(i, where).toBeGreaterThanOrEqual(OWN_FIRST)
            expect(i, where).toBeLessThan(all.length - 1)
            expect(at, where).not.toContain(i + 1)
            // A talk stays on the screen for its questions.
            expect(mixOf(all[i - 1]).group === 'talk' && mixOf(all[i + 1]).group === 'talk', where).toBe(false)
          }
          // Spread: not all at the end.
          if (n === 3) expect(at[2] - at[0], where).toBeGreaterThanOrEqual(4)
          expect(longRuns(all), where).toBeLessThanOrEqual(longRuns(own))
        }
      }
  })

  it('begin with another question every time, ten times in a row', () => {
    for (const kind of KINDS)
      for (const lesson of lessonsOf(level, kind)) {
        const reader = lesson % 2 ? 'chinese' : 'other'
        useOpened.getState().forget()
        const first: string[] = []
        for (let seed = 1; seed <= 10; seed++) {
          const drawn = practice(level, kind, lesson, reader, seed)
          const qs = newStart(drawn)
          expect(sigs(qs)).toEqual(sigs(drawn))
          if (drawn.some(isGame)) expect(isGame(qs.at(-1)!)).toBe(true)
          const talk = qs.flatMap((q, i) => (mixOf(q).group === 'talk' ? [i] : []))
          expect(talk.every((x, i) => !i || x === talk[i - 1] + 1)).toBe(true)
          useOpened.getState().began(qs[0])
          first.push(signature(qs[0]))
        }
        expect(new Set(first).size, `${kind} ${lesson}`).toBe(10)
      }
  })
})

describe('the first question', () => {
  const qs = ['n5-v-0001', 'n5-v-0002', 'n5-v-0003'].map(flashQuestion)
  it('stays when no exercise began with it, else the next one that is new comes first', () => {
    expect(freshStart(qs, [])).toEqual(qs)
    expect(freshStart(qs, [startKey(qs[1])])).toEqual(qs)
    expect(freshStart(qs, [startKey(qs[0])])).toEqual([qs[1], qs[0], qs[2]])
  })
  it('is the one from longest ago when all were first once', () => {
    expect(freshStart(qs, [qs[1], qs[2], qs[0]].map(startKey))[0]).toBe(qs[1])
    // Another question on an item of before is better than the same question.
    const other = { ...qs[0], key: 'another' }
    expect(startCost(other, [startKey(qs[0])])).toBeGreaterThan(0)
    expect(startCost(other, [startKey(qs[0])])).toBeLessThan(startCost(qs[0], [startKey(qs[0])]))
    expect(freshStart([qs[0], other], [startKey(qs[0])])[0]).toBe(other)
  })
  it('is never a due card or one of the level below, when there is another', () => {
    const [a, b, c] = qs
    expect(freshStart([{ ...a, label: 'review' as const }, { ...b, label: 'N5' as const }, c], [startKey(c)])[0]).toBe(c)
    const labelled = [{ ...a, label: 'N5' as const }]
    expect(freshStart(labelled, [])).toEqual(labelled)
    expect(freshStart([], [])).toEqual([])
  })
})

describe('a short exercise', () => {
  const own = (n: number) => Array.from({ length: n }, (_, i) => flashQuestion(`n5-v-000${i + 1}`))
  it('has a place for fewer due cards, or for none', () => {
    const labels = (n: number, cards: number) => spreadCards(own(n), cardsOf(cards)).map((q) => (q.label ? 'x' : '.')).join('')
    expect(labels(0, 3)).toBe('')
    expect(labels(4, 3)).toBe('....')
    expect(labels(5, 3)).toBe('....x.')
    expect(labels(6, 3)).toBe('....x.x.')
    expect(labels(8, 1)).toBe('......x..')
  })
})

describe('a due card', () => {
  const cards = Object.fromEntries([...GREETINGS, 'n5-v-0001#te'].map((id) => [id, due(1)]))
  const pick = (own: string[] = []) => cardsForLesson(cards, Object.keys(cards), new Set(own), shownToday(), dayNumber(), mulberry32(1)).sort()
  it('that a lesson showed is not in another one that day, answered or not; tomorrow it is', () => {
    useProgress.getState().replace({ ...EMPTY_PROGRESS, cards })
    expect(pick()).toHaveLength(4)
    useOpened.getState().showed(flashQuestion(GREETINGS[0]))
    // A word of the lesson itself that was wrong is due at once, and was shown as well.
    useOpened.getState().showed(flashQuestion('n5-v-0100'))
    useProgress.getState().answer(['n5-v-0100'], 1)
    expect(cardsForLesson(useProgress.getState().cards, ['n5-v-0100'], new Set(), shownToday(), dayNumber(), mulberry32(1))).toEqual([])
    expect(pick()).toEqual(['n5-v-0001#te', GREETINGS[1], GREETINGS[2]])
    // A wrong answer leaves it due today: still not in another lesson. The review has it, and nothing was lost.
    useProgress.getState().answer([GREETINGS[0]], 1)
    expect(pick()).not.toContain(GREETINGS[0])
    expect(Object.keys(useProgress.getState().cards).sort()).toEqual([...Object.keys(cards), 'n5-v-0100'].sort())
    expect(pick(['n5-v-0001'])).toEqual([GREETINGS[1], GREETINGS[2]])
    for (const id of Object.keys(cards)) useOpened.getState().showed(flashQuestion(id))
    expect(pick()).toEqual([])
    useOpened.setState({ day: dayNumber() - 1 })
    expect(pick()).toHaveLength(4)
    useOpened.getState().showed(flashQuestion(GREETINGS[2]))
    expect(useOpened.getState()).toMatchObject({ day: dayNumber(), cards: [GREETINGS[2]] })
  })
})

describe('what is remembered', () => {
  it('is small, and a broken save is an empty one', () => {
    for (let i = 0; i < MAX_STARTS + 20; i++) useOpened.getState().began(flashQuestion(`n5-v-${i}`))
    expect(useOpened.getState().starts).toHaveLength(MAX_STARTS)
    expect(useOpened.getState().starts.at(-1)).toBe(startKey(flashQuestion(`n5-v-${MAX_STARTS + 19}`)))
    for (const x of [undefined, null, 5, 'x', [], { starts: 'x', day: 'x', cards: 7 }, { starts: [1, {}], day: 1.5, cards: [null] }]) expect(cleanOpened(x)).toEqual({ starts: [], day: 0, cards: [] })
    expect(cleanOpened({ starts: ['a b'], day: 20_000, cards: ['n5-v-0001'] })).toEqual({ starts: ['a b'], day: 20_000, cards: ['n5-v-0001'] })
  })
})

describe('a new custom quiz', () => {
  const content: QuizContent = quizContents().other
  const base = (patch: Partial<QuizConfig>): QuizConfig => ({ sources: ['mistakes', 'due'], types: [...QTYPES], count: 10, order: 'mixed', mode: 'practice', v: 3, reader: 'other', ...patch })
  for (const order of ['mixed', 'grouped'] as const)
    it(`never begins with the mistakes or due cards that all of them have (${order})`, () => {
      const first: string[] = []
      let next = 0
      for (let i = 0; i < 10; i++) {
        const config = base({ order, sources: ['mistakes', 'due', `vocab:N5:${i + 3}`], lists: { mistakes: GREETINGS.slice(0, 2), due: [GREETINGS[2]] } })
        const made = newQuiz(config, content, 500 + i, memoryOf({}), useOpened.getState().starts, () => 9000 + next++)
        // Its address says all of it: the same questions after a reload, and for a friend.
        expect(decodeQuiz(encodeQuiz(made))).toMatchObject({ seed: made.seed, config: { personalLater: true, order } })
        const deck = quizDeck(made.config, content, made.seed)
        const qs = allSlots(deck).map((_, k) => deck.at(k)!)
        expect(qs).toHaveLength(10)
        expect(qs[0].source).toBe(`vocab:N5:${i + 3}`)
        if (order === 'grouped') expect(qs.at(-1)!.source).toBe('due')
        else expect(longRuns(qs.map((x) => x.q))).toBeLessThanOrEqual(1)
        expect(new Set(qs.flatMap((x) => x.q.itemIds).filter((id) => GREETINGS.includes(id))).size).toBe(3)
        useOpened.getState().began(qs[0].q)
        first.push(signature(qs[0].q))
      }
      expect(new Set(first).size).toBe(10)
    })
  it('only of mistakes begins with another one each time', () => {
    const config = base({ sources: ['mistakes'], lists: { mistakes: GREETINGS } })
    const first = [1, 2, 3].map((seed) => {
      let n = seed * 100
      const made = newQuiz(config, content, seed, memoryOf({}), useOpened.getState().starts, () => n++)
      const { q } = quizDeck(made.config, content, made.seed).at(0)!
      useOpened.getState().began(q)
      return q.itemIds[0]
    })
    expect(new Set(first).size).toBe(3)
  })
  it('that was made before keeps its questions and their order', () => {
    const config = base({ order: 'grouped', sources: ['mistakes', 'vocab:N5:3'], lists: { mistakes: GREETINGS } })
    expect(quizDeck(config, content, 5).at(0)!.source).toBe('mistakes')
    expect(newQuiz({ ...config, pick: '000000' }, content, 5, memoryOf({}), []).config.pick).toBe('000000')
    expect(newQuiz({ ...config, v: 2 }, content, 5, memoryOf({}), [])).toEqual({ config: { ...config, v: 2 }, seed: 5 })
    const saved = cleanQuizzes({ presets: [], recent: [{ id: 'a', config: { ...config, personalLater: true }, seed: 5, at: 1 }] })
    expect(saved.recent[0].config.personalLater).toBe(true)
  })
})
