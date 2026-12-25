import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { LEVELS, type CheckpointData, type Drill, type GrammarPoint, type Guide, type Kanji, type Level, type ListeningFile, type PathFile, type ReadingFile, type TopicFile, type TopicId, type VocabItem } from '../src/data/schema.ts'
import { buildCheckpoint, buildPlacement, PLACEMENT_PER_LEVEL, placementLessons, placementPool } from '../src/lib/checkpoint.ts'
import { buildQuiz, fullLevelsNeeded, levelsNeeded, QTYPES, quizFingerprint, type QuizContent, type QuizLevel } from '../src/lib/customQuiz.ts'
import { kanjiQuestionForId } from '../src/lib/kanjiDrill.ts'
import { buildKanjiPractice, type KanjiParts } from '../src/lib/kanjiPractice.ts'
import { buildMock } from '../src/lib/mock.ts'
import { mistakeOptionItems, speedItems, type OptionItem } from '../src/lib/optionScope.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { buildGrammarPractice, buildMistakesPractice, buildVocabPractice } from '../src/lib/practiceSession.ts'
import { buildReviewSession, type ItemLookup } from '../src/lib/questions.ts'
import { mulberry32, sample } from '../src/lib/rng.ts'
import { speedKanji, speedVocab } from '../src/lib/speedRound.ts'
import { kanjiExtraAt } from '../scripts/lib/rounds.ts'
import { withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'

// The pages load the lessons that their questions are about, and the judged options of those, not the whole level
// (src/data/packs.ts, options.ts). A question whose options or words are missing is silently not asked, so each page
// must load everything it asks about. Every builder is run twice with the same seed: once with what the page's own
// loader gives, once with all of the data. The questions must be the same (a shared quiz link has to give everyone the
// same quiz).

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

/** The loaders, with nothing loaded yet: options that an earlier test loaded would hide one that a page forgets. */
async function fresh() {
  vi.resetModules()
  const [practice, options, quiz, items, packs] = await Promise.all([
    import('../src/data/practiceContent.ts'),
    import('../src/data/options.ts'),
    import('../src/data/quizContent.ts'),
    import('../src/data/items.ts'),
    import('../src/data/packs.ts'),
  ])
  return { ...practice, ...options, ...quiz, ...items, ...packs }
}
const drillsOf = new Map(LEVELS.map((l) => [l, read<Drill[]>(`drills/${l.toLowerCase()}.json`)]))
const drillsAt = (l: Level, step: string) => drillsOf.get(l)!.filter((d) => d.step === step)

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
let allWords: Map<string, VocabItem>
beforeAll(() => {
  allWords = wordsOf(full)
})

describe('each page loads the options its questions need', () => {
  for (const l of LEVELS)
    it(`${l}: lesson practice and speed rounds`, async () => {
      const { loadPractice, loadSpeed, loadOptions } = await fresh()
      const d = full.get(l)!
      for (const kind of ['vocab', 'grammar', 'kanji'] as const) {
        const lessons = [...new Set((d[kind] as { lesson: number }[]).map((x) => x.lesson))]
        for (const lesson of sample(lessons, 5, mulberry32(LEVELS.indexOf(l) + 1))) {
          const got = await loadPractice(l, { kind, lesson }, 'other')
          const drills = drillsAt(l, `${kind}:${lesson}`)
          expect(got.drills.map((x) => x.id)).toEqual(drills.map((x) => x.id))
          const make = (x: Pick<Data, 'vocab' | 'grammar' | 'kanji' | 'path'>, words: ReadonlyMap<string, VocabItem>, seed: number) => {
            const rng = mulberry32(seed)
            if (kind === 'vocab') return buildVocabPractice(x.vocab.filter((v) => v.lesson === lesson), { ctx: lessonCtx(x as never, 'vocab', lesson), drills }, rng)
            if (kind === 'grammar') return buildGrammarPractice(x.grammar.filter((v) => v.lesson === lesson), { ctx: lessonCtx(x as never, 'grammar', lesson), drills }, rng)
            return buildKanjiPractice(x.kanji.filter((v) => v.lesson === lesson), words, { parts, strokes, extra: words === allWords ? kanjiExtraAt(l, lesson) : got.kanjiExtra }, rng)
          }
          for (let s = 0; s < 4; s++) expect(bare(make(got.data, got.words, s)), `${kind} ${lesson}`).toBe(bare(make(d, allWords, s)))
          // The words and points its written questions are about are shown with the answer, wherever they are taught.
          for (const id of drills.map((x) => x.items[0])) expect(got.data.vocabById.get(id)?.word ?? got.data.grammarById.get(id)?.pattern, id).toBeTruthy()
          if (kind === 'grammar') continue
          const speed = await loadSpeed(l, kind, lesson)
          await loadOptions(kind === 'vocab' ? speedItems(speed.vocab, kind, lesson, speed.path) : speedItems(speed.kanji, kind, lesson, speed.path))
          const round = (x: Pick<Data, 'vocab' | 'kanji' | 'path'>) =>
            kind === 'vocab' ? speedVocab(speedItems(x.vocab, kind, lesson, x.path), mulberry32(3)) : speedKanji(speedItems(x.kanji, kind, lesson, x.path), mulberry32(3))
          expect(round(d).length).toBeGreaterThan(0)
          expect(bare(round(speed))).toBe(bare(round(d)))
        }
      }
    })

  // N3's lesson 29 has a written question about an N5 word that is in lesson 29 of N5: it was asked as one of the lesson's.
  it('an item of another level with the same lesson number is not one of the lesson', async () => {
    const { loadPractice } = await fresh()
    let met = 0
    for (const [l, d] of full)
      for (const kind of ['vocab', 'grammar'] as const) {
        const own = new Set((d[kind] as { id: string }[]).map((x) => x.id))
        const lessonOf = new Map([...full.values()].flatMap((x) => (x[kind] as { id: string; lesson: number }[]).map((y) => [y.id, y.lesson] as const)))
        const about = drillsOf.get(l)!.filter((x) => x.step.startsWith(kind) && !own.has(x.items[0]) && lessonOf.get(x.items[0]) === Number(x.step.split(':')[1]))
        for (const { step, items } of about) {
          met++
          const { data } = await loadPractice(l, { kind, lesson: Number(step.split(':')[1]) }, 'other')
          expect((data[kind] as { level: Level }[]).every((x) => x.level === l), `${l} ${step}`).toBe(true)
          expect((kind === 'vocab' ? data.vocabById : data.grammarById).has(items[0])).toBe(true)
        }
      }
    expect(met).toBeGreaterThan(0)
  })

  it('custom quizzes, path reviews, mistakes and due cards in a quiz', async () => {
    const { loadQuizContent } = await fresh()
    const topics = new Map<TopicId, TopicFile>([['particles', read<TopicFile>('topics/particles.json')]])
    const ids = indexOf(full)
    for (let s = 1; s <= 20; s++) {
      const rng = mulberry32(s)
      const l = LEVELS[s % 5]
      const d = full.get(l)!
      const lesson = (xs: readonly { lesson: number }[]) => sample(xs, 1, rng)[0].lesson
      const list = [...sample([...ids.vocab.keys()], 4, rng), ...sample([...ids.grammar.keys()], 3, rng), ...sample([...ids.kanji.keys()], 4, rng)]
      const [v, g, k] = [`vocab:${l}:${lesson(d.vocab)}`, `grammar:${l}:${lesson(d.grammar)}`, `kanji:${l}:${lesson(d.kanji)}`]
      // Every kind of selection: one lesson alone, lessons of one level, everything together.
      const sources = [[v], [g], [k], [v, g, `conj:${l}:te`], [v, g, k, 'topic:N5:particles', 'mistakes']]
      for (const src of sources) {
        const config = { sources: src, ...(src.includes('mistakes') ? { lists: { mistakes: list } } : {}), types: [...QTYPES], count: 60, order: 'mixed' as const, mode: 'practice' as const }
        const got = await loadQuizContent(config)
        // (Its levels whole. A sentence is only rewritten with a verb of those, so that a link gives the same quiz as ever.)
        const levels = fullLevelsNeeded(config)
        const whole: QuizContent = {
          levels: new Map(levels.map((x) => [x, full.get(x)!])),
          topics,
          words: allWords,
          parts,
          strokes: got.strokes,
          easierVocab: new Map(levelsNeeded(config).filter((x) => !levels.includes(x)).map((x) => [x, full.get(x)!.vocab])),
          drills: new Map(src.filter((x) => /^(vocab|grammar):/.test(x)).map((x) => [x, drillsAt(l, x.replace(`:${l}`, ''))])),
        }
        for (const reader of ['other', 'chinese'] as const) {
          const make = (content: QuizContent) => buildQuiz(config, { ...content, reader }, s)
          expect(make(whole).length, src.join()).toBeGreaterThan(0)
          expect(quizFingerprint(make(got)), src.join()).toBe(quizFingerprint(make(whole)))
        }
      }
    }
  })

  it('Mistakes practice and Review', async () => {
    const { loadItems, loadOptions } = await fresh()
    const all = indexOf(full)
    const lookup = (x: Omit<ReturnType<typeof indexOf>, 'words'>, words: ReadonlyMap<string, VocabItem>): ItemLookup => ({
      vocab: x.vocab,
      grammar: x.grammar,
      other: (id, rng) => (x.kanji.has(id) ? kanjiQuestionForId(x.kanji.get(id)!, words, rng) : undefined),
    })
    for (let s = 1; s <= 10; s++) {
      const rng = mulberry32(s)
      const ids = [...sample([...all.vocab.keys()], 5, rng), ...sample([...all.grammar.keys()], 4, rng), ...sample([...all.kanji.keys()], 6, rng)]
      const got = await loadItems(ids, true)
      await loadOptions(mistakeOptionItems(ids, got))
      const mistakes = (x: typeof all) => bare(buildMistakesPractice(ids, lookup(x, x.vocab), { parts, kanji: (id) => (x.kanji.has(id) ? { kanji: x.kanji.get(id)!, taught: [] } : undefined) }, mulberry32(s)))
      expect(mistakes(got as typeof all)).toBe(mistakes(all))
      const review = (x: typeof all) => bare(buildReviewSession(ids, lookup(x, x.vocab), mulberry32(s)))
      expect(review(got as typeof all)).toBe(review(all))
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

  it('the placement test is whole with a few lessons of each level and a handful of their words', async () => {
    const { packRangesOf } = await fresh()
    for (let s = 0; s < 60; s++) {
      const rng = mulberry32(s)
      const some = LEVELS.map((l): Data => {
        const d = full.get(l)!
        const vocab = placementLessons(packRangesOf('vocab', l), rng)
        const grammar = placementLessons(packRangesOf('grammar', l), rng)
        return { ...d, vocab: d.vocab.filter((v) => vocab.includes(v.lesson)), grammar: d.grammar.filter((p) => grammar.includes(p.lesson)) }
      })
      // Easy and hard lessons of the level: not only its beginning.
      const last = (xs: readonly { lesson: number }[]) => Math.max(...xs.map((x) => x.lesson))
      for (const d of some) expect(last(d.vocab) * 2, d.level).toBeGreaterThan(last(full.get(d.level)!.vocab))
      const pool = placementPool(some, rng)
      expect(pool.every((l) => l.vocab.length <= 32)).toBe(true)
      const qs = buildPlacement(pool, rng)
      for (const l of LEVELS) expect(qs.filter((q) => q.level === l).length, `${l} seed ${s}`).toBe(PLACEMENT_PER_LEVEL)
    }
  })
})
