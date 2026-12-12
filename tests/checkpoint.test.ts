import { describe, expect, it } from 'vitest'
import { CheckpointDataSchema, type Level } from '../src/data/schema.ts'
import {
  CONJ_CHECKPOINT_LEVELS,
  DEFAULT_COUNTS,
  PASS_MARK,
  PLACEMENT_PER_LEVEL,
  hasConjSection,
  type LevelContent,
  buildCheckpoint,
  buildPlacement,
  scoreCheckpoint,
  scorePlacement,
} from '../src/lib/checkpoint.ts'
import { readingOf, stripFurigana } from '../src/lib/furigana.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { SECTIONS, type ChoiceQuestion } from '../src/lib/types.ts'
import { mutateReading } from '../scripts/judge/raw.ts'
import { dataFile, levelFiles, mc, n5, txt } from './helpers.ts'

const byId = new Map(n5.vocab.map((v) => [v.id, v]))

describe('checkpoint building', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8]

  it('has 30–40 questions covering every JLPT-style section', () => {
    for (const seed of seeds) {
      const qs = buildCheckpoint(n5, mulberry32(seed))
      expect(qs.length).toBeGreaterThanOrEqual(30)
      expect(qs.length).toBeLessThanOrEqual(40)
      const sections = new Set(qs.map((q) => q.section))
      for (const id of SECTIONS) expect(sections.has(id)).toBe(id !== 'usage' && id !== 'wordFormation') // N5 has no 用法 or 語形成 items
      expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
    }
  })

  it('gives every question four different options and a valid answer', () => {
    for (const seed of seeds) {
      for (const q of buildCheckpoint(n5, mulberry32(seed))) {
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(4)
        expect(q.itemIds.length).toBeGreaterThan(0)
        if (q.kind === 'mc') {
          expect(q.options).toHaveLength(4)
          expect(new Set(q.options.map(txt)).size).toBe(4)
        } else {
          expect(new Set(q.pieces).size).toBe(4)
        }
      }
    }
  })

  it('asks kanji readings and writings about the word in its example sentence', () => {
    for (const seed of seeds) {
      for (const q of buildCheckpoint(n5, mulberry32(seed))) {
        if (q.kind !== 'mc' || (q.variant !== 'kanjiRead' && q.variant !== 'kanjiWrite')) continue
        const item = byId.get(q.itemIds[0])!
        expect(q.prompt?.t).toBe('ja')
        if (q.prompt?.t !== 'ja' || !q.prompt.mark) throw new Error('kanji question without a marked prompt')
        const { start, end } = q.prompt.mark
        const marked = item.example.ja.slice(start, end)
        expect(marked).toBe(item.example.target)
        const answer = txt(q.options[q.answer])
        if (q.variant === 'kanjiWrite') {
          // The underline grows to whole furigana groups, e.g. 人 inside {三十人|さんじゅうにん}.
          expect(answer).toContain(marked)
          expect(item.example.ja).toContain(answer)
        } else {
          expect(answer).toMatch(/^[ぁ-ゖァ-ヺー]+$/)
          expect(readingOf(item.example.furigana)).toContain(answer)
        }
      }
    }
  })

  it('blanks the target word in word-in-context questions', () => {
    for (const q of buildCheckpoint(n5, mulberry32(11))) {
      if (q.kind !== 'mc' || q.variant !== 'context') continue
      const item = byId.get(q.itemIds[0])!
      expect(txt(q.options[q.answer])).toBe(item.word)
      const prompt = q.prompt?.t === 'ja' ? stripFurigana(q.prompt.furi) : ''
      expect(prompt).toContain('（　）')
      expect(prompt.replace('（　）', item.example.target)).toBe(item.example.ja)
    }
  })

  it('keeps reading questions together with their passage', () => {
    const reading = buildCheckpoint(n5, mulberry32(3)).filter((q) => q.section === 'reading')
    expect(reading.length).toBeGreaterThanOrEqual(2)
    for (const q of reading) expect(q.kind === 'mc' && q.passage?.paragraphs.length).toBeTruthy()
    expect(new Set(reading.map((q) => (q.kind === 'mc' ? q.passage?.id : '')))).toHaveProperty('size', 1)
  })

  it('tests a different grammar point in each grammar question', () => {
    const qs = buildCheckpoint(n5, mulberry32(5)).filter((q) => q.section === 'grammar' || q.section === 'order')
    const ids = qs.map((q) => q.itemIds[0])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('draws a different test for a different seed', () => {
    const a = buildCheckpoint(n5, mulberry32(1)).map((q) => q.qid)
    const b = buildCheckpoint(n5, mulberry32(2)).map((q) => q.qid)
    expect(a).not.toEqual(b)
  })

  it('makes plausible wrong readings', () => {
    const wrong = mutateReading('がっこう')
    expect(wrong.length).toBeGreaterThanOrEqual(3)
    expect(wrong).not.toContain('がっこう')
    for (const w of wrong) expect(w).toMatch(/^[ぁ-ゖー]+$/)
  })
})

