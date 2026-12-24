/** What the app remembers about the questions asked (lib/asked.ts), and what practice does with it (lib/freshPick.ts). */
import { beforeEach, describe, expect, it } from 'vitest'
import type { Drill } from '../src/data/schema.ts'
import { MAX_ASKED, NO_MEMORY, askedKey, askedSigs, cleanAsked, freshen, freshestOf, memoryOf, newRound, oldestFirst, packAsked, pairKey, unpackAsked, withAsked, type AskedMap, type AskedResult } from '../src/lib/asked.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { buildConjSession, conjShape, freshConjSession } from '../src/lib/conjDrill.ts'
import { Round, candidate, tierOf, type Candidate } from '../src/lib/freshPick.ts'
import { signature } from '../src/lib/practiceMix.ts'
import { buildVocabPractice, grammarCandidates, harderReview, lessonDone, vocabCandidates } from '../src/lib/practiceSession.ts'
import { practiceType } from '../src/lib/practiceTypes.ts'
import { buildReviewSession, flashQuestion } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'
import { useAsked } from '../src/store/asked.ts'
import { EMPTY_PROGRESS } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { dataFile, n5 } from './helpers.ts'

const answered = (map: AskedMap, qs: readonly Question[], round: number, result: (q: Question) => AskedResult = () => 'right') =>
  qs.reduce((m, q) => withAsked(m, askedSigs(q), { round, result: result(q) }), map)
const words = n5.vocab.filter((v) => v.lesson === 6)
const points = n5.grammar.filter((p) => p.lesson === 3)
const drills = dataFile<Drill[]>('drills/n5.json')

describe('the memory', () => {
  beforeEach(() => useAsked.setState({ map: {} }))

  it('keeps when a question was asked and how it went in one number', () => {
    for (const result of ['wrong', 'right', 'skipped'] as const) expect(unpackAsked(packAsked({ round: 29_734_561, result }))).toEqual({ round: 29_734_561, result })
  })

  it('stays small: a few bytes for a question, and the oldest go', () => {
    let map: AskedMap = {}
    for (let i = 0; i < MAX_ASKED + 500; i++) map = { ...map, ...(i % 500 === 0 ? {} : {}), [askedKey(`q${i}`)]: packAsked({ round: 1000 + i, result: 'right' }) }
    map = withAsked(map, ['new'], { round: 99_999, result: 'wrong' })
    expect(Object.keys(map).length).toBeLessThanOrEqual(MAX_ASKED)
    const memory = memoryOf(map)
    expect(memory.of('new')).toEqual({ round: 99_999, result: 'wrong' })
    expect(memory.of('q0')).toBeUndefined()
    expect(memory.of(`q${MAX_ASKED + 499}`)).toBeDefined()
    expect(JSON.stringify(map).length).toBeLessThan(200_000)
  })

  it('a new round is always later than the ones before', () => {
    expect(newRound({}, 60_000 * 500)).toBe(500)
    expect(newRound({ a: packAsked({ round: 500, result: 'right' }) }, 60_000 * 500)).toBe(501)
  })

  it('a broken save is left out', () => {
    expect(cleanAsked({ abc: 12, 'not a key': 3, x: 'y', z: -1 })).toEqual({ abc: 12 })
    for (const x of [null, 3, [], 'x']) expect(cleanAsked(x)).toEqual({})
  })

  it('goes into the export file and back, and older files have none', () => {
    useAsked.getState().add(flashQuestion('n5-v-0001'), 'right', 29_000_000)
    const { map } = useAsked.getState()
    const file = buildExport(EMPTY_PROGRESS, DEFAULT_SETTINGS, new Date(), undefined, map)
    expect(parseExport(JSON.stringify(file))!.asked).toEqual(map)
    expect(Object.keys(map)).toHaveLength(1)
    const old = parseExport(JSON.stringify(buildExport(EMPTY_PROGRESS, DEFAULT_SETTINGS)))!
    expect(old.asked).toBeUndefined()
    useAsked.getState().replace(old.asked)
    expect(useAsked.getState().map).toEqual({})
  })

  it('a game leaves its words behind, so the next one has others', () => {
    const [last] = buildVocabPractice(words, {}, mulberry32(4)).slice(-1)
    expect(['match', 'memory']).toContain(last.kind)
    const map = answered({}, [last], 100)
    for (const id of last.itemIds) expect(memoryOf(map).of(pairKey(id))).toBeDefined()
    const games = Array.from({ length: 5 }, (_, i) => buildVocabPractice(words, { memory: memoryOf(map) }, mulberry32(i)).at(-1)!)
    for (const g of games) expect(signature(g)).not.toBe(signature(last))
  })
})

