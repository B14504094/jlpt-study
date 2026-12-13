/**
 * Fuzzer for the mixed practice question types: every generator runs over every level, at steps all along
 * the path, with many seeds, and each question it makes is checked against its invariants — taught before
 * use, exactly one right answer (or every right answer accepted), and the mixing rules. Every question must also
 * be one that two judges passed, with no option outside its checked set (tests/judged.ts).
 */
import { describe, expect, it } from 'vitest'
import { BLANK, type Level, type VocabItem } from '../src/data/schema.ts'
import { drillable } from '../src/lib/conjDrill.ts'
import { CONJ_LESSONS, LESSON_TARGETS } from '../src/lib/conjLessons.ts'
import { readingOf, stripFurigana } from '../src/lib/furigana.ts'
import { normalizeKana } from '../src/lib/kana.ts'
import { pathStepKey } from '../src/lib/path.ts'
import {
  NUMBER_KINDS,
  buildCorrect,
  checkDigits,
  checkTyped,
  filledSentence,
  formTaught,
  lessonCtx,
  mayAlsoFit,
  minimalDifference,
  numberQuestion,
  orderSentence,
  pointSentences,
  replyQuestion,
  taughtPoints,
  type StepCtx,
} from '../src/lib/practiceGen.ts'
import { GRAMMAR_KINDS, VOCAB_KINDS, buildGrammarPractice, buildMistakesPractice, buildVocabPractice, genEnv, grammarQuestionOf, vocabQuestionOf } from '../src/lib/practiceSession.ts'
import { MAX_RUN, SWITCHABLE, longRuns, practiceType, type PracticeType } from '../src/lib/practiceTypes.ts'
import { sharesMeaning } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { closeMeaning } from '../src/lib/meaning.ts'
import type { BuildQuestion, McQuestion, Question, SpotQuestion, Txt, TypeQuestion } from '../src/lib/types.ts'
import { levelFiles } from './helpers.ts'
import { judgedProblem } from './judged.ts'

const LEVEL_LIST: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']
const files = new Map(LEVEL_LIST.map((l) => [l, levelFiles(l)]))
const easierOf = (l: Level) => LEVEL_LIST.slice(0, LEVEL_LIST.indexOf(l)).map((x) => files.get(x)!)
const plain = (t: Txt) => (t.t === 'ja' ? stripFurigana(t.furi) : t.text.en)
const SEEDS = 6
const bankOf = (ctx: StepCtx) => taughtPoints(ctx).flatMap(pointSentences)

/** The invariant of every generator: the question carries the two judges' pass, with the options they passed. */
const judged = (q: Question) => expect(judgedProblem(q)).toBeUndefined()

/** Lesson steps spread along a level's path: every `every`-th vocab and grammar step. */
function steps(l: Level, every: number): { kind: 'vocab' | 'grammar'; lesson: number; ctx: StepCtx }[] {
  const d = files.get(l)!
  const out: { kind: 'vocab' | 'grammar'; lesson: number; ctx: StepCtx }[] = []
  let i = 0
  for (const s of d.path.stages)
    for (const step of s.steps) {
      if ((step.kind === 'vocab' || step.kind === 'grammar') && i++ % every === 0) {
        const lesson = Number(pathStepKey(step).split(':')[1])
        out.push({ kind: step.kind, lesson, ctx: lessonCtx(d, step.kind, lesson, easierOf(l)) })
      }
    }
  return out
}

const wordSets = new WeakMap<object, { set: Set<string>; byWord: Map<string, VocabItem> }>()
function taughtLookup(ctx: StepCtx) {
  const env = genEnv(ctx)
  let x = wordSets.get(env)
  if (!x) wordSets.set(env, (x = { set: new Set(env.words.map((v) => v.word)), byWord: new Map(env.words.map((v) => [v.word, v])) }))
  return x
}

// ---------- per-kind invariants ----------

