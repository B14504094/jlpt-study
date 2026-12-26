import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { loadGuide, loadLevel, parseLevelParam, useLoad, type LevelData } from '../data/index.ts'
import { loadOptions } from '../data/options.ts'
import { ITEM_TYPES, type Guide, type Level } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { buildMock, scoreMock, testSectionOf, type GuideLevel, type MockScore, type MockSection } from '../lib/mock.ts'
import { doneKey } from '../lib/path.ts'
import { isKnownItem } from '../lib/questions.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { allowNextLeave, useLeaveGuard } from '../components/leaveGuard.ts'
import { useForgetRoute, useResumable } from '../lib/resume.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import type { ChoiceQuestion } from '../lib/types.ts'
import { seenTexts } from '../lib/seenTexts.ts'
import { useAsked } from '../store/asked.ts'
import { useProgress } from '../store/progress.ts'
import { CheckIcon } from '../components/icons.tsx'
import { LangText } from '../components/Loc.tsx'
import { Test, type Answers } from '../components/Test.tsx'
import { Button, Chip, EmptyState, PageHeader, Part, ProgressBar, Result, ShortPage, btn } from '../components/ui.tsx'
import { AnswerReview } from './Checkpoint.tsx'
import { Loaded, NotFound, useStart } from './common.tsx'
import { StepNav } from './StepNav.tsx'

export function MockPage() {
  const level = parseLevelParam(useParams().level)
  const state = useLoad(level, () => Promise.all([loadLevel(level!, { vocab: 'all', grammar: 'all', checkpoint: true, reading: true, listening: true, exams: true }), loadGuide()]).then(([data, guide]) => ({ data, guide })))
  if (!level) return <NotFound />
  return <Loaded state={state}>{({ data, guide }) => <MockBody key={level} data={data} guide={guide} />}</Loaded>
}

interface Run {
  seed: number
  sections: MockSection[]
  /** Index of the section being taken; equal to sections.length when finished. */
  at: number
  answers: Map<string, number | null>
  /** Between two sections. */
  pause: boolean
}

// The answers map is stored as entries so the run can be resumed after a reload.
const RUN_CODEC = {
  save: (r: Run | null) => r && { ...r, answers: [...r.answers] },
  load: (raw: unknown) => {
    const r = raw as Omit<Run, 'answers'> & { answers: [string, number | null][] }
    return { ...r, answers: new Map(r.answers) }
  },
}

const questionsOf = (s: MockSection): ChoiceQuestion[] => s.parts.flatMap((p) => p.questions)

