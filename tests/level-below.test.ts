import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { GrammarPoint, Kanji, Level, ListeningFile, PathFile, ReadingFile, TopicFile, TopicId, VocabItem } from '../src/data/schema.ts'
import { BELOW_COUNTS, DEFAULT_COUNTS, buildCheckpoint, scoreCheckpoint } from '../src/lib/checkpoint.ts'
import { reviewConfig, sourceKey, topicsNeeded, type QuizContent, type QuizLevel } from '../src/lib/customQuiz.ts'
import { belowLessons, belowOrder, belowShare, levelBelow } from '../src/lib/levelBelow.ts'
import { startKey } from '../src/lib/opening.ts'
import { reviewCovers, stepState, type PathInput } from '../src/lib/path.ts'
import { allSlots, quizDeck, reviewDeck } from '../src/lib/quizDeck.ts'
import { readerPath, readingsOnly, type Reader } from '../src/lib/readerPath.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Card } from '../src/lib/srs.ts'
import { n5, withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'

const read = <T>(path: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8')) as T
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
const words = new Map([...N5.vocab, ...N4.vocab].map((v) => [v.id, v]))
const contentOf = (l: QuizLevel, reader: Reader, topics: readonly TopicId[] = []): QuizContent => ({
  levels: new Map([[l.level, l]]),
  topics: new Map(topics.map((id) => [id, read<TopicFile>(`topics/${id}.json`)])),
  words,
  reader,
  easierVocab: new Map([['N5', N5.vocab]]),
})

const TODAY = 20_000
const card = (late: number, iv = 10, reps = 2): Card => ({ ef: 2.5, iv, reps, due: TODAY - late, lapses: 0 })
const order = (cards: Record<string, Card>, { mistakes = {}, reader = 'chinese' as Reader, seed = 1 } = {}) =>
  belowOrder(N5, { cards, mistakes, reader, today: TODAY }, mulberry32(seed))
const kinds = (ids: readonly string[]) => new Set(ids.map((id) => id.split('-')[1]))
/** All of N5 studied, nothing due. */
const allMet = Object.fromEntries([...N5.vocab, ...N5.grammar, ...N5.kanji].map((x) => [x.id, card(-5)]))

describe('what comes back from the level below', () => {
  it('is what was wrong or is due first, words, grammar and kanji in turn', () => {
    const v = N5.vocab[300].id
    const g = N5.grammar[40].id
    const k = N5.kanji.find((x) => x.tags?.length)!.id
    const wrong = N5.vocab[500].id
    const forgotten = N5.vocab[501].id
    const ids = order({ ...allMet, [v]: card(3), [g]: card(9), [k]: card(1), [forgotten]: card(0, 0, 0) }, { mistakes: { [wrong]: { n: 1, at: 1 } } })
    expect(new Set(ids.slice(0, 5))).toEqual(new Set([v, g, k, wrong, forgotten]))
    expect(kinds(ids.slice(0, 3))).toEqual(new Set(['v', 'g', 'k']))
    expect(ids[0]).toBe(forgotten)
    // Then all the others, each once.
    expect(new Set(ids).size).toBe(ids.length)
    expect(kinds(ids.slice(5, 8))).toEqual(new Set(['v', 'g', 'k']))
  })

  it('is the most common words and points for a learner without a history there, and no kanji', () => {
    for (const reader of ['chinese', 'other'] as const) {
      const ids = order({}, { reader }).slice(0, 8)
      expect(kinds(ids)).toEqual(new Set(['v', 'g']))
      for (const id of ids) {
        const at = [...N5.vocab, ...N5.grammar].find((x) => x.id === id)!
        expect(at.lesson).toBeLessThanOrEqual(id.includes('-v-') ? 3 : 8)
      }
    }
    // The next time they have cards: others come.
    const met = Object.fromEntries(order({}).slice(0, 30).map((id) => [id, card(-3)]))
    expect(order(met).slice(0, 8).filter((id) => met[id])).toEqual([])
  })

  it('never has kanji that a reader of Chinese is not taught, nor words nobody asks them', () => {
    const due = Object.fromEntries(N5.kanji.map((k) => [k.id, card(20)]))
    const ids = order(due).filter((id) => id.includes('-k-'))
    expect(ids.length).toBeGreaterThan(5)
    for (const id of ids) expect(readingsOnly(N5.kanji.find((k) => k.id === id)!, 'chinese')).toBe(false)
    expect(order(due, { reader: 'other' }).filter((id) => id.includes('-k-'))).toHaveLength(N5.kanji.length)
    const gone = new Set([N5.vocab[0].id])
    expect(belowOrder(N5, { cards: { [N5.vocab[0].id]: card(9) }, mistakes: {}, reader: 'chinese', gone, today: TODAY }, mulberry32(1))).not.toContain(N5.vocab[0].id)
  })

  it('is about a quarter, and nothing at N5', () => {
    expect([10, 12, 14, 15].map(belowShare)).toEqual([3, 3, 4, 4])
    expect(levelBelow('N5')).toBeUndefined()
    expect(levelBelow('N1')).toBe('N2')
  })
})

describe('a review of the path', () => {
  const lessonOf = new Map([...N5.vocab, ...N5.grammar, ...N5.kanji].map((x) => [x.id, x.lesson]))
  const sourceOf = (id: string) => sourceKey({ kind: id.includes('-v-') ? 'vocab' : id.includes('-g-') ? 'grammar' : 'kanji', level: 'N5', id: String(lessonOf.get(id)) })
  for (const reader of ['chinese', 'other'] as const)
    it(`has as many questions as before, a quarter of them labelled N5 (${reader})`, () => {
      const path = readerPath(N4.path!, reader)
      const reviews = path.stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'review' ? [s.n] : []))
      expect(reviews.length).toBeGreaterThan(5)
      for (const n of reviews) {
        const config = reviewConfig('N4', reviewCovers(path, n), n)
        const own = { ...contentOf(N4, reader, topicsNeeded(config)), pathReview: true }
        const before = quizDeck(config, own, n)
        const ids = order(n % 2 ? {} : allMet, { reader, seed: n }).slice(0, belowShare(config.count) * 2)
        const deck = reviewDeck(config, own, n, { first: [], below: { ids, content: contentOf(N5, reader), sourceOf, level: 'N5', count: belowShare(config.count) } })
        const qs = allSlots(deck).map((_, i) => deck.at(i)!)
        expect(deck.total).toBe(before.total)
        expect(qs.filter((x) => x.q.label === 'N5')).toHaveLength(belowShare(config.count))
        expect(new Set(qs.map((x) => x.q.qid)).size).toBe(qs.length)
        const keys = qs.map((x) => x.q.key).filter(Boolean)
        expect(new Set(keys).size).toBe(keys.length)
        for (const x of qs) {
          expect(x.source).toContain(x.q.label ?? 'N4')
          if (x.q.label) for (const id of x.q.itemIds) expect(id).toMatch(/^n5-/)
        }
        // What the results and "practise the wrong ones" use.
        for (const s of allSlots(deck)) expect(deck.find(s.id, s.type)).toBeDefined()
        // Without the level below and with nothing due it is the review it was, question by question (an old save goes on).
        const old = reviewDeck(config, own, n, { first: [] })
        expect(allSlots(old)).toEqual(allSlots(before))
        expect(old.fingerprint()).toBe(before.fingerprint())
      }
    })

  it('begins with a question of its own that no exercise began with lately, and is the same after a reload', () => {
    const starts: string[] = []
    for (const reader of ['chinese', 'other'] as const) {
      const path = readerPath(N4.path!, reader)
      for (const n of path.stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'review' ? [s.n] : []))) {
        const config = reviewConfig('N4', reviewCovers(path, n), n)
        const own = { ...contentOf(N4, reader, topicsNeeded(config)), pathReview: true }
        // The same few due cards of N5 are in all of them.
        const mix = { first: [], below: { ids: order({}, { reader }).slice(0, 4), content: contentOf(N5, reader), sourceOf, level: 'N5' as const, count: belowShare(config.count) } }
        const deck = reviewDeck(config, own, n, { ...mix, starts: [...starts] })
        const drawn = reviewDeck(config, own, n, mix)
        const first = deck.at(0)!.q
        expect(first.label, `review ${n}`).toBeUndefined()
        expect(starts).not.toContain(startKey(first))
        expect(allSlots(deck).map((s) => s.id).sort()).toEqual(allSlots(drawn).map((s) => s.id).sort())
        expect(allSlots(reviewDeck(config, own, n, { ...mix, starts: [...starts] }))).toEqual(allSlots(deck))
        for (const s of allSlots(deck)) expect(deck.find(s.id, s.type)).toBeDefined()
        starts.push(startKey(first))
      }
    }
  })

  it('asks due cards first, in every level', () => {
    const path = readerPath(N5.path!, 'other')
    const n = path.stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'review' ? [s.n] : []))[4]
    const config = reviewConfig('N5', reviewCovers(path, n), n)
    const content = { ...contentOf(N5, 'other', topicsNeeded(config)), pathReview: true }
    const lessons = new Set(config.sources.filter((s) => s.startsWith('vocab')).map((s) => Number(s.split(':')[2])))
    const due = N5.vocab.filter((v) => lessons.has(v.lesson)).slice(-lessons.size - 2).map((v) => v.id)
    const lastLesson = new Set(N5.vocab.filter((v) => due.includes(v.id)).map((v) => v.lesson))
    for (const seed of [1, 2, 3]) {
      const deck = reviewDeck(config, content, seed, { first: due })
      const asked = allSlots(deck).map((_, i) => deck.at(i)!.unit)
      expect(deck.total).toBe(config.count)
      for (const lesson of lastLesson) expect(due.filter((id) => words.get(id)!.lesson === lesson && asked.includes(id)).length, `${seed} ${lesson}`).toBeGreaterThan(0)
    }
  })
})

