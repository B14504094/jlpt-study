import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { parseLevelParam, topicIndex, useOutline, type LevelOutline } from '../data/index.ts'
import type { Level, PathFile, PathStep } from '../data/schema.ts'
import { labelled, useLang, useT, type Key } from '../i18n/index.ts'
import { finishedSkips, nextStep, pathStepKey, pathTotals, skipKey, skippedSteps, stepLink, stepState, type PathInput } from '../lib/path.ts'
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
  const skipped = useProgress((s) => s.skipped)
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
      skipped,
    }),
    [data, cards, done, passed, skipped],
  )
}

/** A skipped step the learner has since finished for real loses its skip (and its "Skipped" label for good). */
function useForgetFinishedSkips(path: PathFile, input: PathInput) {
  const unskip = useProgress((s) => s.unskipStep)
  const stale = finishedSkips(path, input).join('\n')
  useEffect(() => {
    if (stale) unskip(...stale.split('\n'))
  }, [stale, unskip])
}

/** "Skip" / "Unskip" on a step that is not finished for real. */
function SkipButton({ step, level, skipped, describedBy }: { step: PathStep; level: Level; skipped: boolean; describedBy: string }) {
  const t = useT()
  const skip = useProgress((s) => s.skipStep)
  const unskip = useProgress((s) => s.unskipStep)
  const key = skipKey(level, step)
  return (
    <button
      type="button"
      // Smaller than btn(): one sits on every step. Still 44 px tall for a finger.
      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      aria-describedby={describedBy}
      data-testid={`${skipped ? 'unskip' : 'skip'}-${pathStepKey(step)}`}
      onClick={() => (skipped ? unskip(key) : skip(key))}
    >
      {t(skipped ? 'path.unskip' : 'path.skip')}
    </button>
  )
}

/** Small "Skipped" label beside a skipped step's tick. */
function SkippedLabel() {
  const t = useT()
  return (
    <span data-testid="skipped-label" className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold normal-case tracking-normal text-amber-800 dark:bg-amber-950 dark:text-amber-300">
      {t('path.skipped')}
    </span>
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
  const p = stepState(step, input)
  const titleId = `step-title-${pathStepKey(step)}`
  return (
    <div
      className={`flex items-center gap-2 rounded-2xl border bg-white pr-3 hover:border-indigo-300 dark:bg-slate-900 dark:hover:border-indigo-700 ${
        current ? 'border-indigo-500 ring-2 ring-indigo-200 dark:border-indigo-400 dark:ring-indigo-900' : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <Link
        to={stepLink(step, data.level)}
        data-testid={`step-${pathStepKey(step)}`}
        data-complete={p.complete}
        data-skipped={p.skipped}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3"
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
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            {p.skipped && <SkippedLabel />}
            <span>{t(`path.kind.${step.kind}` as Key)}</span>
          </div>
          <div id={titleId} className="truncate font-semibold">
            <StepTitle step={step} data={data} />
          </div>
          {p.total > 1 && <ProgressBar value={p.done} max={p.total} className="mt-1 h-1.5" />}
        </div>
        {p.total > 1 && <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('level.lessonProgress', { n: p.done, m: p.total })}</span>}
        <ChevronRight className="shrink-0 text-slate-400" />
      </Link>
      {(!p.complete || p.skipped) && <SkipButton step={step} level={data.level} skipped={p.skipped} describedBy={titleId} />}
    </div>
  )
}

/** The steps the learner skipped, to come back to. */
function SkippedList({ data, steps }: { data: LevelOutline; steps: PathStep[] }) {
  const t = useT()
  return (
    <Card className="mt-6">
      <section data-testid="skipped-steps" aria-labelledby="skipped-steps-title">
        <h2 id="skipped-steps-title" tabIndex={-1} className="scroll-mt-20 font-semibold outline-none">
          {t('path.skippedTitle')} <span className="tabular-nums text-slate-600 dark:text-slate-400">({steps.length})</span>
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('path.skippedAbout')}</p>
        <ul className="mt-3 grid grid-cols-1 gap-2">
          {steps.map((step) => {
            const id = `skipped-title-${pathStepKey(step)}`
            return (
              <li key={pathStepKey(step)} className="flex items-center gap-2">
                <Link
                  to={stepLink(step, data.level)}
                  id={id}
                  data-testid={`skipped-${pathStepKey(step)}`}
                  className="min-w-0 flex-1 truncate font-medium text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300"
                >
                  <StepTitle step={step} data={data} />
                </Link>
                <SkipButton step={step} level={data.level} skipped describedBy={id} />
              </li>
            )
          })}
        </ul>
      </section>
    </Card>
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
  useForgetFinishedSkips(path, input)
  const next = nextStep(path, input)
  const totals = pathTotals(path, input)
  const skipped = skippedSteps(path, input)
  return (
    <div data-testid="path">
      <p className="-mt-2 mb-3 text-sm text-slate-600 dark:text-slate-300">{t('path.intro')}</p>
      <Card className="mb-5">
        <ProgressBar value={totals.done} max={totals.total} />
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {t('path.progress', { n: totals.done, m: totals.total })}
          {skipped.length > 0 && (
            <>
              {' · '}
              {/* The list is at the end of the page, so skipping a step does not push the steps down. */}
              <button
                type="button"
                data-testid="skipped-jump"
                className="font-medium text-indigo-700 underline underline-offset-2 dark:text-indigo-300"
                onClick={() => {
                  const heading = document.getElementById('skipped-steps-title')
                  // A smooth scroll over the whole path is slow (and stalls in some webviews): jump.
                  heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
                  heading?.focus({ preventScroll: true })
                }}
              >
                {t('path.skippedCount', { n: skipped.length })}
              </button>
            </>
          )}
        </p>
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
          const done = stage.steps.filter((s) => stepState(s, input).complete).length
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
      {skipped.length > 0 && <SkippedList data={data} steps={skipped} />}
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
  useForgetFinishedSkips(path, input)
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