function checkVocabQuestion(kind: string, q: Question, item: VocabItem, ctx: StepCtx) {
  const { set: taught, byWord } = taughtLookup(ctx)
  expect(q.itemIds.length).toBeGreaterThan(0)
  switch (kind) {
    case 'dictation': {
      const t = q as TypeQuestion
      expect(t.variant).toBe('dictation')
      expect(t.audio).toBe(t.reading)
      expect(checkTyped(t, t.reading)).toBe(true)
      expect(checkTyped(t, t.reading + 'あ')).toBe(false)
      break
    }
    case 'odd': {
      const m = q as McQuestion
      const words = m.options.map((o) => byWord.get(plain(o))!)
      for (const w of words) expect(w, `odd option ${words.map((x) => x?.word)} taught at ${ctx.level} ${ctx.pos}`).toBeDefined()
      expect(new Set(words.map((w) => w.word)).size).toBe(4)
      // The category is named, the three others are in it and the answer is not.
      expect(m.ask?.zhHant).toBeTruthy()
      const tag = item.checked!.odd!.tag
      words.forEach((w, i) => expect(w.tags.includes(tag), `${w.word} ${tag}`).toBe(i !== m.answer))
      expect(m.explain?.en).not.toMatch(/[{}]/)
      expect(m.explain?.zhHant).not.toMatch(/[{}]/)
      break
    }
    case 'synonym': {
      const m = q as McQuestion
      expect(taught.has(plain(m.prompt!))).toBe(true)
      const words = m.options.map((o) => byWord.get(plain(o))!)
      for (const w of words) expect(w).toBeDefined()
      // Exactly one option is close in meaning; the others share no meaning with the word or the answer.
      expect(words.filter((w) => closeMeaning(item, w)).length).toBe(1)
      expect(closeMeaning(item, words[m.answer])).toBeDefined()
      words.forEach((w, i) => i !== m.answer && expect(sharesMeaning(item, w)).toBe(false))
      break
    }
    case 'minimalPair': {
      const m = q as McQuestion
      expect(m.options).toHaveLength(2)
      const readingOfOption = (o: Txt) => {
        const s = plain(o)
        return s.match(/（([^）]*)）$/)?.[1] ?? s
      }
      const [a, b] = m.options.map(readingOfOption)
      expect(minimalDifference(a, b)).toBeDefined()
      expect(normalizeKana(m.audio!)).toBe(normalizeKana(readingOfOption(m.options[m.answer])))
      expect(normalizeKana(a)).not.toBe(normalizeKana(b))
      break
    }
    case 'typedCloze': {
      const t = q as TypeQuestion
      expect(t.sentence?.t).toBe('ja')
      const s = t.sentence!.t === 'ja' ? t.sentence!.furi : ''
      expect(s.split(BLANK)).toHaveLength(2)
      expect(checkTyped(t, t.reading)).toBe(true)
      // The sentence is one the learner met in a grammar lesson taught by now.
      const filled = stripFurigana(s.replace(BLANK, item.word))
      expect(bankOf(ctx).some((b) => stripFurigana(b.markup) === filled)).toBe(true)
      break
    }
  }
}

