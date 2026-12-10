/**
 * JLPT-format question types against other practice: the tags, the 題型範圍 choice (only JLPT types / all)
 * for lesson practice, path reviews and custom quizzes, and Test mode grading every type at the end.
 */
import { describe, expect, it } from 'vitest'
import type { Kanji, Level, PathFile, ReadingFile } from '../src/data/schema.ts'
import { QTYPES, buildQuiz, practiceKindOf, reviewConfig, typesForMode, type QType, type QuizConfig, type QuizContent, type QuizLevel } from '../src/lib/customQuiz.ts'
import { JLPT_PRACTICE, JLPT_QTYPES, isJlptPractice, isJlptType } from '../src/lib/jlptFormat.ts'
import { buildKanjiPractice } from '../src/lib/kanjiPractice.ts'
import { pathStepKey, reviewCovers } from '../src/lib/path.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { buildGrammarPractice, buildVocabPractice } from '../src/lib/practiceSession.ts'
import { PRACTICE_TYPES, SCOPE_OFF, SWITCHABLE, effectiveOff, practiceType, switchesFor, typePrefs } from '../src/lib/practiceTypes.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { gradeAnswer, indexesOf, isTestable } from '../src/lib/testAnswers.ts'
import type { PartsQuestion, Question, TypeQuestion } from '../src/lib/types.ts'
import { mergeSaved, DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { dataFile, levelFiles } from './helpers.ts'

const LEVELS: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']
const files = new Map(LEVELS.map((l) => [l, levelFiles(l)]))

describe('tags', () => {
  it('the exam formats are JLPT; every other kind is other practice', () => {
    expect([...JLPT_QTYPES].sort()).toEqual(['context', 'grammarFill', 'kanjiReading', 'kanjiWriting', 'listening', 'order', 'reading', 'reply', 'synonym'])
    for (const t of ['meaning', 'wordListen', 'typedReading', 'dictation', 'odd', 'minimalPair', 'typedCloze', 'build', 'spot', 'transform', 'pattern', 'kanji', 'parts', 'write', 'numbers', 'topic', 'conjChoice', 'conjTyped'] as QType[])
      expect(isJlptType(t), t).toBe(false)
    for (const t of ['memory', 'match', 'flash', 'kana', 'conj', 'listen', 'meaning'] as const) expect(isJlptPractice(t), t).toBe(false)
  })

  it('every quiz type is tagged as its practice kind is', () => {
    for (const t of QTYPES) expect(isJlptPractice(practiceKindOf(t)), t).toBe(isJlptType(t))
    for (const t of JLPT_PRACTICE) expect(PRACTICE_TYPES).toContain(t)
  })
})

describe('題型範圍: only JLPT types or all', () => {
  it('only JLPT types switches off every other kind, switches or not; all types switches everything on', () => {
    const off = new Set(effectiveOff(switchesFor('jlpt'), 'jlpt'))
    for (const t of PRACTICE_TYPES) expect(off.has(t), t).toBe(!isJlptPractice(t))
    expect(switchesFor('all')).toEqual([])
    expect(effectiveOff([], 'all')).toEqual([])
    // The kinds without a switch follow the scope, not the switches.
    expect(SCOPE_OFF).toEqual(expect.arrayContaining(['meaning', 'conj', 'kanji', 'kana', 'topic']))
    for (const t of SCOPE_OFF) expect(SWITCHABLE).not.toContain(t)
  })

  it('a switch turned back on stays on under JLPT types only (the learner adjusts the ticks)', () => {
    const off = effectiveOff(switchesFor('jlpt').filter((t) => t !== 'dictation'), 'jlpt')
    expect(off).not.toContain('dictation')
    expect(off).toContain('meaning')
  })

  it('a saved setting without the choice means all types', () => {
    expect(mergeSaved({ offTypes: ['odd'] }, DEFAULT_SETTINGS).typeScope).toBe('all')
    expect(mergeSaved({ typeScope: 'jlpt' }, DEFAULT_SETTINGS).typeScope).toBe('jlpt')
    expect(mergeSaved({ typeScope: 'bogus' }, DEFAULT_SETTINGS).typeScope).toBe('all')
  })

  const jlptPrefs = typePrefs(switchesFor('jlpt'), {}, true, 'jlpt')
  for (const l of LEVELS)
    it(`${l}: lesson practice with only JLPT types asks only the exam's formats`, () => {
      const d = files.get(l)!
      const easier = LEVELS.slice(0, LEVELS.indexOf(l)).map((x) => files.get(x)!)
      const words = new Map(d.vocab.map((v) => [v.id, v]))
      let asked = 0
      const lessons = (xs: readonly { lesson: number }[]) => [...new Set(xs.map((x) => x.lesson))].filter((_, i) => i % 4 === 0)
      for (const lesson of lessons(d.vocab))
        for (let seed = 1; seed <= 3; seed++) {
          const qs = buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), d.vocab, { prefs: jlptPrefs, ctx: lessonCtx(d, 'vocab', lesson, easier) }, mulberry32(seed))
          for (const q of qs) expect(isJlptPractice(practiceType(q)), `${l} vocab ${lesson}: ${practiceType(q)}`).toBe(true)
          expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
          asked += qs.length
        }
      for (const lesson of lessons(d.grammar)) {
        const qs = buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), d.grammar, { prefs: jlptPrefs, ctx: lessonCtx(d, 'grammar', lesson, easier) }, mulberry32(lesson))
        for (const q of qs) expect(isJlptPractice(practiceType(q)), `${l} grammar ${lesson}: ${practiceType(q)}`).toBe(true)
        expect(qs.length, `${l} grammar ${lesson}`).toBeGreaterThan(0)
      }
      for (const lesson of lessons(d.kanji)) {
        const lessonKanji = d.kanji.filter((k: Kanji) => k.lesson === lesson)
        const qs = buildKanjiPractice(lessonKanji, d.kanji, words, { prefs: jlptPrefs, taught: d.kanji.filter((k: Kanji) => k.lesson <= lesson) }, mulberry32(lesson))
        for (const q of qs) expect(['kanjiReading', 'kanjiWriting'], `${l} kanji ${lesson}`).toContain(practiceType(q))
      }
      expect(asked).toBeGreaterThan(0)
    })

  it('all types still mixes in the other kinds', () => {
    const d = files.get('N5')!
    const lesson = d.vocab[d.vocab.length - 1].lesson
    const kinds = new Set<string>()
    for (let seed = 1; seed <= 5; seed++)
      for (const q of buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), d.vocab, { prefs: typePrefs([], {}, true, 'all'), ctx: lessonCtx(d, 'vocab', lesson) }, mulberry32(seed)))
        kinds.add(practiceType(q))
    expect([...kinds].some((k) => !isJlptPractice(k as never))).toBe(true)
  })

  it('a path review with only JLPT types asks only JLPT quiz types', () => {
    const path = files.get('N5')!.path as PathFile
    const covers = reviewCovers(path, 1)
    const cfg = reviewConfig('N5', covers, 1, effectiveOff(switchesFor('jlpt'), 'jlpt'))
    expect(cfg.types.length).toBeGreaterThan(0)
    for (const t of cfg.types) expect(isJlptType(t), t).toBe(true)
    expect(reviewConfig('N5', covers, 1, []).types).toEqual([...QTYPES])
    expect(covers.map(pathStepKey).length).toBeGreaterThan(0)
  })
})

