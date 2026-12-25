import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { hasContent, goneIds, useOutline, type LevelOutline } from '../data/index.ts'
import { LEVELS, type Level, type PathFile, type PathStep } from '../data/schema.ts'
import { useT, type Key } from '../i18n/index.ts'
import { homeLevel } from '../lib/homeLevel.ts'
import { nextStep, pathStepKey, stepLink, stepState, type PathInput } from '../lib/path.ts'
import { stageInks } from '../lib/sheet.ts'
import { dayNumber, dueIds, isLearned } from '../lib/srs.ts'
import { currentStreak } from '../lib/streak.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { useQuizRuns } from '../store/quizRuns.ts'
import { CheckIcon, ChevronRight, LockIcon } from '../components/icons.tsx'
import { Name } from '../components/Loc.tsx'
import { StickersLink, WithBuddy } from '../components/Buddy.tsx'
import { PersistTip } from '../components/PersistTip.tsx'
import { ResumeQuizCard } from '../components/ResumeQuiz.tsx'
import { Sheet } from '../components/Sheet.tsx'
import { DESKTOP, useMinWidth } from '../components/Shell.tsx'
import { btn } from '../components/ui.tsx'
import { useIsUnlocked } from './common.tsx'
import { StepTitle, useForgetFinishedSkips, useLearnerPath, usePathInput } from './Path.tsx'

/** Home: the next step of the study path, then the reviews due, then where the learner is on the path. */
export function HomePage() {
  const t = useT()
  const due = dueIds(
    useProgress((s) => s.cards),
    dayNumber(),
    goneIds(useSettings((s) => s.reader)),
  ).length
  const resume = useQuizRuns((s) => s.runs.length > 0)
  const level = useProgress(homeLevel)
  return (
    <div className="home">
      <h1 className="sr-only">{t('app.name')}</h1>
      {level && (
        <OnPath
          level={level}
          side={
            (due > 0 || resume) && (
              <div className="home-side">
                {due > 0 && (
                  <section className="home-due" data-testid="stat-due">
                    <p>
                      <strong>{due}</strong> {t('home.dueCount', { n: due })}
                    </p>
                    <Link to="/review" className={btn('secondary')}>
                      {t('home.reviewNow')}
                    </Link>
                  </section>
                )}
                <ResumeQuizCard />
              </div>
            )
          }
        />
      )}
      <PersistTip />
      <div className="home-foot">
        <Levels current={level} />
        {level === 'N5' && (
          <p className="mt-3 text-soft">
            {t('home.placement.title')}{' '}
            <Link to="/placement" className="inline-flex min-h-11 items-center font-semibold text-act hover:underline" data-testid="placement-link">
              {t('home.placement.cta')}
            </Link>
          </p>
        )}
        <Stats />
      </div>
    </div>
  )
}

function OnPath({ level, side }: { level: Level; side: ReactNode }) {
  const state = useOutline(level)
  // While the outline loads its space is kept, so the page below does not jump.
  if (state.status === 'loading')
    return (
      <>
        <div aria-hidden="true" className="home-next min-h-72" />
        {side}
        <div aria-hidden="true" className="home-list min-h-72" />
      </>
    )
  if (state.status !== 'ready' || !state.data.path) return side
  return <OnPathBody data={state.data} path={state.data.path} side={side} />
}

/** What the button of the next step says: what happens after the press. */
export function stepAction(step: PathStep, started: boolean): Key {
  switch (step.kind) {
    case 'review':
      return 'home.go.review'
    case 'guide':
      return 'home.go.guide'
    case 'checkpoint':
    case 'mock':
      return 'home.go.test'
    case 'reading':
    case 'listening':
      return started ? 'home.go.practiceOn' : 'home.go.practice'
    default:
      return started ? 'home.go.lessonOn' : 'home.go.lesson'
  }
}

