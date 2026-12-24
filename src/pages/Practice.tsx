import { useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { loadFoldedKanji, loadKanjiParts, loadKanjiStrokes, loadLevel, loadVocabItems, parseLevelParam, useLoad, type LevelData } from '../data/index.ts'
import { loadDrills, loadOptions } from '../data/options.ts'
import type { Drill, StrokeFile, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { buildKanjiPractice, type KanjiParts } from '../lib/kanjiPractice.ts'
import type { FoldedKanji } from '../lib/foldedKanji.ts'
import { lessonOptionItems } from '../lib/optionScope.ts'
import { lessonCtx } from '../lib/practiceGen.ts'
import { buildGrammarPractice, buildVocabPractice } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { kanjiLessons, stepKanji } from '../lib/readerPath.ts'
import { useSettings } from '../store/settings.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { isLearned } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { kanjiLessonTitle, kanjiStepEnd, lessonRange } from './Kanji.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

/** Fewer questions than the shortest usual session. */
const MIN_SESSION = 10

type Kind = 'vocab' | 'grammar' | 'kanji'

export function PracticePage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const kind = params.kind
  const lesson = Number(params.lesson)
  // A kanji step of readers of Chinese (lib/readerPath.ts): ?to=<last lesson>.
  const toParam = useSearchParams()[0].get('to')
  const to = kind === 'kanji' ? kanjiStepEnd(lesson, toParam) : undefined
  const reader = useSettings((s) => s.reader)
  const lessons = kanjiLessons({ lesson, to })
  const state = useLoad(level ? `practice-${level}-${kind}-${lesson}-${to ?? ''}-${reader}` : undefined, async () => {
    const data = await loadLevel(level!)
    // The words under a kanji may be from an easier level: resolve them by id across levels.
    const words = new Map<string, VocabItem>(data.vocabById)
    let strokes: StrokeFile | undefined
    let parts: KanjiParts | undefined
    if (kind === 'kanji') {
      const missing = [...new Set(data.kanji.flatMap((k) => k.compounds))].filter((id) => !words.has(id))
      for (const v of await loadVocabItems(missing)) words.set(v.id, v)
      // Tracing and building the kanji: without the files (offline before they were saved) those kinds stay out.
      const [files, p] = await Promise.all([
        Promise.all(lessons.map((l) => loadKanjiStrokes(level!, l))).catch(() => undefined),
        loadKanjiParts().catch(() => undefined),
      ])
      strokes = files && Object.assign({}, ...files)
      parts = p
    }
    if (kind === 'vocab' || kind === 'grammar' || kind === 'kanji') await loadOptions(lessons.flatMap((l) => lessonOptionItems(data, kind, l, words)))
    const folded = kind === 'vocab' && reader === 'chinese' ? await loadFoldedKanji(level!, lesson) : []
    const drills = kind === 'vocab' || kind === 'grammar' ? await loadDrills(level!, `${kind}:${lesson}`) : []
    return { data, words, strokes, parts, folded, drills }
  })
  if (!level || (kind !== 'vocab' && kind !== 'grammar' && kind !== 'kanji') || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return (
    <Loaded state={state}>
      {({ data, words, strokes, parts, folded, drills }) => (
        <PracticeRun key={`${level}-${kind}-${lesson}-${to ?? ''}`} data={data} words={words} strokes={strokes} parts={parts} folded={folded} drills={drills} kind={kind} lesson={lesson} to={to} />
      )}
    </Loaded>
  )
}

function PracticeRun({
  data,
  words,
  strokes,
  parts,
  folded,
  drills,
  kind,
  lesson,
  to,
}: {
  data: LevelData
  words: ReadonlyMap<string, VocabItem>
  strokes?: StrokeFile
  parts?: KanjiParts
  /** The kanji a reader of Chinese meets in this vocabulary lesson. */
  folded: readonly FoldedKanji[]
  /** The written questions of the lesson. */
  drills: readonly Drill[]
  kind: Kind
  lesson: number
  /** The last lesson of a kanji step of readers of Chinese. */
  to?: number
}) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  const level = data.level
  const [seed, setSeed] = useState(randomSeed)
  // Read at build time only: a voice that loads mid-session must not rebuild the questions.
  const voice = useJapaneseVoice()
  const voiceNow = useRef(voice)
  voiceNow.current = voice

  const questions = useMemo(() => {
    const rng = mulberry32(seed)
    const { cards, mistakes } = useProgress.getState()
    // Kinds switched off in Settings stay out; the kinds the learner gets wrong come up more.
    const { offTypes, typeScope } = useSettings.getState()
    const prefs = typePrefs(offTypes, mistakes, voiceNow.current, typeScope)
    if (kind === 'vocab') {
      const items = data.vocab.filter((v) => v.lesson === lesson)
      const known = new Set([...items, ...folded].filter((v) => isLearned(cards[v.id])).map((v) => v.id))
      return buildVocabPractice(items, { known, prefs, ctx: lessonCtx(data, 'vocab', lesson), reader: useSettings.getState().reader, folded, drills }, rng)
    }
    if (kind === 'kanji') {
      const read = to !== undefined && useSettings.getState().reader === 'chinese' ? true : undefined
      return buildKanjiPractice(stepKanji({ lesson, to, read }, data.kanji), words, { prefs, strokes, parts, reader: useSettings.getState().reader }, rng)
    }
    return buildGrammarPractice(
      data.grammar.filter((p) => p.lesson === lesson),
      { prefs, known: new Set(Object.keys(cards).filter((id) => isLearned(cards[id]))), ctx: lessonCtx(data, 'grammar', lesson), reader: useSettings.getState().reader, drills },
      rng,
    )
  }, [data, words, strokes, parts, folded, drills, kind, lesson, to, seed])

  // Only the exam's types (Settings) can leave a lesson with few questions: say so, and where to widen it.
  const short = useMemo(() => useSettings.getState().typeScope === 'jlpt' && questions.length < MIN_SESSION, [questions])

  const exitTo = `/level/${level}/${kind}/${lesson}${to ? `?to=${to}` : ''}`
  return (
    <div>
      <PageHeader
        title={
          kind === 'vocab'
            ? vocabLabel.title(level, lesson)
            : to
              ? t('lesson.kanjiDiffersTitle', { level, n: lessonRange(lesson, to) })
              : kind === 'kanji'
                ? kanjiLessonTitle(t, level, lesson)
                : t('lesson.grammarTitle', { level, n: lesson })
        }
        back={exitTo}
      />
      <Session
        key={seed}
        questions={questions}
        vocab={data.vocabById}
        grammar={data.grammarById}
        mode="practice"
        exitTo={exitTo}
        note={
          short && (
            <p className="measure mt-2 text-sm text-soft" data-testid="scope-short">
              {t('practice.scope.short', { n: questions.length })}{' '}
              <Link to="/settings" className="font-semibold text-act underline">
                {t('nav.settings')}
              </Link>
            </p>
          )
        }
        onRestart={() => setSeed(randomSeed())}
        renderMissed={(id) => {
          const k = data.kanjiById.get(id)
          return k ? <KanjiRow kanji={k} /> : null
        }}
      />
    </div>
  )
}