// ---------- custom quiz ----------

function quizLevel(l: Level): QuizLevel {
  const d = files.get(l)!
  return { level: l, vocab: d.vocab, grammar: d.grammar, kanji: d.kanji, reading: dataFile<ReadingFile>(`reading/${l.toLowerCase()}.json`), listening: d.listening, path: d.path }
}
const N5 = quizLevel('N5')
const content: QuizContent = { levels: new Map([['N5', N5]]), topics: new Map(), words: new Map(N5.vocab.map((v) => [v.id, v])) }
const config = (patch: Partial<QuizConfig>): QuizConfig => ({ sources: [], types: [...QTYPES], count: 20, order: 'mixed', mode: 'test', ...patch })

describe('custom quiz', () => {
  it('Test mode can ask every type, typed ones included', () => {
    expect(typesForMode(QTYPES, 'test')).toEqual([...QTYPES])
  })

  it('a JLPT-only quiz asks the exam formats, 漢字読み, 表記 and 文脈規定 among them', () => {
    const last = Math.max(...N5.vocab.map((v) => v.lesson))
    const sources = [`vocab:N5:${last}`, `vocab:N5:${last - 1}`, 'grammar:N5:5', 'kanji:N5:3']
    const types = QTYPES.filter(isJlptType)
    const seen = new Set<string>()
    for (let seed = 1; seed <= 6; seed++) {
      const quiz = buildQuiz(config({ sources, types, count: 30 }), content, seed)
      expect(quiz.length).toBeGreaterThan(0)
      for (const x of quiz) {
        expect(isJlptType(x.type), x.type).toBe(true)
        expect(isTestable(x.q)).toBe(true)
        seen.add(x.type)
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['kanjiReading', 'kanjiWriting', 'context', 'grammarFill', 'order']))
  })

  it('an early N5 lesson has few questions in the exam formats (the builder says so)', () => {
    const types = QTYPES.filter(isJlptType)
    const jlpt = buildQuiz(config({ sources: ['vocab:N5:1'], types, count: 20 }), content, 1).length
    const all = buildQuiz(config({ sources: ['vocab:N5:1'], count: 20 }), content, 1).length
    expect(jlpt).toBeLessThan(all)
  })
})

