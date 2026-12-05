import { describe, expect, it } from 'vitest'
import { hasKanji, stripFurigana } from '../src/lib/furigana.ts'
import {
  buildGrammarSession,
  buildMistakesSession,
  buildReviewSession,
  buildVocabSession,
  grammarFillQuestion,
  grammarOrderQuestion,
  grammarPatternQuestion,
  meaningText,
  pickDistractors,
  posGroup,
  vocabMeaningQuestion,
  type ItemLookup,
} from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'
import { n5, txt } from './helpers.ts'

const vocab = n5.vocab
const grammar = n5.grammar
const lesson = (n: number) => vocab.filter((v) => v.lesson === n)
const byId = new Map(vocab.map((v) => [v.id, v]))
const lookup: ItemLookup = { vocab: byId, grammar: new Map(grammar.map((g) => [g.id, g])), vocabPool: () => vocab }
const withoutIds = (qs: Question[]) => qs.map((q) => ({ ...q, qid: '' }))

describe('vocabulary questions', () => {
  it('offers four different options with the right answer among them', () => {
    const rng = mulberry32(1)
    for (const item of vocab.slice(0, 150)) {
      for (const dir of ['ja2m', 'm2ja'] as const) {
        const q = vocabMeaningQuestion(item, vocab, dir, rng)
        expect(q.options).toHaveLength(4)
        expect(new Set(q.options.map(txt)).size).toBe(4)
        const answer = q.options[q.answer]
        if (dir === 'ja2m') expect(answer).toEqual({ t: 'loc', text: meaningText(item) })
        else expect(stripFurigana(answer.t === 'ja' ? answer.furi : '')).toBe(item.word)
        expect(q.itemIds).toEqual([item.id])
      }
    }
  })

  it('takes distractors from the same part-of-speech group, never a synonym', () => {
    const rng = mulberry32(2)
    for (const item of vocab.filter((v) => ['verb', 'adj', 'noun'].includes(posGroup(v.pos))).slice(0, 200)) {
      const picked = pickDistractors(item, vocab, 3, rng)
      expect(picked).toHaveLength(3)
      for (const d of picked) {
        expect(d.id).not.toBe(item.id)
        expect(posGroup(d.pos)).toBe(posGroup(item.pos))
        expect(d.meanings.en.some((m) => item.meanings.en.includes(m))).toBe(false)
        expect(d.meanings.zhHant.some((m) => item.meanings.zhHant.includes(m))).toBe(false)
      }
    }
  })

  it('builds a 10–15 question session for every lesson, ending with a matching round', () => {
    const lessons = Math.max(...vocab.map((v) => v.lesson))
    for (let n = 1; n <= lessons; n++) {
      const items = lesson(n)
      const ids = new Set(items.map((v) => v.id))
      const qs = buildVocabSession(items, vocab, { listen: true }, mulberry32(n))
      expect(qs.length).toBeGreaterThanOrEqual(10)
      expect(qs.length).toBeLessThanOrEqual(15)
      expect(qs[qs.length - 1].kind).toBe('match')
      for (const q of qs) {
        expect(q.itemIds.length).toBeGreaterThan(0)
        for (const id of q.itemIds) expect(ids.has(id)).toBe(true)
        if (q.kind === 'type') expect(hasKanji(q.word)).toBe(true)
        if (q.kind === 'mc') expect(new Set(q.options.map(txt)).size).toBe(4)
        if (q.kind === 'match') expect(new Set(q.pairs.map((p) => txt(p.right))).size).toBe(q.pairs.length)
      }
      expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
    }
  })

  it('mixes question types and respects the requested size', () => {
    const qs = buildVocabSession(lesson(3), vocab, { listen: true, size: 15 }, mulberry32(7))
    expect(qs).toHaveLength(15)
    const kinds = new Set<string>(qs.map((q) => (q.kind === 'mc' ? q.variant : q.kind)))
    for (const k of ['ja2m', 'm2ja', 'listen', 'flash', 'match']) expect(kinds.has(k)).toBe(true)
    expect(buildVocabSession(lesson(3), vocab, { listen: true, size: 3 }, mulberry32(7))).toHaveLength(10)
    expect(buildVocabSession(lesson(3), vocab, { listen: true, size: 99 }, mulberry32(7))).toHaveLength(15)
  })

  it('leaves out listening questions when the device has no Japanese voice', () => {
    const qs = buildVocabSession(lesson(2), vocab, { listen: false }, mulberry32(3))
    expect(qs.some((q) => q.kind === 'mc' && q.variant === 'listen')).toBe(false)
  })

  it('asks words the learner has not learned yet first', () => {
    const items = lesson(4)
    const known = new Set(items.slice(0, 14).map((v) => v.id))
    const qs = buildVocabSession(items, vocab, { listen: false, known }, mulberry32(9))
    const firstSix = qs.slice(0, 6).flatMap((q) => q.itemIds)
    for (const id of firstSix) expect(known.has(id)).toBe(false)
  })

  it('is reproducible for a given seed', () => {
    const a = buildVocabSession(lesson(5), vocab, { listen: true }, mulberry32(42))
    const b = buildVocabSession(lesson(5), vocab, { listen: true }, mulberry32(42))
    const c = buildVocabSession(lesson(5), vocab, { listen: true }, mulberry32(43))
    expect(withoutIds(a)).toEqual(withoutIds(b))
    expect(withoutIds(a)).not.toEqual(withoutIds(c))
  })

  it('returns nothing for an empty lesson', () => {
    expect(buildVocabSession([], vocab, { listen: true }, mulberry32(1))).toEqual([])
  })
})

