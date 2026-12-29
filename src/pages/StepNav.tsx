import { Link } from 'react-router'
import { loadPathSteps, useLoad, type PathSteps } from '../data/index.ts'
import type { Level, PathStep } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { btn } from '../components/ui.tsx'
import { besideStep, stepLink } from '../lib/path.ts'
import { LessonNav, type NearLesson } from '../components/lesson.tsx'
import { StepTitle, useLearnerPath } from './Path.tsx'

type Near = Parameters<typeof LessonNav>[0]

/**
 * The steps before and after this page on the learner's study path, whatever they are. `step` is the page's key on it
 * (lib/path.ts, pathStepKey). A page that is not on the path (an optional kanji lesson, a topic of another level) has
 * `other`: its neighbours in its own list.
 */
export function StepNav({ level, step, other }: { level: Level; step: string; other?: Near }) {
  const state = useLoad(level, () => loadPathSteps(level))
  if (state.status === 'loading') return null
  if (state.status === 'error' || !state.data.path) return other ? <LessonNav {...other} /> : null
  return <Beside steps={state.data} step={step} other={other} />
}

/** A button to the step after this one on the learner's path; `back`: where it leads when this is the last one, or not on the path. */
export function NextStep({ level, step, back, className = btn('primary') }: { level: Level; step: string; back: string; className?: string }) {
  const t = useT()
  const last = (
    <Link to={back} className={className}>
      {t('practice.summary.done')}
    </Link>
  )
  const state = useLoad(level, () => loadPathSteps(level))
  if (state.status === 'loading') return null
  if (state.status === 'error' || !state.data.path) return last
  return <After steps={state.data} step={step} last={last} className={className} />
}

function After({ steps, step, last, className }: { steps: PathSteps; step: string; last: React.ReactNode; className: string }) {
  const t = useT()
  const path = useLearnerPath(steps.path)
  const next = path && besideStep(path, step)?.next
  return next ? (
    <Link to={stepLink(next, steps.level)} className={className} data-testid="to-next-step">
      {t('path.nextStep')}
    </Link>
  ) : (
    last
  )
}

function Beside({ steps, step, other }: { steps: PathSteps; step: string; other?: Near }) {
  const t = useT()
  const path = useLearnerPath(steps.path)
  const beside = path && besideStep(path, step)
  if (!beside) return other ? <LessonNav {...other} /> : null
  const link = (s: PathStep | undefined): NearLesson | undefined => s && { to: stepLink(s, steps.level), name: <StepTitle step={s} data={steps} /> }
  return <LessonNav prev={link(beside.prev)} next={link(beside.next)} labels={{ prev: t('path.prevStep'), next: t('path.nextStep'), about: t('path.beside') }} />
}
