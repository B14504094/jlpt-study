import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { hasContent, levelInfo, parseLevelParam, topicsAt, vocabLessonOrder, type LevelOutline } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { usePlace } from '../store/movedPath.ts'
import { JaWords } from '../components/Ja.tsx'
import { Name } from '../components/Loc.tsx'
import { Button, DoneMark, EmptyState, ListRow, PageHeader, Part, Segmented, btn } from '../components/ui.tsx'
import { doneKey } from '../lib/path.ts'
import { useSettings } from '../store/settings.ts'
import { Loaded, NotFound, learnedCount, useIsUnlocked } from './common.tsx'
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
  const state = usePlace(ready ? level : undefined)
  if (!level) return <NotFound />

  const header = <PageHeader title={t('level.title', { level })} back="/" />
  if (!ready) {
    return (
      <>
        {header}
        <EmptyState>
          <p>{t('level.comingSoonMsg', { level })}</p>
        </EmptyState>
      </>
    )
  }
  if (!isUnlocked(level) && !openAnyway) {
    const prev = LEVELS[LEVELS.indexOf(level) - 1]
    return (
      <>
        {header}
        <div className="border-y border-line py-10">
          <p className="measure">{t('level.lockedMsg', { prev, level })}</p>
          <div className="actions">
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
        </div>
      </>
    )
  }
  return (
    <>
      {header}
      <p className="measure -mt-3 mb-6 text-soft">{t(`level.desc.${level}`)}</p>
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
  const reader = useSettings((s) => s.reader)
  const topics = topicsAt(level, reader)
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

  // Named lessons (N5's greetings) come first, without a number.
  const vocabLessons = vocabLessonOrder(level).map((n) => ({ n, items: data.vocab.filter((v) => v.lesson === n) }))
  /** A lesson: its name or number, what is in it, and how much of it the learner knows. */
  const row = (to: string, n: number, title: React.ReactNode, sub: React.ReactNode, ids: string[]) => {
    const known = learnedCount(cards, ids)
    return (
      <li key={to}>
        <ListRow
          to={to}
          data-testid={`lesson-${n}`}
          sub={sub}
          right={known === ids.length && known > 0 ? <DoneMark /> : <span className="shrink-0 text-xs tabular-nums text-soft">{t('level.lessonProgress', { n: known, m: ids.length })}</span>}
        >
          <span className="font-semibold">{title}</span>
        </ListRow>
      </li>
    )
  }

  /** Kanji lessons from number `first`, shown as lesson 1, 2 … */
  const kanjiLessonRows = (first: number, count: number) => (
    <ul className="rows">
      {Array.from({ length: count }, (_, i) => {
        const items = data.kanji.filter((k) => k.lesson === first + i)
        return row(
          `/level/${level}/kanji/${first + i}`,
          first + i,
          t('common.lesson', { n: i + 1 }),
          <span lang="ja" className="tracking-wider">
            {items.map((k) => k.char).join(' ')}
          </span>,
          items.map((k) => k.id),
        )
      })}
    </ul>
  )

  return (
    <div>
      {info.path > 0 && <NextStepCard level={level} />}

      <div ref={tabBar} className="-mx-4 mb-3 mt-5 overflow-x-auto px-4">
        <Segmented<Tab>
          fill
          label={t('level.title', { level })}
          value={tab}
          onChange={(v) => setParams(v === 'vocab' ? {} : { tab: v }, { replace: true })}
          options={TABS.map((x) => ({ value: x, label: t(`level.${x}`) }))}
        />
      </div>
      <p className="mb-3 text-sm text-soft">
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
            <Part title={t('path.other')} about={t('kanji.otherAbout')} data-testid="other-kanji">
              {kanjiLessonRows(info.kanjiLessons + 1, info.extraKanjiLessons)}
            </Part>
          )}
          <FalseFriends items={data.falseFriends} />
        </>
      ) : tab === 'reading' || tab === 'listening' ? (
        <SkillFormats data={data} skill={tab} />
      ) : tab === 'vocab' ? (
        <>
          <ul className="rows">
            {vocabLessons.map(({ n, items }) =>
              row(
                `/level/${level}/vocab/${n}`,
                n,
                vocabLabel.short(level, n),
                <JaWords words={items.slice(0, 5).map((v) => v.word)} />,
                items.map((v) => v.id),
              ),
            )}
          </ul>
          {info.oldWords.length > 0 && (
            <Part title={t('old.title')} about={t('old.about')} data-testid="old-words">
              <ul className="rows">
                <li>
                  <ListRow to={`/level/${level}/old`} data-testid="old-words-link" sub={<JaWords words={data.old.slice(0, 5)} />}>
                    <span className="font-semibold">{t('common.words', { n: info.oldWords.length })}</span>
                  </ListRow>
                </li>
              </ul>
            </Part>
          )}
        </>
      ) : (
        <ul className="rows">
          {data.grammarLessons.map((l) => {
            const points = data.grammar.filter((p) => p.lesson === l.lesson)
            return row(
              `/level/${level}/grammar/${l.lesson}`,
              l.lesson,
              <>
                {l.lesson}. <Name text={l.title} />
              </>,
              <JaWords words={points.map((p) => p.pattern)} />,
              points.map((p) => p.id),
            )
          })}
        </ul>
      )}

      {topics.length > 0 && (
        <Part title={t('level.topics')} data-testid="level-topics">
          <ul className="rows">
            {topics.map((x) => (
              <li key={x.id}>
                <ListRow to={`/topic/${x.id}?level=${level}`} right={doneKey.topic(x.id, level) in done ? <DoneMark /> : undefined}>
                  <Name text={x.title} />
                </ListRow>
              </li>
            ))}
          </ul>
        </Part>
      )}

      <Part title={t('level.exam')}>
        <ul className="rows">
          <li>
            <ListRow to={`/guide/${level}`} data-testid="guide-link" right={doneKey.guide(level) in done ? <DoneMark /> : undefined}>
              {t('guide.title', { level })}
            </ListRow>
          </li>
          <li>
            <ListRow to={`/mock/${level}`} data-testid="mock-link" right={doneKey.mock(level) in done ? <DoneMark /> : undefined}>
              {t('mock.title', { level })}
            </ListRow>
          </li>
          <li>
            <ListRow
              to={`/checkpoint/${level}`}
              data-testid="checkpoint-link"
              sub={record ? t('checkpoint.best', { n: record.best }) : t('level.checkpointCard', { level })}
              right={record?.passed ? <DoneMark /> : undefined}
            >
              {level === 'N1' ? t('checkpoint.titleFinal') : t('checkpoint.title', { level })}
            </ListRow>
          </li>
        </ul>
      </Part>

      <Part title={t('learn.tools')}>
        <ul className="rows">
          <li>
            <ListRow to={`/quiz?level=${level}`} data-testid="level-quiz-link" sub={t('level.quizAbout')}>
              {t('level.quiz')}
            </ListRow>
          </li>
          <li>
            <ListRow to="/conjugation" sub={t('learn.conjAbout')}>
              {t('conj.title')}
            </ListRow>
          </li>
          <ListLinks level={level} testid="level-list" />
        </ul>
      </Part>
    </div>
  )
}
