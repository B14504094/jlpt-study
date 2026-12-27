/** The frame every lesson shares: its name and size on top, one main action at the end, then the lessons before and after it. */
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GrammarPoint, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { ExampleLine, WordHead, WordNotes, patternMark, targetMark } from './items.tsx'
import { ChevronRight } from './icons.tsx'
import { JaText } from './Ja.tsx'
import { Loc } from './Loc.tsx'
import { Pattern } from './Squares.tsx'
import { More } from './study.tsx'
import { PageHeader, SpeakButton, btn } from './ui.tsx'
import { wordFurigana } from '../lib/furigana.ts'
import { meaningText } from '../lib/meaning.ts'

/** `practice`: a quiet way past the lesson, for a learner who has read it before. The main button is at the end. */
export function LessonHead({ title, back, where, practice }: { title: ReactNode; back: string; where: ReactNode[]; practice?: string }) {
  const t = useT()
  const parts = where.filter((x) => x !== null && x !== undefined && x !== false)
  return (
    <div className="lesson-head">
      <PageHeader title={title} back={back} />
      {(parts.length > 0 || practice) && (
        <div className="lesson-where">
          <p>
            {parts.map((x, i) => (
              <span key={i}>
                {i > 0 && ' ‧ '}
                {x}
              </span>
            ))}
          </p>
          {practice && (
            <Link to={practice} className="lesson-skim" data-testid="practice-now">
              {t('lesson.practiceNow')}
              <ChevronRight />
            </Link>
          )}
        </div>
      )}
    </div>
  )
}

/** The end of a lesson: what to do with it. The first action is the main one. */
export function LessonEnd({ practice, label, testid = 'practice', about, children }: { practice?: string; label?: string; testid?: string; about?: ReactNode; children?: ReactNode }) {
  const t = useT()
  if (!practice && !children && !about) return null
  return (
    <div className="lesson-end">
      {about && <div className="measure text-soft">{about}</div>}
      <div className="lesson-actions">
        {practice && (
          <Link to={practice} className={btn('primary')} data-testid={testid}>
            {label ?? t('lesson.practice')}
          </Link>
        )}
        {children}
      </div>
    </div>
  )
}

export interface NearLesson {
  to: string
  name: ReactNode
}

/** The page before and the one after, by name: of the study path (pages/StepNav.tsx), else of a list of lessons. */
export function LessonNav({ prev, next, labels }: { prev?: NearLesson; next?: NearLesson; labels?: { prev: string; next: string; about?: string } }) {
  const t = useT()
  if (!prev && !next) return null
  return (
    <nav className="lesson-nav" aria-label={labels?.about ?? t('lesson.near')}>
      {prev && (
        <Link to={prev.to} data-testid="prev-lesson">
          <small>{labels?.prev ?? t('lesson.prev')}</small>
          <span>{prev.name}</span>
        </Link>
      )}
      {next && (
        <Link to={next.to} className="is-next" data-testid="next-lesson">
          <small>{labels?.next ?? t('lesson.next')}</small>
          <span>{next.name}</span>
        </Link>
      )}
    </nav>
  )
}

/** The neighbours of `at` in a list of lessons. */
export function around<T>(all: readonly T[], at: number, link: (x: T) => NearLesson): { prev?: NearLesson; next?: NearLesson } {
  return { prev: at > 0 ? link(all[at - 1]) : undefined, next: at >= 0 && at < all.length - 1 ? link(all[at + 1]) : undefined }
}

/** Examples shown before "More". */
const KEY_EXAMPLES = 2

const formLines = (formation: string) => formation.split(/[；;\n]\s*/).filter(Boolean)

/**
 * A grammar point: pattern, meaning, how it is formed and two examples. In a lesson the explanation waits under "More" with
 * the notes and the other examples; on the point's own page (`own`) it stands with the rule, and the page has the pattern as its title.
 */
export function PointEntry({ point, own = false, fresh = false }: { point: GrammarPoint; own?: boolean; /** It came after the learner had finished the lesson. */ fresh?: boolean }) {
  const t = useT()
  const example = (e: GrammarPoint['examples'][number]) => (
    <ExampleLine key={e.ja} className="entry-ex" furigana={e.furigana} translation={{ en: e.en, zhHant: e.zhHant }} mark={patternMark(e.ja, point.keys)} level={point.level} />
  )
  const rest = point.examples.slice(KEY_EXAMPLES)
  const explanation = (
    <div>
      <h3 className="entry-label">{t('grammar.explanation')}</h3>
      <Loc text={point.explanation} block className="measure" />
    </div>
  )
  return (
    <>
      <div className="entry-head">
        {!own && (
          <h2>
            <Link to={`/grammar/${point.id}`} data-testid="point-link">
              <Pattern text={point.pattern} />
            </Link>
            {fresh && (
              <span className="step-new" data-testid="new-point">
                {t('path.new')}
              </span>
            )}
          </h2>
        )}
        <Loc text={point.meaning} block className="entry-mean" />
        <dl className="entry-form">
          <dt>{t('grammar.formation')}</dt>
          <dd>
            {/* One pattern a line: "A；B；C" would otherwise wrap in the middle of a pattern. */}
            {formLines(point.formation).map((line) => (
              <JaText key={line} text={line} />
            ))}
          </dd>
        </dl>
        {own && <div className="mt-4">{explanation}</div>}
      </div>
      <div className="entry-body">
        {point.examples.slice(0, KEY_EXAMPLES).map(example)}
        <More>
          {!own && explanation}
          <div>
            <h3 className="entry-label">{t('grammar.notes')}</h3>
            <Loc text={point.notes} block className="measure" />
          </div>
          {rest.length > 0 && (
            <div>
              <h3 className="entry-label">{t('grammar.moreExamples')}</h3>
              {rest.map(example)}
            </div>
          )}
          {!own && point.similar.length > 0 && (
            <Link to={`/grammar/${point.id}`} className="inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold text-act">
              {t('grammar.similar')}
              <ChevronRight />
            </Link>
          )}
        </More>
      </div>
    </>
  )
}

/** A word of a lesson: the word with its reading, what it means, and one sentence. Its name opens its own page. */
export function WordEntry({ item }: { item: VocabItem }) {
  return (
    <>
      <div className="entry-head">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0">
            <Link to={`/word/${item.id}`} data-testid="word-link">
              <WordHead item={item} />
            </Link>
          </h2>
          <SpeakButton text={wordFurigana(item.word, item.reading)} className="-mr-2" />
        </div>
        <Loc text={meaningText(item)} block className="entry-mean" />
        <WordNotes item={item} />
      </div>
      <div className="entry-body">
        <ExampleLine
          className="entry-ex"
          furigana={item.example.furigana}
          translation={{ en: item.example.en, zhHant: item.example.zhHant }}
          mark={targetMark(item.example.ja, item.example.target)}
          level={item.level}
        />
      </div>
    </>
  )
}
