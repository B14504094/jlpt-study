/**
 * One right answer per question. Two judges read every question with every option in place (scripts/judge); these
 * tests run every builder the app has and check that whatever it makes was passed by both, options and all.
 */
import { describe, expect, it, vi } from 'vitest'
import { CheckpointDataSchema, GuideSchema, LEVELS, type CheckpointData, type Level, type ListeningItem, type ReadingFile, type TopicFile, type TopicId, type TopicIndex } from '../src/data/schema.ts'
import { DEFAULT_COUNTS, buildCheckpoint, buildPlacement, contextQuestion, type LevelContent } from '../src/lib/checkpoint.ts'
import { buildConjSession, drillPool } from '../src/lib/conjDrill.ts'
import { buildLessonDrill, lessonsAt } from '../src/lib/conjLessons.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { kanjiQuestionForId } from '../src/lib/kanjiDrill.ts'
import { buildKanjiPractice, type KanjiParts } from '../src/lib/kanjiPractice.ts'
import { buildMock } from '../src/lib/mock.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { buildMistakesPractice } from '../src/lib/practiceSession.ts'
import { buildReviewSession, vocabMeaningQuestion } from '../src/lib/questions.ts'
import { clozeQuestions, listeningQuestion, passageQuestions } from '../src/lib/reading.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { speedKanji, speedVocab } from '../src/lib/speedRound.ts'
import { buildTopicSession, quizQuestion, quizRefs } from '../src/lib/topicDrill.ts'
import { loc, type McQuestion, type Question } from '../src/lib/types.ts'
import { DEFAULT_DRILL } from '../src/store/drill.ts'
import { dataFile, levelFiles, txt } from './helpers.ts'
import { judgedProblem, storedByKey } from './judged.ts'
import { contentHash, judgedProblems, ledgerProblem, readLedger } from '../scripts/judge/stored.ts'

vi.setConfig({ testTimeout: 120_000 })

const files = new Map(LEVELS.map((l) => [l, levelFiles(l)]))
const checkpointOf = (l: Level): CheckpointData => CheckpointDataSchema.parse(dataFile(`checkpoint/${l.toLowerCase()}.json`))
const readingOf = (l: Level) => dataFile<ReadingFile>(`reading/${l.toLowerCase()}.json`)
const content = (l: Level): LevelContent => ({ level: l, vocab: files.get(l)!.vocab, grammar: files.get(l)!.grammar, checkpoint: checkpointOf(l) })
const TOPICS = dataFile<TopicIndex>('topics.json').map((t): TopicId => t.id)
const parts = dataFile<KanjiParts>('kanjiParts.json')

/** Every question is one the judges passed; `min`: at least this many, so that an empty builder fails. */
function allJudged(qs: readonly Question[], min: number) {
  expect(qs.length).toBeGreaterThanOrEqual(min)
  expect(qs.map(judgedProblem).filter(Boolean)).toEqual([])
}

