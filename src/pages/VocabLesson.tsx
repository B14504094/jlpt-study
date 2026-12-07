import { Link, useParams } from 'react-router'
import { levelInfo, loadVocabLesson, parseLevelParam, useLoad } from '../data/index.ts'
import type { Level, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { VocabCard } from '../components/items.tsx'
import { PageHeader, ProgressBar, btn } from '../components/ui.tsx'
import { Loaded, NotFound, learnedCount } from './common.tsx'

export function VocabLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  // Only this lesson's words are loaded, not the whole level.
  const state = useLoad(level && `${level}/${lesson}`, () => loadVocabLesson(level!, lesson))
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(items) => <VocabLessonBody level={level} items={items} lesson={lesson} />}</Loaded>
}

/** Previous / next lesson links shared by the vocabulary and grammar lesson pages. */
export function LessonNav({ base, lesson, count }: { base: string; lesson: number; count: number }) {
  const t = useT()
  return (
    <div className="mt-5 grid grid-cols-2 gap-2">
      {lesson > 1 ? (
        <Link to={`${base}/${lesson - 1}`} className={btn('secondary', 'justify-self-start')}>
          ← {t('lesson.prev')}
        </Link>
      ) : (
        <span />
      )}
      {lesson < count && (
        <Link to={`${base}/${lesson + 1}`} className={btn('secondary', 'col-start-2 justify-self-end')} data-testid="next-lesson">
          {t('lesson.next')} →
        </Link>
      )}
    </div>
  )
}

function VocabLessonBody({ level, items, lesson }: { level: Level; items: VocabItem[]; lesson: number }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  if (items.length === 0) return <NotFound />
  const done = learnedCount(
    cards,
    items.map((v) => v.id),
  )
  const practice = (extra: string) => (
    <Link to={`/practice/${level}/vocab/${lesson}`} className={btn('primary', extra)} data-testid="practice">
      {t('lesson.practice')}
    </Link>
  )
  return (
    <div>
      <PageHeader title={t('lesson.vocabTitle', { level, n: lesson })} back={`/level/${level}`} />
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar value={done} max={items.length} />
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('lesson.learned', { n: done, m: items.length })}</p>
        </div>
        {practice('shrink-0')}
      </div>
      <div className="grid gap-2.5">
        {items.map((v) => (
          <VocabCard key={v.id} item={v} id={v.id} />
        ))}
      </div>
      <div className="mt-5">{practice('w-full')}</div>
      <LessonNav base={`/level/${level}/vocab`} lesson={lesson} count={levelInfo(level).vocabLessons} />
    </div>
  )
}