function MockBody({ data, guide }: { data: LevelData; guide: Guide }) {
  const t = useT()
  const level = data.level
  const info = guide.levels.find((l) => l.level === level)!
  const markDone = useProgress((s) => s.markDone)
  const best = useProgress((s) => s.done[doneKey.mock(level)])
  const [run, setRun] = useResumable<Run | null>('run', null, RUN_CODEC)
  const title = t('mock.title', { level })
  const back = `/level/${level}`
  const lang = useLang()
  const hasVoice = useJapaneseVoice()
  const navigate = useNavigate()
  const forgetRoute = useForgetRoute()
  // The whole run is one exam: ask before leaving it in a section or between sections.
  useLeaveGuard(run !== null && run.at < run.sections.length, t('checkpoint.quitConfirm'))

  const { start, busy, error } = useStart(async () => {
    const seed = randomSeed()
    await loadOptions([...data.vocab, ...data.grammar])
    const sections = buildMock(data, info, mulberry32(seed), seenTexts(useAsked.getState().texts, useProgress.getState().done)).filter((s) => s.parts.length > 0)
    setRun({ seed, sections, at: 0, answers: new Map(), pause: false })
    window.scrollTo(0, 0)
  })

  if (data.vocab.length === 0) {
    return (
      <>
        <PageHeader title={title} back={back} />
        <EmptyState>
          <p>{t('mock.unavailable')}</p>
        </EmptyState>
      </>
    )
  }

  if (run && run.at >= run.sections.length) {
    const all = run.sections.flatMap(questionsOf)
    const score = scoreMock(level, info, all, run.answers)
    return <MockResult data={data} title={title} questions={all} answers={all.map((q) => run.answers.get(q.qid) ?? null)} score={score} onRetake={start} />
  }

  if (run && run.pause) {
    const nextSection = run.sections[run.at]
    return (
      <>
        <PageHeader title={title} />
        <div className="border-y border-line py-10">
          <p className="text-title font-bold">{t('mock.sectionDone')}</p>
          <p className="mt-2 text-soft">
            {t('mock.nextSection', { name: t(`testSection.${nextSection.id}` as Key), n: nextSection.minutes })}
          </p>
          <div className="actions">
          <Button onClick={() => setRun({ ...run, pause: false })} data-testid="mock-continue">
            {t('mock.startSection')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (!window.confirm(t('checkpoint.quitConfirm'))) return
              forgetRoute()
              allowNextLeave()
              navigate(back)
            }}
          >
            {t('practice.quit')}
          </Button>
          </div>
        </div>
      </>
    )
  }

  if (run) {
    const section = run.sections[run.at]
    const questions = questionsOf(section)
    return (
      <>
        <PageHeader title={`${title}${t('quiz.sep')}${t(`testSection.${section.id}` as Key)}`} />
        <Test
          key={`${run.seed}-${run.at}`}
          questions={questions}
          minutes={section.minutes}
          quitTo={back}
          guard={false}
          onFinish={(answers: Answers) => {
            const map = new Map(run.answers)
            questions.forEach((q, i) => map.set(q.qid, answers[i]))
            const at = run.at + 1
            if (at >= run.sections.length) {
              const all = run.sections.flatMap(questionsOf)
              const score = scoreMock(level, info, all, map)
              markDone(doneKey.mock(level), Math.round((score.total.score / score.total.max) * 100))
              useProgress.getState().studied(level)
            }
            setRun({ ...run, answers: map, at, pause: at < run.sections.length })
            window.scrollTo(0, 0)
          }}
        />
      </>
    )
  }

  return (
    <ShortPage>
      <PageHeader title={title} back={back} />
      <div className="measure">
        <p>{t('mock.intro', { level })}</p>
        <MockPlan info={info} level={level} />
        <p className="mt-3 text-sm text-soft">{t('mock.note')}</p>
        {!hasVoice && (
          <p className="mt-2 text-sm text-ink" data-testid="mock-no-voice">
            <LangText lang={lang}>{t('listen.noVoice')}</LangText>
          </p>
        )}
        {best && <p className="mt-2 text-sm text-soft">{t('mock.best', { n: best.score ?? 0 })}</p>}
        <Link to={`/guide/${level}`} className="mt-1 inline-flex min-h-11 items-center text-act underline underline-offset-2">
          {t('guide.title', { level })}
        </Link>
        {error}
        <div className="start-bar">
          <p>{t('guide.min', { n: info.sections.reduce((n, s) => n + s.minutes, 0) })}</p>
          <Button onClick={start} disabled={busy} data-testid="mock-start">
            {t('mock.start')}
          </Button>
        </div>
      </div>
      <StepNav level={level} step="mock" />
    </ShortPage>
  )
}

