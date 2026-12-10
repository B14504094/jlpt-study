import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { availableLevels, levelInfo, topicIndex } from '../data/index.ts'
import { LEVELS, type TopicGroup } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import { doneKey } from '../lib/path.ts'
import { useProgress } from '../store/progress.ts'
import { CheckIcon, ChevronRight } from '../components/icons.tsx'
import { Ja } from '../components/Ja.tsx'
import { LangText, Loc, Term } from '../components/Loc.tsx'
import { Card, Chip, PageHeader, btn } from '../components/ui.tsx'
import { SectionTitle } from './common.tsx'
import { ListLinks } from './ListLinks.tsx'

function Row({ to, title, sub, right, testid }: { to: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; testid?: string }) {
  return (
    <Link
      to={to}
      data-testid={testid}
      className="flex items-center gap-3 rounded-2xl surface p-3.5 hover:border-indigo-300 dark:hover:border-indigo-700"
    >
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title}</div>
        {sub && <div className="line-clamp-1 text-sm text-slate-600 dark:text-slate-400">{sub}</div>}
      </div>
      {right}
      <ChevronRight className="shrink-0 text-slate-400" />
    </Link>
  )
}

function DoneMark() {
  const t = useT()
  return (
    <span className="shrink-0 text-emerald-700 dark:text-emerald-400">
      <CheckIcon />
      <span className="sr-only">{t('common.done')}</span>
    </span>
  )
}

export function LearnPage() {
  const t = useT()
  const lang = useLang()
  const done = useProgress((s) => s.done)
  const topicRows = (group: TopicGroup) =>
    topicIndex
      .filter((x) => x.group === group)
      .map((x) => {
        const have = LEVELS.filter((l) => (levelInfo(l).topics[x.id]?.sections ?? 0) > 0)
        const first = have[0]
        const allDone = have.length > 0 && have.every((l) => doneKey.topic(x.id, l) in done)
        // Levels with nothing on this topic yet are left out, not shown faded.
        const chips = x.levels
          .filter((l) => have.includes(l))
          .map((l) => <Chip key={l}>{l}</Chip>)
        return (
          <Row
            key={x.id}
            to={first ? `/topic/${x.id}?level=${first}` : `/topic/${x.id}`}
            testid={`topic-link-${x.id}`}
            title={
              <>
                <Term title={x.title} ja={x.ja} className="ml-1 text-sm font-normal text-slate-600 dark:text-slate-400" />
              </>
            }
            sub={
              <>
                <Loc text={x.summary} />
                {/* On a phone the level chips go under the text, so the title and summary keep the full width. */}
                <span className="mt-1.5 flex flex-wrap gap-1 sm:hidden">{chips}</span>
              </>
            }
            right={
              <span className="flex shrink-0 items-center gap-1">
                {allDone && <DoneMark />}
                <span className="hidden items-center gap-1 sm:flex">{chips}</span>
              </span>
            }
          />
        )
      })

  return (
    <div>
      <PageHeader title={t('learn.title')} />
      <p className="-mt-2 mb-3 text-sm text-slate-600 dark:text-slate-300">{t('learn.intro')}</p>

      <SectionTitle>{t('learn.path')}</SectionTitle>
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
        {availableLevels
          .filter((l) => levelInfo(l).path > 0)
          .map((l) => (
            <Row key={l} to={`/path/${l}`} testid={`path-${l}`} title={t('path.title', { level: l })} />
          ))}
      </div>

      <SectionTitle>{t('learn.quiz')}</SectionTitle>
      <Row to="/quiz" testid="quiz-link" title={t('learn.quiz')} sub={t('learn.quizAbout')} />

      <SectionTitle>{t('list.section')}</SectionTitle>
      <Card>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('list.about')}</p>
        <ListLinks testid="list-link" />
      </Card>

      <SectionTitle>{t('learn.foundations')}</SectionTitle>
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">
        <Row
          to="/kana"
          testid="kana-link"
          title={
            <>
              {t('kana.title')} <Ja text="ひらがな・カタカナ" className="ml-1 text-sm font-normal text-slate-600 dark:text-slate-400" />
            </>
          }
          sub={t('learn.kanaAbout')}
          right={doneKey.kana() in done ? <DoneMark /> : undefined}
        />
        {topicRows('foundations')}
      </div>

      <SectionTitle>{t('learn.conjugation')}</SectionTitle>
      <Card>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <LangText lang={lang}>{t('conj.home.body')}</LangText>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/conjugation" className={btn('secondary')} data-testid="conjugation-link">
            {t('conj.home.reference')}
          </Link>
          <Link to="/conjugation/drill" className={btn('secondary')}>
            {t('conj.drill')}
          </Link>
        </div>
      </Card>

      <SectionTitle>{t('learn.core')}</SectionTitle>
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">{topicRows('core')}</div>

      <SectionTitle>{t('learn.expressions')}</SectionTitle>
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 xl:grid-cols-3">{topicRows('expressions')}</div>

      <SectionTitle>{t('learn.exam')}</SectionTitle>
      <div className="grid grid-cols-1 gap-3">
        {availableLevels.map((l) => (
          <Card key={l}>
            <h3 className="font-semibold">{t('level.title', { level: l })}</h3>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Link to={`/level/${l}?tab=reading`} className={btn('secondary')} data-testid={`reading-link-${l}`}>
                {t('level.reading')}
              </Link>
              <Link to={`/level/${l}?tab=listening`} className={btn('secondary')} data-testid={`listening-link-${l}`}>
                {t('level.listening')}
              </Link>
              <Link to={`/guide/${l}`} className={btn('secondary')} data-testid={`guide-link-${l}`}>
                {t('learn.guide')}
              </Link>
              <Link to={`/mock/${l}`} className={btn('secondary')} data-testid={`mock-link-${l}`}>
                {t('learn.mock')}
              </Link>
            </div>
          </Card>
        ))}
        <Row to="/guide/N5" title={t('learn.guideAll')} sub={t('learn.guideAllAbout')} />
      </div>
    </div>
  )
}
