import { Link, useParams } from 'react-router'
import { levelOfId, loadGrammarPoint, parseLevelParam, useLoad, useOutline, type LevelOutline } from '../data/index.ts'
import { LEVELS, type GrammarPoint } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { ExampleLine, GrammarRow, patternMark } from '../components/items.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { RailSlot, SideBox, WIDE, useMinWidth } from '../components/Shell.tsx'
import { More } from '../components/study.tsx'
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
      {title && <Name text={title} block className="-mt-2 mb-4 text-slate-600 dark:text-slate-300" />}
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar value={done} max={points.length} />
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('lesson.learned', { n: done, m: points.length })}</p>
        </div>
        {practice('shrink-0')}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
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

/** Examples shown before "More". */
const KEY_EXAMPLES = 2

/** A "similar" point may live in another level: its row needs only that level's outline (cached). */
function SimilarRow({ id }: { id: string }) {
  const state = useOutline(levelOfId(id))
  const point = state.status === 'ready' ? state.data.grammar.find((g) => g.id === id) : undefined
  return point ? <GrammarRow point={point} /> : null
}

function GrammarPointBody({ point }: { point: GrammarPoint }) {
  const t = useT()
  const level = point.level
  const wide = useMinWidth(WIDE)
  const example = (e: GrammarPoint['examples'][number]) => (
    <ExampleLine
      key={e.ja}
      className="py-3"
      furigana={e.furigana}
      translation={{ en: e.en, zhHant: e.zhHant }}
      mark={patternMark(e.ja, point.keys)}
      level={point.level}
    />
  )
  const keyExamples = point.examples.slice(0, KEY_EXAMPLES)
  const moreExamples = point.examples.slice(KEY_EXAMPLES)
  const similar = point.similar.length > 0 && (
    <div className="grid gap-2.5">
      {point.similar.map((id) => (
        <SimilarRow key={id} id={id} />
      ))}
    </div>
  )
  return (
    <article>
      <PageHeader title={<span lang="ja">{point.pattern}</span>} back={`/level/${level}/grammar/${point.lesson}`} />
      <Loc text={point.meaning} block className="-mt-2 text-lg font-medium" />

      {/* The key point first: how it is formed, what it means and two examples (side by side on a computer). */}
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
        <div>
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
          <Loc text={point.explanation} block className="measure leading-relaxed" />
        </div>

        <div>
          <SectionTitle>{t('grammar.examples')}</SectionTitle>
          <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">{keyExamples.map(example)}</Card>
        </div>
      </div>

      {/* Notes, more examples and similar points: under "More". */}
      <More>
        <div>
          <h2 className="mb-1 text-sm font-semibold text-slate-600 dark:text-slate-400">{t('grammar.notes')}</h2>
          <Loc text={point.notes} block className="measure leading-relaxed text-slate-700 dark:text-slate-200" />
        </div>
        {moreExamples.length > 0 && (
          <div>
            <h2 className="mb-1 text-sm font-semibold text-slate-600 dark:text-slate-400">{t('grammar.moreExamples')}</h2>
            <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">{moreExamples.map(example)}</Card>
          </div>
        )}
      </More>

      {/* Similar points: in the right rail on a wide screen, otherwise below. */}
      {similar &&
        (wide ? (
          <RailSlot>
            <SideBox title={t('grammar.similar')} testid="rail-similar">
              {similar}
            </SideBox>
          </RailSlot>
        ) : (
          <>
            <SectionTitle>{t('grammar.similar')}</SectionTitle>
            {similar}
          </>
        ))}

      <Link to={`/practice/${level}/grammar/${point.lesson}`} className={btn('primary', 'mt-6 w-full lg:w-auto')} data-testid="practice">
        {t('grammar.practiceLesson', { n: point.lesson })}
      </Link>
    </article>
  )
}