function OnPathBody({ data, path: written, side }: { data: LevelOutline; path: PathFile; side: ReactNode }) {
  const t = useT()
  const path = useLearnerPath(written)
  const input = usePathInput(data)
  useForgetFinishedSkips(path, input)
  const desktop = useMinWidth(DESKTOP)
  const tablet = useMinWidth(640)
  const next = nextStep(path, input)
  const passed = useProgress((s) => s.checkpoints[data.level]?.passed ?? false)
  if (!next)
    return (
      <>
        <section className="home-next">
          <WithBuddy moment={{ at: 'home', level: data.level, complete: true }} line="above">
            <h2 className="home-step">{t('path.complete', { level: data.level })}</h2>
          </WithBuddy>
          {passed ? (
            <Link to={`/path/${data.level}`} className={btn('primary', 'home-go')} data-testid="path-link">
              {t('home.readSheet')}
            </Link>
          ) : (
            <Link to={`/checkpoint/${data.level}`} className={btn('primary', 'home-go')} data-testid="next-step">
              {t('home.go.test')}
            </Link>
          )}
          <StickersLink />
        </section>
        {side}
      </>
    )
  const stage = path.stages[next.stage]
  const step = stage.steps[next.step]
  const inks = stageInks(stage, input, next.step)
  const done = inks.filter((x) => x === 'done' || x === 'skipped').length
  const all = path.stages.flatMap((s) => s.steps)
  const now = all.indexOf(step)
  return (
    <>
      <section className="home-next">
        <p className="home-stage">
          <span>
            {t('path.stage', { n: next.stage + 1 })} ‧ <Name text={stage.title} />
          </span>
          <span className="tabular-nums">
            {done} / {stage.steps.length}
          </span>
        </p>
        <Sheet lines={[{ text: stage.sheet, inks }]} cols={desktop ? 16 : tablet ? 14 : 10} label={t('sheet.progress', { n: done, m: stage.steps.length })} />
        {/* The first visit: what the squares are. */}
        {now === 0 && <p className="home-hint">{t('sheet.hint', { level: data.level })}</p>}
        <WithBuddy moment={{ at: 'home', level: data.level, complete: false }} line="above">
          <h2 className="home-step">
            <StepTitle step={step} data={data} />
          </h2>
        </WithBuddy>
        <Link to={stepLink(step, data.level)} className={btn('primary', 'home-go')} data-testid="next-step">
          {t(stepAction(step, stepState(step, input).done > 0))}
        </Link>
      </section>
      {side}
      <section className="home-list" aria-label={t('path.title', { level: data.level })}>
        <ol>
          {[now - 2, now - 1, now, now + 1, now + 2].flatMap((i) =>
            all[i] ? [<Near key={pathStepKey(all[i])} step={all[i]} data={data} input={input} at={i - now} />] : [],
          )}
        </ol>
        <Link to={`/path/${data.level}`} className="home-all" data-testid="path-link">
          {t('path.open', { level: data.level })}
          <ChevronRight />
        </Link>
        <StickersLink />
      </section>
    </>
  )
}

/** A step around the next one: before it with what became of it, then "Now", then "Next". */
function Near({ step, data, input, at }: { step: PathStep; data: LevelOutline; input: PathInput; at: number }) {
  const t = useT()
  const s = stepState(step, input)
  const done = at !== 0 && s.complete
  return (
    <li className={at === 0 ? 'near-now' : done ? 'near-done' : undefined} data-far={at === -2 || undefined}>
      <Link to={stepLink(step, data.level)} aria-current={at === 0 ? 'step' : undefined}>
        <span className="near-mark">
          {done ? (
            s.skipped ? (
              t('path.skipped')
            ) : (
              <>
                <CheckIcon />
                <span className="sr-only">{t('common.done')}</span>
              </>
            )
          ) : at === 0 ? (
            t('path.now')
          ) : at === 1 ? (
            t('path.next')
          ) : null}
        </span>
        <span className="near-title">
          <StepTitle step={step} data={data} />
        </span>
        {!done && s.done > 0 && (
          <span className="near-count">
            {s.done} / {s.total}
          </span>
        )}
      </Link>
    </li>
  )
}

/** The five levels in one row: the one being studied, those passed and those still locked. */
function Levels({ current }: { current: Level | undefined }) {
  const t = useT()
  const checkpoints = useProgress((s) => s.checkpoints)
  const isUnlocked = useIsUnlocked()
  const mark = (icon: ReactNode, text: string) => (
    <>
      {icon}
      <span className="sr-only">{text}</span>
    </>
  )
  return (
    <nav className="home-levels" aria-label={t('home.levels')}>
      {LEVELS.map((l) => (
        <Link key={l} to={`/level/${l}`} data-testid={`level-${l}`} aria-current={l === current ? 'true' : undefined}>
          {l}
          {checkpoints[l]?.passed ? mark(<CheckIcon className="text-act" />, t('home.passed')) : !hasContent(l) ? mark(null, t('common.comingSoon')) : !isUnlocked(l) && mark(<LockIcon />, t('common.locked'))}
        </Link>
      ))}
    </nav>
  )
}

/** Days in a row and what has been learned, in one quiet line. A number that is 0 is left out. */
function Stats() {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  const days = useProgress((s) => s.days)
  let words = 0
  let grammar = 0
  // Learned items by kind, read off the id (`n5-v-0001`, `n5-g-001`). A conjugation card (`n5-v-0123#te`) is practice on a word, not a word.
  for (const id of Object.keys(cards)) {
    if (id.includes('#') || !isLearned(cards[id])) continue
    if (id[3] === 'v') words++
    else if (id[3] === 'g') grammar++
  }
  const shown = (
    [
      ['streak', currentStreak(days)],
      ['words', words],
      ['grammar', grammar],
    ] as const
  ).filter(([, n]) => n > 0)
  if (!shown.length) return null
  return (
    <p className="home-stats">
      {shown.map(([kind, n]) => (
        <span key={kind} data-testid={`stat-${kind}`}>
          {t(`home.stat.${kind}`, { n })}
        </span>
      ))}
    </p>
  )
}