function checkGrammarQuestion(kind: string, q: Question, ctx: StepCtx) {
  const points = new Map(taughtPoints(ctx).map((p) => [p.id, p]))
  const bank = new Set(bankOf(ctx).map((b) => stripFurigana(b.markup)))
  switch (kind) {
    case 'build': {
      const b = q as BuildQuestion
      const p = points.get(b.itemIds[0])!
      expect(p).toBeDefined()
      expect(b.orders.length).toBeGreaterThan(0)
      for (const o of b.orders) expect([...o].sort()).toEqual(b.tiles.map((_, i) => i))
      expect(buildCorrect(b, b.orders[0])).toBe(true)
      // The book's order rebuilds one of the point's sentences.
      const sentence = stripFurigana(b.start + b.orders[0].map((i) => b.tiles[i]).join('') + b.end)
      expect(p.order.map((o) => stripFurigana(orderSentence(o)))).toContain(sentence)
      // The order shown is not already an answer (when the pieces differ).
      const shown = b.tiles.map((_, i) => i)
      if (new Set(b.tiles.map(stripFurigana)).size === b.tiles.length && b.orders.length < 24) expect(buildCorrect(b, shown)).toBe(false)
      break
    }
    case 'spot': {
      const s = q as SpotQuestion
      const p = points.get(s.itemIds[0])!
      expect(s.answer).toBeGreaterThanOrEqual(0)
      expect(s.answer).toBeLessThan(s.parts.length)
      const fixed = stripFurigana(s.parts.map((x, i) => (i === s.answer ? s.fix : x)).join(''))
      const fill = p.fill.find((f) => stripFurigana(filledSentence(f)) === fixed)
      expect(fill, `fixed sentence ${fixed}`).toBeDefined()
      // The wrong part really is wrong: it is one of the exercise's wrong choices, and not one that may also fit.
      const shownWrong = stripFurigana(s.parts.join(''))
      const wrong = fill!.options.find((o, i) => i !== fill!.answer && stripFurigana(fill!.furigana.replace(BLANK, o)) === shownWrong)
      expect(wrong, `sentence ${shownWrong}`).toBeDefined()
      expect(mayAlsoFit(stripFurigana(fill!.options[fill!.answer]), stripFurigana(wrong!), fill!.kind)).toBe(false)
      expect(s.parts.every((x) => stripFurigana(x).length > 0)).toBe(true)
      break
    }
    case 'typedCloze': {
      const t = q as TypeQuestion
      const p = points.get(t.itemIds[0])!
      expect(t.base).toBeTruthy()
      expect(t.pattern).toBe(p.pattern)
      expect(checkTyped(t, t.reading)).toBe(true)
      const s = t.sentence!.t === 'ja' ? t.sentence!.furi : ''
      const fill = p.fill.find((f) => f.furigana === s)!
      expect(fill.kind).toBe('form')
      // No other choice of the exercise is accepted.
      fill.options.forEach((o, i) => i !== fill.answer && expect(checkTyped(t, readingOf(o))).toBe(false))
      // The base word is taught (勉強する: the word 勉強).
      expect(genEnv(ctx).words.some((v) => drillable(v)?.word === stripFurigana(t.base!))).toBe(true)
      break
    }
    case 'transform': {
      const t = q as TypeQuestion
      expect(checkTyped(t, t.reading)).toBe(true)
      const s = t.sentence!.t === 'ja' ? t.sentence! : undefined
      expect(s?.mark).toBeDefined()
      expect(bank.has(stripFurigana(s!.furi))).toBe(true)
      const before = stripFurigana(s!.furi).slice(s!.mark!.start, s!.mark!.end)
      expect(normalizeKana(before)).not.toBe(normalizeKana(t.reading))
      // The form asked for is taught by the step.
      const form = t.itemIds[0].split('#')[1] as never
      expect(formTaught(ctx, form)).toBe(true)
      // A sentence about tomorrow is not put in the past.
      if (/明日|来週|来月|来年/.test(stripFurigana(s!.furi))) expect(t.reading).not.toMatch(/(ました|た|だ)$/)
      break
    }
    case 'dictation': {
      const t = q as TypeQuestion
      expect(bank.has(stripFurigana(t.word))).toBe(true)
      expect(checkTyped(t, t.reading)).toBe(true)
      expect(checkTyped(t, t.reading.replace(/。$/, ''))).toBe(true)
      break
    }
  }
}

// ---------- the generators ----------

describe('fuzz: word questions', () => {
  for (const l of LEVEL_LIST) {
    it(`${l}: every kind keeps its invariants at steps along the path`, () => {
      const d = files.get(l)!
      let made = 0
      const byKind = new Map<string, number>()
      for (const { kind, lesson, ctx } of steps(l, l === 'N5' || l === 'N4' ? 2 : 6)) {
        if (kind !== 'vocab') continue
        const items = d.vocab.filter((v) => v.lesson === lesson)
        for (let seed = 1; seed <= (l === 'N2' || l === 'N1' ? 3 : SEEDS); seed++) {
          const rng = mulberry32(seed * 7919 + lesson)
          for (const item of items.slice(0, 8)) {
            for (const k of VOCAB_KINDS) {
              const q = vocabQuestionOf(k, item, rng)
              if (!q) continue
              made++
              byKind.set(k, (byKind.get(k) ?? 0) + 1)
              expect(practiceType(q)).toBe(k)
              checkVocabQuestion(k, q, item, ctx)
              judged(q)
            }
          }
        }
      }
      expect(made).toBeGreaterThan(100)
      for (const k of ['dictation', 'odd', 'synonym']) expect(byKind.get(k) ?? 0, `${l} ${k}`).toBeGreaterThan(0)
    })
  }
})