describe('grammar questions', () => {
  it('shuffles fill-in options without losing the answer', () => {
    const rng = mulberry32(5)
    for (const p of grammar) {
      for (const f of p.fill) {
        const q = grammarFillQuestion(p, f, rng)
        expect(q.options.map(txt).sort()).toEqual(f.options.map(stripFurigana).sort())
        expect(txt(q.options[q.answer])).toBe(stripFurigana(f.options[f.answer]))
        expect(q.variant).toBe(f.kind === 'particle' ? 'particle' : 'fill')
        expect(q.itemIds).toEqual([p.id])
      }
    }
  })

  it('keeps ★ ordering questions solvable: the slots rebuild the sentence', () => {
    const rng = mulberry32(6)
    for (const p of grammar) {
      for (const o of p.order) {
        const q = grammarOrderQuestion(p, o, rng)
        expect([...q.pieces].sort()).toEqual([...o.pieces].sort())
        expect(q.correct.map((i) => q.pieces[i])).toEqual(o.pieces)
        expect([1, 2]).toContain(q.starSlot)
        expect(q.pieces[q.answer]).toBe(o.pieces[q.starSlot])
      }
    }
  })

  it('asks what a pattern means with three other meanings', () => {
    const rng = mulberry32(8)
    for (const p of grammar.slice(0, 30)) {
      const q = grammarPatternQuestion(p, grammar, rng)
      expect(new Set(q.options.map(txt)).size).toBe(4)
      expect(q.options[q.answer]).toEqual({ t: 'loc', text: p.meaning })
    }
  })

  it('builds a session for every lesson that practises every point', () => {
    const lessons = Math.max(...grammar.map((p) => p.lesson))
    for (let n = 1; n <= lessons; n++) {
      const points = grammar.filter((p) => p.lesson === n)
      const qs = buildGrammarSession(points, grammar, {}, mulberry32(n))
      expect(qs.length).toBeGreaterThanOrEqual(10)
      expect(qs.length).toBeLessThanOrEqual(15)
      const covered = new Set(qs.flatMap((q) => q.itemIds))
      for (const p of points) expect(covered.has(p.id)).toBe(true)
      expect(qs.some((q) => q.kind === 'order')).toBe(true)
      expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
    }
  })
})

describe('review and mistakes sessions', () => {
  const ids = [vocab[0].id, grammar[0].id, vocab[1].id, 'n5-v-9999', grammar[1].id]

  it('reviews words as flashcards and grammar as a blank, skipping unknown ids', () => {
    const qs = buildReviewSession(ids, lookup, mulberry32(1))
    expect(qs.map((q) => q.kind)).toEqual(['flash', 'mc', 'flash', 'mc'])
    expect(qs.map((q) => q.itemIds[0])).toEqual([ids[0], ids[1], ids[2], ids[4]])
  })

  it('limits the length of a review', () => {
    const many = vocab.slice(0, 50).map((v) => v.id)
    expect(buildReviewSession(many, lookup, mulberry32(1))).toHaveLength(20)
    expect(buildReviewSession(many, lookup, mulberry32(1), 5)).toHaveLength(5)
  })

  it('re-tests mistakes with active questions only', () => {
    const many = [...vocab.slice(0, 30).map((v) => v.id), ...grammar.slice(0, 10).map((g) => g.id)]
    const qs = buildMistakesSession(many, lookup, { listen: false }, mulberry32(4))
    expect(qs).toHaveLength(15)
    for (const q of qs) {
      expect(['mc', 'type', 'order']).toContain(q.kind)
      expect(many).toContain(q.itemIds[0])
      if (q.kind === 'mc') expect(q.variant).not.toBe('listen')
    }
    expect(buildMistakesSession([], lookup, { listen: true }, mulberry32(4))).toEqual([])
  })
})