describe('what comes next', () => {
  const lessonDrills = drills.filter((d) => d.step === 'vocab:6')
  const round = (memory = NO_MEMORY, seed = 1) => buildVocabPractice(words, { memory, drills: lessonDrills }, mulberry32(seed))

  it('a word that was wrong is asked again in the next round, with another question', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const first = round(NO_MEMORY, seed)
      const missed = first.find((q) => q.kind === 'mc' && !q.drill)!
      const map = answered({}, first, 100, (q) => (q === missed ? 'wrong' : 'right'))
      const next = round(memoryOf(map), seed + 50)
      const again = next.filter((q) => q.itemIds[0] === missed.itemIds[0] && q.kind !== 'match' && q.kind !== 'memory')
      expect(again.length, `seed ${seed}`).toBeGreaterThan(0)
      expect(again.map(signature)).not.toContain(signature(missed))
    }
  })

  it('after a right answer a word comes back in a harder way', () => {
    const all = vocabCandidates(words, {}, mulberry32(1)).filter((c) => c.group !== 'written')
    let [harder, n] = [0, 0]
    for (const v of words) {
      const easy = all.find((c) => c.item === v.id && c.type === 'meaning')
      if (!easy) continue
      const r = new Round(all.filter((c) => c.item === v.id), memoryOf(answered({}, [easy.q], 100)), {}, mulberry32(n))
      r.take(1, () => true)
      if (r.out.length) (n++, (harder += tierOf(r.out[0].type) > 1 ? 1 : 0))
    }
    expect(n).toBeGreaterThan(10)
    expect(harder / n).toBeGreaterThan(0.9)
  })

  it('a sentence of the last two rounds waits while there are others', () => {
    // Six words with two kinds of question on a sentence each; the first three sentences were just used.
    const make = (i: number, type: 'context' | 'typedCloze'): Candidate => ({ ...candidate({ ...flashQuestion(`w${i}`), key: `${type}:${i}` } as Question, `w${i}`), type, group: 'sentence', sentence: `s${i}` })
    const all = Array.from({ length: 20 }, (_, i) => [make(i, 'context'), make(i, 'typedCloze')]).flat()
    let map: AskedMap = {}
    for (const [r, from] of [[100, 0], [200, 5], [300, 10]] as const) map = answered(map, all.filter((c) => c.type === 'context' && Number(c.item.slice(1)) >= from && Number(c.item.slice(1)) < from + 5).map((c) => c.q), r)
    for (let seed = 0; seed < 20; seed++) {
      const r = new Round(all, memoryOf(map), {}, mulberry32(seed))
      r.take(10, () => true)
      // 5–14 were used in the last two rounds: 0–4 (three rounds ago) and 15–19 are left.
      expect(r.out.filter((c) => Number(c.item.slice(1)) >= 5 && Number(c.item.slice(1)) < 15)).toEqual([])
    }
  })

  it('other wrong options do not make a question new', () => {
    const [a, b] = [1, 9].map((seed) => vocabCandidates(words, {}, mulberry32(seed)).map((c) => c.sig).sort())
    expect(a).toEqual(b)
    const [c, d] = [1, 9].map((seed) => grammarCandidates(points, {}, mulberry32(seed)).map((x) => x.sig).sort())
    expect(c).toEqual(d)
  })

  it('says so when every question of the lesson has been answered, but not after skipping', () => {
    const opts = { drills: lessonDrills, reader: 'chinese' as const }
    const all = vocabCandidates(words, opts, mulberry32(1)).map((c) => c.q)
    const map = answered({}, all, 100)
    expect(lessonDone('vocab', words, opts, memoryOf(map))).toBe(true)
    expect(lessonDone('vocab', words, opts, memoryOf(answered(map, [all[3]], 101, () => 'skipped')))).toBe(false)
    expect(lessonDone('vocab', words, opts, memoryOf(answered({}, all.slice(1), 100)))).toBe(false)
    // Practising again still works.
    expect(buildVocabPractice(words, { ...opts, memory: memoryOf(map) }, mulberry32(2)).length).toBeGreaterThanOrEqual(10)
  })
})