function MockPlan({ info, level }: { info: GuideLevel; level: Level }) {
  const t = useT()
  return (
    <ol className="mt-5 divide-y divide-line border-y border-line" data-testid="mock-plan">
      {info.sections.map((s, i) => (
        <li key={s.id} className="py-3">
          <p className="font-semibold">
            {i + 1}. {t(`testSection.${s.id}` as Key)}
            {t('quiz.sep')}
            {t('guide.min', { n: s.minutes })}
          </p>
          <ul className="run-in mt-1 text-soft">
            {ITEM_TYPES.filter((it) => info.mock[it] && testSectionOf(level, it) === s.id).map((it) => (
              <li key={it}>
                {/* A wrapped label keeps its count in one piece. */}
                {t(`item.${it}` as Key)} <span className="whitespace-nowrap">× {info.mock[it]}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

function MockResult({
  data,
  title,
  questions,
  answers,
  score,
  onRetake,
}: {
  data: LevelData
  title: string
  questions: ChoiceQuestion[]
  answers: Answers
  score: MockScore
  onRetake: () => void
}) {
  const t = useT()
  const addMistakes = useProgress((s) => s.addMistakes)
  const [added, setAdded] = useState(false)
  const level: Level = data.level
  const weak = score.weakIds.filter((id) => isKnownItem(id, { vocab: data.vocabById, grammar: data.grammarById, kanji: data.kanjiById }))

  return (
    <div data-testid="mock-result" data-passed={score.passed}>
      <PageHeader title={title} back={`/level/${level}`} />
      <Result
        title={t(score.passed ? 'mock.pass' : 'mock.fail')}
        value={score.total.score}
        buddy={{ score: Math.round((100 * score.total.score) / score.total.max), passed: score.passed ? 'test' : undefined }}
        of={score.total.max}
        valueProps={{ 'data-testid': 'mock-total' }}
        note={t('mock.passMark', { n: score.total.pass })}
        actions={
          <>
            <Link to={`/level/${level}`} className={btn('primary')}>
              {t('checkpoint.result.toLevel', { level })}
            </Link>
            <Button variant="secondary" onClick={onRetake}>
              {t('checkpoint.result.retake')}
            </Button>
          </>
        }
      >
        <p className="measure mt-2 text-xs text-soft">{t('mock.estimate')}</p>
      </Result>

      <Part title={t('mock.bySection')}>
      <div className="grid gap-4">
        {score.sections.map((s) => (
          <div key={s.id} data-testid={`mock-section-${s.id}`}>
            <div className="mb-1 flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-2">
              <span className="font-semibold">{t(`scoringSection.${s.id}` as Key)}</span>
              <span className="flex items-center gap-2 tabular-nums">
                <span className="whitespace-nowrap">
                  {s.score} / {s.max}
                </span>
                <Chip className={s.passed ? 'bg-good-wash text-good' : 'bg-bad-wash text-bad'}>
                  {t(s.passed ? 'mock.sectionPass' : 'mock.sectionFail', { n: s.pass })}
                </Chip>
              </span>
            </div>
            <ProgressBar value={s.score} max={s.max} />
            <p className="mt-1 text-xs text-soft">{t('practice.summary.score', { correct: s.correct, total: s.total })}</p>
          </div>
        ))}
      </div>
      </Part>

      <Part title={t('mock.byType')}>
      <table className="w-full max-w-2xl">
          <tbody>
            {score.parts.map((p) => (
              <tr key={p.itemType} className="border-b border-line last:border-0">
                <td className="py-2 pr-4">
                  {t(`item.${p.itemType}` as Key)}
                  {/* The same type name can sit in two sections (reading and listening): say which. */}
                  {score.parts.filter((q) => t(`item.${q.itemType}` as Key) === t(`item.${p.itemType}` as Key)).length > 1 && (
                    <span className="block text-xs text-soft">{t(`testSection.${testSectionOf(level, p.itemType)}` as Key)}</span>
                  )}
                </td>
                <td className="whitespace-nowrap py-2 text-right align-top tabular-nums">
                  {p.correct} / {p.total}
                </td>
              </tr>
            ))}
          </tbody>
      </table>
      </Part>

      {weak.length > 0 && (
        <Button
          variant="secondary"
          className="mt-4 w-full sm:w-auto"
          disabled={added}
          onClick={() => {
            addMistakes(weak)
            setAdded(true)
          }}
        >
          {added ? (
            <>
              <CheckIcon /> {t('checkpoint.result.added')}
            </>
          ) : (
            t('mock.addMistakes', { n: weak.length })
          )}
        </Button>
      )}

      <AnswerReview questions={questions} answers={answers} />
      <StepNav level={level} step="mock" />
    </div>
  )
}
