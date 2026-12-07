import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { hasContent, levelInfo } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import { dayNumber, dueIds, isLearned } from '../lib/srs.ts'
import { currentStreak } from '../lib/streak.ts'
import { useProgress } from '../store/progress.ts'
import { BadgeIcon, ChevronRight, FlameIcon, LockIcon, ReviewIcon } from '../components/icons.tsx'
import { LangText } from '../components/Loc.tsx'
import { Card, Chip, ProgressBar, btn } from '../components/ui.tsx'
import { SectionTitle, useIsUnlocked } from './common.tsx'
import { NextStepCard } from './Path.tsx'
import { PersistTip } from '../components/PersistTip.tsx'

function Stat({ icon, value, label, testid }: { icon?: ReactNode; value: number; label: string; testid: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900" data-testid={testid}>
      <div className="flex items-center gap-1.5 text-2xl font-bold tabular-nums">
        {icon}
        {value}
      </div>
      <div className="text-xs text-slate-600 dark:text-slate-400">{label}</div>
    </div>
  )
}

export function HomePage() {
  const t = useT()
  const lang = useLang()
  const cards = useProgress((s) => s.cards)
  const days = useProgress((s) => s.days)
  const checkpoints = useProgress((s) => s.checkpoints)
  const isUnlocked = useIsUnlocked()

  // Learned items per level and kind, read off the id prefix (`n5-v-0001`, `n5-g-001`).
  const learned: Record<string, number> = {}
  for (const id of Object.keys(cards)) {
    // Conjugation cards (`n5-v-0123#te`) are practice on a word, not a word learned.
    if (id.includes('#') || !isLearned(cards[id])) continue
    const key = id.slice(0, 4)
    learned[key] = (learned[key] ?? 0) + 1
  }
  const sum = (kind: 'v' | 'g') => LEVELS.reduce((n, l) => n + (learned[`${l.toLowerCase()}-${kind}`] ?? 0), 0)
  const due = dueIds(cards, dayNumber()).length
  const badges = LEVELS.filter((l) => checkpoints[l]?.passed)
  // The study path of the highest open level that has one.
  const pathLevel = [...LEVELS].reverse().find((l) => hasContent(l) && levelInfo(l).path > 0 && isUnlocked(l))

  const levelCard = (level: Level) => {
    const info = levelInfo(level)
    const ready = hasContent(level)
    const total = info.vocab + info.grammar
    const code = level.toLowerCase()
    const done = (learned[`${code}-v`] ?? 0) + (learned[`${code}-g`] ?? 0)
    const locked = ready && !isUnlocked(level)
    return (
      <Link
        key={level}
        to={`/level/${level}`}
        data-testid={`level-${level}`}
        className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
              ready && !locked ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {locked ? <LockIcon /> : level}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{t('level.title', { level })}</span>
              {!ready && <Chip>{t('common.comingSoon')}</Chip>}
              {locked && <Chip>{t('common.locked')}</Chip>}
              {checkpoints[level]?.passed && (
                <Chip className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{t('home.passed')}</Chip>
              )}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t(`level.desc.${level}`)}</p>
          </div>
          <ChevronRight className="shrink-0 text-slate-400" />
        </div>
        {ready && (
          <div className="mt-3">
            <ProgressBar value={done} max={total} />
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('home.progress', { learned: done, total })}</p>
          </div>
        )}
      </Link>
    )
  }

  return (
    <div>
      <h1 className="sr-only">{t('app.name')}</h1>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('app.tagline')}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat testid="stat-streak" icon={<FlameIcon className="text-amber-500" />} value={currentStreak(days)} label={t('home.streak')} />
        <Stat testid="stat-due" icon={<ReviewIcon className="text-indigo-500" />} value={due} label={t('home.due')} />
        <Stat testid="stat-words" value={sum('v')} label={t('home.learnedWords')} />
        <Stat testid="stat-grammar" value={sum('g')} label={t('home.learnedGrammar')} />
      </div>
      {due > 0 && (
        <Link to="/review" className={btn('primary', 'mt-3 w-full')}>
          {t('home.reviewNow')} · {due}
        </Link>
      )}

      <PersistTip />

      {pathLevel && <NextStepCard level={pathLevel} />}

      <SectionTitle>{t('home.levels')}</SectionTitle>
      <div className="grid gap-2.5">{LEVELS.map(levelCard)}</div>

      {badges.length > 0 && (
        <>
          <SectionTitle>{t('home.badges')}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {badges.map((l) => (
              <span
                key={l}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-semibold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
              >
                <BadgeIcon /> {t(`badge.${l}`)}
              </span>
            ))}
          </div>
        </>
      )}

      <Card className="mt-6">
        <h2 className="font-semibold">{t('learn.title')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          <LangText lang={lang}>{t('home.learn.body')}</LangText>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/learn" className={btn('secondary')} data-testid="learn-link">
            {t('home.learn.cta')}
          </Link>
          <Link to="/kana" className={btn('secondary')}>
            {t('kana.title')}
          </Link>
          <Link to="/conjugation" className={btn('secondary')} data-testid="conjugation-link">
            {t('conj.home.reference')}
          </Link>
        </div>
      </Card>

      <Card className="mt-3">
        <h2 className="font-semibold">{t('home.placement.title')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('home.placement.body')}</p>
        <Link to="/placement" className={btn('secondary', 'mt-3')} data-testid="placement-link">
          {t('home.placement.cta')}
        </Link>
      </Card>
    </div>
  )
}
