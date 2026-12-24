import { useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { loadKanji, parseLevelParam, useLoad } from '../data/index.ts'
import { loadPractice, type PracticeContent, type PracticeStep } from '../data/practiceContent.ts'
import { useT } from '../i18n/index.ts'
import { freshestOf, memoryOf } from '../lib/asked.ts'
import { reachedExtra } from '../lib/extra.ts'
import { buildKanjiPractice } from '../lib/kanjiPractice.ts'
import { lessonCtx } from '../lib/practiceGen.ts'
import { buildGrammarPractice, buildVocabPractice, lessonDone, type PracticeOptions } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { stepKanji } from '../lib/readerPath.ts'
import { useSettings } from '../store/settings.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { isLearned } from '../lib/srs.ts'
import { useAsked } from '../store/asked.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { PageHeader, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { NextStep } from './StepNav.tsx'
import { kanjiLessonTitle, kanjiStepEnd, lessonRange } from './Kanji.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

/** Fewer questions than the shortest usual session. */
const MIN_SESSION = 10

type Kind = PracticeStep['kind']
const isKind = (kind: string | undefined): kind is Kind => kind === 'vocab' || kind === 'grammar' || kind === 'kanji'

export function PracticePage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const kind = params.kind
  const lesson = Number(params.lesson)
  // A kanji step of readers of Chinese (lib/readerPath.ts): ?to=<last lesson>.
  const toParam = useSearchParams()[0].get('to')
  const to = kind === 'kanji' ? kanjiStepEnd(lesson, toParam) : undefined
  const reader = useSettings((s) => s.reader)
  const state = useLoad(level && isKind(kind) ? `practice-${level}-${kind}-${lesson}-${to ?? ''}-${reader}` : undefined, () => loadPractice(level!, { kind: kind as Kind, lesson, to }, reader))
  if (!level || !isKind(kind) || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return (
    <Loaded state={state}>
      {(content) => <PracticeRun key={`${level}-${kind}-${lesson}-${to ?? ''}`} {...content} kind={kind} lesson={lesson} to={to} />}
    </Loaded>
  )
}

function PracticeRun({ data, words, strokes, parts, folded, drills, extra, kind, lesson, to }: PracticeContent & PracticeStep) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  const level = data.level
  const [seed, setSeed] = useState(randomSeed)
  // Read at build time only: a voice that loads mid-session must not rebuild the questions.
  const voice = useJapaneseVoice()
  const voiceNow = useRef(voice)
  voiceNow.current = voice

  /** What the lesson can ask, and what the learner was asked and knows by now. */
  const options = (): PracticeOptions => {
    const { cards, mistakes, skipped } = useProgress.getState()
    // Kinds switched off in Settings stay out; the kinds the learner gets wrong come up more.
    const { offTypes, typeScope, reader } = useSettings.getState()
    const items = [...data.vocab, ...data.grammar, ...folded]
    return {
      prefs: typePrefs(offTypes, mistakes, voiceNow.current, typeScope),
      reader,
      known: new Set(items.filter((x) => isLearned(cards[x.id])).map((x) => x.id)),
      drills,
      extra: reachedExtra(extra, data.path, `${kind}:${lesson}`, { cards, skipped }),
      memory: memoryOf(useAsked.getState().map),
      ...(kind === 'kanji' ? {} : { ctx: lessonCtx(data, kind, lesson) }),
      ...(kind === 'vocab' && { folded }),
    }
  }
  const lessonWords = kind === 'vocab' ? data.vocab.filter((v) => v.lesson === lesson) : []
  const points = kind === 'grammar' ? data.grammar.filter((p) => p.lesson === lesson) : []
  const questions = useMemo(() => {
    const opts = options()
    if (kind === 'vocab') return buildVocabPractice(lessonWords, opts, mulberry32(seed))
    if (kind === 'grammar') return buildGrammarPractice(points, opts, mulberry32(seed))
    const read = to !== undefined && opts.reader === 'chinese' ? true : undefined
    const mine = stepKanji({ lesson, to, read }, data.kanji)
    const rng = mulberry32(seed)
    // A kanji has few questions: of several rounds, the one with the fewest that were asked before.
    return freshestOf(() => buildKanjiPractice(mine, words, { prefs: opts.prefs, strokes, parts, reader: opts.reader }, rng), (qs) => qs, opts.memory!)
  }, [data, words, strokes, parts, folded, drills, extra, kind, lesson, to, seed]) // eslint-disable-line react-hooks/exhaustive-deps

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
        level={level}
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
        allAsked={kind === 'kanji' ? undefined : () => lessonDone(kind, kind === 'vocab' ? lessonWords : points, options(), memoryOf(useAsked.getState().map))}
        next={
          <NextStep
            level={level}
            step={`${kind}:${lesson}`}
            last={
              <Link to={exitTo} className={btn('primary')}>
                {t('practice.summary.done')}
              </Link>
            }
          />
        }
        renderMissed={(id) => {
          const k = data.kanjiById.get(id)
          return k ? <KanjiRow kanji={k} /> : folded.some((f) => f.id === id) ? <MissedKanji id={id} /> : null
        }}
      />
    </div>
  )
}

/** A kanji a reader of Chinese met in a vocabulary lesson and missed: its card is loaded only now. */
function MissedKanji({ id }: { id: string }) {
  const state = useLoad(id, () => loadKanji(id))
  return state.status === 'ready' && state.data ? <KanjiRow kanji={state.data} /> : null
}
