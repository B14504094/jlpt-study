import { useMemo } from 'react'
import { Link } from 'react-router'
import { useLoad, type LevelOutline } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useLang, useT, type T } from '../i18n/index.ts'
import { beforeExam, type Estimate, type LevelWork } from '../lib/estimate.ts'
import { CITIES, ORGANISER, nextExam, type City } from '../lib/exams.ts'
import { homeLevel } from '../lib/homeLevel.ts'
import { useProgress, type ProgressState } from '../store/progress.ts'
import { loadPlace } from '../store/movedPath.ts'
import { useSettings } from '../store/settings.ts'
import { dateText, finishText, useCity, useEstimate } from '../components/Estimate.tsx'
import { CheckIcon } from '../components/icons.tsx'
import { PageHeader, Part, Segmented, ShortPage } from '../components/ui.tsx'
import { usePathInput } from './Path.tsx'

/** The levels in which something was done: only their files are needed to count steps. */
const used = (s: ProgressState): Level[] => {
  const ids = [...Object.keys(s.cards), ...Object.keys(s.skipped), ...Object.keys(s.checkpoints), ...Object.keys(s.stepDays ?? {})].map((k) => k.slice(0, 2).toUpperCase())
  const home = homeLevel(s)
  return LEVELS.filter((l) => l === home || ids.includes(l) || Object.keys(s.done).some((k) => k.toUpperCase().split(/[:-]/).includes(l)))
}

/** When the next exam is, when each level is finished and how fast the learner is: three short parts. */
export function ProgressPage() {
  const t = useT()
  const levels = useProgress((s) => used(s).join())
  // A file that does not load (no connection) is left out: the saved days say nearly the same.
  const state = useLoad(levels, () => Promise.allSettled(levels.split(',').map((l) => loadPlace(l as Level))))
  const outlines = useMemo(() => (state.status === 'ready' ? state.data.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])) : []), [state])
  const e = useEstimate(outlines)
  return (
    <ShortPage>
      <PageHeader title={t('progress.title')} back="/" />
      {outlines.map((o) => (
        <Look key={o.level} data={o} />
      ))}
      <div className="progress-page" data-loading={state.status === 'loading' || undefined}>
        <ExamPart estimate={e} />
        <LevelsPart estimate={e} />
        <SpeedPart estimate={e} />
      </div>
    </ShortPage>
  )
}

/** In a sentence: high enough to press, without moving its lines apart. */
const LINK = '-my-3 inline-flex min-h-11 min-w-11 items-center font-semibold text-act hover:underline'

/** Notices what is finished in a level (Path.tsx), without showing anything. */
function Look({ data }: { data: LevelOutline }) {
  usePathInput(data)
  return null
}

function ExamPart({ estimate: e }: { estimate: Estimate }) {
  const t = useT()
  const lang = useLang()
  const city = useCity()
  const set = useSettings((s) => s.set)
  const exam = nextExam(city)
  const { sure, possible } = beforeExam(e, exam.date)
  const signUp = exam.official?.signUp
  const date = dateText(t, lang, exam.date)
  return (
    <Part title={t('progress.exam')} data-testid="next-exam">
      <div className="exam-row">
        <p className="exam-date" data-testid="exam-date">
          {exam.official ? date : t('progress.exam.expected', { date })}
        </p>
        <Segmented<City> label={t('progress.exam.city')} value={city} onChange={(examCity) => set({ examCity })} options={CITIES.map((c) => ({ value: c, label: t(`progress.city.${c}`) }))} />
      </div>
      {(sure || possible) && (
        <p className="mt-3" data-testid="exam-plan">
          {sure && possible ? t('progress.plan.both', { level: sure, next: possible }) : sure ? t('progress.plan.sure', { level: sure }) : t('progress.plan.possible', { level: possible! })}
        </p>
      )}
      <p className="exam-signup">
        {signUp ? t('progress.signUp.dates', { from: dateText(t, lang, signUp.from), to: dateText(t, lang, signUp.to) }) : t('progress.signUp')}{' '}
        <a href={ORGANISER[city]} target="_blank" rel="noreferrer" className={LINK} data-testid="organiser">
          {t(`progress.organiser.${city}`)}
        </a>
      </p>
    </Part>
  )
}

function LevelsPart({ estimate: e }: { estimate: Estimate }) {
  const t = useT()
  return (
    <Part title={t('progress.levels')} data-testid="levels">
      <ol className="level-rows">
        {e.levels.map((x) => (
          <LevelRow key={x.level} work={x} estimate={e} />
        ))}
      </ol>
      <p className="exam-signup">
        {t('progress.mock.before')}
        <Link to={`/mock/${e.current ?? 'N1'}`} className={LINK} data-testid="mock-link">
          {t('progress.mock.link')}
        </Link>
        {t('progress.mock.after')}
      </p>
    </Part>
  )
}

function LevelRow({ work: x, estimate: e }: { work: LevelWork; estimate: Estimate }) {
  const t = useT()
  const lang = useLang()
  const now = x.level === e.current
  const steps = now || (x.jumped && x.done > 0) ? t('progress.steps', { n: x.done, m: x.total }) : !x.passed && !x.jumped && !e.finish[x.level] ? t('progress.stepsAll', { n: x.total }) : ''
  return (
    <li data-testid={`row-${x.level}`} data-state={x.passed ? 'passed' : now ? 'now' : x.jumped ? 'jumped' : 'later'}>
      <span className="row-level">{x.level}</span>
      <span className="row-text">
        {x.passed ? (
          <>
            <CheckIcon className="text-act" /> {x.took === undefined ? t('progress.passed') : t('progress.took', { time: tookText(t, x.took) })}
          </>
        ) : x.jumped ? (
          t('progress.jumped')
        ) : now || e.finish[x.level] ? (
          finishText(t, lang, e, x.level)
        ) : (
          ''
        )}
      </span>
      <span className="row-steps">{steps}</span>
    </li>
  )
}

/** 12 天, 約 5 週, 約 3 個月. */
function tookText(t: T, days: number): string {
  if (days < 14) return t('progress.days', { n: days })
  return days < 60 ? t('progress.weeks', { n: Math.round(days / 7) }) : t('progress.monthsLong', { n: Math.round(days / 30.4) })
}

function SpeedPart({ estimate: e }: { estimate: Estimate }) {
  const t = useT()
  const lang = useLang()
  const perWeek = Math.round(e.speed * 7)
  return (
    <Part title={t('progress.speed')} data-testid="speed">
      <p>
        {e.state === 'ready' ? (
          <strong>{perWeek < 1 ? t('progress.speed.slow') : t('progress.speed.week', { n: perWeek })}</strong>
        ) : e.state === 'done' ? (
          t('progress.allDone')
        ) : (
          t(e.state === 'paused' ? 'progress.paused' : 'progress.soon')
        )}
      </p>
      {e.state === 'ready' && <p className="text-soft">{t(`progress.speed.${e.basis}`)}</p>}
      {e.since && e.steps > 0 && <p className="text-soft">{t('progress.speed.since', { n: e.steps, date: dateText(t, lang, e.since) })}</p>}
    </Part>
  )
}
