import { useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { loadKanjiParts, loadKanjiStrokes, loadLevel, loadVocabItems, parseLevelParam, useLoad, type LevelData } from '../data/index.ts'
import type { StrokeFile, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { buildKanjiPractice, type KanjiParts } from '../lib/kanjiPractice.ts'
import { lessonCtx } from '../lib/practiceGen.ts'
import { buildGrammarPractice, buildVocabPractice } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { useSettings } from '../store/settings.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { isLearned } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

/** Fewer questions than the shortest usual session. */
const MIN_SESSION = 10

type Kind = 'vocab' | 'grammar' | 'kanji'

export function PracticePage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const kind = params.kind
  const lesson = Number(params.lesson)
  const state = useLoad(level ? `practice-${level}-${kind}-${kind === 'kanji' ? lesson : ''}` : undefined, async () => {
    const data = await loadLevel(level!)
    // The words under a kanji may be from an easier level: resolve them by id across levels.
    const words = new Map<string, VocabItem>(data.vocabById)
    let strokes: StrokeFile | undefined
    let parts: KanjiParts | undefined
    if (kind === 'kanji') {
      const missing = [...new Set(data.kanji.flatMap((k) => k.compounds))].filter((id) => !words.has(id))
      for (const v of await loadVocabItems(missing)) words.set(v.id, v)
      // Tracing and building the kanji: without the files (offline before they were saved) those kinds stay out.
      ;[strokes, parts] = await Promise.all([loadKanjiStrokes(level!, lesson).catch(() => undefined), loadKanjiParts().catch(() => undefined)])
    }
    return { data, words, strokes, parts }
  })
  if (!level || (kind !== 'vocab' && kind !== 'grammar' && kind !== 'kanji') || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return (
    <Loaded state={state}>
      {({ data, words, strokes, parts }) => (
        <PracticeRun key={`${level}-${kind}-${lesson}`} data={data} words={words} strokes={strokes} parts={parts} kind={kind} lesson={lesson} />
      )}
    </Loaded>
  )
}

function PracticeRun({
  data,
  words,
  strokes,
  parts,
  kind,
  lesson,
}: {
  data: LevelData
  words: ReadonlyMap<string, VocabItem>
  strokes?: StrokeFile
  parts?: KanjiParts
  kind: Kind
  lesson: number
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
      const known = new Set(items.filter((v) => isLearned(cards[v.id])).map((v) => v.id))
      return buildVocabPractice(items, data.vocab, { known, prefs, ctx: lessonCtx(data, 'vocab', lesson) }, rng)
    }
    if (kind === 'kanji') {
      // Wrong parts come from kanji taught by this lesson (kanji lessons are taught in number order).
      const taught = data.kanji.filter((k) => k.lesson <= lesson)
      return buildKanjiPractice(data.kanji.filter((k) => k.lesson === lesson), data.kanji, words, { prefs, strokes, parts, taught }, rng)
    }
    return buildGrammarPractice(
      data.grammar.filter((p) => p.lesson === lesson),
      data.grammar,
      { prefs, ctx: lessonCtx(data, 'grammar', lesson) },
      rng,
    )
  }, [data, words, strokes, parts, kind, lesson, seed])

  // Only the exam's types (Settings) can leave a lesson with few questions: say so, and where to widen it.
  const short = useMemo(() => useSettings.getState().typeScope === 'jlpt' && questions.length < MIN_SESSION, [questions])

  const exitTo = `/level/${level}/${kind}/${lesson}`
  return (
    <div>
      <PageHeader
        title={kind === 'vocab' ? vocabLabel.title(level, lesson) : t(kind === 'kanji' ? 'lesson.kanjiTitle' : 'lesson.grammarTitle', { level, n: lesson })}
        back={exitTo}
      />
      {short && (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200" data-testid="scope-short">
          {t('practice.scope.short', { n: questions.length })}{' '}
          <Link to="/settings" className="font-semibold underline">
            {t('nav.settings')}
          </Link>
        </p>
      )}
      <Session
        key={seed}
        questions={questions}
        vocab={data.vocabById}
        grammar={data.grammarById}
        mode="practice"
        exitTo={exitTo}
        onRestart={() => setSeed(randomSeed())}
        renderMissed={(id) => {
          const k = data.kanjiById.get(id)
          return k ? <KanjiRow kanji={k} /> : null
        }}
      />
    </div>
  )
}
