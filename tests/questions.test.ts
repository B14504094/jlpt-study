import { describe, expect, it } from 'vitest'
import { hasKanji, stripFurigana } from '../src/lib/furigana.ts'
import {
  buildReviewSession,
  grammarFillQuestion,
  grammarOrderQuestion,
  grammarPatternQuestion,
  meaningText,
  sharesMeaning,
  vocabMeaningQuestion,
  type ItemLookup,
} from '../src/lib/questions.ts'
import { buildGrammarPractice, buildMistakesPractice, buildVocabPractice, type PracticeOptions } from '../src/lib/practiceSession.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'
import { checkedFile, n5, txt } from './helpers.ts'

const vocab = n5.vocab
const grammar = n5.grammar
const lesson = (n: number) => vocab.filter((v) => v.lesson === n)
const byId = new Map(vocab.map((v) => [v.id, v]))
const lookup: ItemLookup = { vocab: byId, grammar: new Map(grammar.map((g) => [g.id, g])) }
const prefs = (voice: boolean, more: Partial<PracticeOptions> = {}): PracticeOptions => ({ prefs: { voice }, ...more })
const withoutIds = (qs: Question[]) => qs.map((q) => ({ ...q, qid: '' }))

describe('vocabulary questions', () => {
  it('offers four different options with the right answer among them', () => {
    const rng = mulberry32(1)
    for (const item of vocab.slice(0, 150)) {
      for (const dir of ['ja2m', 'm2ja'] as const) {
        const q = vocabMeaningQuestion(item, dir, rng)!
        expect(q.options).toHaveLength(4)
        expect(new Set(q.options.map(txt)).size).toBe(4)
        const answer = q.options[q.answer]
        if (dir === 'ja2m') expect(answer).toEqual({ t: 'loc', text: meaningText(item) })
        else expect(stripFurigana(answer.t === 'ja' ? answer.furi : '')).toBe(item.word)
        expect(q.itemIds).toEqual([item.id])
      }
    }
  })

  it('keeps a judged set of other words for every word, none of them a synonym', () => {
    const sets = checkedFile('N5').vocab
    for (const item of vocab) {
      const ids = sets[item.id]?.m ?? []
      expect(ids.length, `${item.id} ${item.word}`).toBeGreaterThanOrEqual(3)
      expect(new Set(ids).size).toBe(ids.length)
      for (const d of ids.map((id) => byId.get(id)!)) {
        expect(d.word).not.toBe(item.word)
        expect(sharesMeaning(d, item), `${item.word} / ${d.word}`).toBe(false)
      }
    }
  })

  it('asks nothing about a word without a judged set (no random options)', () => {
    const bare = { ...vocab[0], checked: undefined }
    expect(vocabMeaningQuestion(bare, 'ja2m', mulberry32(1))).toBeUndefined()
    expect(vocabMeaningQuestion({ ...vocab[0], checked: { m: vocab[0].checked!.m.slice(0, 2) } }, 'ja2m', mulberry32(1))).toBeUndefined()
    expect(grammarPatternQuestion({ ...grammar[0], checked: undefined }, mulberry32(1))).toBeUndefined()
    expect(grammarOrderQuestion({ ...grammar[0], checked: undefined }, grammar[0].order[0], mulberry32(1))).toBeUndefined()
  })

  it('builds a 10–15 question session for every lesson, ending with a game', () => {
    const lessons = Math.max(...vocab.map((v) => v.lesson))
    for (let n = 1; n <= lessons; n++) {
      const items = lesson(n)
      const ids = new Set(items.map((v) => v.id))
      const qs = buildVocabPractice(items, prefs(true), mulberry32(n))
      expect(qs.length).toBeGreaterThanOrEqual(10)
      expect(qs.length).toBeLessThanOrEqual(15)
      expect(['match', 'memory']).toContain(qs[qs.length - 1].kind)
      for (const q of qs) {
        expect(q.itemIds.length).toBeGreaterThan(0)
        for (const id of q.itemIds) expect(ids.has(id)).toBe(true)
        // Typing a reading needs a kanji word; hearing a kana word and writing it (dictation) does not.
        if (q.kind === 'type' && q.variant !== 'dictation' && q.variant !== 'cloze') expect(hasKanji(q.word), q.word).toBe(true)
        // "Which of the two did you hear?" has two choices.
        if (q.kind === 'mc') expect(new Set(q.options.map(txt)).size).toBe(q.variant === 'minimalPair' ? 2 : 4)
        if (q.kind === 'match') expect(new Set(q.pairs.map((p) => txt(p.right))).size).toBe(q.pairs.length)
      }
      expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
    }
  })

  it('mixes question types and respects the requested size', () => {
    const qs = buildVocabPractice(lesson(3), prefs(true, { size: 15 }), mulberry32(7))
    expect(qs).toHaveLength(15)
    const kinds = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) for (const q of buildVocabPractice(lesson(3), prefs(true, { size: 15 }), mulberry32(seed))) kinds.add(q.kind === 'mc' ? q.variant : q.kind)
    for (const k of ['ja2m', 'm2ja', 'listen', 'flash', 'match', 'memory']) expect(kinds.has(k), k).toBe(true)
    expect(buildVocabPractice(lesson(3), prefs(true, { size: 3 }), mulberry32(7))).toHaveLength(10)
    expect(buildVocabPractice(lesson(3), prefs(true, { size: 99 }), mulberry32(7))).toHaveLength(15)
  })

  it('leaves out listening questions when the device has no Japanese voice', () => {
    const qs = buildVocabPractice(lesson(2), prefs(false), mulberry32(3))
    expect(qs.some((q) => q.kind === 'mc' && q.variant === 'listen')).toBe(false)
  })

  it('asks words the learner has not learned yet first', () => {
    const items = lesson(4)
    const known = new Set(items.slice(0, 14).map((v) => v.id))
    const qs = buildVocabPractice(items, prefs(false, { known }), mulberry32(9))
    const asked = new Set(qs.slice(0, -1).flatMap((q) => q.itemIds))
    for (const v of items.slice(14)) expect(asked.has(v.id), v.word).toBe(true)
  })

  it('is reproducible for a given seed', () => {
    const a = buildVocabPractice(lesson(5), prefs(true), mulberry32(42))
    const b = buildVocabPractice(lesson(5), prefs(true), mulberry32(42))
    const c = buildVocabPractice(lesson(5), prefs(true), mulberry32(43))
    expect(withoutIds(a)).toEqual(withoutIds(b))
    expect(withoutIds(a)).not.toEqual(withoutIds(c))
  })

  it('returns nothing for an empty lesson', () => {
    expect(buildVocabPractice([], prefs(true), mulberry32(1))).toEqual([])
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
    let made = 0
    for (const p of grammar) {
      for (const o of p.order) {
        const q = grammarOrderQuestion(p, o, rng)
        if (!q) continue
        made++
        expect([...q.pieces].sort()).toEqual([...o.pieces].sort())
        expect(q.correct.map((i) => q.pieces[i])).toEqual(o.pieces)
        // The piece under ★ is the same in every good order.
        expect(p.checked!.order[p.order.indexOf(o)].star).toContain(q.starSlot)
        expect(q.pieces[q.answer]).toBe(o.pieces[q.starSlot])
      }
    }
    expect(made).toBeGreaterThan(grammar.length)
  })

  it('asks what a pattern means with three other meanings', () => {
    const rng = mulberry32(8)
    for (const p of grammar.slice(0, 30)) {
      const q = grammarPatternQuestion(p, rng)!
      expect(new Set(q.options.map(txt)).size).toBe(4)
      expect(q.options[q.answer]).toEqual({ t: 'loc', text: p.meaning })
    }
  })

  it('builds a session for every lesson that practises every point', () => {
    const lessons = Math.max(...grammar.map((p) => p.lesson))
    for (let n = 1; n <= lessons; n++) {
      const points = grammar.filter((p) => p.lesson === n)
      const qs = buildGrammarPractice(points, prefs(true), mulberry32(n))
      expect(qs.length).toBeGreaterThanOrEqual(10)
      expect(qs.length).toBeLessThanOrEqual(15)
      const covered = new Set(qs.flatMap((q) => q.itemIds))
      for (const p of points) expect(covered.has(p.id)).toBe(true)
      // Putting a sentence in order: the ★ format or with tiles.
      expect(qs.some((q) => q.kind === 'order' || q.kind === 'build')).toBe(true)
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
    const qs = buildMistakesPractice(many, lookup, prefs(false), mulberry32(4))
    expect(qs).toHaveLength(15)
    for (const q of qs) {
      expect(['mc', 'type', 'order', 'build', 'spot']).toContain(q.kind)
      expect(many).toContain(q.itemIds[0])
      if (q.kind === 'mc') expect(q.variant).not.toBe('listen')
    }
    expect(buildMistakesPractice([], lookup, prefs(true), mulberry32(4))).toEqual([])
  })
})
