import { useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { loadKanji, parseLevelParam, useLoad } from '../data/index.ts'
import { loadPractice, type PracticeContent, type PracticeStep } from '../data/practiceContent.ts'
import { useT } from '../i18n/index.ts'
import { memoryOf } from '../lib/asked.ts'
import { reachedExtra, reachedKanjiExtra } from '../lib/extra.ts'
import { buildKanjiPractice, kanjiDone, type KanjiPracticeOptions } from '../lib/kanjiPractice.ts'
import { lessonLeft, pathStepKey } from '../lib/path.ts'
import { lessonCtx } from '../lib/practiceGen.ts'
import { spreadCards } from '../lib/opening.ts'
import { buildGrammarPractice, buildVocabPractice, lessonDone, type PracticeOptions } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { stepKanji } from '../lib/readerPath.ts'
import { useSettings } from '../store/settings.ts'
import { readResume, useForgetOnUnmount, useRouteKey, writeResume } from '../lib/resume.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useCanListen } from '../lib/speech.ts'
import { isLearned } from '../lib/srs.ts'
import { useAsked } from '../store/asked.ts'
import { newStart, useOpened } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { NextStep } from './StepNav.tsx'
import { kanjiLessonTitle, kanjiStepEnd, lessonRange } from './Kanji.tsx'
import { loadLead, type Lead } from './lead.ts'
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
  const voice = useCanListen()
  // A practice that goes on after a reload has the cards of other lessons it began with.
  const leadKey = useRouteKey('lead')
  useForgetOnUnmount(leadKey)
  const newLead = async (ids?: readonly string[]) => {
    const lead = await loadLead(level!, { kind: kind as Kind, lesson, to }, voice, ids)
    writeResume(leadKey, lead?.ids)
    return lead
  }
  const state = useLoad(level && isKind(kind) ? `practice-${level}-${kind}-${lesson}-${to ?? ''}-${reader}` : undefined, async () => {
    const [content, lead] = await Promise.all([loadPractice(level!, { kind: kind as Kind, lesson, to }, reader), newLead(readResume<string[]>(leadKey))])
    return { content, lead }
  })
  if (!level || !isKind(kind) || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return (
    <Loaded state={state}>
      {({ content, lead }) => <PracticeRun key={`${level}-${kind}-${lesson}-${to ?? ''}`} {...content} lead={lead} newLead={newLead} kind={kind} lesson={lesson} to={to} />}
    </Loaded>
  )
}

interface RunProps extends PracticeContent, PracticeStep {
  /** Due cards of other lessons, asked among the lesson's own questions; `newLead`: others for the next round. */
  lead?: Lead
  newLead: () => Promise<Lead | undefined>
}

function PracticeRun({ data, words, kanjiExtra, strokes, parts, folded, drills, extra, kind, lesson, to, lead: firstLead, newLead }: RunProps) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  const level = data.level
  const [{ seed, lead }, setRound] = useState(() => ({ seed: randomSeed(), lead: firstLead }))
  // Read at build time only: a voice that loads mid-session must not rebuild the questions.
  const voice = useCanListen()
  const voiceNow = useRef(voice)
  voiceNow.current = voice

  /** What the lesson can ask, and what the learner was asked and knows by now. */
  const options = (): PracticeOptions => {
    const { cards, mistakes, skipped } = useProgress.getState()
    // Kinds switched off in Settings stay out; the kinds the learner gets wrong come up more.
    const { offTypes, typeScope, reader } = useSettings.getState()
    const items = [...data.vocab, ...data.grammar, ...data.kanji, ...folded]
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
  /** The same for a kanji lesson; a step of several is taught where its last one is. */
  const kanjiOptions = (): KanjiPracticeOptions => {
    const { prefs, reader, known, memory } = options()
    const { cards, skipped } = useProgress.getState()
    return { prefs, reader, known, memory, strokes, parts, extra: kanjiExtra && reachedKanjiExtra(kanjiExtra, data.path, `kanji:${to ?? lesson}`, { cards, skipped }) }
  }
  const lessonWords = kind === 'vocab' ? data.vocab.filter((v) => v.lesson === lesson) : []
  const points = kind === 'grammar' ? data.grammar.filter((p) => p.lesson === lesson) : []
  // (A step of readers of Chinese has only the kanji that differ from Chinese.)
  const lessonKanji = () => stepKanji({ lesson, to, read: to !== undefined && useSettings.getState().reader === 'chinese' ? true : undefined }, data.kanji)
  const own = useMemo(() => {
    if (kind === 'vocab') return newStart(buildVocabPractice(lessonWords, options(), mulberry32(seed)))
    if (kind === 'grammar') return newStart(buildGrammarPractice(points, options(), mulberry32(seed)))
    return newStart(buildKanjiPractice(lessonKanji(), words, kanjiOptions(), mulberry32(seed)))
  }, [data, words, kanjiExtra, strokes, parts, folded, drills, extra, kind, lesson, to, seed]) // eslint-disable-line react-hooks/exhaustive-deps

  const questions = useMemo(() => spreadCards(own, lead?.questions ?? []), [lead, own])
  const vocab = useMemo(() => (lead ? new Map([...lead.all.vocab, ...data.vocabById]) : data.vocabById), [lead, data])
  const grammar = useMemo(() => (lead ? new Map([...lead.all.grammar, ...data.grammarById]) : data.grammarById), [lead, data])

  // Only the exam's types (Settings) can leave a lesson with few questions: say so, and where to widen it.
  const short = useMemo(() => useSettings.getState().typeScope === 'jlpt' && own.length < MIN_SESSION, [own])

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
        vocab={vocab}
        grammar={grammar}
        mode="practice"
        level={level}
        exitTo={exitTo}
        note={
          short && (
            <p className="measure mt-2 text-sm text-soft" data-testid="scope-short">
              {t('practice.scope.short', { n: own.length })}{' '}
              <Link to="/settings" className="font-semibold text-act underline">
                {t('nav.settings')}
              </Link>
            </p>
          )
        }
        onShown={useOpened.getState().showed}
        onRestart={() => void newLead().then((lead) => setRound({ seed: randomSeed(), lead }))}
        switchable
        lesson={{
          end: () => {
            const memory = memoryOf(useAsked.getState().map)
            const items = kind === 'kanji' ? lessonKanji() : kind === 'vocab' ? lessonWords : points
            const rest = lessonLeft(items.map((x) => x.id), useProgress.getState().cards)
            return {
              ...rest,
              finished: rest.left === 0,
              allAsked: kind === 'kanji' ? kanjiDone(lessonKanji(), words, kanjiOptions(), memory) : lessonDone(kind, kind === 'vocab' ? lessonWords : points, options(), memory),
            }
          },
          next: <NextStep level={level} step={pathStepKey({ kind, lesson, ...(to && { to }) })} back={exitTo} />,
        }}
        renderMissed={(id) => {
          const k = data.kanjiById.get(id) ?? lead?.all.kanji.get(id)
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