describe('fuzz: sentence questions', () => {
  for (const l of LEVEL_LIST) {
    it(`${l}: every kind keeps its invariants at steps along the path`, () => {
      const d = files.get(l)!
      const byKind = new Map<string, number>()
      for (const { kind, lesson, ctx } of steps(l, l === 'N5' || l === 'N4' ? 1 : 4)) {
        if (kind !== 'grammar') continue
        const env = genEnv(ctx)
        for (const p of d.grammar.filter((x) => x.lesson === lesson)) {
          for (let seed = 1; seed <= SEEDS; seed++) {
            const rng = mulberry32(seed * 104729 + lesson)
            for (const k of GRAMMAR_KINDS) {
              const q = grammarQuestionOf(k, p, env, rng)
              if (!q) continue
              byKind.set(k, (byKind.get(k) ?? 0) + 1)
              expect(practiceType(q)).toBe(k)
              checkGrammarQuestion(k, q, ctx)
              judged(q)
            }
          }
        }
      }
      // N1 sentences are all longer than a dictation (DICTATION_MAX): its words are dictated instead.
      for (const k of ['build', 'spot', 'typedCloze', ...(l === 'N1' ? [] : ['dictation'])]) expect(byKind.get(k) ?? 0, `${l} ${k}`).toBeGreaterThan(0)
      if (l === 'N5' || l === 'N4') expect(byKind.get('transform') ?? 0, `${l} transform`).toBeGreaterThan(0)
    })
  }
})

describe('fuzz: numbers and replies', () => {
  it('numbers: the digits shown as the answer are accepted, others are not', () => {
    for (const l of LEVEL_LIST)
      for (let seed = 1; seed <= 200; seed++) {
        const rng = mulberry32(seed)
        for (const kind of NUMBER_KINDS) {
          const q = numberQuestion(kind, l, rng)
          expect(checkTyped(q, q.reading)).toBe(true)
          expect(checkDigits(q.digits!.join(' '), q.digits!)).toBe(true)
          expect(checkTyped(q, q.digits!.map((n) => n + 1).join(':'))).toBe(false)
          if (kind === 'time') expect(q.digits![0]).toBeLessThanOrEqual(12)
          if (kind === 'date') expect(q.digits![1]).toBeLessThanOrEqual(31)
          if (l === 'N5') expect(q.digits![0]).toBeLessThan(100_000)
        }
      }
  })

  it('best reply: only quick-response items, with the right answer among distinct options', () => {
    let n = 0
    for (const l of LEVEL_LIST)
      for (const it of files.get(l)!.listening) {
        const q = replyQuestion(it)
        if (it.format !== 'quick') expect(q).toBeUndefined()
        if (!q) continue
        n++
        expect(new Set(q.options.map(plain)).size).toBe(q.options.length)
        expect(q.answer).toBe(it.answer)
      }
    expect(n).toBeGreaterThan(20)
  })
})

// ---------- sessions: mixing and switches ----------

/** Could the kinds be ordered with no more than MAX_RUN in a row? */
function feasible(qs: readonly Question[]): boolean {
  const counts = new Map<PracticeType, number>()
  for (const q of qs) if (q.kind !== 'match') counts.set(practiceType(q), (counts.get(practiceType(q)) ?? 0) + 1)
  const most = Math.max(...counts.values())
  const rest = [...counts.values()].reduce((a, b) => a + b, 0) - most
  return most <= MAX_RUN * (rest + 1)
}