describe('checkpoint scoring', () => {
  const questions: ChoiceQuestion[] = [
    ...Array.from({ length: 4 }, (_, i) => mc(`n5-v-000${i + 1}`, 1, { section: 'kanjiReading' })),
    ...Array.from({ length: 3 }, (_, i) => mc(`n5-v-001${i + 1}`, 2, { section: 'context' })),
    ...Array.from({ length: 3 }, (_, i) => mc(`n5-g-00${i + 1}`, 0, { section: 'grammar' })),
  ]
  const right = questions.map((q) => q.answer)

  it('passes a perfect paper', () => {
    const r = scoreCheckpoint(questions, right)
    expect(r).toMatchObject({ total: 10, correct: 10, percent: 100, passed: true, weakIds: [] })
  })

  it('passes at exactly 70% and fails just below', () => {
    const seven = right.map((a, i) => (i < 7 ? a : (a + 1) % 4))
    const six = right.map((a, i) => (i < 6 ? a : (a + 1) % 4))
    expect(PASS_MARK).toBe(70)
    expect(scoreCheckpoint(questions, seven)).toMatchObject({ percent: 70, passed: true })
    expect(scoreCheckpoint(questions, six)).toMatchObject({ percent: 60, passed: false })
  })

  it('rounds the percentage down, so 69.9% does not pass', () => {
    const qs = Array.from({ length: 33 }, (_, i) => mc(`n5-v-1${String(i).padStart(3, '0')}`, 0, { section: 'context' }))
    const answers = qs.map((_, i) => (i < 23 ? 0 : 1))
    expect(scoreCheckpoint(qs, answers)).toMatchObject({ correct: 23, percent: 69, passed: false })
    answers[23] = 0
    expect(scoreCheckpoint(qs, answers)).toMatchObject({ correct: 24, percent: 72, passed: true })
  })

  it('counts unanswered questions as wrong', () => {
    const r = scoreCheckpoint(questions, questions.map(() => null))
    expect(r).toMatchObject({ correct: 0, percent: 0, passed: false })
    expect(r.weakIds).toHaveLength(10)
    expect(scoreCheckpoint(questions, [])).toMatchObject({ correct: 0, passed: false })
  })

  it('reports a score per section, in test order', () => {
    const answers = [...right]
    answers[0] = 3
    answers[5] = 3
    answers[6] = 3
    const r = scoreCheckpoint(questions, answers)
    expect(r.sections).toEqual([
      { id: 'kanjiReading', correct: 3, total: 4 },
      { id: 'context', correct: 1, total: 3 },
      { id: 'grammar', correct: 3, total: 3 },
    ])
  })

  it('lists the words and grammar behind wrong answers once each', () => {
    const qs = [mc('n5-v-0001', 0), mc('n5-v-0001', 0), mc('n5-g-002', 0, { itemIds: ['n5-g-002', 'n5-v-0003'] }), mc('n5-v-0004', 0)]
    const r = scoreCheckpoint(qs, [1, 1, 2, 0])
    expect(r.weakIds).toEqual(['n5-v-0001', 'n5-g-002', 'n5-v-0003'])
  })

  it('does not pass an empty test', () => {
    expect(scoreCheckpoint([], [])).toMatchObject({ total: 0, percent: 0, passed: false })
  })

  it('supports a custom pass mark', () => {
    const six = right.map((a, i) => (i < 6 ? a : (a + 1) % 4))
    expect(scoreCheckpoint(questions, six, 60).passed).toBe(true)
  })
})

