import { useParams } from 'react-router'
import { levelOfId, loadGrammarLesson, loadGrammarPoint, parseLevelParam, useLoad, useOutline, type LevelOutline } from '../data/index.ts'
import { NEW_POINTS } from '../data/newPoints.ts'
import { LEVELS, type GrammarPoint, type Level, type NearPoint } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { NEW_BEHIND, skipKey } from '../lib/path.ts'
import { loadPlace } from '../store/movedPath.ts'
import { useProgress } from '../store/progress.ts'
import { PointRow } from '../components/items.tsx'
import { LessonEnd, LessonHead, PointEntry } from '../components/lesson.tsx'
import { Name } from '../components/Loc.tsx'
import { Pattern } from '../components/Squares.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound, learnedCount } from './common.tsx'
import { StepNav } from './StepNav.tsx'

export function GrammarLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  // This lesson's points, and the outline of the level for the names of the lessons around it.
  const state = useLoad(level && `${level}/${lesson}`, async () => {
    const [outline, points] = await Promise.all([loadPlace(level!), loadGrammarLesson(level!, lesson)])
    return { outline, points }
  })
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(data) => <GrammarLessonBody level={level} lesson={lesson} {...data} />}</Loaded>
}

function GrammarLessonBody({ level, lesson, outline, points }: { level: Level; lesson: number; outline: LevelOutline; points: GrammarPoint[] }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  // The learner had finished this lesson before the point came to it.
  const grown = useProgress((s) => s.skipped[skipKey(level, { kind: 'grammar', lesson })] === NEW_BEHIND)
  const at = outline.grammarLessons.findIndex((l) => l.lesson === lesson)
  if (points.length === 0 || at < 0) return <NotFound />
  const done = learnedCount(
    cards,
    points.map((p) => p.id),
  )
  const practice = `/practice/${level}/grammar/${lesson}`
  return (
    <div>
      <LessonHead
        title={<Name text={outline.grammarLessons[at].title} />}
        back={`/level/${level}?tab=grammar`}
        where={[t('lesson.grammarTitle', { level, n: lesson }), t('lesson.count.points', { n: points.length }), done > 0 && t('lesson.learned', { n: done })]}
        practice={practice}
      />
      <ol className="entries">
        {points.map((p) => (
          <li key={p.id} id={p.id} className="entry" data-testid="point">
            <PointEntry point={p} fresh={grown && NEW_POINTS.has(p.id) && !cards[p.id]} />
          </li>
        ))}
      </ol>
      <LessonEnd practice={practice} />
      <StepNav level={level} step={`grammar:${lesson}`} />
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
          <NotFound text={t('grammar.notFound')} />
        )
      }}
    </Loaded>
  )
}

/** A "similar" point: its name comes with the lesson when it lives in another level (`near`), or from the outline of the level. */
function SimilarRow({ id, near }: { id: string; near: NearPoint | undefined }) {
  const state = useOutline(near ? undefined : levelOfId(id))
  const point = near ?? (state.status === 'ready' ? state.data.grammar.find((g) => g.id === id) : undefined)
  return point ? <PointRow point={point} /> : null
}

function GrammarPointBody({ point }: { point: GrammarPoint }) {
  const t = useT()
  const { level, lesson } = point
  return (
    <article data-testid="grammar-page">
      <PageHeader
        name={point.pattern}
        title={
          <span className="page-word">
            <Pattern text={point.pattern} />
          </span>
        }
        back={`/level/${level}/grammar/${lesson}`}
      />
      <div className="entry entry-own">
        <PointEntry point={point} own />
      </div>
      {point.similar.length > 0 && (
        <section className="page-part" data-testid="similar">
          <h2>{t('grammar.similar')}</h2>
          <ul className="line-rows">
            {point.similar.map((id) => (
              <SimilarRow key={id} id={id} near={point.near?.find((p) => p.id === id)} />
            ))}
          </ul>
        </section>
      )}
      <LessonEnd practice={`/practice/${level}/grammar/${lesson}`} label={t('grammar.practiceLesson', { n: lesson })} />
    </article>
  )
}
