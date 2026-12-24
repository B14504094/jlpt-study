/** Questions worth asking a reader of Chinese (src/lib/readerRules.ts), the small conjugation pool, and old quizzes that had others. */
import { describe, expect, it, vi } from 'vitest'
import { LEVELS } from '../src/data/schema.ts'
import { isFree } from '../scripts/lib/free.ts'
import { freeQuestions, taiwanForms } from '../scripts/lib/freeMarks.ts'
import { MIN_TYPES, coverageProblems, poolOf, quizContents, sourcesOf } from '../scripts/lib/pool.ts'
import { buildPlacement } from '../src/lib/checkpoint.ts'
import { conjKind, drillable } from '../src/lib/conjDrill.ts'
import { QTYPES, availableUnits, decodeQuiz, encodeQuiz, type QuizConfig, type QuizQuestion } from '../src/lib/customQuiz.ts'
import { hasKanji, stripFurigana } from '../src/lib/furigana.ts'
import { vocabMemoryQuestion } from '../src/lib/kanjiPractice.ts'
import { buildMistakesPractice, buildVocabPractice, vocabQuestionOf } from '../src/lib/practiceSession.ts'
import { matchQuestion, vocabMeaningQuestion } from '../src/lib/questions.ts'
import { allSlots, pickDeck, quizDeck, resumeDeck, type QuizDeck, type Slot } from '../src/lib/quizDeck.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { speedVocab } from '../src/lib/speedRound.ts'
import type { McQuestion, Question, Txt } from '../src/lib/types.ts'
import { CheckpointDataSchema } from '../src/data/schema.ts'
import { dataFile, levelFiles } from './helpers.ts'

vi.setConfig({ testTimeout: 60_000 })

const contents = quizContents()
const files = new Map(LEVELS.map((l) => [l, levelFiles(l)] as const))
const forms = taiwanForms(files)
const words = [...files.values()].flatMap((d) => d.vocab)
const word = (w: string, reading?: string) => words.find((v) => v.word === w && (!reading || v.reading === reading))!
const text = (t: Txt | undefined) => (!t ? '' : t.t === 'ja' ? stripFurigana(t.furi) : t.text.zhHant)
const config = (patch: Partial<QuizConfig>): QuizConfig => ({ sources: [], types: [...QTYPES], count: 'all', order: 'mixed', mode: 'practice', v: 3, ...patch })
const questions = (d: QuizDeck): QuizQuestion[] => Array.from({ length: d.total! }, (_, i) => d.at(i)!)

describe('the free question test', () => {
  it('is free when the right option alone shares the most characters, in Traditional', () => {
    expect(isFree('学生', ['學生', '老師', '醫生', '同學'], 0, forms)).toBe(true)
    expect(isFree('気分', ['心情', '時間', '天氣', '顏色'], 0, forms)).toBe(false)
    expect(isFree('切手', ['郵票', '手錶', '切開', '信封'], 0, forms)).toBe(false)
    // A tie with a wrong option gives nothing away.
    expect(isFree('料理', ['料理', '理料'], 0, forms)).toBe(false)
  })

  it('no question a reader of Chinese gets is free', () => {
    expect(freeQuestions(files, 2)).toEqual([])
  })
})