describe('the checkpoint of a level', () => {
  const n4: Parameters<typeof buildCheckpoint>[0] = { level: 'N4', vocab: N4.vocab, grammar: N4.grammar, checkpoint: read('checkpoint/n4.json') }
  it('asks a few questions about the level below in the place of its own, and is as long as before', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const lessons = belowLessons(N5, { cards: seed % 2 ? allMet : {} }, mulberry32(seed))
      expect([lessons.vocab.length, lessons.grammar.length]).toEqual([3, 2])
      const below = { level: 'N5' as const, vocab: n5.vocab.filter((v) => lessons.vocab.includes(v.lesson)), grammar: n5.grammar.filter((p) => lessons.grammar.includes(p.lesson)) }
      const before = buildCheckpoint(n4, mulberry32(seed))
      const qs = buildCheckpoint(n4, mulberry32(seed), DEFAULT_COUNTS, below)
      const count = (list: typeof qs) => Object.fromEntries([...new Set(list.map((q) => q.section))].map((s) => [s, list.filter((q) => q.section === s).length]))
      expect(count(qs)).toEqual(count(before))
      expect(qs.filter((q) => q.label === 'N5').map((q) => q.section).sort()).toEqual(Object.entries(BELOW_COUNTS).flatMap(([k, n]) => Array(n).fill(k)).sort())
      expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
      for (const q of qs) for (const id of q.itemIds) expect(id.startsWith('n5-') && q.section !== 'conjugation').toBe(q.label === 'N5')
      // They count like the others; the mark to pass is the same.
      expect(scoreCheckpoint(qs, qs.map((q) => q.answer)).percent).toBe(100)
      expect(scoreCheckpoint(qs, qs.map((q) => (q.label ? null : q.answer))).passed).toBe(true)
    }
  })
})

describe('a finished step', () => {
  const step = { kind: 'vocab', lesson: 1 } as const
  const lesson = N5.vocab.filter((v) => v.lesson === 1)
  const input = (cards: Record<string, Card>, more: Partial<PathInput> = {}): PathInput => ({ level: 'N5', vocab: N5.vocab, grammar: N5.grammar, kanji: N5.kanji, reading: null, listening: [], cards, done: {}, checkpointPassed: false, ...more })
  it('stays finished when words of it are forgotten in a review', () => {
    const forgotten = Object.fromEntries(lesson.map((v, i) => [v.id, card(0, 1, i % 2)]))
    expect(stepState(step, input(forgotten)).complete).toBe(false)
    const kept = stepState(step, input(forgotten, { stepDays: { N5: '2026-12-01', 'N5:vocab:1': '2026-12-02' } }))
    expect(kept).toMatchObject({ complete: true, skipped: false, fresh: false })
    expect(stepState({ kind: 'vocab', lesson: 2 }, input(forgotten, { stepDays: { N5: '2026-12-01', 'N5:vocab:1': '2026-12-02' } })).complete).toBe(false)
  })
})