describe('placement test', () => {
  it('draws the same number of questions from each level, tagged with the level', () => {
    const qs = buildPlacement([n5], mulberry32(1))
    expect(qs).toHaveLength(PLACEMENT_PER_LEVEL)
    for (const q of qs) expect(q.level).toBe('N5')
    expect(qs.some((q) => q.itemIds[0].includes('-g-'))).toBe(true)
    expect(qs.some((q) => q.itemIds[0].includes('-v-'))).toBe(true)
  })

  it('skips levels without content', () => {
    expect(buildPlacement([{ level: 'N4', vocab: [], grammar: [], checkpoint: null }], mulberry32(1))).toEqual([])
  })

  const two: ChoiceQuestion[] = [
    ...Array.from({ length: 10 }, (_, i) => mc(`n5-v-00${i}`, 0, { level: 'N5' })),
    ...Array.from({ length: 10 }, (_, i) => mc(`n4-v-00${i}`, 0, { level: 'N4' })),
  ]
  const answers = (n5Right: number, n4Right: number) => two.map((_, i) => ((i < 10 ? i < n5Right : i - 10 < n4Right) ? 0 : 1))

  it('recommends the easiest level that was not passed', () => {
    expect(scorePlacement(two, answers(4, 9))).toMatchObject({ recommended: 'N5', clearedAll: false })
    expect(scorePlacement(two, answers(9, 5))).toMatchObject({ recommended: 'N4', clearedAll: false })
  })

  it('recommends the hardest tested level when everything was passed', () => {
    const r = scorePlacement(two, answers(10, 7))
    expect(r).toMatchObject({ recommended: 'N4', clearedAll: true })
    expect(r.levels).toEqual([
      { level: 'N5', correct: 10, total: 10, percent: 100, passed: true },
      { level: 'N4', correct: 7, total: 10, percent: 70, passed: true },
    ])
  })

  it('handles an empty test', () => {
    expect(scorePlacement([], [])).toEqual({ levels: [], recommended: undefined, clearedAll: false })
  })
})

// ---------- the conjugation section (not a JLPT question type) ----------

describe('conjugation section: N5→N4 and N4→N3 only, scored on its own', () => {
  const content = (l: Level): LevelContent => {
    const d = levelFiles(l)
    return { level: l, vocab: d.vocab, grammar: d.grammar, checkpoint: CheckpointDataSchema.parse(dataFile(`checkpoint/${l.toLowerCase()}.json`)), kanji: d.kanji }
  }

  it('the N5 and N4 checkpoints have it; N3, N2 and N1 do not', () => {
    expect(CONJ_CHECKPOINT_LEVELS).toEqual(['N5', 'N4'])
    for (const l of ['N5', 'N4', 'N3', 'N2', 'N1'] as const) {
      const c = content(l)
      for (const seed of [1, 2, 3]) {
        const qs = buildCheckpoint(c, mulberry32(seed))
        const conj = qs.filter((q) => q.section === 'conjugation')
        if (hasConjSection(l)) expect(conj.length, l).toBe(DEFAULT_COUNTS.conjugation)
        else expect(conj, l).toEqual([])
        // The other sections are there at every level.
        expect(qs.filter((q) => q.section === 'grammar').length, l).toBeGreaterThan(0)
      }
    }
  })

  const jlptQs = Array.from({ length: 10 }, (_, i) => mc(`n5-v-00${10 + i}`, 0, { section: 'context' }))
  const conjQs = Array.from({ length: 4 }, (_, i) => mc(`n5-v-01${10 + i}#te`, 0, { section: 'conjugation' }))
  const paper = [...jlptQs, ...conjQs]
  const answers = (jlptRight: number, conjRight: number) => [...jlptQs.map((_, i) => (i < jlptRight ? 0 : 1)), ...conjQs.map((_, i) => (i < conjRight ? 0 : 1))]

  it('the headline score is the JLPT sections only; conjugation has its own', () => {
    const r = scoreCheckpoint(paper, answers(8, 1))
    expect(r).toMatchObject({ correct: 8, total: 10, percent: 80, conjugation: { correct: 1, total: 4, percent: 25 } })
    expect(r.sections.map((s) => s.id)).toEqual(['context'])
  })

  it('passing needs 70% in both parts', () => {
    expect(scoreCheckpoint(paper, answers(10, 2)).passed).toBe(false) // conjugation 50%
    expect(scoreCheckpoint(paper, answers(6, 4)).passed).toBe(false) // JLPT 60%
    expect(scoreCheckpoint(paper, answers(7, 3)).passed).toBe(true) // 70% and 75%
    // Combined it would be 10 of 14 (71%): that alone is not a pass.
    expect(scoreCheckpoint(paper, answers(9, 1)).passed).toBe(false)
  })

  it('without a conjugation section only the JLPT sections decide', () => {
    const r = scoreCheckpoint(jlptQs, answers(7, 0).slice(0, 10))
    expect(r).toMatchObject({ percent: 70, passed: true })
    expect(r.conjugation).toBeUndefined()
  })
})
