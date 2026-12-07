import { Link, useParams } from 'react-router'
import { levelOfId, loadGrammarPoint, parseLevelParam, useLoad, useOutline, type LevelOutline } from '../data/index.ts'
import { LEVELS, type GrammarPoint } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { ExampleLine, GrammarRow, patternMark } from '../components/items.tsx'
import { Loc } from '../components/Loc.tsx'
import { Card, PageHeader, ProgressBar, btn } from '../components/ui.tsx'
import { Loaded, NotFound, SectionTitle, learnedCount } from './common.tsx'
import { LessonNav } from './VocabLesson.tsx'

export function GrammarLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  // The list needs only patterns and meanings: the level outline, not the point bodies.
  const state = useOutline(level)
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(data) => <GrammarLessonBody data={data} lesson={lesson} />}</Loaded>
}

function GrammarLessonBody({ data, lesson }: { data: LevelOutline; lesson: number }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  const level = data.level
  const points = data.grammar.filter((p) => p.lesson === lesson)
  const title = data.grammarLessons.find((l) => l.lesson === lesson)?.title
  if (points.length === 0) return <NotFound />
  const done = learnedCount(
    cards,
    points.map((p) => p.id),
  )
  const practice = (extra: string) => (
    <Link to={`/practice/${level}/grammar/${lesson}`} className={btn('primary', extra)} data-testid="practice">
      {t('lesson.practice')}
    </Link>
  )
  const last = data.grammarLessons.reduce((m, l) => Math.max(m, l.lesson), 0)
  return (
    <div>
      <PageHeader title={t('lesson.grammarTitle', { level, n: lesson })} back={`/level/${level}?tab=grammar`} />
      {title && <Loc text={title} block className="-mt-2 mb-4 text-slate-600 dark:text-slate-300" />}
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar value={done} max={points.length} />
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('lesson.learned', { n: done, m: points.length })}</p>
        </div>
        {practice('shrink-0')}
      </div>
      <div className="grid gap-2.5">
        {points.map((p) => (
          <GrammarRow key={p.id} point={p} />
        ))}
      </div>
      <div className="mt-5">{practice('w-full')}</div>
      <LessonNav base={`/level/${level}/grammar`} lesson={lesson} count={last} />
    </div>
  )
}

export function GrammarPointPage() {
  const t = useT()
  const id = useParams().id ?? ''
  const level = /^n[1-5]-g-\d+$/.test(id) ? levelOfId(id) : undefined
  // Only the lesson that holds this point is loaded.
  const state = useLoad(level && LEVELS.includes(level) ? id : undefined, () => loadGrammarPoint(id))
  if (!level) return <NotFound />
  return (
    <Loaded state={state}>
      {(point) => {
        return point ? (
          <GrammarPointBody key={point.id} point={point} />
        ) : (
          <Card className="text-center">
            <p className="py-6 text-slate-600 dark:text-slate-300">{t('grammar.notFound')}</p>
            <Link to="/" className={btn('secondary')}>
              {t('common.goHome')}
            </Link>
          </Card>
        )
      }}
    </Loaded>
  )
}

/** A "similar" point may live in another level: its row needs only that level's outline (cached). */
function SimilarRow({ id }: { id: string }) {
  const state = useOutline(levelOfId(id))
  const point = state.status === 'ready' ? state.data.grammar.find((g) => g.id === id) : undefined
  return point ? <GrammarRow point={point} /> : null
}

function GrammarPointBody({ point }: { point: GrammarPoint }) {
  const t = useT()
  const level = point.level
  return (
    <article>
      <PageHeader title={<span lang="ja">{point.pattern}</span>} back={`/level/${level}/grammar/${point.lesson}`} />
      <Loc text={point.meaning} block className="-mt-2 text-lg font-medium" />

      <SectionTitle>{t('grammar.formation')}</SectionTitle>
      <Card>
        {/* One pattern per line: "A；B；C" would otherwise wrap in the middle of a pattern. */}
        <div lang="ja" className="grid gap-1 text-lg leading-relaxed">
          {point.formation
            .split(/[；;\n]\s*/)
            .filter(Boolean)
            .map((line) => (
              <p key={line} className="min-w-0">
                {line}
              </p>
            ))}
        </div>
      </Card>

      <SectionTitle>{t('grammar.explanation')}</SectionTitle>
      <Loc text={point.explanation} block className="leading-relaxed" />

      <SectionTitle>{t('grammar.notes')}</SectionTitle>
      <Loc text={point.notes} block className="leading-relaxed text-slate-700 dark:text-slate-200" />

      <SectionTitle>{t('grammar.examples')}</SectionTitle>
      <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">
        {point.examples.map((e) => (
          <ExampleLine
            key={e.ja}
            className="py-3"
            furigana={e.furigana}
            translation={{ en: e.en, zhHant: e.zhHant }}
            mark={patternMark(e.ja, point.keys)}
            level={point.level}
          />
        ))}
      </Card>

      {point.similar.length > 0 && (
        <>
          <SectionTitle>{t('grammar.similar')}</SectionTitle>
          <div className="grid gap-2.5">
            {point.similar.map((id) => (
              <SimilarRow key={id} id={id} />
            ))}
          </div>
        </>
      )}

      <Link to={`/practice/${level}/grammar/${point.lesson}`} className={btn('primary', 'mt-6 w-full')} data-testid="practice">
        {t('grammar.practiceLesson', { n: point.lesson })}
      </Link>
    </article>
  )
}
