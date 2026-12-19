import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { levelInfo, parseLevelParam, topicIndex, useOutline, type LevelOutline } from '../data/index.ts'
import type { Level, PathFile, PathStep } from '../data/schema.ts'
import { labelled, useLang, useT, type Key } from '../i18n/index.ts'
import { conjReference } from '../data/conjugation.ts'
import { CARRY_REVIEWS_KEY } from '../data/movedIds.ts'
import {
  doneKey,
  finishedSkips,
  nextStep,
  pathStepKey,
  pathTotals,
  reviewCovers,
  reviewsToCarry,
  skipKeys,
  skippedSteps,
  stepLink,
  stepState,
  type PathInput,
} from '../lib/path.ts'
import { isLearned } from '../lib/srs.ts'
import { readerPath, stepCounts } from '../lib/readerPath.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { CheckIcon, ChevronRight } from '../components/icons.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { Card, PageHeader, ProgressBar, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

/** The path as the learner's profile shows it (lib/readerPath.ts): shorter kanji steps for readers of Chinese. */
export function useLearnerPath(path: PathFile): PathFile
export function useLearnerPath(path: PathFile | null): PathFile | null
export function useLearnerPath(path: PathFile | null): PathFile | null {
  const reader = useSettings((s) => s.reader)
  return useMemo(() => (path ? readerPath(path, reader) : null), [path, reader])
}

/** Everything the path needs to know about the learner's progress at a level. */
export function usePathInput(data: LevelOutline): PathInput {
  const cards = useProgress((s) => s.cards)
  const done = useProgress((s) => s.done)
  const passed = useProgress((s) => s.checkpoints[data.level]?.passed ?? false)
  const skipped = useProgress((s) => s.skipped)
  const input = useMemo(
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
  useCarryReviews(data, input)
  return input
}

/**
 * Saves made before the review steps existed (data/movedIds.ts) carry a marker per level: the first time that
 * level's path is shown, the reviews before the learner's furthest step count as done, and the marker goes.
 */
function useCarryReviews(data: LevelOutline, input: PathInput) {
  const pending = useProgress((s) => CARRY_REVIEWS_KEY(data.level) in s.done)
  const settle = useProgress((s) => s.settleSteps)
  useEffect(() => {
    if (!pending || !data.path) return
    settle(
      reviewsToCarry(data.path, input).map((n) => doneKey.review(data.level, n)),
      [CARRY_REVIEWS_KEY(data.level)],
    )
  }, [pending, data, input, settle])
}

/** A skipped step the learner has since finished for real loses its skip (and its "Skipped" label for good). */
function useForgetFinishedSkips(path: PathFile, input: PathInput) {
  const unskip = useProgress((s) => s.unskipStep)
  const stale = finishedSkips(path, input).join('\n')
  useEffect(() => {
    if (stale) unskip(...stale.split('\n'))
  }, [stale, unskip])
}

/** "Review · 9 steps" above a review step's title. */
function ReviewSpan({ data, n }: { data: LevelOutline; n: number }) {
  const t = useT()
  const path = useLearnerPath(data.path)
  const covers = path ? reviewCovers(path, n).length : 0
  return <span>{t('path.reviewCovers', { n: covers })}</span>
}

/** "Skip" / "Unskip" on a step that is not finished for real. */
function SkipButton({ step, level, skipped, describedBy }: { step: PathStep; level: Level; skipped: boolean; describedBy: string }) {
  const t = useT()
  const skip = useProgress((s) => s.skipStep)
  const unskip = useProgress((s) => s.unskipStep)
  const keys = skipKeys(level, step)
  return (
    <button
      type="button"
      // Smaller than btn(): one sits on every step. Still 44 px tall for a finger.
      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
      aria-describedby={describedBy}
      data-testid={`${skipped ? 'unskip' : 'skip'}-${pathStepKey(step)}`}
      onClick={() => (skipped ? unskip(...keys) : skip(...keys))}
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
      return topic ? <Name text={topic.title} /> : <>{step.topic}</>
    }
    case 'vocab':
      return <>{vocabLabel.step(data.level, step.lesson)}</>
    case 'kanji':
      if (step.read) return <>{t('path.kanjiDiffers', { n: step.set! })}</>
      return <>{kanjiStepName(t, data.level, step.lesson)}</>
    case 'grammar': {
      const lesson = data.grammarLessons.find((l) => l.lesson === step.lesson)
      return (
        <>
          {t('path.grammar', { n: step.lesson })}
          {lesson && (
            <>
              {' · '}
              <Name text={lesson.title} />
            </>
          )}
        </>
      )
    }
    case 'reading':
    case 'listening':
      return <>{t(`path.${step.kind}`, { format: t(`${step.kind}.format.${step.format}` as Key) })}</>
    case 'conjugation': {
      const lesson = step.lesson && conjReference.lessons.find((l) => l.id === step.lesson)
      return lesson ? <Name text={lesson.title} /> : <>{t('path.conjugation')}</>
    }
    case 'review':
      return <>{t('path.review', { n: step.n })}</>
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
      className={`surface flex items-center gap-2 rounded-2xl pr-2 hover:border-indigo-300 dark:hover:border-indigo-700 ${
        current ? 'border-indigo-500! ring-2 ring-indigo-200 dark:border-indigo-400! dark:ring-indigo-900' : ''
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
          {(p.skipped || step.kind === 'topic' || (step.kind === 'conjugation' && step.lesson) || step.kind === 'review') && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              {p.skipped && <SkippedLabel />}
              {(step.kind === 'topic' || step.kind === 'conjugation') && <span>{t(`path.kind.${step.kind}`)}</span>}
              {step.kind === 'review' && <ReviewSpan data={data} n={step.n} />}
            </div>
          )}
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

function PathBody({ data, path: written }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const lang = useLang()
  const path = useLearnerPath(written)
  const reader = useSettings((s) => s.reader)
  const counts = useMemo(() => stepCounts(written), [written])
  const input = usePathInput(data)
  useForgetFinishedSkips(path, input)
  const next = nextStep(path, input)
  const totals = pathTotals(path, input)
  const skipped = skippedSteps(path, input)
  // ?stage=… (the sidebar on a computer) opens that stage and scrolls to it.
  const focusStage = useSearchParams()[0].get('stage') ?? undefined
  useEffect(() => {
    if (focusStage) document.getElementById(`stage-${focusStage}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [focusStage])
  return (
    <div data-testid="path">
      <Card className="mb-5">
        <About className="-mt-1 mb-2">{t('path.intro')}</About>
        <ProgressBar value={totals.done} max={totals.total} />
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300" data-testid="path-steps" data-chinese={counts.chinese} data-other={counts.other}>
          {t('path.profileSteps', { n: totals.total, c: counts.chinese, o: counts.other })}
        </p>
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
        {path.stages.map((stage, si) => (
          <StageView key={stage.id} n={si + 1} stage={stage} data={data} input={input} current={next?.stage === si ? next.step : undefined} focus={focusStage === stage.id} />
        ))}
      </ol>
      {reader === 'other' && <OtherKanji data={data} />}
      {skipped.length > 0 && <SkippedList data={data} steps={skipped} />}
    </div>
  )
}

/** "Kanji 3", or "Other kanji 2" for an optional lesson after the path's. */
export function kanjiStepName(t: ReturnType<typeof useT>, level: Level, lesson: number): string {
  const last = levelInfo(level).kanjiLessons
  return lesson > last ? t('path.kanjiOther', { n: lesson - last }) : t('path.kanji', { n: lesson })
}

/** After the path: the kanji no word in the app uses, in lessons that no step or test needs. Folded at first. */
function OtherKanji({ data }: { data: LevelOutline }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  const [open, setOpen] = useState(false)
  const id = useId()
  const { kanjiLessons, extraKanjiLessons } = levelInfo(data.level)
  if (extraKanjiLessons === 0) return null
  const all = data.kanji.filter((k) => k.lesson > kanjiLessons)
  return (
    <Card className="mt-6">
      <section data-testid="other-kanji" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`} className="font-semibold">
          {t('path.other')} <span className="text-sm font-normal text-slate-600 dark:text-slate-400">{t('path.optional')}</span>
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('path.otherAbout', { n: all.length, level: data.level })}</p>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={btn('secondary', 'mt-3')} data-testid="other-kanji-toggle">
          {t(open ? 'path.otherHide' : 'path.otherShow', { n: extraKanjiLessons })}
        </button>
        <ul id={id} hidden={!open} className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
          {open &&
            Array.from({ length: extraKanjiLessons }, (_, i) => {
              const lesson = kanjiLessons + i + 1
              const items = all.filter((k) => k.lesson === lesson)
              return (
                <li key={lesson}>
                  <Link
                    to={`/level/${data.level}/kanji/${lesson}`}
                    data-testid={`other-kanji-${i + 1}`}
                    className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 hover:border-indigo-300 dark:border-slate-700 dark:hover:border-indigo-700"
                  >
                    <span lang="ja" className="min-w-0 flex-1 truncate tracking-wider">
                      {items.map((k) => k.char).join(' ')}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {t('level.lessonProgress', { n: items.filter((k) => isLearned(cards[k.id])).length, m: items.length })}
                    </span>
                  </Link>
                </li>
              )
            })}
        </ul>
      </section>
    </Card>
  )
}

/** A short explanation shown on request: a small "About" button that opens it in place. */
function About({ children, className = '' }: { children: ReactNode; className?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        {t('path.about')}
        <ChevronRight className={`h-4 w-4 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      <div id={id} hidden={!open} className="text-sm text-slate-600 dark:text-slate-300">
        {children}
      </div>
    </div>
  )
}

/**
 * One stage of the path. A finished stage is folded to its title and progress (tap to open it); the stage
 * the learner is in shows what it is about, the others keep that behind "About".
 */
function StageView({
  n,
  stage,
  data,
  input,
  current,
  focus,
}: {
  n: number
  stage: PathFile['stages'][number]
  data: LevelOutline
  input: PathInput
  /** Index of the next step when it is in this stage. */
  current: number | undefined
  focus: boolean
}) {
  const t = useT()
  const done = stage.steps.filter((s) => stepState(s, input).complete).length
  const finished = done === stage.steps.length
  const [open, setOpen] = useState(!finished || focus)
  useEffect(() => {
    if (focus) setOpen(true)
  }, [focus])
  const head = (
    <>
      <h2 className="min-w-0 flex-1 text-lg font-bold">
        {n}. <Name text={stage.title} />
      </h2>
      {finished ? (
        <CheckIcon className="shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : null}
      <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('level.lessonProgress', { n: done, m: stage.steps.length })}</span>
    </>
  )
  return (
    <li id={`stage-${stage.id}`} data-testid={`stage-${stage.id}`} data-finished={finished} className="scroll-mt-20">
      {finished ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 rounded-xl py-1 text-left"
          data-testid={`stage-toggle-${stage.id}`}
        >
          <ChevronRight className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-90' : ''}`} />
          {head}
        </button>
      ) : (
        <div className="flex items-baseline gap-2">{head}</div>
      )}
      {open && (
        <>
          {current !== undefined ? (
            <Loc text={stage.about} block className="mb-2 text-sm text-slate-600 dark:text-slate-300" />
          ) : (
            <About className="mb-1">
              <Loc text={stage.about} block />
            </About>
          )}
          <div className="mt-1 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {stage.steps.map((step, ti) => (
              <StepRow key={pathStepKey(step)} step={step} data={data} input={input} current={current === ti} />
            ))}
          </div>
        </>
      )}
    </li>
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

function NextStepBody({ data, path: written }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const lang = useLang()
  const path = useLearnerPath(written)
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

/** A level's progress as its study path's: steps done of all steps, as a bar and a percentage. */
export function LevelPathProgress({ level }: { level: Level }) {
  const state = useOutline(level)
  if (state.status !== 'ready' || !state.data.path) return <div className="mt-3 h-[1.875rem]" aria-hidden="true" />
  return <LevelPathBar data={state.data} path={state.data.path} />
}

function LevelPathBar({ data, path: written }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const path = useLearnerPath(written)
  const input = usePathInput(data)
  const { done, total } = pathTotals(path, input)
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="mt-3" data-testid={`level-progress-${data.level}`} data-done={done} data-total={total}>
      <ProgressBar value={done} max={total} />
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('home.pathProgress', { n: done, m: total, pct })}</p>
    </div>
  )
}
