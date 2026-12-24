/**
 * What a lesson's practice is made of (lib/practiceMix.ts): new kinds of question and words in sentences, not a row of
 * readings. Every lesson of every level is built a few times.
 */
import { describe, expect, it } from 'vitest'
import { LEVELS, type Drill, type Level } from '../src/data/schema.ts'
import { availableUnits, type QuizContent } from '../src/lib/customQuiz.ts'
import { foldKanji, vocabOrder } from '../src/lib/foldedKanji.ts'
import { buildKanjiPractice } from '../src/lib/kanjiPractice.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { mixOf, signature } from '../src/lib/practiceMix.ts'
import { buildGrammarPractice, buildVocabPractice, readingMax } from '../src/lib/practiceSession.ts'
import { typePrefs } from '../src/lib/practiceTypes.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'
import { quizContents, quizLevel } from '../scripts/lib/pool.ts'
import { dataFile } from './helpers.ts'

const levels = LEVELS.map(quizLevel)
const at = (l: Level) => levels.find((d) => d.level === l)!
const folded = foldKanji(levels.map((d) => ({ level: d.level, vocab: d.vocab, kanji: d.kanji, lessons: vocabOrder(d.path!) })))
const drills = new Map(LEVELS.map((l) => [l, dataFile<Drill[]>(`drills/${l.toLowerCase()}.json`)] as const))
const prefs = typePrefs([], {}, true)
const lessonsOf = (xs: readonly { lesson: number }[]) => [...new Set(xs.map((x) => x.lesson))]

function practice(level: Level, kind: 'vocab' | 'grammar', lesson: number, reader: 'chinese' | 'other', seed: number): { qs: Question[]; written: number } {
  const d = at(level)
  const mine = drills.get(level)!.filter((x) => x.step === `${kind}:${lesson}`)
  const opts = { prefs, ctx: lessonCtx(d as never, kind, lesson), reader, drills: mine, folded: reader === 'chinese' ? (folded.get(level)?.[lesson] ?? []) : [] }
  const rng = mulberry32(seed * 977 + lesson)
  const qs = kind === 'vocab' ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), opts, rng) : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), opts, rng)
  // At most two of a lesson's word questions of the kind 同字不同音: they ask for readings too.
  return { qs, written: kind === 'vocab' ? mine.filter((x) => x.kind !== 'sameKanji').length + Math.min(2, mine.filter((x) => x.kind === 'sameKanji').length) : mine.length }
}
const count = (qs: readonly Question[], f: (q: Question) => boolean) => qs.filter(f).length

describe.each(LEVELS)('the practice of a lesson at %s', (level) => {
  it.each(['chinese', 'other'] as const)('keeps readings to a third and asks a third of new kinds (%s)', (reader) => {
    for (const kind of ['vocab', 'grammar'] as const) {
      const total = { sentence: 0, other: 0 }
      for (const lesson of lessonsOf(kind === 'vocab' ? at(level).vocab : at(level).grammar))
        for (let seed = 1; seed <= 3; seed++) {
          const { qs, written } = practice(level, kind, lesson, reader, seed)
          const where = `${kind} ${lesson}, seed ${seed}`
          expect(qs.length, where).toBeGreaterThanOrEqual(10)
          expect(qs.length, where).toBeLessThanOrEqual(15)
          expect(count(qs, (q) => mixOf(q).group === 'typedKanji'), where).toBeLessThanOrEqual(1)
          expect(count(qs, (q) => mixOf(q).reading), where).toBeLessThanOrEqual(readingMax(qs.length))
          expect(count(qs, (q) => mixOf(q).group === 'written'), where).toBeGreaterThanOrEqual(Math.min(written, Math.ceil(qs.length / 3)))
          // Never the same question twice to reach these numbers.
          const names = qs.map(signature)
          expect(names.filter((x, i) => names.indexOf(x) !== i), where).toEqual([])
          for (const q of qs) {
            const { group } = mixOf(q)
            if (group === 'sentence' || group === 'other') total[group]++
          }
        }
      // The rest is words and patterns in sentences.
      expect(total.sentence, kind).toBeGreaterThan(total.other * 1.5)
    }
  })

  it('types a single kanji once at most in a lesson of kanji, and still asks every one', () => {
    const d = at(level)
    const words = new Map(levels.flatMap((x) => x.vocab).map((v) => [v.id, v]))
    const kanji = d.kanji.filter((k) => !k.extra)
    for (const lesson of lessonsOf(kanji)) {
      const mine = kanji.filter((k) => k.lesson === lesson)
      const qs = buildKanjiPractice(mine, words, { prefs, reader: 'chinese' }, mulberry32(lesson))
      expect(count(qs, (q) => mixOf(q).group === 'typedKanji'), `lesson ${lesson}`).toBeLessThanOrEqual(1)
      const asked = new Set(qs.filter((q) => q.kind !== 'memory').flatMap((q) => q.itemIds))
      expect(mine.filter((k) => !asked.has(k.id)).map((k) => k.char), `lesson ${lesson}`).toEqual([])
    }
  })
})

it('a custom quiz and "Go through all" still have every reading question', () => {
  const content: QuizContent = quizContents().chinese
  const units = availableUnits({ sources: ['kanji:N5:1', 'vocab:N5:6'], types: ['kanjiReading', 'typedReading'], mode: 'practice' }, content)
  const n5 = at('N5')
  expect(units.get('kanji:N5:1')!.length).toBe(n5.kanji.filter((k) => k.lesson === 1 && !k.extra).length)
  const inKanji = n5.vocab.filter((v) => v.lesson === 6 && /[㐀-鿿]/.test(v.word))
  expect(units.get('vocab:N5:6')!.length).toBeGreaterThanOrEqual(inKanji.length)
})
