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
import { sheetLines } from '../lib/sheet.ts'
import { isLearned } from '../lib/srs.ts'
import { readerPath, stepCounts } from '../lib/readerPath.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { CheckIcon, ChevronRight } from '../components/icons.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { Sheet } from '../components/Sheet.tsx'
import { DESKTOP, useMinWidth } from '../components/Shell.tsx'
import { Card, ListRow, Menu, PageHeader, ProgressBar, btn } from '../components/ui.tsx'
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
export function useForgetFinishedSkips(path: PathFile, input: PathInput) {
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

/** What a step is called: "Vocabulary 3", "Particles", "Reading: short passages"… */
export function StepTitle({ step, data }: { step: PathStep; data: Pick<LevelOutline, 'level' | 'grammarLessons'> }) {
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
              {t('quiz.sep')}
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

/** One step on the line: a mark for done, now or still to do, its name, how far it is, and a quiet menu to skip it. */
function StepRow({ step, data, input, place }: { step: PathStep; data: LevelOutline; input: PathInput; place: 'now' | 'next' | undefined }) {
  const t = useT()
  const p = stepState(step, input)
  const titleId = `step-title-${pathStepKey(step)}`
  const state = place === 'now' ? 'now' : p.complete ? (p.skipped ? 'skipped' : 'done') : 'todo'
  return (
    <li className={`step is-${state}`}>
      <Link
        to={stepLink(step, data.level)}
        data-testid={`step-${pathStepKey(step)}`}
        data-complete={p.complete}
        data-skipped={p.skipped}
        aria-current={state === 'now' ? 'step' : undefined}
        className="step-link"
      >
        <span className="step-mark" aria-hidden="true">
          {state === 'done' && <CheckIcon />}
        </span>
        <span id={titleId} className="step-name">
          <StepTitle step={step} data={data} />
          {step.kind === 'review' && (
            <span className="step-sub">
              <ReviewSpan data={data} n={step.n} />
            </span>
          )}
        </span>
        {/* Said once: what the mark shows, or where the learner is. */}
        {state === 'done' ? (
          <span className="sr-only">{t('common.done')}</span>
        ) : state === 'skipped' ? (
          <span className="step-note" data-testid="skipped-label">
            {t('path.skipped')}
          </span>
        ) : (
          <>
            {p.done > 0 && p.total > 1 && (
              <span className="step-note tabular-nums">
                {p.done} / {p.total}
              </span>
            )}
            {place && <span className={`step-note ${place === 'now' ? 'font-bold text-act' : ''}`}>{t(`path.${place}`)}</span>}
          </>
        )}
      </Link>
      {(!p.complete || p.skipped) && <SkipMenu step={step} level={data.level} skipped={p.skipped} describedBy={titleId} />}
    </li>
  )
}

/** Skipping is rare, so it waits behind a button with three dots. */
function SkipMenu({ step, level, skipped, describedBy }: { step: PathStep; level: Level; skipped: boolean; describedBy: string }) {
  const t = useT()
  const skip = useProgress((s) => s.skipStep)
  const unskip = useProgress((s) => s.unskipStep)
  const keys = skipKeys(level, step)
  const key = pathStepKey(step)
  return (
    <Menu label={t('path.menu')} describedBy={describedBy} testid={`menu-${key}`}>
      <button
        type="button"
        aria-describedby={describedBy}
        data-testid={`${skipped ? 'unskip' : 'skip'}-${key}`}
        onClick={() => (skipped ? unskip(...keys) : skip(...keys))}
      >
        {t(skipped ? 'path.unskip' : 'path.skip')}
      </button>
    </Menu>
  )
}

/** The steps the learner skipped, to come back to. */
function SkippedList({ data, steps }: { data: LevelOutline; steps: PathStep[] }) {
  const t = useT()
  const unskip = useProgress((s) => s.unskipStep)
  return (
    <section className="path-extra" data-testid="skipped-steps" aria-labelledby="skipped-steps-title">
      <h2 id="skipped-steps-title" tabIndex={-1} className="scroll-mt-20 font-semibold outline-none">
        {t('path.skippedTitle')} <span className="tabular-nums text-soft">({steps.length})</span>
      </h2>
      <p className="measure mt-1 text-sm text-soft">{t('path.skippedAbout')}</p>
      <ul className="mt-2">
        {steps.map((step) => {
          const id = `skipped-title-${pathStepKey(step)}`
          return (
            <li key={pathStepKey(step)} className="flex items-center gap-3 border-b border-line">
              <Link to={stepLink(step, data.level)} id={id} data-testid={`skipped-${pathStepKey(step)}`} className="flex min-h-12 min-w-0 flex-1 items-center py-1 hover:text-act">
                <span>
                  <StepTitle step={step} data={data} />
                </span>
              </Link>
              <button
                type="button"
                aria-describedby={id}
                data-testid={`unskip-${pathStepKey(step)}`}
                onClick={() => unskip(...skipKeys(data.level, step))}
                className="min-h-11 shrink-0 px-2 text-sm font-semibold text-act hover:underline"
              >
                {t('path.unskip')}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function PathPage() {
  const t = useT()
  const level = parseLevelParam(useParams().level)
  const state = useOutline(level)
  if (!level) return <NotFound />
  return (
    <div>
      <PageHeader title={t('path.title', { level })} back="/" />
      <Loaded state={state}>{(data) => (data.path ? <PathBody data={data} path={data.path} /> : <NotFound />)}</Loaded>
    </div>
  )
}

/** Squares in a row of the sheet: a page of manuscript paper has 20; on a phone they would be too small to read. */
const SHEET_COLS = 20
const PHONE_SHEET_COLS = 14

function PathBody({ data, path: written }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const lang = useLang()
  const path = useLearnerPath(written)
  const reader = useSettings((s) => s.reader)
  const counts = useMemo(() => stepCounts(written), [written])
  const input = usePathInput(data)
  useForgetFinishedSkips(path, input)
  const next = nextStep(path, input)
  const after = next && nextStep(path, input, next)
  const totals = pathTotals(path, input)
  const skipped = skippedSteps(path, input)
  const lines = useMemo(() => sheetLines(path, input, next), [path, input, next?.stage, next?.step])
  // On a computer the whole sheet lies beside the steps; on a phone each stage carries its line of it.
  const desktop = useMinWidth(DESKTOP)
  const tablet = useMinWidth(640)
  // ?stage=… (the sidebar on a computer) opens that stage and scrolls to it.
  const focusStage = useSearchParams()[0].get('stage') ?? undefined
  useEffect(() => {
    if (focusStage) document.getElementById(`stage-${focusStage}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [focusStage])
  const place = (stage: number, step: number) =>
    next?.stage === stage && next.step === step ? ('now' as const) : after?.stage === stage && after.step === step ? ('next' as const) : undefined
  return (
    <div data-testid="path" className="path">
      <div className="path-top">
        <p className="text-soft">
          {t('path.progress', { n: totals.done, m: totals.total })}
          {skipped.length > 0 && (
            <>
              {' ‧ '}
              {/* The list is at the end of the page, so skipping a step does not push the steps down. */}
              <button
                type="button"
                data-testid="skipped-jump"
                className="inline-flex min-h-11 items-center text-act underline underline-offset-2"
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
          <Link to={stepLink(path.stages[next.stage].steps[next.step], data.level)} className={btn('primary', 'mt-3 w-full sm:w-auto')} data-testid="path-next">
            <span>
              {labelled(lang, t('path.continue'))}
              <StepTitle step={path.stages[next.stage].steps[next.step]} data={data} />
            </span>
          </Link>
        ) : (
          <p className="mt-3 text-lg font-semibold">{t('path.complete', { level: data.level })}</p>
        )}
        <About className="mt-1">
          <p>{t('sheet.hint', { level: data.level })}</p>
          <p className="mt-2">{t('path.intro')}</p>
          <p className="mt-2" data-testid="path-steps" data-chinese={counts.chinese} data-other={counts.other}>
            {t('path.profileSteps', { n: totals.total, c: counts.chinese, o: counts.other })}
          </p>
        </About>
      </div>
      <ol className="stages">
        {path.stages.map((stage, si) => (
          <StageView
            key={stage.id}
            n={si + 1}
            stage={stage}
            data={data}
            input={input}
            place={(step) => place(si, step)}
            current={next?.stage === si}
            focus={focusStage === stage.id}
            line={!desktop && lines[si].inks.some((x) => x !== 'todo') ? <Sheet lines={[lines[si]]} cols={tablet ? SHEET_COLS : PHONE_SHEET_COLS} label="" /> : undefined}
          />
        ))}
      </ol>
      {desktop && (
        <aside className="path-sheet" aria-label={t('sheet.title', { level: data.level })}>
          <Sheet lines={lines} cols={SHEET_COLS} label="" />
        </aside>
      )}
      {(skipped.length > 0 || reader === 'other') && (
        <div className="path-more">
          {skipped.length > 0 && <SkippedList data={data} steps={skipped} />}
          {reader === 'other' && <OtherKanji data={data} />}
        </div>
      )}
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
    <section className="path-extra" data-testid="other-kanji" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="font-semibold">
        {t('path.other')} <span className="text-sm font-normal text-soft">{t('path.optional')}</span>
      </h2>
      <p className="measure mt-1 text-sm text-soft">{t('path.otherAbout', { n: all.length, level: data.level })}</p>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold text-act" data-testid="other-kanji-toggle">
        {t(open ? 'path.otherHide' : 'path.otherShow', { n: extraKanjiLessons })}
        <ChevronRight className={open ? 'rotate-90' : ''} />
      </button>
      <ul id={id} hidden={!open} className="border-t border-line">
        {open &&
          Array.from({ length: extraKanjiLessons }, (_, i) => {
            const lesson = kanjiLessons + i + 1
            const items = all.filter((k) => k.lesson === lesson)
            return (
              <li key={lesson}>
                <ListRow
                  to={`/level/${data.level}/kanji/${lesson}`}
                  data-testid={`other-kanji-${i + 1}`}
                  right={<span className="shrink-0 text-sm tabular-nums text-soft">{t('level.lessonProgress', { n: items.filter((k) => isLearned(cards[k.id])).length, m: items.length })}</span>}
                >
                  <span lang="ja" className="block truncate tracking-wider">
                    {items.map((k) => k.char).join(' ')}
                  </span>
                </ListRow>
              </li>
            )
          })}
      </ul>
    </section>
  )
}

/** A short explanation shown on request: a small "About" button that opens it in place. */
function About({ children, className = '' }: { children: ReactNode; className?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="inline-flex min-h-11 items-center gap-1 text-sm text-soft hover:text-ink">
        {t('path.about')}
        <ChevronRight className={open ? 'rotate-90' : ''} />
      </button>
      <div id={id} hidden={!open} className="measure pb-2 text-sm text-soft">
        {children}
      </div>
    </div>
  )
}

/** One stage of the path. The stage the learner is in is open; the others are folded to their title and progress (press to open). */
function StageView({
  n,
  stage,
  data,
  input,
  place,
  current,
  focus,
  line,
}: {
  n: number
  stage: PathFile['stages'][number]
  data: LevelOutline
  input: PathInput
  place: (step: number) => 'now' | 'next' | undefined
  current: boolean
  focus: boolean
  /** The stage's line of the sheet. */
  line?: ReactNode
}) {
  const t = useT()
  const id = useId()
  const done = stage.steps.filter((s) => stepState(s, input).complete).length
  const finished = done === stage.steps.length
  const [open, setOpen] = useState(current || focus)
  useEffect(() => {
    if (current || focus) setOpen(true)
  }, [current, focus])
  return (
    <li id={`stage-${stage.id}`} data-testid={`stage-${stage.id}`} data-finished={finished} className={`stage-item ${finished ? 'is-done' : current ? 'is-now' : ''}`}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="stage-head" data-testid={`stage-toggle-${stage.id}`}>
          <span className="stage-mark" aria-hidden="true">
            {finished ? <CheckIcon /> : n}
          </span>
          <span className="min-w-0 flex-1">
            <span className="sr-only">{t('path.stage', { n })}: </span>
            <Name text={stage.title} />
          </span>
          <span className="stage-count">
            {done} / {stage.steps.length}
          </span>
          <ChevronRight className={`shrink-0 text-soft ${open ? 'rotate-90' : ''}`} />
        </button>
      </h2>
      {line}
      <div id={id} hidden={!open}>
        {open && (
          <>
            <Loc text={stage.about} block className="stage-about" />
            <ol className="steps">
              {stage.steps.map((step, ti) => (
                <StepRow key={pathStepKey(step)} step={step} data={data} input={input} place={place(ti)} />
              ))}
            </ol>
          </>
        )}
      </div>
    </li>
  )
}

/** "Next step" card for the level page. */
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
        <span className="text-xs tabular-nums text-soft">{t('path.progress', { n: totals.done, m: totals.total })}</span>
      </div>
      <ProgressBar value={totals.done} max={totals.total} className="mt-2" />
      {step && (
        <p className="mt-3 text-sm">
          <span className="text-soft">{labelled(lang, t('path.now'))}</span>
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
          {t('path.open', { level: data.level })}
        </Link>
      </div>
    </Card>
  )
}
