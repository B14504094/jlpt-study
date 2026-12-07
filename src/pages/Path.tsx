import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { parseLevelParam, topicIndex, useOutline, type LevelOutline } from '../data/index.ts'
import type { Level, PathFile, PathStep } from '../data/schema.ts'
import { labelled, useLang, useT, type Key } from '../i18n/index.ts'
import { nextStep, pathStepKey, pathTotals, stepLink, stepProgress, type PathInput } from '../lib/path.ts'
import { useProgress } from '../store/progress.ts'
import { CheckIcon, ChevronRight } from '../components/icons.tsx'
import { Loc } from '../components/Loc.tsx'
import { Card, PageHeader, ProgressBar, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

/** Everything the path needs to know about the learner's progress at a level. */
export function usePathInput(data: LevelOutline): PathInput {
  const cards = useProgress((s) => s.cards)
  const done = useProgress((s) => s.done)
  const passed = useProgress((s) => s.checkpoints[data.level]?.passed ?? false)
  return useMemo(
    () => ({
      level: data.level,
      vocab: data.vocab,
      grammar: data.grammar,
      kanji: data.kanji,
      reading: data.reading,
      listening: data.listening,
      cards,
      done,
      checkpointPassed: passed,
    }),
    [data, cards, done, passed],
  )
}

/** What a step is called: "Vocabulary 3", "Particles", "Reading: short passages"… */
export function StepTitle({ step, data }: { step: PathStep; data: LevelOutline }) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  switch (step.kind) {
    case 'topic':
    {
      // A topic that was renamed or removed must not crash the page.
      const topic = topicIndex.find((x) => x.id === step.topic)
      return topic ? <Loc text={topic.title} /> : <>{step.topic}</>
    }
    case 'vocab':
      return <>{vocabLabel.step(data.level, step.lesson)}</>
    case 'kanji':
      return <>{t('path.kanji', { n: step.lesson })}</>
    case 'grammar': {
      const lesson = data.grammarLessons.find((l) => l.lesson === step.lesson)
      return (
        <>
          {t('path.grammar', { n: step.lesson })}
          {lesson && (
            <>
              {' · '}
              <Loc text={lesson.title} />
            </>
          )}
        </>
      )
    }
    case 'reading':
    case 'listening':
      return <>{t(`path.${step.kind}`, { format: t(`${step.kind}.format.${step.format}` as Key) })}</>
    default:
      return <>{t(`path.${step.kind}` as Key, { level: data.level })}</>
  }
}

function StepRow({ step, data, input, current }: { step: PathStep; data: LevelOutline; input: PathInput; current: boolean }) {
  const t = useT()
  const p = stepProgress(step, input)
  return (
    <Link
      to={stepLink(step, data.level)}
      data-testid={`step-${pathStepKey(step)}`}
      data-complete={p.complete}
      className={`flex items-center gap-3 rounded-2xl border bg-white p-3 hover:border-indigo-300 dark:bg-slate-900 dark:hover:border-indigo-700 ${
        current ? 'border-indigo-500 ring-2 ring-indigo-200 dark:border-indigo-400 dark:ring-indigo-900' : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm ${
          p.complete ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
        }`}
      >
        {p.complete ? (
          <>
            <CheckIcon />
            <span className="sr-only">{t('common.done')}</span>
          </>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{t(`path.kind.${step.kind}` as Key)}</div>
        <div className="truncate font-semibold">
          <StepTitle step={step} data={data} />
        </div>
        {p.total > 1 && <ProgressBar value={p.done} max={p.total} className="mt-1 h-1.5" />}
      </div>
      {p.total > 1 && <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('level.lessonProgress', { n: p.done, m: p.total })}</span>}
      <ChevronRight className="shrink-0 text-slate-400" />
    </Link>
  )
}

export function PathPage() {
  const t = useT()
  const level = parseLevelParam(useParams().level)
  const state = useOutline(level)
  if (!level) return <NotFound />
  return (
    <div>
      <PageHeader title={t('path.title', { level })} back={`/level/${level}`} />
      <Loaded state={state}>{(data) => (data.path ? <PathBody data={data} path={data.path} /> : <NotFound />)}</Loaded>
    </div>
  )
}

function PathBody({ data, path }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const lang = useLang()
  const input = usePathInput(data)
  const next = nextStep(path, input)
  const totals = pathTotals(path, input)
  return (
    <div data-testid="path">
      <p className="-mt-2 mb-3 text-sm text-slate-600 dark:text-slate-300">{t('path.intro')}</p>
      <Card className="mb-5">
        <ProgressBar value={totals.done} max={totals.total} />
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('path.progress', { n: totals.done, m: totals.total })}</p>
        {next ? (
          <Link to={stepLink(path.stages[next.stage].steps[next.step], data.level)} className={btn('primary', 'mt-3 w-full')} data-testid="path-next">
            {labelled(lang, t('path.continue'))}<StepTitle step={path.stages[next.stage].steps[next.step]} data={data} />
          </Link>
        ) : (
          <p className="mt-3 font-semibold text-emerald-700 dark:text-emerald-400">{t('path.complete', { level: data.level })}</p>
        )}
      </Card>
      <ol className="grid grid-cols-1 gap-6">
        {path.stages.map((stage, si) => {
          const done = stage.steps.filter((s) => stepProgress(s, input).complete).length
          return (
            <li key={stage.id} data-testid={`stage-${stage.id}`}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {si + 1}. <Loc text={stage.title} />
                </h2>
                <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('level.lessonProgress', { n: done, m: stage.steps.length })}</span>
              </div>
              <Loc text={stage.about} block className="mb-2 text-sm text-slate-600 dark:text-slate-300" />
              <div className="grid grid-cols-1 gap-2">
                {stage.steps.map((step, ti) => (
                  <StepRow key={pathStepKey(step)} step={step} data={data} input={input} current={next?.stage === si && next.step === ti} />
                ))}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** "Next step" card for the home and level pages. */
export function NextStepCard({ level }: { level: Level }) {
  const state = useOutline(level)
  // While the outline loads the card's space is kept, so the page below does not jump.
  if (state.status === 'loading') return <div aria-hidden="true" className="mt-3 min-h-44 sm:min-h-36" />
  if (state.status !== 'ready' || !state.data.path) return null
  return <NextStepBody data={state.data} path={state.data.path} />
}

function NextStepBody({ data, path }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const lang = useLang()
  const input = usePathInput(data)
  const next = nextStep(path, input)
  const totals = pathTotals(path, input)
  const step = next ? path.stages[next.stage].steps[next.step] : undefined
  return (
    <Card className="mt-3" >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{t('path.title', { level: data.level })}</h2>
        <span className="text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('path.progress', { n: totals.done, m: totals.total })}</span>
      </div>
      <ProgressBar value={totals.done} max={totals.total} className="mt-2" />
      {step && (
        <p className="mt-3 text-sm">
          <span className="text-slate-600 dark:text-slate-400">{labelled(lang, t('path.next'))}</span>
          <span className="font-semibold">
            <StepTitle step={step} data={data} />
          </span>
        </p>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {step && (
          <Link to={stepLink(step, data.level)} className={btn('primary')} data-testid="next-step">
            {t('path.continue')}
          </Link>
        )}
        <Link to={`/path/${data.level}`} className={btn('secondary')} data-testid="path-link">
          {t('path.open')}
        </Link>
      </div>
    </Card>
  )
}
