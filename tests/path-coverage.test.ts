/**
 * Full path coverage: the conjugation lessons (taught words only, mixed question types), the review steps
 * (what they quiz, where they go), the coverage check behind `npm run coverage:path`, and saved progress
 * across the version-3 change (one conjugation step became seven lessons, and reviews were added).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { migrateProgress, CARRY_REVIEWS_KEY } from '../src/data/movedIds.ts'
import {
  KanjiFileSchema,
  LEVELS,
  ListeningFileSchema,
  PathFileSchema,
  ReadingFileSchema,
  type GrammarPoint,
  type Kanji,
  type Level,
  type ListeningFile,
  type PathFile,
  type PathStep,
  type ReadingFile,
  type VocabItem,
} from '../src/data/schema.ts'
import { conjugate } from '../src/lib/conjugate.ts'
import { drillable, parseConjId } from '../src/lib/conjDrill.ts'
import { buildLessonDrill, lessonPool, lessonsAt } from '../src/lib/conjLessons.ts'
import { reviewConfig, stepPosition, stepSources, taughtBefore, type QuizContent, type QuizLevel } from '../src/lib/customQuiz.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { doneKey, pathStepKey, pathTotals, reviewCovers, reviewsToCarry, skipKey, stepLink, type PathInput } from '../src/lib/path.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { McQuestion, Question, Txt } from '../src/lib/types.ts'
import { pathNeeds } from '../scripts/coverage-path.ts'
import { coverageProblems, pathCoverage, REVIEW_GAP } from '../scripts/lib/pathCoverage.ts'
import { placeReviews } from '../scripts/path-reviews.ts'
import { n5 } from './helpers.ts'

const read = <T>(p: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${p}`, import.meta.url)), 'utf8')) as T

function level(l: Level): QuizLevel {
  const c = l.toLowerCase()
  return {
    level: l,
    vocab: read<VocabItem[]>(`vocab/${c}.json`),
    grammar: read<{ points: GrammarPoint[] }>(`grammar/${c}.json`).points,
    kanji: read<{ kanji: Kanji[] }>(`kanji/${c}.json`).kanji,
    reading: read<ReadingFile>(`reading/${c}.json`),
    listening: read<ListeningFile>(`listening/${c}.json`).items,
    path: read<PathFile>(`path/${c}.json`),
  }
}
const N5 = level('N5')
const N4 = level('N4')
const content: QuizContent = {
  levels: new Map([
    ['N5', N5],
    ['N4', N4],
  ]),
  topics: new Map(),
  words: new Map([...N5.vocab, ...N4.vocab].map((v) => [v.id, v])),
}
const path = PathFileSchema.parse(read('path/n5.json'))
const steps = path.stages.flatMap((s) => s.steps)
const keys = steps.map(pathStepKey)

const plain = (t: Txt) => (t.t === 'ja' ? stripFurigana(t.furi) : '')
const vocabStep = (v: VocabItem) => stepPosition(N5, `vocab:${v.lesson}`)
const drill = (lesson: Parameters<typeof buildLessonDrill>[0], seed: number) => buildLessonDrill(lesson, taughtBefore(content, 'N5', lesson), mulberry32(seed))
const kindOf = (q: Question) => (q.kind === 'mc' ? q.variant : q.kind)

describe('conjugation lessons', () => {
  it('N5 has the seven lessons in teaching order, each before the grammar that uses its forms', () => {
    const at = (k: string) => keys.indexOf(k)
    expect(keys.filter((k) => k.startsWith('conjugation'))).toEqual(lessonsAt('N5').map((l) => `conjugation:${l}`))
    expect(at('conjugation:masu')).toBeLessThan(at('grammar:3'))
    expect(at('conjugation:adj')).toBeLessThan(at('grammar:5'))
    expect(at('conjugation:adj')).toBeGreaterThan(at('vocab:11'))
    expect(at('conjugation:te')).toBeLessThan(at('grammar:7'))
    expect(at('conjugation:nai')).toBeLessThan(at('grammar:8'))
    expect(at('conjugation:ta')).toBeLessThan(at('grammar:9'))
    expect(stepLink({ kind: 'conjugation', lesson: 'te' }, 'N5')).toBe('/level/N5/conjugation/te')
  })

  it('a lesson uses only words taught before its step', () => {
    for (const lesson of lessonsAt('N5')) {
      const limit = stepPosition(N5, `conjugation:${lesson}`)
      const taught = taughtBefore(content, 'N5', lesson)
      expect(taught.length, lesson).toBeGreaterThan(10)
      for (const v of taught) expect(vocabStep(v), `${lesson} ${v.word}`).toBeLessThan(limit)
    }
    // The groups lesson comes after the 20 verbs of the first six vocabulary lessons.
    expect(lessonPool('groups', taughtBefore(content, 'N5', 'groups')).length).toBeGreaterThanOrEqual(15)
  })

  it('an N4 lesson also uses every N5 word, easiest first', () => {
    const taught = taughtBefore(content, 'N4', 'passive')
    expect(taught.filter((v) => v.level === 'N5')).toHaveLength(N5.vocab.length)
    expect(taught[0].level).toBe('N5')
  })

  it('each drill has 12 questions on taught words and mixes the question types', () => {
    for (const lesson of lessonsAt('N5')) {
      const ids = new Set(taughtBefore(content, 'N5', lesson).map((v) => v.id))
      const kinds = new Set<string>()
      for (let seed = 1; seed <= 12; seed++) {
        const qs = drill(lesson, seed)
        expect(qs, lesson).toHaveLength(12)
        for (const q of qs) {
          kinds.add(kindOf(q))
          for (const id of q.itemIds) expect(ids.has(parseConjId(id)!.vocabId), `${lesson} ${id}`).toBe(true)
        }
      }
      if (lesson === 'groups') expect([...kinds].sort(), lesson).toEqual(['conjGroup', 'conjOdd'])
      else expect([...kinds].sort(), lesson).toEqual(['conj', 'conjOdd', 'conjSpot', 'type'])
    }
  })

  it('a choice offers only forms taught by then', () => {
    const later = ['te', 'nai', 'ta', 'dict'] as const
    let checked = 0
    for (let seed = 1; seed <= 20; seed++) {
      for (const q of drill('masu', seed)) {
        if (q.kind !== 'mc' || q.variant !== 'conj') continue
        const v = content.words.get(parseConjId(q.itemIds[0])!.vocabId)!
        const c = drillable(v)!
        const laterForms = later.map((f) => conjugate(c.word, c.reading, c.group, f)!).flatMap((r) => [r.word, r.reading])
        for (const o of q.options) expect(laterForms, `${v.word}: ${plain(o)}`).not.toContain(plain(o))
        checked++
      }
    }
    expect(checked).toBeGreaterThan(10)
  })

  it('N4 has its seven lessons, each right before the grammar lesson that uses it, with mixed drills', () => {
    const n4 = PathFileSchema.parse(read('path/n4.json'))
    const k4 = n4.stages.flatMap((s) => s.steps).map(pathStepKey)
    expect(k4.filter((k) => k.startsWith('conjugation'))).toEqual(lessonsAt('N4').map((l) => `conjugation:${l}`))
    for (const [lesson, g] of [['potential', 1], ['volitional', 2], ['ba', 3], ['imperative', 4], ['passive', 8], ['causative', 9], ['causativePassive', 9]] as const) {
      expect(k4.indexOf(`conjugation:${lesson}`), lesson).toBeLessThan(k4.indexOf(`grammar:${g}`))
    }
    expect(coverageProblems(pathCoverage(n4, pathNeeds('N4')), 'N4')).toEqual([])
    for (const lesson of lessonsAt('N4')) {
      const taught = taughtBefore(content, 'N4', lesson)
      const limit = stepPosition(N4, `conjugation:${lesson}`)
      for (const v of taught) if (v.level === 'N4') expect(stepPosition(N4, `vocab:${v.lesson}`), `${lesson} ${v.word}`).toBeLessThan(limit)
      const kinds = new Set<string>()
      for (let seed = 1; seed <= 8; seed++) {
        const qs = buildLessonDrill(lesson, taught, mulberry32(seed))
        expect(qs, lesson).toHaveLength(12)
        qs.forEach((q) => kinds.add(kindOf(q)))
      }
      expect([...kinds].sort(), lesson).toEqual(['conj', 'conjOdd', 'conjSpot', 'type'])
    }
  })

  it('spot the mistake: only the answer row is wrong', () => {
    const pool = lessonPool('te', taughtBefore(content, 'N5', 'te'))
    const right = new Set(pool.flatMap((w) => [conjugate(w.c.word, w.c.reading, w.c.group, 'te')!].flatMap((r) => [r.word, r.reading, ...r.alt.flatMap((a) => [a.word, a.reading])])))
    let checked = 0
    for (let seed = 1; seed <= 20; seed++) {
      for (const q of drill('te', seed)) {
        if (q.kind !== 'mc' || q.variant !== 'conjSpot') continue
        q.options.forEach((o, i) => {
          const shown = plain(o).split(' → ')[1]
          expect(right.has(shown), `${plain(o)} (answer ${q.answer})`).toBe(i !== q.answer)
        })
        checked++
      }
    }
    expect(checked).toBeGreaterThan(5)
  })

  it('odd one out: the answer is the only word of its group', () => {
    const pool = lessonPool('groups', taughtBefore(content, 'N5', 'groups'))
    const group = (t: Txt) => pool.find((w) => w.c.word === plain(t) || w.c.reading === plain(t))!.c.group
    let checked = 0
    for (let seed = 1; seed <= 20; seed++) {
      for (const q of drill('groups', seed) as McQuestion[]) {
        if (q.variant !== 'conjOdd') continue
        const groups = q.options.map(group)
        const odd = groups[q.answer]
        expect(groups.filter((g) => g === odd)).toHaveLength(1)
        expect(new Set(groups.filter((_, i) => i !== q.answer)).size).toBe(1)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(5)
  })
})

describe('review steps', () => {
  const reviews = steps.filter((s): s is Extract<PathStep, { kind: 'review' }> => s.kind === 'review')

  it('come every 8–10 steps and each quizzes the steps since the last one', () => {
    expect(reviews.map((r) => r.n)).toEqual(reviews.map((_, i) => i + 1))
    let since = 0
    for (const s of steps.slice(0, keys.indexOf('checkpoint'))) {
      if (s.kind !== 'review') since++
      else {
        expect(reviewCovers(path, s.n)).toHaveLength(since)
        expect(since).toBeGreaterThanOrEqual(REVIEW_GAP.min)
        since = 0
      }
      expect(since).toBeLessThanOrEqual(REVIEW_GAP.max)
    }
    expect(keys.slice(-2)).toEqual(['checkpoint', 'mock'])
  })

  it('a review quizzes the lessons, topics and sets it covers, in Practice mode', () => {
    const covers = reviewCovers(path, 2)
    const cfg = reviewConfig('N5', covers, 2)
    expect(cfg.sources).toEqual(expect.arrayContaining(['vocab:N5:6', 'kanji:N5:1', 'topic:N5:kosoado', 'conj:N5:group', 'conj:N5:masu']))
    expect(cfg.mode).toBe('practice')
    expect(cfg.count).toBeGreaterThanOrEqual(10)
    expect(cfg.count).toBeLessThanOrEqual(15)
    // Steps with nothing to quiz add no source.
    expect(stepSources({ kind: 'guide' }, 'N5')).toEqual([])
    expect(stepSources({ kind: 'kana' }, 'N5')).toEqual([])
    // The N3–N1 drill step gives a different three forms in each review.
    expect(stepSources({ kind: 'conjugation' }, 'N3', 0)).not.toEqual(stepSources({ kind: 'conjugation' }, 'N3', 1))
    expect(stepLink({ kind: 'review', n: 3 }, 'N5')).toBe('/level/N5/review/3')
  })

  it('placing the reviews again changes nothing', () => {
    expect(placeReviews(path)).toEqual(path)
    // From a path without reviews, the same reviews come back.
    const bare = { ...path, stages: path.stages.map((s) => ({ ...s, steps: s.steps.filter((x) => x.kind !== 'review') })) }
    expect(placeReviews(bare)).toEqual(path)
  })
})

describe('npm run coverage:path', () => {
  const needs = pathNeeds('N5')
  const without = (key: string): PathFile => ({ ...path, stages: path.stages.map((s) => ({ ...s, steps: s.steps.filter((x) => pathStepKey(x) !== key) })) })
  const withExtra = (step: PathStep, stage = 2): PathFile => ({ ...path, stages: path.stages.map((s, i) => (i === stage ? { ...s, steps: [step, ...s.steps] } : s)) })

  it('passes on the N5 path', () => {
    expect(coverageProblems(pathCoverage(path, needs), 'N5')).toEqual([])
  })

  it('every converted level: covered once, reviews in place, the checkpoint and then the mock exam last', () => {
    for (const l of LEVELS) {
      const p = PathFileSchema.parse(read(`path/${l.toLowerCase()}.json`))
      expect(coverageProblems(pathCoverage(p, pathNeeds(l)), l), l).toEqual([])
      expect(placeReviews(p), l).toEqual(p)
      expect(p.stages.flatMap((s) => s.steps).slice(-2).map((s) => s.kind), l).toEqual(['checkpoint', 'mock'])
    }
  })

  it('finds content the path does not reach', () => {
    for (const key of ['vocab:12', 'topic:keigo', 'listening:task', 'guide', 'conjugation:te', 'reading:cloze']) {
      expect(pathCoverage(without(key), needs).missing, key).toEqual([key])
    }
  })

  it('finds a step that appears twice, or that does not exist', () => {
    expect(pathCoverage(withExtra({ kind: 'grammar', lesson: 4 }), needs).duplicate).toEqual(['grammar:4'])
    expect(pathCoverage(withExtra({ kind: 'grammar', lesson: 99 }), needs).unknown).toEqual(['grammar:99'])
    expect(pathCoverage(withExtra({ kind: 'conjugation', lesson: 'passive' }), needs).unknown).toEqual(['conjugation:passive'])
  })

  it('finds a missing review, a lesson after its grammar, and the wrong last steps', () => {
    expect(pathCoverage(without('review:5'), needs).order.join('\n')).toMatch(/without a review|number the reviews/)
    const late = { ...path, stages: path.stages.map((s) => ({ ...s, steps: s.steps.filter((x) => pathStepKey(x) !== 'conjugation:te') })) }
    late.stages[late.stages.length - 2].steps.push({ kind: 'conjugation', lesson: 'te' })
    expect(pathCoverage(late, needs).order.join('\n')).toMatch(/conjugation:te comes after grammar:7/)
    const swapped = { ...path, stages: path.stages.map((s) => (s.steps.some((x) => x.kind === 'mock') ? { ...s, steps: [...s.steps].reverse() } : s)) }
    expect(pathCoverage(swapped, needs).order).toContain('the checkpoint and then the mock exam must be the last two steps')
  })
})

describe('saved progress across the version-3 path', () => {
  const input = (over: Partial<PathInput> = {}): PathInput => ({
    level: 'N5',
    vocab: n5.vocab,
    grammar: n5.grammar,
    kanji: KanjiFileSchema.parse(read('kanji/n5.json')).kanji,
    reading: ReadingFileSchema.parse(read('reading/n5.json')),
    listening: ListeningFileSchema.parse(read('listening/n5.json')).items,
    cards: {},
    done: {},
    checkpointPassed: false,
    ...over,
  })

  it('a finished or skipped conjugation step finishes or skips every lesson that replaced it', () => {
    const old: { done: Record<string, unknown>; skipped: Record<string, number> } = { done: { 'conj:N5': { at: 4, score: 90 } }, skipped: { 'N4:conjugation': 7 } }
    const out = migrateProgress(old, 2)
    for (const l of lessonsAt('N5')) expect(out.done[doneKey.conjLesson('N5', l)]).toEqual({ at: 4, score: 90 })
    for (const l of lessonsAt('N4')) expect(out.skipped[skipKey('N4', { kind: 'conjugation', lesson: l })]).toBe(7)
    expect(out.done[CARRY_REVIEWS_KEY('N5')]).toBeDefined()
    // A save already on the newest version is left alone; an empty one has nothing to carry over.
    expect(migrateProgress(old, 7)).toBe(old)
    expect(migrateProgress({ done: {}, skipped: {} }, 2).done).toEqual({})
  })

  it('reviews before the furthest finished step are carried over; later ones are not', () => {
    const upTo = keys.indexOf('grammar:5')
    const skipped = Object.fromEntries(steps.slice(0, upTo + 1).filter((s) => s.kind !== 'review').map((s, i) => [skipKey('N5', s), i + 1]))
    const carried = reviewsToCarry(path, input({ skipped }))
    const before = steps.slice(0, upTo).filter((s) => s.kind === 'review').map((s) => (s as { n: number }).n)
    expect(carried).toEqual(before)
    expect(carried.length).toBeGreaterThan(1)
    // The new conjugation lessons, finished by an old drill, do not move the furthest step.
    const lessonsDone = Object.fromEntries(lessonsAt('N5').map((l) => [doneKey.conjLesson('N5', l), { at: 1, score: 90 }]))
    expect(reviewsToCarry(path, input({ skipped: { [skipKey('N5', steps[0])]: 1 }, done: lessonsDone }))).toEqual([])
    // A new learner has nothing to carry over.
    expect(reviewsToCarry(path, input())).toEqual([])
  })

  it('a passed review completes its step and counts toward the level progress', () => {
    const done = { [doneKey.review('N5', 1)]: { at: 1, score: 90 } }
    expect(pathTotals(path, input({ done }))).toEqual({ done: 1, total: steps.length })
  })
})