describe('every builder asks only what two judges passed', () => {
  for (const l of LEVELS) {
    const d = files.get(l)!
    it(`${l}: checkpoints and mock exams, filled to their planned size`, () => {
      const planned = Object.values(DEFAULT_COUNTS).reduce((a, b) => a + b, 0)
      const info = GuideSchema.parse(dataFile('guide.json')).levels.find((x) => x.level === l)!
      for (let seed = 1; seed <= 12; seed++) {
        allJudged(buildCheckpoint(content(l), mulberry32(seed)), Math.floor(planned * 0.7))
        const mock = buildMock({ ...content(l), reading: readingOf(l), listening: d.listening }, info, mulberry32(seed))
        allJudged(mock.flatMap((s) => s.parts.flatMap((p) => p.questions)), 30)
      }
    })

    it(`${l}: reading, cloze, listening and topics`, () => {
      const r = readingOf(l)
      allJudged([...r.passages.flatMap((p) => passageQuestions(p, mulberry32(1))), ...r.cloze.flatMap((c) => clozeQuestions(c, mulberry32(1))), ...d.listening.map((it: ListeningItem) => listeningQuestion(it))], 40)
      for (const id of TOPICS) {
        const file = dataFile<TopicFile>(`topics/${id}.json`)
        const refs = quizRefs(file, l)
        allJudged(refs.map((ref) => quizQuestion(ref, mulberry32(3))), 0)
        if (refs.length) allJudged(buildTopicSession(file, l, mulberry32(4)), 1)
      }
    })

    it(`${l}: kanji practice, reviews, mistakes and the speed round`, () => {
      const vocab = new Map(d.vocab.map((v) => [v.id, v]))
      const grammar = new Map(d.grammar.map((p) => [p.id, p]))
      const kanji = new Map(d.kanji.map((k) => [k.id, k]))
      for (const lesson of new Set(d.kanji.map((k) => k.lesson))) {
        const mine = d.kanji.filter((k) => k.lesson === lesson)
        allJudged(buildKanjiPractice(mine, vocab, { parts, strokes: d.strokes }, mulberry32(lesson)), mine.length)
        for (const it of speedKanji(mine, mulberry32(lesson), 30)) {
          const k = kanji.get(it.itemId)!
          const wrong = it.options ? it.options[1 - it.answer] : it.answer === 1 ? it.claim : undefined
          if (wrong) expect(k.checked!.m.map(loc)).toContainEqual(wrong)
        }
      }
      for (const it of speedVocab(d.vocab.slice(0, 80), mulberry32(7), 200)) {
        const wrong = it.options ? it.options[1 - it.answer] : it.answer === 1 ? it.claim : undefined
        if (wrong) expect(vocab.get(it.itemId)!.checked!.m.map((o) => loc(o.meaning))).toContainEqual(wrong)
      }
      const ids = [...d.vocab.filter((_, i) => i % 9 === 0).map((v) => v.id), ...d.grammar.map((p) => p.id)]
      const lookup = { vocab, grammar, other: (id: string) => { const k = kanji.get(id); return k && kanjiQuestionForId(k, vocab, mulberry32(1)) } }
      const ctxOf = (id: string) => {
        const [kind, x] = vocab.has(id) ? (['vocab', vocab.get(id)!] as const) : (['grammar', grammar.get(id)!] as const)
        return lessonCtx(d, kind, x.lesson)
      }
      for (let seed = 1; seed <= 4; seed++) {
        allJudged(buildReviewSession(ids, lookup, mulberry32(seed), 400), d.grammar.length)
        allJudged(buildMistakesPractice(ids, lookup, { prefs: { voice: true }, ctxOf }, mulberry32(seed), 120), 100)
      }
    })

    it(`${l}: conjugation drills and lessons`, () => {
      const pool = drillPool(d.vocab)
      expect(pool.verbs.length).toBeGreaterThan(0)
      for (let seed = 1; seed <= 10; seed++) allJudged(buildConjSession(d.vocab, { ...DEFAULT_DRILL, size: 30 }, mulberry32(seed)), 5)
      for (const id of lessonsAt(l)) for (let seed = 1; seed <= 6; seed++) allJudged(buildLessonDrill(id, d.vocab, mulberry32(seed), 30), 5)
    })
  }

  it('the placement test', () => {
    for (let seed = 1; seed <= 10; seed++) allJudged(buildPlacement(LEVELS.map(content), mulberry32(seed)), 20)
  })

  it('a question changed after judging, or with an option nobody passed, is caught', () => {
    const d = files.get('N5')!
    const p = d.grammar[0]
    const q = buildReviewSession([p.id], { vocab: new Map(), grammar: new Map([[p.id, p]]) }, mulberry32(1))[0] as McQuestion
    expect(judgedProblem(q)).toBeUndefined()
    const swap = { ...q, options: q.options.map((o, i) => (i === (q.answer + 1) % 4 ? { t: 'ja' as const, furi: 'これ' } : o)) }
    expect(judgedProblem(swap)).toMatch(/did not pass/)
    expect(judgedProblem({ ...q, key: undefined })).toMatch(/without a judged key/)
    expect(judgedProblem({ ...q, key: 'fill:n5-g-999:0' })).toMatch(/no stored options/)
    const m = vocabMeaningQuestion(d.vocab[0], 'ja2m', mulberry32(1))!
    const other = vocabMeaningQuestion(d.vocab[40], 'ja2m', mulberry32(1))!
    expect(judgedProblem({ ...m, options: m.options.map((o, i) => (i === m.answer ? o : other.options[i])) })).toMatch(/did not pass/)
  })
})

