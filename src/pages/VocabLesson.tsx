import { Link, useParams } from 'react-router'
import { levelInfo, loadVocabLesson, parseLevelParam, useLoad, vocabLessonOrder } from '../data/index.ts'
import type { Level, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { VocabCard } from '../components/items.tsx'
import { PageHeader, ProgressBar, btn } from '../components/ui.tsx'
import { Loaded, NotFound, learnedCount } from './common.tsx'
import { SpeedLink } from './Speed.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

export function VocabLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  // Only this lesson's words are loaded, not the whole level.
  const state = useLoad(level && `${level}/${lesson}`, () => loadVocabLesson(level!, lesson))
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(items) => <VocabLessonBody level={level} items={items} lesson={lesson} />}</Loaded>
}

/**
 * Previous / next lesson links shared by the vocabulary, grammar and kanji lesson pages. `order` is
 * the study order when it is not 1…count (N5 vocabulary: the named greetings lesson comes first).
 */
export function LessonNav({ base, lesson, count, order }: { base: string; lesson: number; count: number; order?: readonly number[] }) {
  const t = useT()
  const lessons = order ?? Array.from({ length: count }, (_, i) => i + 1)
  const at = lessons.indexOf(lesson)
  const prev = at > 0 ? lessons[at - 1] : undefined
  const next = at >= 0 && at < lessons.length - 1 ? lessons[at + 1] : undefined
  return (
    <div className="mt-5 grid grid-cols-2 gap-2">
      {prev !== undefined ? (
        <Link to={`${base}/${prev}`} className={btn('secondary', 'justify-self-start')}>
          ← {t('lesson.prev')}
        </Link>
      ) : (
        <span />
      )}
      {next !== undefined && (
        <Link to={`${base}/${next}`} className={btn('secondary', 'col-start-2 justify-self-end')} data-testid="next-lesson">
          {t('lesson.next')} →
        </Link>
      )}
    </div>
  )
}

function VocabLessonBody({ level, items, lesson }: { level: Level; items: VocabItem[]; lesson: number }) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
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
      <PageHeader title={vocabLabel.title(level, lesson)} back={`/level/${level}`} />
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar value={done} max={items.length} />
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('lesson.learned', { n: done, m: items.length })}</p>
        </div>
        {practice('shrink-0')}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((v) => (
          <VocabCard key={v.id} item={v} id={v.id} />
        ))}
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {practice('w-full')}
        <SpeedLink level={level} kind="vocab" lesson={lesson} className="w-full" />
      </div>
      <LessonNav base={`/level/${level}/vocab`} lesson={lesson} count={levelInfo(level).vocabLessons} order={vocabLessonOrder(level)} />
    </div>
  )
}
