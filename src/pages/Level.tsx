import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { hasContent, levelInfo, parseLevelParam, topicsAt, useOutline, vocabLessonName, vocabLessonOrder, type LevelOutline } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { ChevronRight, LockIcon } from '../components/icons.tsx'
import { Name, Term } from '../components/Loc.tsx'
import { Button, Card, Chip, PageHeader, ProgressBar, Segmented, btn } from '../components/ui.tsx'
import { doneKey } from '../lib/path.ts'
import { CheckIcon } from '../components/icons.tsx'
import { Loaded, NotFound, SectionTitle, learnedCount, useIsUnlocked } from './common.tsx'
import { FalseFriends } from './Kanji.tsx'
import { NextStepCard } from './Path.tsx'
import { SkillFormats } from './Skills.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'
import { ListLinks } from './ListLinks.tsx'

const TABS = ['vocab', 'grammar', 'kanji', 'reading', 'listening'] as const
type Tab = (typeof TABS)[number]

export function LevelPage() {
  const t = useT()
  const level = parseLevelParam(useParams().level)
  const isUnlocked = useIsUnlocked()
  const [openAnyway, setOpenAnyway] = useState(false)
  const ready = level !== undefined && hasContent(level)
  // Lesson lists need ids and headwords only: the outline, not the whole level.
  const state = useOutline(ready ? level : undefined)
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

function LevelBody({ data }: { data: LevelOutline }) {
  const t = useT()
  const level: Level = data.level
  const cards = useProgress((s) => s.cards)
  const record = useProgress((s) => s.checkpoints[level])
  const done = useProgress((s) => s.done)
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'vocab'
  const info = levelInfo(level)
  const vocabLabel = useVocabLessonLabel()
  // The tab bar scrolls sideways on a narrow phone: keep the chosen tab in view.
  const tabBar = useRef<HTMLDivElement>(null)
  // Keep the selected tab in view on a narrow screen: on a tab change, and whenever the labels change
  // width (language switch, fonts loading), which would otherwise leave it cut off at the edge.
  useEffect(() => {
    const bar = tabBar.current
    if (!bar) return
    const center = () => {
      const active = bar.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!active) return
      const a = active.getBoundingClientRect()
      const b = bar.getBoundingClientRect()
      bar.scrollLeft += a.left - b.left - (b.width - a.width) / 2
    }
    center()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(center)
    if (bar.firstElementChild) ro.observe(bar.firstElementChild)
    return () => ro.disconnect()
  }, [tab])

  // Named lessons (N5's greetings) come first and show a mark instead of their number.
  const vocabLessons = vocabLessonOrder(level).map((n) => ({ n, items: data.vocab.filter((v) => v.lesson === n) }))
  const row = (to: string, n: number, title: React.ReactNode, sub: React.ReactNode, ids: string[], badge: React.ReactNode = n) => {
    const done = learnedCount(cards, ids)
    return (
      <Link
        key={to}
        to={to}
        data-testid={`lesson-${n}`}
        className="flex items-center gap-3 rounded-2xl surface p-3.5 hover:border-indigo-300 dark:hover:border-indigo-700"
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
            done === ids.length && ids.length > 0
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
          }`}
        >
          {badge}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{title}</div>
          <div className="truncate text-sm text-slate-600 dark:text-slate-400">{sub}</div>
          <ProgressBar value={done} max={ids.length} className="mt-1.5 h-1.5" />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">
          {t('level.lessonProgress', { n: done, m: ids.length })}
        </span>
        <ChevronRight className="shrink-0 text-slate-400" />
      </Link>
    )
  }

  /** Kanji lessons from number `first`, shown as lesson 1, 2 … */
  const kanjiLessonRows = (first: number, count: number) => (
    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => {
        const items = data.kanji.filter((k) => k.lesson === first + i)
        return row(
          `/level/${level}/kanji/${first + i}`,
          first + i,
          t('common.lesson', { n: i + 1 }),
          <span lang="ja" className="tracking-wider">{items.map((k) => k.char).join(' ')}</span>,
          items.map((k) => k.id),
          i + 1,
        )
      })}
    </div>
  )

  return (
    <div>
      {info.path > 0 && <NextStepCard level={level} />}

      <div ref={tabBar} className="-mx-4 mb-3 mt-5 overflow-x-auto px-4">
        <Segmented<Tab>
          label={t('level.title', { level })}
          value={tab}
          onChange={(v) => setParams(v === 'vocab' ? {} : { tab: v }, { replace: true })}
          options={TABS.map((x) => ({ value: x, label: t(`level.${x}`) }))}
        />
      </div>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
        {tab === 'vocab'
          ? t('common.words', { n: info.vocab })
          : tab === 'grammar'
            ? t('common.points', { n: info.grammar })
            : tab === 'kanji'
              ? t('common.kanji', { n: info.kanji })
              : tab === 'reading'
                ? t('level.readingAbout')
                : t('level.listeningAbout')}
      </p>

      {tab === 'kanji' ? (
        <>
          {kanjiLessonRows(1, info.kanjiLessons)}
          {info.extraKanjiLessons > 0 && (
            <section data-testid="other-kanji">
              <SectionTitle>{t('path.other')}</SectionTitle>
              <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">{t('kanji.otherAbout')}</p>
              {kanjiLessonRows(info.kanjiLessons + 1, info.extraKanjiLessons)}
            </section>
          )}
          <FalseFriends items={data.falseFriends} />
        </>
      ) : tab === 'reading' || tab === 'listening' ? (
        <SkillFormats data={data} skill={tab} />
      ) : tab === 'vocab' ? (
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
          {vocabLessons.map(({ n, items }) =>
            row(
              `/level/${level}/vocab/${n}`,
              n,
              vocabLabel.short(level, n),
              <span lang="ja">
                {items
                  .slice(0, 5)
                  .map((v) => v.word)
                  .join('・')}
              </span>,
              items.map((v) => v.id),
              vocabLessonName(level, n) ? <span aria-hidden="true">★</span> : n,
            ),
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
          {data.grammarLessons.map((l) => {
            const points = data.grammar.filter((p) => p.lesson === l.lesson)
            return row(
              `/level/${level}/grammar/${l.lesson}`,
              l.lesson,
              <Name text={l.title} />,
              <span lang="ja">{points.map((p) => p.pattern).join('・')}</span>,
              points.map((p) => p.id),
            )
          })}
        </div>
      )}

      {topicsAt(level).length > 0 && (
        <>
          <SectionTitle>{t('level.topics')}</SectionTitle>
          <div className="flex flex-wrap gap-2" data-testid="level-topics">
            {topicsAt(level).map((x) => (
              <Link
                key={x.id}
                to={`/topic/${x.id}?level=${level}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900"
              >
                {doneKey.topic(x.id, level) in done && (
                  <>
                    <CheckIcon className="text-emerald-700 dark:text-emerald-400" />
                    <span className="sr-only">{t('common.done')}</span>
                  </>
                )}
                <Term title={x.title} ja={x.ja} className="text-xs text-slate-600 dark:text-slate-400" />
              </Link>
            ))}
          </div>
        </>
      )}

      <Card className="mt-6">
        <h2 className="font-semibold">{t('list.section')}</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600 dark:text-slate-300">{t('list.about')}</p>
        <ListLinks level={level} testid="level-list" />
      </Card>

      <Card className="mt-3">
        <h2 className="font-semibold">{t('level.quiz')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('level.quizAbout')}</p>
        <Link to={`/quiz?level=${level}`} className={btn('secondary', 'mt-3')} data-testid="level-quiz-link">
          {t('level.quiz')}
        </Link>
      </Card>

      <Card className="mt-3">
        <h2 className="font-semibold">{t('level.exam')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('level.examAbout', { level })}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Link to={`/guide/${level}`} className={btn('secondary')} data-testid="guide-link">
            {doneKey.guide(level) in done && (
              <>
                <CheckIcon className="text-emerald-700 dark:text-emerald-400" />
                <span className="sr-only">{t('common.done')}</span>
              </>
            )}
            {t('guide.title', { level })}
          </Link>
          <Link to={`/mock/${level}`} className={btn('secondary')} data-testid="mock-link">
            {doneKey.mock(level) in done && (
              <>
                <CheckIcon className="text-emerald-700 dark:text-emerald-400" />
                <span className="sr-only">{t('common.done')}</span>
              </>
            )}
            {t('mock.title', { level })}
          </Link>
        </div>
      </Card>

      <Card className="mt-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{level === 'N1' ? t('checkpoint.titleFinal') : t('checkpoint.title', { level })}</h2>
          {record?.passed && (
            <Chip className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{t('checkpoint.passed')}</Chip>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('level.checkpointCard', { level })}</p>
        {record && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('checkpoint.best', { n: record.best })}</p>}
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
