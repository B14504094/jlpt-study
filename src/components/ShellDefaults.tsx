/** What the sidebar and the rail show on a page that puts nothing of its own there (see Shell.tsx). */
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { hasContent, levelInfo, useOutline, type LevelOutline } from '../data/index.ts'
import { LEVELS, type Level, type PathFile } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { nextStep, pathStepKey, pathTotals, stepLink, stepState } from '../lib/path.ts'
import { dayNumber, dueIds } from '../lib/srs.ts'
import { currentStreak } from '../lib/streak.ts'
import { useIsUnlocked } from '../pages/common.tsx'
import { StepTitle, useLearnerPath, usePathInput } from '../pages/Path.tsx'
import { useProgress } from '../store/progress.ts'
import { CheckIcon, FlameIcon, MistakeIcon, ReviewIcon } from './icons.tsx'
import { Name } from './Loc.tsx'
import { SideBox } from './Shell.tsx'
import { ProgressBar } from './ui.tsx'

/** The level a page belongs to: from its address (`/level/N4`, `?level=N3`, `/grammar/n2-g-001`), else the learner's level. */
export function usePageLevel(): Level | undefined {
  const { pathname, search } = useLocation()
  const isUnlocked = useIsUnlocked()
  const level = levelInAddress(pathname, search)
  if (level && levelInfo(level).path > 0) return level
  return [...LEVELS].reverse().find((l) => hasContent(l) && levelInfo(l).path > 0 && isUnlocked(l))
}

/** The level named in a page's address, if any. */
export function levelInAddress(pathname: string, search: string): Level | undefined {
  const fromPath = /\/(?:level|path|guide|mock|checkpoint|practice|speed)\/(N[1-5])\b/.exec(pathname)?.[1]
  const fromQuery = /[?&]level=(N[1-5])\b/.exec(search)?.[1]
  const fromId = /\/(?:grammar|kanji|word|reading|listening)\/(n[1-5])-/.exec(pathname)?.[1]?.toUpperCase()
  const level = (fromPath ?? fromQuery ?? fromId) as Level | undefined
  return level && hasContent(level) ? level : undefined
}

/** The level's study path in the sidebar: each stage with its progress; the current stage lists its steps. */
export function PathSidebar() {
  const level = usePageLevel()
  const state = useOutline(level)
  if (!level || state.status !== 'ready' || !state.data.path) return null
  return <PathSidebarBody data={state.data} path={state.data.path} />
}

function PathSidebarBody({ data, path: written }: { data: LevelOutline; path: PathFile }) {
  const t = useT()
  const path = useLearnerPath(written)
  const input = usePathInput(data)
  const next = nextStep(path, input)
  const totals = pathTotals(path, input)
  return (
    <nav aria-label={t('path.title', { level: data.level })} data-testid="side-path">
      <Link to={`/path/${data.level}`} className="block font-semibold hover:text-indigo-700 dark:hover:text-indigo-300">
        {t('path.title', { level: data.level })}
      </Link>
      <ProgressBar value={totals.done} max={totals.total} className="mt-2 h-1.5" />
      <p className="mt-1 text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('path.progress', { n: totals.done, m: totals.total })}</p>
      <ol className="mt-4 grid gap-1">
        {path.stages.map((stage, si) => {
          const done = stage.steps.filter((s) => stepState(s, input).complete).length
          const current = next?.stage === si
          return (
            <li key={stage.id}>
              <Link
                to={`/path/${data.level}?stage=${stage.id}`}
                className={`flex items-baseline gap-2 rounded-lg px-2 py-1.5 text-sm ${
                  current ? 'bg-indigo-50 font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="min-w-0 flex-1">
                  {si + 1}. <Name text={stage.title} />
                </span>
                {done === stage.steps.length ? (
                  <CheckIcon className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">
                    {done}/{stage.steps.length}
                  </span>
                )}
              </Link>
              {current && (
                <ol className="mb-2 ml-4 mt-1 grid gap-0.5 border-l border-slate-200 pl-2 dark:border-slate-700">
                  {stage.steps.map((step, ti) => {
                    const p = stepState(step, input)
                    const here = next?.step === ti
                    return (
                      <li key={pathStepKey(step)}>
                        <Link
                          to={stepLink(step, data.level)}
                          aria-current={here ? 'step' : undefined}
                          className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm ${
                            here ? 'font-semibold text-indigo-700 dark:text-indigo-300' : p.complete ? 'text-slate-500 dark:text-slate-400' : 'text-slate-700 dark:text-slate-200'
                          } hover:bg-slate-100 dark:hover:bg-slate-800`}
                        >
                          {p.complete ? <CheckIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <span className="h-3.5 w-3.5 shrink-0" />}
                          <span className="truncate">
                            <StepTitle step={step} data={data} />
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The learner's day in the rail: streak, reviews due and mistakes to go over. */
export function DayRail() {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  const days = useProgress((s) => s.days)
  const mistakes = useProgress((s) => Object.keys(s.mistakes).length)
  const due = dueIds(cards, dayNumber()).length
  const row = (icon: ReactNode, label: string, n: number, to?: string) => {
    const body = (
      <>
        <span className="text-lg">{icon}</span>
        <span className="min-w-0 flex-1">{label}</span>
        <span className="font-semibold tabular-nums">{n}</span>
      </>
    )
    return to ? (
      <Link to={to} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">
        {body}
      </Link>
    ) : (
      <div className="flex items-center gap-2 px-2 py-2">{body}</div>
    )
  }
  return (
    <SideBox title={t('shell.today')} testid="rail-day">
      {row(<FlameIcon className="text-amber-500" />, t('home.streak'), currentStreak(days))}
      {row(<ReviewIcon className="text-indigo-500" />, t('home.due'), due, '/review')}
      {row(<MistakeIcon className="text-rose-600" />, t('nav.mistakes'), mistakes, '/mistakes')}
    </SideBox>
  )
}