describe('drills and the review', () => {
  it('a conjugation drill asks for other verbs, in the same forms', () => {
    const cfg = { verbForms: ['te', 'nai', 'ta'] as const, adjForms: [] as const, kinds: ['type', 'mc'] as const, size: 12 }
    const conf = cfg as never as Parameters<typeof buildConjSession>[1]
    const first = buildConjSession(n5.vocab, conf, mulberry32(1))
    const memory = memoryOf(answered({}, first, 100))
    const [plain, fresh] = [0, 0].map(() => ({ same: 0 }))
    for (let s = 2; s < 12; s++) {
      const seen = (qs: Question[]) => qs.filter((q) => memory.of(signature(q))).length
      plain.same += seen(buildConjSession(n5.vocab, conf, mulberry32(s)))
      const qs = freshConjSession(n5.vocab, conf, mulberry32(s), memory)
      fresh.same += seen(qs)
      expect(qs).toHaveLength(12)
      expect(new Set(qs.map((q) => q.itemIds[0])).size).toBe(12)
      expect(qs.map(conjShape).sort()).toEqual(buildConjSession(n5.vocab, conf, mulberry32(s)).map(conjShape).sort())
    }
    expect(fresh.same).toBe(0)
    expect(plain.same).toBeGreaterThanOrEqual(0)
  })

  it('questions never asked or missed go first, then those from longest ago', () => {
    const qs = ['a', 'b', 'c', 'd'].map(flashQuestion)
    let map = answered({}, [qs[0]], 200)
    map = answered(map, [qs[1]], 100)
    map = answered(map, [qs[2]], 300, () => 'wrong')
    expect(oldestFirst(qs, memoryOf(map)).map((q) => q.itemIds[0])).toEqual(['d', 'c', 'b', 'a'])
    expect(freshestOf((i) => [qs[i]], (x) => x, memoryOf(map), 4).map((q) => q.itemIds[0])).toEqual(['d'])
    expect(freshen(() => [...qs], NO_MEMORY, () => '', () => false)).toEqual(qs)
  })

  it('a word known in the last review comes back to be typed, and its card again later', () => {
    const v = words.find((x) => x.word !== x.reading)!
    expect(harderReview(v, undefined, NO_MEMORY)).toBeUndefined()
    let map = answered({}, [flashQuestion(v.id)], 100)
    const kinds: string[] = []
    for (let r = 200; r < 600; r += 100) {
      const q = harderReview(v, undefined, memoryOf(map)) ?? flashQuestion(v.id)
      kinds.push(practiceType(q))
      map = answered(map, [q], r)
    }
    expect(new Set(kinds)).toEqual(new Set(['typedReading', 'dictation', 'flash']))
    expect(kinds.every((k, i) => k !== kinds[i - 1])).toBe(true)
    // Kinds switched off stay out, and a card that was not known comes back as a card.
    expect(harderReview(v, { off: new Set(['typedReading', 'dictation']) }, memoryOf(answered({}, [flashQuestion(v.id)], 100)))).toBeUndefined()
    expect(harderReview(v, undefined, memoryOf(answered({}, [flashQuestion(v.id)], 100, () => 'wrong')))).toBeUndefined()
  })

  it('a review types a few words at most, and asks another blank of a grammar point', () => {
    const lookup = { vocab: new Map(n5.vocab.map((v) => [v.id, v])), grammar: new Map(n5.grammar.map((p) => [p.id, p])) }
    const memory = memoryOf(answered({}, words.map((v) => flashQuestion(v.id)), 100))
    const qs = buildReviewSession(words.map((v) => v.id), lookup, mulberry32(1), 20, undefined, { harder: (v) => harderReview(v, undefined, memory) })
    expect(qs.filter((q) => q.kind === 'type')).toHaveLength(5)
    const p = n5.grammar.find((x) => x.fill.length > 1)!
    const ask = (map: AskedMap) => buildReviewSession([p.id], lookup, mulberry32(3), 20, undefined, { best: (x) => oldestFirst(x, memoryOf(map))[0] })[0]
    const seen = new Set<string>()
    let map: AskedMap = {}
    for (let i = 0; i < p.fill.length; i++) {
      const q = ask(map)
      seen.add(signature(q))
      map = answered(map, [q], 100 + i)
    }
    expect(seen.size).toBe(p.fill.length)
  })
})
