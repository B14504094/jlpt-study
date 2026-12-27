import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TOPICS, type GrammarPoint, type Kanji, type Level, type ListeningFile, type PathFile, type ReadingFile, type TopicFile, type TopicId, type VocabItem } from '../src/data/schema.ts'
import {
  MAX_COUNT,
  QTYPES,
  SHORT_MAX,
  availableUnits,
  buildQuiz,
  canonicalSources,
  conjFormsAt,
  decodeQuiz,
  encodeQuiz,
  packSources,
  quizFingerprint,
  scoreQuiz,
  unpackSources,
  type QuizConfig,
  type QuizContent,
  type QuizLevel,
} from '../src/lib/customQuiz.ts'
import { CHUNK, allSlots, pickDeck, quizDeck, resumeDeck, suggestedTime, type QuizDeck } from '../src/lib/quizDeck.ts'
import { longRuns, practiceType } from '../src/lib/practiceTypes.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'

// Long quizzes: any number of questions (or no end), planned at once and made in chunks, the same for everyone who
// has the link, and picked up again after a break.

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../src/data/${path}`, import.meta.url), 'utf8')) as T

function level(l: Level): QuizLevel {
  const c = l.toLowerCase()
  return {
    level: l,
    vocab: withCheckedVocab(read<VocabItem[]>(`vocab/${c}.json`), l),
    grammar: withCheckedGrammar(read<{ points: GrammarPoint[] }>(`grammar/${c}.json`).points, l),
    kanji: withCheckedKanji(read<{ kanji: Kanji[] }>(`kanji/${c}.json`).kanji, l),
    reading: read<ReadingFile>(`reading/${c}.json`),
    listening: read<ListeningFile>(`listening/${c}.json`).items,
    path: read<PathFile>(`path/${c}.json`),
  }
}
const N5 = level('N5')
const N4 = level('N4')
const content: QuizContent = {
  levels: new Map([
    ['N5', N5],
    ['N4', N4],
  ]),
  topics: new Map(TOPICS.map((t) => [t as TopicId, read<TopicFile>(`topics/${t}.json`)])),
  words: new Map([...N5.vocab, ...N4.vocab].map((v) => [v.id, v])),
  reader: 'other',
}

const everySource = (d: QuizLevel): string[] => {
  const s = new Set<string>()
  for (const x of d.vocab) s.add(`vocab:${d.level}:${x.lesson}`)
  for (const x of d.grammar) s.add(`grammar:${d.level}:${x.lesson}`)
  for (const x of d.kanji) s.add(`kanji:${d.level}:${x.lesson}`)
  for (const x of d.reading!.passages) s.add(`reading:${d.level}:${x.format}`)
  if (d.reading!.cloze.length) s.add(`reading:${d.level}:cloze`)
  for (const x of d.listening) s.add(`listening:${d.level}:${x.format}`)
  for (const t of TOPICS) s.add(`topic:${d.level}:${t}`)
  for (const f of conjFormsAt(d.level)) s.add(`conj:${d.level}:${f}`)
  return [...s]
}
const ALL = [...everySource(N5), ...everySource(N4)]
const WORDS = ['vocab:N5:3', 'vocab:N5:4']

const config = (patch: Partial<QuizConfig>): QuizConfig => ({ sources: ALL, types: [...QTYPES], count: 1000, order: 'mixed', mode: 'practice', v: 3, ...patch })
const questions = (d: QuizDeck, n = d.total!) => Array.from({ length: n }, (_, i) => d.at(i)!)
const ids = (d: QuizDeck, n = d.total!) => Array.from({ length: n }, (_, i) => d.slot(i)!.id)

describe('a quiz of any size', () => {
  it('makes 1,000 different questions, none missing', () => {
    const deck = quizDeck(config({}), content, 7)
    expect(deck.total).toBe(1000)
    const all = questions(deck)
    expect(all.every(Boolean)).toBe(true)
    expect(new Set(ids(deck)).size).toBe(1000)
    expect(new Set(all.map((x) => x.q.qid)).size).toBe(1000)
  })

  it('plans 1,000 questions from two whole levels and makes the first ones well within a second', () => {
    quizDeck(config({ sources: WORDS }), content, 1).at(0)
    const t = performance.now()
    const deck = quizDeck(config({}), content, 8)
    expect(deck.at(0)).toBeDefined()
    expect(performance.now() - t).toBeLessThan(1000)
  })

  it('makes the questions in chunks, when they are reached', () => {
    const cfg = config({ sources: ['vocab:N5:3', 'vocab:N5:4', 'vocab:N5:5', 'vocab:N5:6', 'vocab:N5:7'], types: ['meaning'], count: 'all' })
    const deck = quizDeck(cfg, content, 3)
    expect(deck.total).toBeGreaterThan(2 * CHUNK)
    // Asking for one question makes its chunk, and the same question again costs nothing (it is the same object).
    expect(deck.at(0)).toBe(deck.at(0))
    const later = deck.at(CHUNK + 3)
    expect(later).toEqual(quizDeck(cfg, content, 3).at(CHUNK + 3))
  })

  it('"all" asks everything the sources have once; a larger number asks no more than that', () => {
    const all = quizDeck(config({ count: 'all' }), content, 5)
    expect(all.total).toBe(all.available)
    expect(all.total).toBeGreaterThan(3000)
    expect(new Set(ids(all)).size).toBe(all.total)
    expect(quizDeck(config({ count: MAX_COUNT }), content, 5).total).toBe(all.total)
    for (const i of [0, 2345, all.total! - 1]) expect(all.at(i)).toBeDefined()
    expect(all.at(all.total!)).toBeUndefined()
  })

  it('counts only what can really be asked with the chosen types', () => {
    // Few words have a synonym taught by then: those that have none are not counted.
    const cfg = config({ sources: ['vocab:N5:30', 'vocab:N5:31', 'vocab:N5:32'], types: ['synonym', 'context'], count: 'all' })
    const deck = quizDeck(cfg, content, 5)
    const listed = [...availableUnits(cfg, content).values()].flat().length
    expect(deck.available).toBeLessThanOrEqual(listed)
    expect(questions(deck).filter(Boolean)).toHaveLength(deck.available)
  })

  it('whether an item can be asked as a type never depends on chance (the count and the plan rely on it)', () => {
    let checked = 0
    for (const unit of [...availableUnits(config({}), content).values()].flat()) {
      for (const type of unit.types) {
        const first = !!unit.make(type, mulberry32(1))
        for (const s of [2, 99, 4242]) if (!!unit.make(type, mulberry32(s)) !== first) expect.fail(`${unit.key} as ${type}`)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(10_000)
  })

  it('spreads the questions evenly over the sources and lets the others fill in when one runs out', () => {
    const count = (deck: QuizDeck) => {
      const m = new Map<string, number>()
      for (const s of allSlots(deck)) m.set(s.source, (m.get(s.source) ?? 0) + 1)
      return m
    }
    const even = count(quizDeck(config({ sources: ['vocab:N5:3', 'grammar:N5:2', 'kanji:N5:1', 'topic:N5:particles'], count: 12 }), content, 7))
    expect([...even.values()]).toEqual([3, 3, 3, 3])
    const points = N5.grammar.filter((p) => p.lesson === 1).length
    const short = count(quizDeck(config({ sources: ['grammar:N5:1', ...WORDS], count: 30 }), content, 3))
    expect(short.get('grammar:N5:1')).toBe(points)
  })

  it('never asks more than two questions of one kind in a row, also between the parts it is mixed in', () => {
    const types: QuizConfig['types'] = ['meaning', 'wordListen', 'typedReading', 'kanji', 'kanjiReading', 'grammarFill', 'order']
    for (const seed of [1, 2, 3]) {
      const deck = quizDeck(config({ sources: ALL.filter((s) => /^(vocab|grammar|kanji):/.test(s)), types, count: 600 }), content, seed)
      const qs = questions(deck).map((x) => x.q)
      expect(new Set(qs.map(practiceType)).size).toBeGreaterThan(4)
      expect(longRuns(qs)).toBe(0)
    }
  })

  it('keeps each source together in grouped order', () => {
    const seq = allSlots(quizDeck(config({ count: 300, order: 'grouped' }), content, 4)).map((s) => s.source)
    const runs = seq.filter((s, i) => s !== seq[i - 1])
    expect(runs).toEqual(canonicalSources([...new Set(seq)]))
  })
})

describe('going through all', () => {
  it.each(['practice', 'test'] as const)('%s: asks every available question exactly once, then ends', (mode) => {
    for (const order of ['mixed', 'grouped'] as const) {
      const cfg = config({ count: 'all', mode, order })
      const deck = quizDeck(cfg, content, 11)
      expect(deck.total).toBe(deck.available)
      expect(deck.total).toBeGreaterThan(3000)
      const list = ids(deck)
      expect(new Set(list).size).toBe(list.length)
      // Every item of every source that can be asked at all, and no other.
      const units = [...availableUnits(cfg, content).values()].flat()
      const can = units.filter((u) => u.types.some((t) => u.make(t, mulberry32(1)))).map((u) => u.key)
      expect(new Set(list)).toEqual(new Set(can))
      // No second round.
      expect(deck.slot(deck.total)).toBeUndefined()
      expect(deck.at(deck.total)).toBeUndefined()
      expect(deck.at(deck.total - 1)).toBeDefined()
    }
  })

  it('a quiz with a number ends at that number', () => {
    for (const count of [1, 10, 333]) {
      const deck = quizDeck(config({ count }), content, 5)
      expect(deck.total).toBe(count)
      expect(deck.slot(count - 1)).toBeDefined()
      expect(deck.slot(count)).toBeUndefined()
    }
  })

  it('comes in another order with another seed', () => {
    const cfg = config({ sources: WORDS, count: 'all' })
    const [a, b] = [ids(quizDeck(cfg, content, 1)), ids(quizDeck(cfg, content, 2))]
    expect(a).not.toEqual(b)
    expect(new Set(a)).toEqual(new Set(b))
  })

  it('works with one question, and with none', () => {
    const one = quizDeck(config({ sources: ['mistakes'], lists: { mistakes: [N5.vocab[0].id] }, count: 'all' }), content, 1)
    expect(one.total).toBe(1)
    expect(one.at(0)).toBeDefined()
    expect(one.at(1)).toBeUndefined()
    const none = quizDeck(config({ sources: ['vocab:N5:999'], count: 'all' }), content, 1)
    expect(none.total).toBe(0)
    expect(none.at(0)).toBeUndefined()
  })

  it('a link to the old endless mode goes through all, with the questions its first round had', () => {
    const cfg = config({ sources: WORDS, count: 'all' })
    const mine = quizDeck(cfg, content, 3)
    for (const mode of ['practice', 'test'] as const) {
      const old = encodeQuiz({ config: { ...cfg, mode }, seed: 3, fingerprint: mine.fingerprint() }).replace('n=all', 'n=endless')
      expect(old).toContain('n=endless')
      expect(decodeQuiz(old)!.config).toEqual(decodeQuiz(old.replace('n=endless', 'n=all'))!.config)
      expect(decodeQuiz(old)!.config.count).toBe('all')
    }
    // The first questions of such a link, as they were when there was an endless mode.
    const link = 'src=vocab:N5:3-4&types=meaning,wordListen&n=endless&order=mixed&mode=practice&v=2&rd=other&seed=3&fp=1j4diij'
    const shared = decodeQuiz(link)!
    expect(quizDeck(shared.config, content, shared.seed).fingerprint()).toBe(shared.fingerprint)
  })
})

describe('share links of long quizzes', () => {
  it.each([250, 1000, 5000, 'all'] as const)('%s: a friend gets exactly the same questions', (count) => {
    const cfg = config({ count, reader: 'other' })
    const mine = quizDeck(cfg, content, 2024)
    const link = encodeQuiz({ config: cfg, seed: 2024, fingerprint: mine.fingerprint() })
    const friend = decodeQuiz(link)!
    expect(friend.config.count).toBe(count)
    const theirs = quizDeck(friend.config, content, friend.seed)
    expect(theirs.fingerprint()).toBe(friend.fingerprint)
    const n = Math.min(mine.total, 1500)
    expect(ids(theirs, n)).toEqual(ids(mine, n))
    // Also when they jump ahead: a question does not depend on the ones made before it.
    for (const i of [n - 1, 777 % n, 0]) expect(theirs.at(i)).toEqual(mine.at(i))
  })

  it('gives the same questions to a friend with the other reader profile', () => {
    const cfg = config({ sources: ['kanji:N5:1', 'kanji:N5:2', 'vocab:N5:3'], count: 'all', reader: 'other' })
    const mine = quizDeck(cfg, content, 5)
    const friend = decodeQuiz(encodeQuiz({ config: cfg, seed: 5 }))!
    const theirs = quizDeck(friend.config, { ...content, reader: 'chinese' }, 5)
    expect(theirs.fingerprint()).toBe(mine.fingerprint())
    expect(questions(theirs)).toEqual(questions(mine))
    // Without it the two readers get different questions.
    expect(quizDeck({ ...cfg, reader: undefined }, { ...content, reader: 'chinese' }, 5).fingerprint()).not.toBe(mine.fingerprint())
  })

  it('notices that the content is another one', () => {
    const cfg = config({ sources: WORDS, count: 500 })
    const fewer: QuizContent = { ...content, levels: new Map([['N5', { ...N5, vocab: N5.vocab.filter((v) => v.lesson !== 4) }]]) }
    expect(quizDeck(cfg, fewer, 1).fingerprint()).not.toBe(quizDeck(cfg, content, 1).fingerprint())
  })

  it('notices it too when only a question far into the quiz is another one', () => {
    const cfg = config({ count: 1000 })
    const mine = quizDeck(cfg, content, 1)
    const start = quizFingerprint(questions(mine, CHUNK))
    const without = (id: string): QuizContent => {
      const vocab = N5.vocab.filter((v) => v.id !== id)
      return { ...content, levels: new Map([['N5', { ...N5, vocab }], ['N4', N4]]), words: new Map([...vocab, ...N4.vocab].map((v) => [v.id, v])) }
    }
    const late = allSlots(mine).slice(500).filter((s) => s.source.startsWith('vocab:N5:'))
    const other = late.map((s) => quizDeck(cfg, without(s.id), 1)).find((d) => quizFingerprint(questions(d, CHUNK)) === start)!
    expect(other.fingerprint()).not.toBe(mine.fingerprint())
  })

  it('a link from before the long quizzes gives the questions it always gave', () => {
    const old = decodeQuiz('src=vocab:N5:3,grammar:N5:2,topic:N5:particles&types=meaning,grammarFill,topic&n=20&order=mixed&mode=practice&seed=42')!
    expect(old.config.v).toBeUndefined()
    const built = buildQuiz(old.config, content, 42)
    const deck = quizDeck(old.config, content, 42)
    expect(questions(deck)).toEqual(built)
    expect(deck.fingerprint()).toBe(quizFingerprint(built))
    // Such a link never had more than 200, nor words for the number.
    expect(decodeQuiz(`src=vocab:N5:3&types=meaning&n=${SHORT_MAX + 1}&seed=1`)).toBeUndefined()
    expect(decodeQuiz('src=vocab:N5:3&types=meaning&n=all&seed=1')).toBeUndefined()
  })

  it('reads the new options, and refuses nonsense', () => {
    const base = 'src=vocab:N5:3&types=meaning&seed=1&v=2'
    expect(decodeQuiz(`${base}&n=1500`)!.config.count).toBe(1500)
    expect(decodeQuiz(`${base}&n=${MAX_COUNT + 1}`)).toBeUndefined()
    expect(decodeQuiz(`${base}&n=lots`)).toBeUndefined()
    // Links from before the long quizzes had no such words.
    expect(decodeQuiz('src=vocab:N5:3&types=meaning&seed=1&n=endless')).toBeUndefined()
    expect(decodeQuiz(`${base}&n=50&mode=test&sec=30`)!.config).toMatchObject({ perQuestion: 30 })
    expect(decodeQuiz(`${base}&n=50&mode=test&min=600`)!.config).toMatchObject({ minutes: 600 })
    expect(decodeQuiz(`${base}&n=50&mode=practice&sec=30`)!.config.perQuestion).toBeUndefined()
    expect(decodeQuiz(`${base}&n=1500&vs=1200-1500`)!.vs).toEqual({ correct: 1200, total: 1500 })
  })

  it('writes the sources of a level together, so a link to everything stays short', () => {
    const keys = canonicalSources(ALL)
    const packed = packSources(keys)
    expect(unpackSources(packed)).toEqual(keys)
    expect(packed.join(',').length).toBeLessThan(keys.join(',').length / 2)
    expect(packSources(['mistakes', 'vocab:N5:1', 'vocab:N5:2', 'vocab:N5:4', 'reading:N5:short', 'reading:N5:cloze'])).toEqual(['mistakes', 'vocab:N5:1-2.4', 'reading:N5:short.cloze'])
    // A range someone typed cannot fill the memory.
    expect(unpackSources(['vocab:N5:1-9999']).length).toBeLessThanOrEqual(500)
    expect(unpackSources(['vocab:N5:9-2'])).toEqual([])
    expect(unpackSources(['topic:N5:1-3'])).toEqual(['topic:N5:1-3'])
  })
})

describe('picking a quiz up again', () => {
  const cfg = config({ sources: [...WORDS, 'grammar:N5:2'], count: 40 })

  it('is the same quiz when nothing changed', () => {
    const deck = quizDeck(cfg, content, 9)
    const done = allSlots(deck).slice(0, 15)
    const again = resumeDeck(quizDeck(cfg, content, 9), done)
    expect(again.kept.every(Boolean)).toBe(true)
    expect(ids(again.deck)).toEqual(ids(deck))
    expect(again.deck.at(20)).toEqual(deck.at(20))
  })

  it('after an update of the lessons it keeps what was answered and asks nothing twice', () => {
    const before = quizDeck(cfg, content, 9)
    const done = allSlots(before).slice(0, 15)
    const gone = done.find((s) => s.source === 'vocab:N5:3')!
    const vocab = N5.vocab.filter((v) => v.id !== gone.id)
    const after: QuizContent = { ...content, levels: new Map([['N5', { ...N5, vocab }]]), words: new Map(vocab.map((v) => [v.id, v])) }
    const { deck, kept } = resumeDeck(quizDeck(cfg, after, 9), done)
    expect(kept).toEqual(done.map((s) => s.id !== gone.id))
    const list = ids(deck)
    expect(list.slice(0, 14)).toEqual(done.filter((s) => s.id !== gone.id).map((s) => s.id))
    expect(new Set(list).size).toBe(list.length)
    expect(list).toHaveLength(40)
    expect(questions(deck).every(Boolean)).toBe(true)
  })

  it('a quiz that was all answered stays over, also when the lessons have more by now', () => {
    const all = config({ sources: WORDS, count: 'all' })
    const fewer: QuizContent = { ...content, levels: new Map([['N5', { ...N5, vocab: N5.vocab.filter((v) => v.id !== N5.vocab.find((x) => x.lesson === 3)!.id) }]]) }
    const done = allSlots(quizDeck(all, fewer, 9))
    const now = quizDeck(all, content, 9)
    expect(now.total).toBe(done.length + 1)
    const over = resumeDeck(now, done, true).deck
    expect(over.total).toBe(done.length)
    expect(over.at(done.length)).toBeUndefined()
    expect(ids(over)).toEqual(done.map((s) => s.id))
    // One that was still going on asks the new question too.
    expect(resumeDeck(now, done.slice(0, 5)).deck.total).toBe(done.length + 1)
  })

  it('the wrong ones are asked again as they were', () => {
    const deck = quizDeck(config({ count: 1000 }), content, 9)
    const wrong = [3, 500, 999].map((i) => deck.slot(i)!)
    const retry = pickDeck(deck, wrong)
    expect(retry.total).toBe(3)
    expect(questions(retry)).toEqual([3, 500, 999].map((i) => deck.at(i)))
  })
})

describe('time and score of a long quiz', () => {
  it('suggests a time that grows with the number of questions', () => {
    const slots = (count: number, types: QuizConfig['types'] = [...QTYPES]) => allSlots(quizDeck(config({ count, types }), content, 2))
    const [a, b, c] = [10, 100, 1000].map((n) => suggestedTime(slots(n)).minutes)
    expect(a).toBeLessThan(b)
    expect(b).toBeLessThan(c)
    expect(b / a).toBeGreaterThan(5)
    expect(c / b).toBeGreaterThan(7)
    // Reading takes longer than choosing a meaning.
    expect(suggestedTime([{ type: 'reading' }]).seconds).toBeGreaterThan(suggestedTime([{ type: 'meaning' }]).seconds)
    expect(suggestedTime([])).toEqual({ minutes: 1, seconds: 30 })
  })

  it('a link can carry the suggested time of even the largest quiz', () => {
    const cfg = config({ count: MAX_COUNT, mode: 'test', perQuestion: undefined, minutes: suggestedTime(Array.from({ length: MAX_COUNT }, () => ({ type: 'reading' }))).minutes })
    expect(decodeQuiz(encodeQuiz({ config: cfg, seed: 1 }))!.config.minutes).toBe(cfg.minutes)
  })

  it('scores 1,000 answers per source and type', () => {
    const deck = quizDeck(config({}), content, 2)
    const score = scoreQuiz(allSlots(deck), Array.from({ length: 1000 }, (_, i) => (i % 4 === 0 ? null : i % 2 === 0)))
    expect(score.overall).toEqual({ correct: 250, total: 750 })
    expect(score.skipped).toBe(250)
    expect([...score.bySource.values()].reduce((n, t) => n + t.total + t.skipped, 0)).toBe(1000)
  })
})
