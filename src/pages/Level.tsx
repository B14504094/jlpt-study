import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { hasContent, levelInfo, parseLevelParam, useLevelData, type LevelData } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { ChevronRight, LockIcon } from '../components/icons.tsx'
import { Loc } from '../components/Loc.tsx'
import { Button, Card, Chip, PageHeader, ProgressBar, Segmented, btn } from '../components/ui.tsx'
import { Loaded, NotFound, learnedCount, useIsUnlocked } from './common.tsx'

type Tab = 'vocab' | 'grammar'

export function LevelPage() {
  const t = useT()
  const level = parseLevelParam(useParams().level)
  const isUnlocked = useIsUnlocked()
  const [openAnyway, setOpenAnyway] = useState(false)
  const ready = level !== undefined && hasContent(level)
  const state = useLevelData(ready ? level : undefined)
  if (!level) return <NotFound />

  const header = <PageHeader title={t('level.title', { level })} back="/" />
  if (!ready) {
    return (
      <>
        {header}
        <Card className="text-center">
          <p className="py-6 text-slate-600 dark:text-slate-300">{t('level.comingSoonMsg', { level })}</p>
        </Card>
      </>
    )
  }
  if (!isUnlocked(level) && !openAnyway) {
    const prev = LEVELS[LEVELS.indexOf(level) - 1]
    return (
      <>
        {header}
        <Card className="text-center" >
          <LockIcon className="mx-auto mt-2 text-3xl text-slate-400" />
          <p className="py-4 text-slate-600 dark:text-slate-300">{t('level.lockedMsg', { prev, level })}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Link to={`/checkpoint/${prev}`} className={btn('primary')}>
              {t('checkpoint.title', { level: prev })}
            </Link>
            <Link to="/placement" className={btn('secondary')}>
              {t('home.placement.cta')}
            </Link>
            <Button variant="ghost" onClick={() => setOpenAnyway(true)} data-testid="open-anyway">
              {t('level.openAnyway')}
            </Button>
          </div>
        </Card>
      </>
    )
  }
  return (
    <>
      {header}
      <p className="-mt-2 mb-4 text-sm text-slate-600 dark:text-slate-300">{t(`level.desc.${level}`)}</p>
      <Loaded state={state}>{(data) => <LevelBody data={data} />}</Loaded>
    </>
  )
}

function LevelBody({ data }: { data: LevelData }) {
  const t = useT()
  const level: Level = data.level
  const cards = useProgress((s) => s.cards)
  const record = useProgress((s) => s.checkpoints[level])
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'grammar' ? 'grammar' : 'vocab'
  const info = levelInfo(level)

  const vocabLessons = Array.from({ length: info.vocabLessons }, (_, i) => data.vocab.filter((v) => v.lesson === i + 1))
  const row = (to: string, n: number, title: React.ReactNode, sub: React.ReactNode, ids: string[]) => {
    const done = learnedCount(cards, ids)
    return (
      <Link
        key={to}
        to={to}
        data-testid={`lesson-${n}`}
        className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
            done === ids.length && ids.length > 0
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
          }`}
        >
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{title}</div>
          <div className="truncate text-sm text-slate-500 dark:text-slate-400">{sub}</div>
          <ProgressBar value={done} max={ids.length} className="mt-1.5 h-1.5" />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {t('level.lessonProgress', { n: done, m: ids.length })}
        </span>
        <ChevronRight className="shrink-0 text-slate-400" />
      </Link>
    )
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented<Tab>
          label={t('level.title', { level })}
          value={tab}
          onChange={(v) => setParams(v === 'vocab' ? {} : { tab: v }, { replace: true })}
          options={[
            { value: 'vocab', label: t('level.vocab') },
            { value: 'grammar', label: t('level.grammar') },
          ]}
        />
        <span className="text-sm text-slate-500 dark:text-slate-400">
          {tab === 'vocab' ? t('common.words', { n: info.vocab }) : t('common.points', { n: info.grammar })}
        </span>
      </div>

      {tab === 'vocab' ? (
        <div className="grid gap-2">
          {vocabLessons.map((items, i) =>
            row(
              `/level/${level}/vocab/${i + 1}`,
              i + 1,
              t('common.lesson', { n: i + 1 }),
              <span lang="ja">
                {items
                  .slice(0, 5)
                  .map((v) => v.word)
                  .join('・')}
              </span>,
              items.map((v) => v.id),
            ),
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          {data.grammarLessons.map((l) => {
            const points = data.grammar.filter((p) => p.lesson === l.lesson)
            return row(
              `/level/${level}/grammar/${l.lesson}`,
              l.lesson,
              <Loc text={l.title} />,
              <span lang="ja">{points.map((p) => p.pattern).join('・')}</span>,
              points.map((p) => p.id),
            )
          })}
        </div>
      )}

      <Card className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{level === 'N1' ? t('checkpoint.titleFinal') : t('checkpoint.title', { level })}</h2>
          {record?.passed && (
            <Chip className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{t('checkpoint.passed')}</Chip>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('level.checkpointCard', { level })}</p>
        {record && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('checkpoint.best', { n: record.best })}</p>}
        <Link to={`/checkpoint/${level}`} className={btn('primary', 'mt-3')} data-testid="checkpoint-link">
          {t('level.checkpoint')}
        </Link>
      </Card>

      <Card className="mt-3">
        <h2 className="font-semibold">{t('conj.title')}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/conjugation" className={btn('secondary')}>
            {t('conj.home.reference')}
          </Link>
          <Link to="/conjugation/drill" className={btn('secondary')}>
            {t('conj.drill')}
          </Link>
        </div>
      </Card>
    </div>
  )
}
