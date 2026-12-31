/**
 * Things the code does that no test looked at: it was broken in 100 small ways, and these breaks went unnoticed
 * (AUDIT.md, step 0). Each test here fails with its break.
 */
import { describe, expect, it } from 'vitest'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { LESSON_TARGETS, lessonPool, lessonSpotQuestion } from '../src/lib/conjLessons.ts'
import { estimate } from '../src/lib/estimate.ts'
import { ExtraSentenceSchema, type PathFile } from '../src/data/schema.ts'
import { reachedExtra } from '../src/lib/extra.ts'
import { vocabMemoryQuestion } from '../src/lib/kanjiPractice.ts'
import { pitchPattern } from '../src/lib/pitch.ts'
import { mixOf } from '../src/lib/practiceMix.ts'
import { buildGrammarPractice } from '../src/lib/practiceSession.ts'
import { matchQuestion, sharedLetters } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { EMPTY_PROGRESS } from '../src/store/progress.ts'
import { readAnswers } from '../src/store/quizRuns.ts'
import { safeStorage } from '../src/store/safeStorage.ts'
import { DEFAULT_SETTINGS, mergeSaved, pickSettings } from '../src/store/settings.ts'
import type { Drill } from '../src/data/schema.ts'
import { n5, txt } from './helpers.ts'
import { noon, plus, savedOn } from './learners.ts'

const known = { ef: 2.5, iv: 6, reps: 2, due: 1, lapses: 0 }

describe('a sentence that waits for a later lesson', () => {
  it('does not come because words of another level were learned', () => {
    const at = (l: number) => n5.vocab.filter((v) => v.lesson === l).map((v) => v.id)
    const path = { level: 'N5', stages: [{ steps: [1, 2, 3, 4, 5].map((lesson) => ({ kind: 'vocab', lesson })) }] } as unknown as PathFile
    const sentence = ExtraSentenceSchema.parse({ id: 'n5-s-9001', item: at(2)[0], step: 'vocab:5', ja: '（　）を{飲|の}みます。', right: '{薬|くすり}', wrong: ['{切手|きって}', '{雑誌|ざっし}', '{時計|とけい}', '{傘|かさ}'], en: 'I take medicine.', zhHant: '我吃藥。' })
    const later = { 'vocab:5': { ids: at(5), taught: [1, 2, 3, 4, 5].flatMap(at).length } }
    const shown = (ids: string[]) => reachedExtra({ sentences: [sentence], dialogues: [], later }, path, 'vocab:2', { cards: Object.fromEntries(ids.map((id) => [id, known])) }).sentences.length
    const n4 = Array.from({ length: 200 }, (_, i) => `n4-v-${String(i + 1).padStart(4, '0')}`)
    expect(shown([1, 2, 3, 4, 5].flatMap(at))).toBe(1)
    expect(shown([...at(5), ...n4])).toBe(0)
  })
})

describe('games', () => {
  // Four words in kanji that have no reading, spelling or meaning in common.
  const four = ['駅', '傘', '猫', '海'].map((w) => n5.vocab.find((v) => v.word === w)!)

  it('memory pairs of a lesson with just four words that go together', () => {
    expect(four.every(Boolean)).toBe(true)
    expect(vocabMemoryQuestion(four, mulberry32(1))?.pairs).toHaveLength(4)
    expect(vocabMemoryQuestion(four.slice(0, 3), mulberry32(1))).toBeUndefined()
  })

  it('a reader of Chinese gets a word with the same kana beside one whose kana would give it away, not a game without both', () => {
    // 食べる alone shows its べる; 比べる has it too, 駅 and the others have no kana at all.
    const word = (id: string, w: string, reading: string) => ({ ...four[0], id, word: w, reading, readings: undefined, checked: undefined }) as (typeof four)[number]
    const items = [word('a', '食べる', 'たべる'), word('b', '比べる', 'くらべる'), word('c', '駅', 'えき'), word('d', '傘', 'かさ'), word('e', '猫', 'ねこ'), word('f', '海', 'うみ')]
    let both = 0
    for (let seed = 1; seed <= 200; seed++) {
      const q = matchQuestion(items, mulberry32(seed), undefined, 'chinese')
      const ids = q.itemIds
      expect(ids.includes('a'), `seed ${seed}`).toBe(ids.includes('b'))
      if (ids.includes('a')) both++
      for (const p of q.pairs) {
        const own = sharedLetters(txt(p.left), txt(p.right))
        if (own) expect(q.pairs.some((o) => o !== p && sharedLetters(txt(p.left), txt(o.right)) >= own)).toBe(true)
      }
    }
    // Only what was chosen without 食べる and 比べる at first may be without them.
    expect(both).toBeGreaterThan(180)
  })
})