describe('what a reader of Chinese is asked', () => {
  it(`every word keeps ${MIN_TYPES} kinds of question; no kanji or grammar point is without one`, () => {
    expect(coverageProblems(contents)).toEqual([])
  })

  it('a kind of question a word is offered for can really be asked', () => {
    for (const l of LEVELS) {
      const { chinese } = contents
      const sources = sourcesOf(chinese.levels.get(l)!, 'chinese').filter((s) => s.startsWith('vocab'))
      for (const u of [...availableUnits(config({ sources }), chinese).values()].flat())
        for (const type of ['odd', 'kanjiWriting', 'meaning'] as const) if (u.types.includes(type)) expect(u.make(type, mulberry32(1)), `${u.key} ${type}`).toBeDefined()
    }
  })

  it('a free meaning is never asked, of any word', () => {
    for (const l of LEVELS)
      for (const { unit, types } of poolOf(l, contents.chinese)) {
        const v = unit.key.includes('-v-') && !unit.key.includes('#') && contents.chinese.words.get(unit.key)
        if (!v) continue
        if (v.zh === 'same' || (v.zh !== 'false' && v.checked?.free?.includes('m'))) expect(types, v.word).not.toContain('meaning')
        if (v.checked?.free?.includes('s')) expect(types, v.word).not.toContain('synonym')
        if (types.includes('odd')) expect(hasKanji(v.word), v.word).toBe(false)
      }
  })

  it('all false friends ask their meaning, always with what it means in Chinese', () => {
    const friends = words.filter((v) => v.zh === 'false')
    // (汽車 is one more, among the words people no longer say: it is explained, not asked.)
    expect(friends).toHaveLength(150)
    for (const v of friends)
      for (let seed = 1; seed <= 6; seed++) {
        const q = vocabMeaningQuestion(v, seed % 2 ? 'ja2m' : 'm2ja', mulberry32(seed), 'chinese')!
        const { zhHant } = v.checked!.ff!
        expect(q.options.map(text), v.word).toContain(zhHant)
        expect(text(q.options[q.answer])).not.toBe(zhHant)
        expect(new Set(q.options.map(text)).size).toBe(4)
        // A sentence with the word marked, where the word alone could mean both.
        expect(q.variant).toBe(v.checked!.ff!.s ? 'meaningIn' : 'ja2m')
      }
    const deck = quizDeck(config({ sources: sourcesOf(contents.chinese.levels.get('N4')!, 'chinese').filter((s) => s.startsWith('vocab')), reader: 'chinese' }), contents.chinese, 3)
    const asked = allSlots(deck).filter((s) => contents.chinese.words.get(s.id)?.zh === 'false')
    expect(asked.length).toBeGreaterThan(20)
    expect(asked.every((s) => s.type === 'meaning')).toBe(true)
  })

  it('spelling: only with the Taiwan form or a word that sounds the same among the choices', () => {
    let asked = 0
    for (const v of words) {
      const q = vocabQuestionOf('kanjiWriting', v, mulberry32(1), 'chinese') as McQuestion | undefined
      if (!q) continue
      asked++
      expect(q.options.map(text).some((o) => v.checked!.kz!.must.includes(o)), v.word).toBe(true)
    }
    expect(asked).toBeGreaterThan(1400)
    const water = word('水')
    expect(vocabQuestionOf('kanjiWriting', water, mulberry32(1), 'chinese')).toBeUndefined()
    expect(vocabQuestionOf('kanjiWriting', water, mulberry32(1), 'other')).toBeDefined()
  })

  it('matching, memory and the speed round pair a word with its reading, and a kana word with its meaning', () => {
    for (const l of LEVELS) {
      const d = files.get(l)!
      for (const lesson of new Set(d.vocab.map((v) => v.lesson))) {
        const mine = d.vocab.filter((v) => v.lesson === lesson)
        for (const q of [matchQuestion(mine, mulberry32(lesson), 60, 'chinese'), vocabMemoryQuestion(mine, mulberry32(lesson), 'chinese')])
          for (const p of q?.pairs ?? []) expect(p.right.t, text(p.left)).toBe(hasKanji(text(p.left)) ? 'ja' : 'loc')
        const byId = new Map(mine.map((v) => [v.id, v]))
        for (const it of speedVocab(mine, mulberry32(lesson), 20, 'chinese')) {
          const v = byId.get(it.itemId)!
          expect(it.asks).toBe(hasKanji(v.word) ? 'reading' : 'meaning')
          if (it.options) {
            expect(text(it.options[0])).not.toBe(text(it.options[1]))
            if (it.asks === 'reading') expect(text(it.options[it.answer])).toBe(v.reading.replace(/〜/g, ''))
          }
          // The word is shown without its reading.
          if (it.asks === 'reading') expect(it.prompt.t === 'ja' && it.prompt.furi).not.toContain('|')
        }
      }
    }
    // Everybody else plays with meanings, as before.
    const d = files.get('N5')!
    const q = matchQuestion(d.vocab.filter((v) => v.lesson === 3), mulberry32(1))
    expect(q.pairs.every((p) => p.right.t === 'loc')).toBe(true)
  })

  it('mistakes, lesson practice and the placement test follow the reader', () => {
    const n5 = files.get('N5')!
    const ids = n5.vocab.map((v) => v.id)
    const lookup = { vocab: new Map(words.map((v) => [v.id, v])), grammar: new Map(), other: () => undefined }
    const obvious = (q: Question) => q.kind === 'mc' && ['ja2m', 'm2ja'].includes(q.variant) && q.itemIds.some((id) => { const v = lookup.vocab.get(id); return v && (v.zh === 'same' || (!v.zh && v.checked?.free?.includes('m'))) })
    const practice = (reader: 'chinese' | 'other') => Array.from({ length: 6 }, (_, s) => buildMistakesPractice(ids, lookup, { prefs: { voice: true }, reader }, mulberry32(s), 60)).flat()
    expect(practice('chinese').filter(obvious)).toEqual([])
    expect(practice('other').some(obvious)).toBe(true)
    const placement = (reader: 'chinese' | 'other') =>
      Array.from({ length: 12 }, (_, s) => buildPlacement(LEVELS.map((level) => ({ level, vocab: files.get(level)!.vocab, grammar: files.get(level)!.grammar, checkpoint: CheckpointDataSchema.parse(dataFile(`checkpoint/${level.toLowerCase()}.json`)) })), mulberry32(s), undefined, reader))
    expect(placement('chinese').flat().filter(obvious as never)).toEqual([])
    expect(placement('other').flat().some(obvious as never)).toBe(true)
    expect(placement('chinese').map((x) => x.length)).toEqual(placement('other').map((x) => x.length))
    const lesson = n5.vocab.filter((v) => v.lesson === 13)
    expect(buildVocabPractice(lesson, { prefs: { voice: true }, reader: 'chinese' } as never, mulberry32(1)).filter(obvious)).toEqual([])
  })
})