describe('the validator notices a question changed without judging it again (content/judged.json)', () => {
  const ledger = readLedger()

  it('lists only ids and hashes, and every question holds as it is now', () => {
    expect(Object.keys(ledger).length).toBeGreaterThan(40_000)
    expect(Object.values(ledger).filter((h) => !/^[0-9a-z]{1,7}$/.test(h))).toEqual([])
    expect(judgedProblems(ledger)).toEqual([])
  })

  it('fails for a changed question, answer or option, whatever the kind', () => {
    const byKind = new Map([...storedByKey().values()].map((x) => [x.key.split(':')[0], x]))
    expect(byKind.size).toBeGreaterThan(20)
    for (const [kind, x] of byKind) {
      expect(ledgerProblem(x, ledger), kind).toBeUndefined()
      const changed = /changed after it was judged/
      expect(ledgerProblem({ ...x, q: `${x.q}。` }, ledger), kind).toMatch(changed)
      expect(ledgerProblem({ ...x, a: `${x.a}た` }, ledger), kind).toMatch(changed)
      expect(ledgerProblem({ ...x, w: [...x.w, '新しい'] }, ledger), kind).toMatch(changed)
      if (x.w.length) {
        expect(ledgerProblem({ ...x, w: x.w.slice(1) }, ledger), kind).toMatch(changed)
        expect(ledgerProblem({ ...x, w: [`${x.w[0]}た`, ...x.w.slice(1)] }, ledger), kind).toMatch(changed)
      }
      // The order of the options is no change: they are shuffled anyway.
      expect(ledgerProblem({ ...x, w: [...x.w].reverse() }, ledger), kind).toBeUndefined()
      expect(ledgerProblem({ ...x, key: `${x.key}x` }, ledger), kind).toMatch(/never passed/)
    }
  })

  it('does not confuse an answer with an option, or two options with one', () => {
    expect(contentHash({ q: 'a', a: 'b', w: ['c'] })).not.toBe(contentHash({ q: 'a', a: 'c', w: ['b'] }))
    expect(contentHash({ q: 'a', a: 'b', w: ['c', 'd'] })).not.toBe(contentHash({ q: 'a', a: 'b', w: ['c\nd'] }))
  })

  it('does not mind in which order the options of a recording are read out, but minds their words', () => {
    const q = (options: string[]) => ({ q: `quick (N3): A | 甲\nF：はい\nEN Woman: Yes / ${options.map((o, i) => `${i + 1}. ${o}`).join(' / ')}\nZH 女：是\n(heard)`, a: 'a', w: ['b', 'c'] })
    expect(contentHash(q(['No', 'Yes, at 3. 30', 'Maybe']))).toBe(contentHash(q(['Maybe', 'No', 'Yes, at 3. 30'])))
    expect(contentHash(q(['No', 'Yes', 'Maybe']))).not.toBe(contentHash(q(['No', 'Yes', 'May be'])))
  })

  it('fails as a whole when one entry is missing, outdated or left over', () => {
    const pick = (re: RegExp) => Object.keys(ledger).find((k) => re.test(k))!
    for (const key of [pick(/^fill:/), pick(/^conj:/), pick(/^group:/)]) {
      const { [key]: hash, ...rest } = ledger
      expect(judgedProblems(rest).join(), key).toContain(key)
      expect(judgedProblems({ ...rest, [key]: `${hash}0` }).join(), key).toContain(key)
    }
    expect(judgedProblems({ ...ledger, 'fill:n5-g-999:0': 'abc' })).toEqual([expect.stringContaining('not a question')])
  })
})

describe('the questions that were reported', () => {
  const SETS = [
    ['これ', 'それ', 'あれ', 'どれ'],
    ['この', 'その', 'あの', 'どの'],
    ['ここ', 'そこ', 'あそこ', 'どこ'],
    ['こちら', 'そちら', 'あちら', 'どちら'],
  ]
  const ask = (w: string, seeds = 60) => {
    const out: { q: McQuestion; wrong: string[] }[] = []
    for (const v of files.get('N5')!.vocab.filter((x) => x.word === w))
      for (let seed = 1; seed <= seeds; seed++) {
        const q = contextQuestion(v, mulberry32(seed))
        if (q) out.push({ q, wrong: q.options.filter((_, i) => i !== q.answer).map(txt) })
      }
    return out
  }

  it('（　）は日本の車です: これ, それ and どれ are never options next to あれ', () => {
    for (const set of SETS) for (const w of set) for (const { q, wrong } of ask(w)) expect(wrong.filter((x) => set.includes(x)), `${txt(q.prompt!)} ${wrong}`).toEqual([])
  })

  it('（　）はお元気ですか: no other person is an option next to お母さん', () => {
    const people = new Set(files.get('N5')!.vocab.filter((v) => v.tags.includes('family') || v.tags.includes('people')).map((v) => v.word))
    expect(people.has('友達') || people.has('お父さん')).toBe(true)
    for (const w of ['お母さん', 'お父さん', '友達', '先生', '私', '人'])
      for (const { q, wrong } of ask(w)) expect([...wrong.filter((x) => people.has(x)), ...wrong.filter((x) => ['友達', '先生', '学生'].includes(x))], `${txt(q.prompt!)} ${wrong}`).toEqual([])
  })

  it('time words, days, numbers and colours are never options for each other in a sentence', () => {
    for (const l of LEVELS) {
      const byWord = new Map(files.get(l)!.vocab.map((v) => [v.word, v]))
      for (const v of files.get(l)!.vocab) {
        const closed = (['time', 'numbers', 'colors', 'family'] as const).filter((t) => v.tags.includes(t))
        if (!closed.length || !v.checked?.cx) continue
        for (const furi of v.checked.cx) {
          const o = byWord.get(stripFurigana(furi))
          if (o) expect(closed.filter((t) => o.tags.includes(t)), `${v.word}: ${o.word}`).toEqual([])
        }
      }
    }
  })
})