describe('fuzz: sessions', () => {
  for (const l of LEVEL_LIST) {
    it(`${l}: lesson practice mixes kinds, never more than ${MAX_RUN} of one kind in a row`, () => {
      const d = files.get(l)!
      for (const { kind, lesson, ctx } of steps(l, l === 'N5' ? 1 : 5)) {
        for (let seed = 1; seed <= 4; seed++) {
          const rng = mulberry32(seed + lesson * 31)
          const prefs = { voice: true }
          const qs =
            kind === 'vocab'
              ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), { ctx, prefs }, rng)
              : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), { ctx, prefs }, rng)
          qs.forEach(judged)
          expect(qs.length).toBeGreaterThanOrEqual(10)
          expect(qs.length).toBeLessThanOrEqual(15)
          if (feasible(qs)) expect(longRuns(qs), `${l} ${kind} ${lesson}: ${qs.map(practiceType).join(' ')}`).toBe(0)
          expect(new Set(qs.map(practiceType)).size, `${l} ${kind} ${lesson} ${seed}: ${qs.map(practiceType).join(' ')}`).toBeGreaterThanOrEqual(kind === 'vocab' ? 4 : 3)
          expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
          const own = new Set(kind === 'vocab' ? d.vocab.filter((v) => v.lesson === lesson).map((v) => v.id) : d.grammar.filter((p) => p.lesson === lesson).map((p) => p.id))
          // Every question is about the lesson's own items (a rewritten verb counts under its form).
          for (const q of qs) for (const id of q.itemIds) expect(own.has(id) || id.includes('#'), `${id} in ${kind} ${lesson}`).toBe(true)
        }
      }
    })
  }

  it('kinds switched off never appear, and without a voice nothing is heard', () => {
    const d = files.get('N5')!
    const off = new Set<PracticeType>(SWITCHABLE)
    for (const { kind, lesson, ctx } of steps('N5', 1)) {
      const rng = mulberry32(lesson)
      const qs =
        kind === 'vocab'
          ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), { ctx, prefs: { off, voice: true } }, rng)
          : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), { ctx, prefs: { off, voice: true } }, rng)
      for (const q of qs) expect(['meaning', 'fill']).toContain(practiceType(q))
      const quiet =
        kind === 'vocab'
          ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), { ctx, prefs: { voice: false } }, rng)
          : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), { ctx, prefs: { voice: false } }, rng)
      for (const q of quiet) expect(['listen', 'dictation', 'minimalPair', 'numbers']).not.toContain(practiceType(q))
    }
  })

  it('kinds the learner gets wrong come up more', () => {
    const d = files.get('N5')!
    const lesson = 5
    const ctx = lessonCtx(d, 'vocab', lesson)
    const count = (weights: Partial<Record<PracticeType, number>>) => {
      let n = 0
      for (let seed = 1; seed <= 60; seed++) {
        const qs = buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), { ctx, prefs: { voice: true, weights } }, mulberry32(seed))
        n += qs.filter((q) => practiceType(q) === 'dictation').length
      }
      return n
    }
    expect(count({ dictation: 3 })).toBeGreaterThan(count({}) * 1.3)
  })

  it('mistakes are re-tested with the new kinds too, each with what its own lesson taught', () => {
    const d = files.get('N5')!
    const vocab = new Map(d.vocab.map((v) => [v.id, v]))
    const grammar = new Map(d.grammar.map((p) => [p.id, p]))
    const ids = [...d.vocab.slice(40, 60).map((v) => v.id), ...d.grammar.slice(5, 15).map((p) => p.id), 'num:time']
    const ctxOf = (id: string) => {
      const v = vocab.get(id)
      const p = grammar.get(id)
      return v ? lessonCtx(d, 'vocab', v.lesson) : p ? lessonCtx(d, 'grammar', p.lesson) : undefined
    }
    const kinds = new Set<string>()
    for (let seed = 1; seed <= 10; seed++) {
      const qs = buildMistakesPractice(ids, { vocab, grammar }, { prefs: { voice: true }, ctxOf }, mulberry32(seed))
      qs.forEach(judged)
      expect(qs.length).toBe(15)
      if (feasible(qs)) expect(longRuns(qs)).toBe(0)
      for (const q of qs) {
        kinds.add(practiceType(q))
        expect(q.kind).not.toBe('flash')
        expect(ids).toContain(q.itemIds[0])
      }
    }
    for (const k of ['dictation', 'build', 'spot', 'meaning', 'fill']) expect(kinds.has(k), k).toBe(true)
  })
})

describe('fuzz: forms only after their lesson', () => {
  it('a form is taught at its own lesson and after it, not before', () => {
    for (const l of ['N5', 'N4'] as const) {
      const d = files.get(l)!
      let i = 0
      const at = new Map<string, number>()
      for (const s of d.path.stages) for (const step of s.steps) at.set(pathStepKey(step), i++)
      for (const lesson of CONJ_LESSONS) {
        const pos = at.get(`conjugation:${lesson}`)
        if (pos === undefined) continue
        for (const t of LESSON_TARGETS[lesson]) {
          if (t.form === 'group') continue
          expect(formTaught({ level: l, data: d, pos, easier: easierOf(l) }, t.form)).toBe(true)
          if (pos > 0 && l === 'N5') expect(formTaught({ level: l, data: d, pos: pos - 1 }, t.form)).toBe(false)
        }
      }
    }
  })

  it('every sentence source is a grammar exercise of a point taught by then', () => {
    for (const l of LEVEL_LIST) {
      for (const { ctx } of steps(l, 10)) {
        const ids = new Set(taughtPoints(ctx).map((p) => p.id))
        // The first steps of N5 come before any grammar.
        expect(bankOf(ctx).length > 0).toBe(ids.size > 0)
        for (const s of bankOf(ctx)) expect(ids.has(s.pointId)).toBe(true)
      }
    }
  })
})