describe('conjugation', () => {
  const conj = (level: 'N5' | 'N1', patch: Partial<QuizConfig> = {}) => availableUnits(config({ sources: sourcesOf(contents.other.levels.get(level)!, 'other').filter((s) => s.startsWith('conj')), ...patch }), { ...contents.other, allVerbs: patch.allVerbs })

  it('asks する and 来る once per form and three verbs of each kind, for both readers', () => {
    for (const [source, units] of conj('N1')) {
      const kinds = new Map<string, number>()
      const form = source.split(':')[2]
      for (const u of units) {
        const v = contents.other.words.get(u.key.split('#')[0])!
        const kind = conjKind(drillable(v)!, form as never)
        kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
      }
      for (const [kind, n] of kinds) expect(n, `${source} ${kind}`).toBeLessThanOrEqual(3)
      // (〜ずる has its own forms: 命ずる → 命じる.)
      for (const kind of ['3-suru', '3-kuru']) if (kinds.has(kind)) expect(kinds.get(kind), `${source} ${kind}`).toBe(1)
    }
    expect([...conj('N1').values()].flat().length).toBeLessThan(700)
  })

  it('"all verbs" brings every one of them back, and is in the link', () => {
    const all = [...conj('N1', { allVerbs: true }).values()].flat().length
    expect(all).toBeGreaterThan(20_000)
    const cfg = config({ sources: ['conj:N4:te'], allVerbs: true })
    expect(quizDeck(cfg, contents.other, 1).total!).toBeGreaterThan(quizDeck({ ...cfg, allVerbs: undefined }, contents.other, 1).total! * 5)
    expect(decodeQuiz(encodeQuiz({ config: cfg, seed: 1 }))).toMatchObject({ config: { v: 3, allVerbs: true } })
    expect(encodeQuiz({ config: { ...cfg, allVerbs: undefined }, seed: 1 })).not.toContain('av=')
  })
})

/** The word whose reading a question asks, by id: 開く is two words, ひらく and あく. */
const wordRead = (x: QuizQuestion): string | undefined => {
  const q = x.q
  if (q.kind === 'type' && x.type === 'typedReading') return q.itemIds[0]
  if (q.kind === 'mc' && q.key?.startsWith('kr:')) return q.key.slice(3)
  return undefined
}

describe('a word is read once in a quiz', () => {
  it.each(['chinese', 'other'] as const)('%s: whole levels, any size', (reader) => {
    const sources = (['N5', 'N4'] as const).flatMap((l) => sourcesOf(contents[reader].levels.get(l)!, reader).filter((s) => /^(vocab|kanji)/.test(s)))
    for (const [seed, count] of [[1, 'all'], [2, 400], [3, 60]] as const) {
      const qs = questions(quizDeck(config({ sources, types: ['kanjiReading', 'typedReading', 'kanji'], count, reader }), contents[reader], seed))
      const read = qs.flatMap((x) => wordRead(x) ?? [])
      // Two words spelled alike are not both to be typed: that would be the same question.
      const typed = qs.flatMap(({ q, type }) => (q.kind === 'type' && type === 'typedReading' && !q.itemIds[0].includes('-k-') ? [q.word] : []))
      expect(typed.filter((w, i) => typed.indexOf(w) !== i)).toEqual([])
      expect(read.length).toBeGreaterThan(20)
      expect(read.filter((w, i) => read.indexOf(w) !== i)).toEqual([])
    }
  })

  it('the wrong readings of a single kanji are near the right one', () => {
    const k = files.get('N3')!.kanji.filter((x) => x.checked?.own)
    expect(k.length).toBeGreaterThan(300)
    const alike = (a: string, b: string) => [...b].some((c) => a.normalize('NFD').includes(c.normalize('NFD')[0]))
    let near = 0
    let all = 0
    for (const x of k) for (const w of x.checked!.own!.w) {
      all++
      if (alike(x.checked!.own!.a, w) || Math.abs(w.length - x.checked!.own!.a.length) <= 1) near++
    }
    expect(near / all).toBeGreaterThan(0.98)
  })
})