describe('practice', () => {
  it('which of four forms is wrong: also asked when all but one of the verbs are of one group', () => {
    const t = LESSON_TARGETS.te[0]
    const pool = lessonPool('te', n5.vocab).filter((w) => w.v.word !== 'する')
    const groups = Map.groupBy(pool, (w) => w.c.group)
    const [many, few] = [...groups.values()].sort((a, b) => b.length - a.length)
    for (let seed = 1; seed <= 40; seed++) {
      const q = lessonSpotQuestion([...many.slice(0, 5), few[0]], t, mulberry32(seed))
      expect(q, `seed ${seed}`).toBeDefined()
      // The odd one among them is always there: not four verbs of one group.
      expect(q!.options.map(txt).join(' ')).toContain(few[0].v.word)
    }
  })

  it('a grammar round has five written questions at most while there is something else to ask', () => {
    const lesson = n5.grammar.filter((p) => p.lesson === 3)
    const drill = (i: number) => ({ id: `n5-d-9${i}`, kind: 'similar', level: 'N5', lesson: 'grammar:3', items: [lesson[i % lesson.length].id], ja: `（　）${i}。`, right: 'は', wrong: ['が', 'を', 'に'], ask: { en: 'Which?', zhHant: '哪個？' }, why: { en: '.', zhHant: '。' }, en: '.', zhHant: '。' }) as unknown as Drill
    for (let seed = 1; seed <= 30; seed++) {
      const qs = buildGrammarPractice(lesson, { drills: Array.from({ length: 30 }, (_, i) => drill(i)) }, mulberry32(seed))
      expect(qs.filter((q) => mixOf(q).group === 'written')).toHaveLength(5)
    }
  })
})

describe('progress', () => {
  it('a step finished today counts for the speed today', () => {
    const today = '2026-12-26'
    const days = Array.from({ length: 10 }, (_, i) => plus(today, i - 9))
    const steps = estimate(savedOn(today, 'other', ['N5'], { days, finished: days }), 'other', {}, noon(today))
    expect(steps.steps).toBe(10)
    expect(steps.speed).toBeCloseTo(1)
  })
})

describe('pitch', () => {
  it('flat, falling after the first mora, in the middle, and only before the particle', () => {
    expect(pitchPattern('さくら', 0)).toEqual({ moras: ['さ', 'く', 'ら'], high: [false, true, true], particleHigh: true })
    expect(pitchPattern('ねこ', 1)).toEqual({ moras: ['ね', 'こ'], high: [true, false], particleHigh: false })
    expect(pitchPattern('たまご', 2)).toEqual({ moras: ['た', 'ま', 'ご'], high: [false, true, false], particleHigh: false })
    expect(pitchPattern('おとこ', 3)).toEqual({ moras: ['お', 'と', 'こ'], high: [false, true, true], particleHigh: false })
    // きょ is one mora, っ and ー are one each.
    expect(pitchPattern('がっきゅう', 0).moras).toEqual(['が', 'っ', 'きゅ', 'う'])
  })
})

describe('saves', () => {
  it('answers of a quiz without the name of their question are left out, the rest is kept', () => {
    const good = { id: 'n5-v-0001', type: 'meaning', a: true }
    safeStorage.setItem('jlpt.quizRun:odd', JSON.stringify({ answers: [{ type: 'meaning', a: true }, null, 'x', { id: 7, type: 'meaning', a: true }, good], only: [{ type: 'meaning', source: 'due' }] }))
    expect(readAnswers('odd')).toEqual({ answers: [good] })
  })

  it('only the kinds of the exam: the choice is exported, imported and loaded again', () => {
    const own = pickSettings({ ...DEFAULT_SETTINGS, typeScope: 'jlpt', reader: 'chinese', examCity: 'hongkong', roundSize: '30', playRate: '0.7' })
    expect(own).toMatchObject({ typeScope: 'jlpt', reader: 'chinese', examCity: 'hongkong', roundSize: '30', playRate: '0.7' })
    expect(parseExport(JSON.stringify(buildExport(EMPTY_PROGRESS, own)))?.settings).toMatchObject({ typeScope: 'jlpt', reader: 'chinese', examCity: 'hongkong', roundSize: '30', playRate: '0.7' })
    expect(mergeSaved(JSON.parse(JSON.stringify(own)), DEFAULT_SETTINGS)).toMatchObject({ typeScope: 'jlpt', reader: 'chinese', examCity: 'hongkong', roundSize: '30', playRate: '0.7' })
    expect(pickSettings(DEFAULT_SETTINGS).typeScope).toBe('all')
  })
})
