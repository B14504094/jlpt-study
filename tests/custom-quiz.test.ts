import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Kanji, Level, ListeningFile, PathFile, ReadingFile, TopicFile, TopicId, VocabItem, GrammarPoint } from '../src/data/schema.ts'
import { parseConjId } from '../src/lib/conjDrill.ts'
import {
  availableCount,
  buildQuiz,
  canonicalSources,
  compareScores,
  conjFormsAt,
  conjStepKey,
  decodeQuiz,
  encodeQuiz,
  freezePersonal,
  fullLevelsNeeded,
  levelsNeeded,
  quizContentKey,
  quizFingerprint,
  scoreQuiz,
  sourceUnits,
  stepPosition,
  topicsNeeded,
  type QuizConfig,
  type QuizContent,
  type QuizLevel,
} from '../src/lib/customQuiz.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import type { Txt } from '../src/lib/types.ts'
import { withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'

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
const topics = new Map<TopicId, TopicFile>(
  (['particles', 'sentence-basics', 'numbers'] as TopicId[]).map((id) => [id, read<TopicFile>(`topics/${id}.json`)]),
)
const content: QuizContent = {
  levels: new Map([
    ['N5', N5],
    ['N4', N4],
  ]),
  topics,
  words: new Map([...N5.vocab, ...N4.vocab].map((v) => [v.id, v])),
}
const kanjiById = new Map(N5.kanji.map((k) => [k.id, k]))

const ALL_TYPES: QuizConfig['types'] = ['meaning', 'wordListen', 'typedReading', 'grammarFill', 'order', 'pattern', 'kanji', 'topic', 'conjChoice', 'conjTyped', 'reading', 'listening']
const config = (patch: Partial<QuizConfig>): QuizConfig => ({ sources: [], types: ALL_TYPES, count: 20, order: 'mixed', mode: 'practice', ...patch })

const plain = (t: Txt) => (t.t === 'ja' ? stripFurigana(t.furi) : '')

describe('custom quiz: sampling', () => {
  it('spreads the questions evenly over the sources', () => {
    const sources = ['vocab:N5:3', 'grammar:N5:2', 'kanji:N5:1', 'topic:N5:particles']
    const quiz = buildQuiz(config({ sources, count: 12 }), content, 7)
    expect(quiz).toHaveLength(12)
    const per = sources.map((s) => quiz.filter((x) => x.source === s).length)
    expect(per).toEqual([3, 3, 3, 3])
  })

  it('lets the other sources fill in when one runs out', () => {
    // A grammar lesson has a handful of points, so it runs out first.
    const points = N5.grammar.filter((p) => p.lesson === 1).length
    const quiz = buildQuiz(config({ sources: ['grammar:N5:1', 'vocab:N5:3', 'vocab:N5:4'], count: 30 }), content, 3)
    expect(quiz).toHaveLength(30)
    expect(quiz.filter((x) => x.source === 'grammar:N5:1')).toHaveLength(points)
  })

  it('never asks the same item twice, even when two sources share it', () => {
    const lesson3 = N5.vocab.filter((v) => v.lesson === 3).map((v) => v.id)
    const cfg = config({ sources: ['vocab:N5:3', 'mistakes'], lists: { mistakes: lesson3.slice(0, 5) }, count: 50 })
    const quiz = buildQuiz(cfg, content, 11)
    const ids = quiz.map((x) => x.q.itemIds[0])
    expect(new Set(ids).size).toBe(ids.length)
    expect(quiz).toHaveLength(lesson3.length)
  })

  it('caps the size at what the sources have', () => {
    const cfg = config({ sources: ['vocab:N5:3'], count: 200 })
    const n = availableCount(cfg, content)
    expect(n).toBe(N5.vocab.filter((v) => v.lesson === 3).length)
    expect(buildQuiz(cfg, content, 1)).toHaveLength(n)
  })

  it('asks only the chosen types, typed ones included in Test mode', () => {
    const sources = ['vocab:N5:6', 'conj:N5:te', 'grammar:N5:3']
    const quiz = buildQuiz(config({ sources, types: ['meaning', 'conjTyped', 'order'], count: 30 }), content, 5)
    expect(new Set(quiz.map((x) => x.type))).toEqual(new Set(['meaning', 'conjTyped', 'order']))
    const test = buildQuiz(config({ sources, types: ['meaning', 'conjTyped', 'typedReading', 'order'], mode: 'test', count: 30 }), content, 5)
    expect(new Set(test.map((x) => x.type))).toEqual(new Set(['meaning', 'conjTyped', 'typedReading', 'order']))
    expect(test.some((x) => x.q.kind === 'type')).toBe(true)
  })

  it('mixes the types a source can give', () => {
    const quiz = buildQuiz(config({ sources: ['vocab:N5:8'], types: ['meaning', 'wordListen', 'typedReading'], count: 12 }), content, 9)
    const counts = ['meaning', 'wordListen', 'typedReading'].map((t) => quiz.filter((x) => x.type === t).length)
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(2)
  })

  it('keeps each source together in grouped order', () => {
    const sources = ['vocab:N5:3', 'grammar:N5:2', 'topic:N5:particles']
    const quiz = buildQuiz(config({ sources, count: 9, order: 'grouped' }), content, 4)
    const seq = quiz.map((x) => x.source)
    expect(seq).toEqual([...seq].sort((a, b) => canonicalSources(sources).indexOf(a) - canonicalSources(sources).indexOf(b)))
  })

  it('gives the same quiz for the same selection and seed, in whatever order the sources were picked', () => {
    const a = buildQuiz(config({ sources: ['vocab:N5:3', 'kanji:N5:2', 'reading:N5:short'] }), content, 42)
    const b = buildQuiz(config({ sources: ['reading:N5:short', 'vocab:N5:3', 'kanji:N5:2'] }), content, 42)
    expect(quizFingerprint(a)).toBe(quizFingerprint(b))
    expect(a.map((x) => x.q.qid)).toEqual(b.map((x) => x.q.qid))
    const c = buildQuiz(config({ sources: ['vocab:N5:3', 'kanji:N5:2', 'reading:N5:short'] }), content, 43)
    expect(quizFingerprint(c)).not.toBe(quizFingerprint(a))
  })

  it('makes a question from every kind of source', () => {
    const sources = ['vocab:N4:2', 'grammar:N4:2', 'kanji:N4:2', 'topic:N5:numbers', 'conj:N4:passive', 'reading:N5:cloze', 'listening:N5:task', 'due']
    const due = [N5.grammar[0].id, N5.kanji[0].id, `${N5.vocab.find((v) => v.pos.includes('v5'))!.id}#te`, 'n5-q-particles-01']
    const quiz = buildQuiz(config({ sources, lists: { due }, count: 40 }), content, 2)
    expect(new Set(quiz.map((x) => x.source))).toEqual(new Set(sources))
    expect(quiz.filter((x) => x.source === 'due')).toHaveLength(due.length)
  })
})

describe('custom quiz: taught before use', () => {
  const vocabPos = (id: string) => {
    const v = content.words.get(id)!
    return stepPosition(content.levels.get(v.level)!, `vocab:${v.lesson}`)
  }
  const wordsByText = new Map<string, VocabItem[]>()
  for (const v of N5.vocab) wordsByText.set(v.word, [...(wordsByText.get(v.word) ?? []), v])

  it('word questions offer only words taught by that lesson', () => {
    let checked = 0
    for (const lesson of [1, 2, 3, 5, 12]) {
      const quiz = buildQuiz(config({ sources: [`vocab:N5:${lesson}`], types: ['meaning'], count: 60 }), content, lesson)
      const limit = stepPosition(N5, `vocab:${lesson}`)
      for (const x of quiz) {
        if (x.q.kind !== 'mc' || x.q.variant !== 'm2ja') continue
        for (const o of x.q.options) {
          const candidates = wordsByText.get(plain(o)) ?? []
          expect(candidates.some((v) => vocabPos(v.id) <= limit), `${plain(o)} in vocab:N5:${lesson}`).toBe(true)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(50)
  })

  it('kanji questions use only words taught by the kanji lesson', () => {
    let checked = 0
    for (const lesson of [1, 2, 4]) {
      const limit = stepPosition(N5, `kanji:${lesson}`)
      const units = sourceUnits(`kanji:N5:${lesson}`, content)
      for (let seed = 0; seed < 12; seed++) {
        for (const u of units) {
          const q = u.make('kanji', () => ((seed * 7919 + u.key.length * 31) % 997) / 997)
          if (!q || q.kind !== 'mc' || !q.qid.match(/^k[rwf]-/)) continue
          // The missing-kanji question keeps its word in the checked set; the others carry it in their id.
          const wordId = q.qid.startsWith('kf-') ? kanjiById.get(q.itemIds[0])!.checked!.fill!.id : q.qid.split('-').slice(-3).join('-')
          const v = content.words.get(wordId)
          expect(v, q.qid).toBeDefined()
          if (v!.level === 'N5') expect(vocabPos(v!.id), `${q.qid}`).toBeLessThanOrEqual(limit)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(20)
  })

  it('conjugation questions use words taught before the lesson that teaches the form', () => {
    for (const form of conjFormsAt('N5')) {
      const limit = stepPosition(N5, conjStepKey('N5', form))
      expect(limit, form).toBeGreaterThan(0)
      expect(sourceUnits(`conj:N5:${form}`, content).length, form).toBeGreaterThan(3)
      for (const u of sourceUnits(`conj:N5:${form}`, content)) {
        const v = content.words.get(parseConjId(u.key)!.vocabId)!
        expect(v.level).toBe('N5')
        expect(vocabPos(v.id), u.key).toBeLessThan(limit)
      }
    }
    // N4 drills N4 forms on words of N5 and of the N4 lessons before the lesson of the form.
    const n4limit = stepPosition(N4, conjStepKey('N4', 'passive', N4.path))
    expect(n4limit).toBeLessThan(1000)
    for (const u of sourceUnits('conj:N4:passive', content)) {
      const v = content.words.get(parseConjId(u.key)!.vocabId)!
      if (v.level === 'N4') expect(vocabPos(v.id)).toBeLessThan(n4limit)
    }
    expect(sourceUnits('conj:N4:passive', content).length).toBeGreaterThan(20)
  })

  it('a grammar pattern question offers only patterns taught by then', () => {
    const quiz = buildQuiz(config({ sources: ['grammar:N5:3'], types: ['pattern'], count: 20 }), content, 8)
    const limit = stepPosition(N5, 'grammar:3')
    const taught = new Set(
      N5.grammar.filter((g) => stepPosition(N5, `grammar:${g.lesson}`) <= limit).flatMap((g) => [g.meaning.en, g.meaning.zhHant]),
    )
    expect(quiz.length).toBeGreaterThan(0)
    for (const x of quiz) {
      if (x.q.kind !== 'mc') continue
      for (const o of x.q.options) expect(o.t === 'loc' && taught.has(o.text.en)).toBe(true)
    }
  })
})

describe('custom quiz: share links', () => {
  it('round-trips the selection, options and seed', () => {
    const cfg = config({ sources: ['vocab:N5:3', 'topic:N5:particles', 'due'], lists: { due: ['N5-v-0001'] }, types: ['meaning', 'topic'], count: 30, order: 'grouped', mode: 'test', minutes: 15 })
    const shared = decodeQuiz(encodeQuiz({ config: cfg, seed: 123456789, fingerprint: 'abc1' }))
    expect(shared).toEqual({ config: { ...cfg, sources: canonicalSources(cfg.sources) }, seed: 123456789, fingerprint: 'abc1' })
  })

  it('gives a friend exactly the same questions', () => {
    const cfg = config({ sources: ['vocab:N4:5', 'grammar:N4:3', 'listening:N5:point'], count: 15, mode: 'test' })
    const mine = buildQuiz(cfg, content, 2024)
    const link = encodeQuiz({ config: cfg, seed: 2024, fingerprint: quizFingerprint(mine) })
    const friend = decodeQuiz(link)!
    const theirs = buildQuiz(friend.config, content, friend.seed)
    expect(quizFingerprint(theirs)).toBe(friend.fingerprint)
    expect(theirs.map((x) => x.q)).toEqual(mine.map((x) => x.q))
  })

  it('rejects links it cannot run and drops what it does not know', () => {
    expect(decodeQuiz('')).toBeUndefined()
    expect(decodeQuiz('src=vocab:N5:3&types=meaning&n=10')).toBeUndefined() // no seed
    expect(decodeQuiz('src=vocab:N9:3&types=meaning&n=10&seed=1')).toBeUndefined()
    expect(decodeQuiz('src=vocab:N5:3&types=meaning&n=0&seed=1')).toBeUndefined()
    expect(decodeQuiz('src=mistakes&types=meaning&n=10&seed=1')).toBeUndefined() // a list without its items
    const ok = decodeQuiz('src=vocab:N5:3,bogus:x&types=meaning,hack&n=10&seed=1&fp=<script>&mode=weird')!
    expect(ok.config).toEqual({ sources: ['vocab:N5:3'], types: ['meaning'], count: 10, order: 'mixed', mode: 'practice' })
    expect(ok.fingerprint).toBeUndefined()
  })

  it("carries the sharer's score, so a friend can compare", () => {
    const cfg = config({ sources: ['vocab:N5:3'], count: 10 })
    const shared = decodeQuiz(encodeQuiz({ config: cfg, seed: 9, fingerprint: 'abc1', vs: { correct: 7, total: 10 } }))!
    expect(shared.vs).toEqual({ correct: 7, total: 10 })
    expect(decodeQuiz(encodeQuiz({ config: cfg, seed: 9 }))!.vs).toBeUndefined()
    // A score changed by hand into nonsense is dropped, the quiz still runs.
    for (const bad of ['11-10', '1-0', '0-0', '3', 'a-b', '1-999', '-1-5'])
      expect(decodeQuiz(`src=vocab:N5:3&types=meaning&n=10&seed=1&vs=${bad}`)!.vs, bad).toBeUndefined()
    expect(compareScores({ correct: 8, total: 10 }, { correct: 7, total: 10 })).toBe('ahead')
    expect(compareScores({ correct: 7, total: 10 }, { correct: 7, total: 10 })).toBe('tie')
    expect(compareScores({ correct: 3, total: 5 }, { correct: 6, total: 10 })).toBe('tie')
    expect(compareScores({ correct: 0, total: 10 }, { correct: 1, total: 10 })).toBe('behind')
  })

  it('freezes my mistakes and due cards into the quiz, sorted', () => {
    const cfg = config({ sources: ['mistakes', 'vocab:N5:1'] })
    const frozen = freezePersonal(cfg, { mistakes: ['N5-v-0003', 'N5-v-0001'], due: ['x'] })
    expect(frozen.lists).toEqual({ mistakes: ['N5-v-0001', 'N5-v-0003'] })
    expect(freezePersonal(frozen, { mistakes: ['other'], due: [] }).lists).toEqual({ mistakes: ['N5-v-0001', 'N5-v-0003'] })
  })

  it('knows which levels and topics to load', () => {
    expect(levelsNeeded({ sources: ['conj:N3:te', 'vocab:N1:2'], lists: { due: ['N4-v-0001'] } })).toEqual(['N5', 'N4', 'N3', 'N1'])
    expect(topicsNeeded({ sources: ['topic:N5:particles'], lists: { mistakes: ['n4-q-keigo-02'] } }).sort()).toEqual(['keigo', 'particles'])
  })
})

describe('custom quiz: results', () => {
  it('scores overall, per source and per type, counting skipped questions', () => {
    const quiz = buildQuiz(config({ sources: ['vocab:N5:3', 'topic:N5:particles'], types: ['meaning', 'topic'], count: 6, order: 'grouped' }), content, 1)
    const score = scoreQuiz(quiz, [true, false, null, true, true, false])
    expect(score.overall).toEqual({ correct: 3, total: 6 })
    expect(score.skipped).toBe(1)
    expect(score.bySource.get('vocab:N5:3')).toEqual({ correct: 1, total: 3 })
    expect(score.bySource.get('topic:N5:particles')).toEqual({ correct: 2, total: 3 })
    expect(score.byType.get('topic')).toEqual({ correct: 2, total: 3 })
  })
})

// ---------- loading only what a quiz uses ----------

describe('quiz content: only what the selection needs', () => {
  it('a conjugation form needs the easier levels for their verbs and adjectives only', () => {
    expect(levelsNeeded({ sources: ['conj:N4:passive'] })).toEqual(['N5', 'N4'])
    expect(fullLevelsNeeded({ sources: ['conj:N4:passive'] })).toEqual(['N4'])
    expect(fullLevelsNeeded({ sources: ['conj:N4:passive', 'reading:N5:short'] })).toEqual(['N5', 'N4'])
    expect(fullLevelsNeeded({ sources: [], lists: { mistakes: ['n3-g-001'] } })).toEqual(['N3'])
  })

  it('makes the same conjugation questions from the easier level’s verbs and adjectives as from the whole level', () => {
    const conjOnly = N5.vocab.filter((v) => v.verbGroup !== undefined || v.adjType !== undefined)
    const light: QuizContent = { levels: new Map([['N4', N4]]), topics, words: content.words, easierVocab: new Map([['N5', conjOnly]]) }
    for (const form of ['passive', 'causative', 'te'] as const) {
      const cfg = config({ sources: [`conj:N4:${form}`], count: 30 })
      for (const seed of [1, 2, 3]) expect(buildQuiz(cfg, light, seed), `${form} ${seed}`).toEqual(buildQuiz(cfg, content, seed))
    }
  })

  // A conjugation source loads an easier level as verbs and adjectives only; a source added there later must load
  // that level whole, so the key has to change (a shared quiz came out different from the sharer's).
  it('the content key changes when an easier level becomes needed whole', () => {
    const a = quizContentKey({ sources: ['vocab:N4:3', 'conj:N4:passive'] })
    const b = quizContentKey({ sources: ['vocab:N4:3', 'conj:N4:passive', 'reading:N5:short'] })
    expect(a).not.toBe(b)
    expect(quizContentKey({ sources: ['vocab:N4:3', 'vocab:N4:4'] })).toBe(quizContentKey({ sources: ['vocab:N4:4'] }))
  })
})