describe('quizzes from before', () => {
  const sources = ['vocab:N5:3', 'vocab:N5:4', 'kanji:N5:2', 'conj:N4:te', 'conj:N4:masu', 'grammar:N5:2']
  const old = (patch: Partial<QuizConfig> = {}) => config({ sources, count: 300, v: 2, reader: 'chinese', ...patch })
  const allowed = (d: QuizDeck) => {
    const now = new Map([...availableUnits(config({ sources }), contents.chinese).values()].flat().map((u) => [u.key, u]))
    return questions(d).every((x) => (x.unit ? now.has(x.unit) : true))
  }

  it('open with the removed questions replaced or left out, and the right total', () => {
    for (const v of [2, undefined] as const)
      for (const mode of ['practice', 'test'] as const) {
        const deck = quizDeck(old({ v, mode, count: v ? 300 : 60 }), contents.chinese, 5)
        const qs = questions(deck)
        expect(qs.every(Boolean)).toBe(true)
        expect(qs).toHaveLength(deck.total!)
        expect(deck.at(deck.total!)).toBeUndefined()
        expect(new Set(qs.map((x) => x.q.qid)).size).toBe(qs.length)
        expect(allowed(deck)).toBe(true)
        const free = qs.filter(({ q }) => q.kind === 'mc' && ['ja2m', 'm2ja'].includes(q.variant) && contents.chinese.words.get(q.itemIds[0])?.checked?.free?.includes('m') && !contents.chinese.words.get(q.itemIds[0])?.zh)
        expect(free).toEqual([])
      }
  })

  it('keep the answers given, on the questions as they were, and only change the others', () => {
    const cfg = old()
    const deck = quizDeck(cfg, contents.chinese, 5)
    // What the learner saw then: the deck with everything answered is the old quiz.
    const whole = deck.keeping!(Array.from({ length: 3000 }, () => ({ id: '', type: 'meaning' as const })))
    expect(whole.total).toBe(deck.total)
    const then = allSlots(deck.keeping!([...allIds(cfg)]))
    expect(then).toHaveLength(300)
    const answers = then.slice(0, 120).map((s) => ({ id: s.id, type: s.type, a: true }))
    const kept = deck.keeping!(answers)
    expect(allSlots(kept).slice(0, 120).map((s) => s.id)).toEqual(answers.map((a) => a.id))
    const again = resumeDeck(kept, answers)
    expect(again.kept).toHaveLength(120)
    expect(again.deck.total).toBe(kept.total)
    expect(kept.total!).toBeLessThanOrEqual(300)
    // Some of the 120 are not asked any more, and are still there.
    const nowIds = new Set(allSlots(deck).map((s) => s.id))
    expect(answers.some((a) => !nowIds.has(a.id))).toBe(true)
    // None of the rest is a question that was taken out.
    expect(allSlots(kept).slice(120).every((s) => nowIds.has(s.id))).toBe(true)
  })

  it('a retry of missed questions keeps the answered ones and swaps the others', () => {
    const cfg = old()
    const deck = quizDeck(cfg, contents.chinese, 5)
    const then = allSlots(deck.keeping!([...allIds(cfg)]))
    const gone = then.filter((s) => deck.now!(s.id)?.id !== s.id)
    expect(gone.length).toBeGreaterThan(10)
    const answered = gone.slice(0, 2)
    const only: Slot[] = gone.slice(0, 8)
    const retry = pickDeck(deck.keeping!(answered), only, answered)
    const ids = allSlots(retry).map((s) => s.id)
    expect(ids.slice(0, 2)).toEqual(answered.map((s) => s.id))
    expect(questions(retry).every(Boolean)).toBe(true)
    for (const s of only.slice(2)) expect(ids).not.toContain(s.id)
  })

  it('a quiz with nothing to change is untouched', () => {
    const cfg = old({ sources: ['grammar:N5:2'], types: ['grammarFill'], count: 5 })
    const deck = quizDeck(cfg, contents.chinese, 5)
    expect(deck.keeping).toBeUndefined()
    expect(deck.total).toBe(5)
  })

  /** Every slot of the quiz as it was planned then: all its possible ids. */
  function allIds(cfg: QuizConfig) {
    const every = availableUnits(cfg, { ...contents.chinese, legacy: true })
    return [...every.values()].flat().map((u) => ({ id: u.key, type: u.types[0] }))
  }
})