// ---------- Test mode grading ----------

describe('grading at the end of a test', () => {
  const quiz = (types: QType[], sources: string[]) => buildQuiz(config({ sources, types, count: 10 }), content, 4).map((x) => x.q)
  const testable = (qs: Question[]) => qs.filter(isTestable)

  it('a choice: its index', () => {
    const [q] = testable(quiz(['meaning'], ['vocab:N5:3']))
    if (q.kind !== 'mc') throw new Error('mc expected')
    expect(gradeAnswer(q, q.answer)).toBe(true)
    expect(gradeAnswer(q, (q.answer + 1) % q.options.length)).toBe(false)
    expect(gradeAnswer(q, null)).toBeNull()
  })

  it('typed: the reading counts, a blank is no answer', () => {
    const q = testable(quiz(['typedReading'], ['vocab:N5:6'])).find((x): x is TypeQuestion => x.kind === 'type')!
    expect(gradeAnswer(q, q.reading)).toBe(true)
    expect(gradeAnswer(q, q.reading + 'ん')).toBe(false)
    expect(gradeAnswer(q, '')).toBeNull()
  })

  it('built: the tiles in order', () => {
    const q = testable(quiz(['build'], ['grammar:N5:5', 'grammar:N5:6'])).find((x) => x.kind === 'build')
    if (q?.kind !== 'build') throw new Error('build expected')
    expect(gradeAnswer(q, q.orders[0].join(','))).toBe(true)
    expect(gradeAnswer(q, [...q.orders[0]].reverse().join(','))).toBe(q.orders.some((o) => o.join() === [...q.orders[0]].reverse().join()))
    expect(indexesOf('2,0,1')).toEqual([2, 0, 1])
    expect(indexesOf('')).toEqual([])
  })

  it('kanji parts: all of them and nothing else; handwriting: no slip', () => {
    const parts = { kind: 'parts', qid: 'p', itemIds: ['k'], char: '休', tiles: ['亻', '木', '日', '口', '女', '子'], answer: [0, 1], meaning: { t: 'text', text: { en: 'rest' } }, readings: [] } as unknown as PartsQuestion
    expect(gradeAnswer(parts, '1,0')).toBe(true)
    expect(gradeAnswer(parts, '0,1,2')).toBe(false)
    const write = { kind: 'write', qid: 'w', itemIds: ['k'], char: '休', strokes: [] } as unknown as Question
    if (!isTestable(write)) throw new Error('write is testable')
    expect(gradeAnswer(write, '0')).toBe(true)
    expect(gradeAnswer(write, '2')).toBe(false)
  })

  it('flash cards and games are never in a test', () => {
    expect(isTestable({ kind: 'flash' })).toBe(false)
    expect(isTestable({ kind: 'match' })).toBe(false)
    expect(isTestable({ kind: 'memory' })).toBe(false)
  })
})
