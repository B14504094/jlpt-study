import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { LEVELS, type CheckpointData, type GrammarPoint, type Guide, type Kanji, type Level, type ListeningFile, type PathFile, type ReadingFile, type TopicFile, type TopicId, type VocabItem } from '../src/data/schema.ts'
import { buildCheckpoint, buildPlacement, PLACEMENT_PER_LEVEL, placementPool } from '../src/lib/checkpoint.ts'
import { buildQuiz, QTYPES, quizFingerprint, type QuizContent, type QuizLevel } from '../src/lib/customQuiz.ts'
import { kanjiQuestionForId } from '../src/lib/kanjiDrill.ts'
import { buildKanjiPractice, type KanjiParts } from '../src/lib/kanjiPractice.ts'
import { buildMock } from '../src/lib/mock.ts'
import { lessonOptionItems, mistakeOptionItems, quizOptionItems, reviewOptionItems, speedItems, type OptionItem } from '../src/lib/optionScope.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { buildGrammarPractice, buildMistakesPractice, buildVocabPractice } from '../src/lib/practiceSession.ts'
import { buildReviewSession, type ItemLookup } from '../src/lib/questions.ts'
import { mulberry32, sample } from '../src/lib/rng.ts'
import { speedKanji, speedVocab } from '../src/lib/speedRound.ts'
import { withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'

// The judged options come in their own files, loaded only for what is practised (src/data/options.ts). A question
// whose options are missing is silently not asked, so each page must load the options of everything it asks about.
// Every builder is run twice with the same seed: once where only the options the page loads are there, once where all
// are. The questions must be the same.

const read = <T>(path: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8')) as T

type Data = QuizLevel & { checkpoint: CheckpointData; reading: ReadingFile; vocab: VocabItem[]; grammar: GrammarPoint[]; kanji: Kanji[] }
const full = new Map<Level, Data>()
beforeAll(() => {
  for (const l of LEVELS) {
    const c = l.toLowerCase()
    full.set(l, {
      level: l,
      vocab: withCheckedVocab(read<VocabItem[]>(`vocab/${c}.json`), l),
      grammar: withCheckedGrammar(read<{ points: GrammarPoint[] }>(`grammar/${c}.json`).points, l),
      kanji: withCheckedKanji(read<{ kanji: Kanji[] }>(`kanji/${c}.json`).kanji, l),
      reading: read<ReadingFile>(`reading/${c}.json`),
      listening: read<ListeningFile>(`listening/${c}.json`).items,
      path: read<PathFile>(`path/${c}.json`),
      checkpoint: read<CheckpointData>(`checkpoint/${c}.json`),
    })
  }
})

/** The levels as the lesson files give them, with the options of these items only (found by kind, level and lesson, as the app does). */
function only(pick: (bare: Map<Level, Data>) => readonly OptionItem[]): Map<Level, Data> {
  const strip = <T extends { checked?: unknown }>(xs: readonly T[]) => xs.map(({ checked: _c, ...x }) => x as T)
  const bare = new Map([...full].map(([l, d]) => [l, { ...d, vocab: strip(d.vocab), grammar: strip(d.grammar), kanji: strip(d.kanji) }]))
  for (const x of pick(bare)) {
    const d = full.get(x.level)!
    const from = [...d.vocab, ...d.grammar, ...d.kanji].find((y) => y.id === x.id)!
    if (from.checked) (x as { checked?: unknown }).checked = from.checked
  }
  return bare
}

const wordsOf = (m: Map<Level, Data>) => new Map([...m.values()].flatMap((d) => d.vocab.map((v) => [v.id, v] as const)))
const indexOf = (m: Map<Level, Data>) => ({
  vocab: wordsOf(m),
  grammar: new Map([...m.values()].flatMap((d) => d.grammar.map((p) => [p.id, p] as const))),
  kanji: new Map([...m.values()].flatMap((d) => d.kanji.map((k) => [k.id, k] as const))),
})
/** Question ids count up across builders; the rest must match. */
const bare = (x: unknown) => JSON.stringify(x, (k, v: unknown) => (k === 'qid' ? undefined : v))
const parts = read<KanjiParts>('kanjiParts.json')
const strokes = {}

describe('each page loads the options its questions need', () => {
  for (const l of LEVELS)
    it(`${l}: lesson practice and speed rounds`, () => {
      const d = full.get(l)!
      for (const kind of ['vocab', 'grammar', 'kanji'] as const) {
        const lessons = [...new Set((d[kind] as { lesson: number }[]).map((x) => x.lesson))]
        for (const lesson of sample(lessons, 4, mulberry32(LEVELS.indexOf(l) + 1))) {
          const some = only((m) => lessonOptionItems(m.get(l)!, kind, lesson, wordsOf(m)))
          const make = (m: Map<Level, Data>, seed: number) => {
            const x = m.get(l)!
            const rng = mulberry32(seed)
            if (kind === 'vocab') return buildVocabPractice(x.vocab.filter((v) => v.lesson === lesson), { ctx: lessonCtx(x as never, 'vocab', lesson) }, rng)
            if (kind === 'grammar') return buildGrammarPractice(x.grammar.filter((v) => v.lesson === lesson), { ctx: lessonCtx(x as never, 'grammar', lesson) }, rng)
            return buildKanjiPractice(x.kanji.filter((v) => v.lesson === lesson), wordsOf(m), { parts, strokes }, rng)
          }
          for (let s = 0; s < 4; s++) expect(bare(make(some, s)), `${kind} ${lesson}`).toBe(bare(make(full, s)))
          if (kind === 'grammar') continue
          const round = (m: Map<Level, Data>) => {
            const x = m.get(l)!
            return kind === 'vocab' ? speedVocab(speedItems(x.vocab, kind, lesson, x.path), mulberry32(3)) : speedKanji(speedItems(x.kanji, kind, lesson, x.path), mulberry32(3))
          }
          expect(round(full).length).toBeGreaterThan(0)
          expect(round(only((m) => (kind === 'vocab' ? speedItems(m.get(l)!.vocab, kind, lesson, m.get(l)!.path) : speedItems(m.get(l)!.kanji, kind, lesson, m.get(l)!.path))))).toEqual(round(full))
        }
      }
    })

  it('custom quizzes, path reviews, mistakes and due cards in a quiz', () => {
    const topics = new Map<TopicId, TopicFile>([['particles', read<TopicFile>('topics/particles.json')]])
    const contentOf = (m: Map<Level, Data>): QuizContent => ({ levels: m, topics, words: wordsOf(m), parts, strokes })
    const ids = indexOf(full)
    for (let s = 1; s <= 12; s++) {
      const rng = mulberry32(s)
      const l = LEVELS[s % 5]
      const d = full.get(l)!
      const lesson = (xs: readonly { lesson: number }[]) => sample(xs, 1, rng)[0].lesson
      const list = [...sample([...ids.vocab.keys()], 4, rng), ...sample([...ids.grammar.keys()], 3, rng), ...sample([...ids.kanji.keys()], 4, rng)]
      const config = {
        sources: [`vocab:${l}:${lesson(d.vocab)}`, `grammar:${l}:${lesson(d.grammar)}`, `kanji:${l}:${lesson(d.kanji)}`, 'topic:N5:particles', 'mistakes'],
        lists: { mistakes: list },
        types: [...QTYPES],
        count: 60,
        order: 'mixed' as const,
        mode: 'practice' as const,
      }
      const make = (m: Map<Level, Data>) => quizFingerprint(buildQuiz(config, contentOf(m), s))
      expect(buildQuiz(config, contentOf(full), s).length).toBeGreaterThan(20)
      expect(make(only((m) => quizOptionItems(config, contentOf(m))))).toBe(make(full))
    }
  })

  it('Mistakes practice and Review', () => {
    const all = indexOf(full)
    const lookup = (m: Map<Level, Data>): ItemLookup => {
      const x = indexOf(m)
      return { vocab: x.vocab, grammar: x.grammar, other: (id, rng) => (x.kanji.has(id) ? kanjiQuestionForId(x.kanji.get(id)!, x.vocab, rng) : undefined) }
    }
    for (let s = 1; s <= 10; s++) {
      const rng = mulberry32(s)
      const ids = [...sample([...all.vocab.keys()], 5, rng), ...sample([...all.grammar.keys()], 4, rng), ...sample([...all.kanji.keys()], 6, rng)]
      const mistakes = (m: Map<Level, Data>) => {
        const x = indexOf(m)
        return bare(buildMistakesPractice(ids, lookup(m), { parts, kanji: (id) => (x.kanji.has(id) ? { kanji: x.kanji.get(id)!, taught: [] } : undefined) }, mulberry32(s)))
      }
      expect(mistakes(only((m) => mistakeOptionItems(ids, indexOf(m))))).toBe(mistakes(full))
      const review = (m: Map<Level, Data>) => bare(buildReviewSession(ids, lookup(m), mulberry32(s)))
      expect(review(only((m) => reviewOptionItems(ids, indexOf(m))))).toBe(review(full))
    }
  })

  it('checkpoints and mock exams need the words and grammar of their level', () => {
    const guide = read<Guide>('guide.json')
    for (const l of LEVELS) {
      const some = only((m) => [...m.get(l)!.vocab, ...m.get(l)!.grammar]).get(l)!
      const d = full.get(l)!
      expect(bare(buildCheckpoint(some, mulberry32(2)))).toBe(bare(buildCheckpoint(d, mulberry32(2))))
      const info = guide.levels.find((x) => x.level === l)!
      expect(bare(buildMock(some, info, mulberry32(2)))).toBe(bare(buildMock(d, info, mulberry32(2))))
    }
  })

  it('the placement test is whole with the options of a handful of words per level', () => {
    for (let s = 0; s < 60; s++) {
      const rng = mulberry32(s)
      const pool = placementPool([...full.values()], rng)
      expect(pool.every((l) => l.vocab.length <= 32)).toBe(true)
      const qs = buildPlacement(pool, rng)
      for (const l of LEVELS) expect(qs.filter((q) => q.level === l).length, `${l} seed ${s}`).toBe(PLACEMENT_PER_LEVEL)
    }
  })
})
