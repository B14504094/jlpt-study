import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { conjReference } from '../data/conjugation.ts'
import { parseLevelParam } from '../data/index.ts'
import { useQuizContent } from '../data/quizContent.ts'
import type { ConjLessonId, Level, Localized, VocabItem } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import { FORM_JA, isVerbForm, looksIchidan, type ConjForm, type ConjGroup } from '../lib/conjugate.ts'
import { GROUP_KEY, drillPrompt } from '../lib/conjDrill.ts'
import {
  LESSON_LEVEL,
  LESSON_TARGETS,
  buildLessonDrill,
  freshLessonDrill,
  isConjLesson,
  lessonContent,
  lessonExamples,
  lessonForms,
  lessonPool,
  targetAnswer,
  type LessonTarget,
  type LessonWord,
} from '../lib/conjLessons.ts'
import { taughtBefore, type QuizContent } from '../lib/customQuiz.ts'
import { PASS_SHARE, doneKey } from '../lib/path.ts'
import { memoryOf } from '../lib/asked.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { ENDING_JA } from '../lib/types.ts'
import { useAsked } from '../store/asked.ts'
import { newStart } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { Arrow, Furi, GroupName } from '../components/conj.tsx'
import { ChevronRight } from '../components/icons.tsx'
import { Ja } from '../components/Ja.tsx'
import { LessonEnd, LessonHead } from '../components/lesson.tsx'
import { LangText, Loc, Name } from '../components/Loc.tsx'
import { Session } from '../components/Session.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { NextStep, StepNav } from './StepNav.tsx'

const ref = conjReference

/** The level and lesson of the route, when the lesson belongs to that level. */
function useLessonParams(): { level: Level; lesson: ConjLessonId } | undefined {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = params.lesson
  if (!level || !lesson || !isConjLesson(lesson) || LESSON_LEVEL[lesson] !== level) return undefined
  return { level, lesson }
}

/** Words the path has taught before the lesson: easier levels, and this level's vocabulary lessons before it. */

function useLessonContent(level: Level, lesson: ConjLessonId) {
  const forms = lessonForms(lesson).filter((f) => f !== GROUP_KEY)
  // A conjugation source loads the level and every easier one.
  return useQuizContent({ sources: [`conj:${level}:${forms[0] ?? 'masu'}`] })
}

export function ConjLessonPage() {
  const t = useT()
  const p = useLessonParams()
  const state = useLessonContent(p?.level ?? 'N5', p?.lesson ?? 'groups')
  if (!p) return <NotFound />
  const { level, lesson } = p
  return (
    <div>
      <LessonHead title={<Name text={lessonContent(lesson).title} />} back={`/path/${level}`} where={[level, t('conjLesson.kind')]} />
      <Loaded state={state}>
        {(c) => (
          <>
            <LessonBody level={level} lesson={lesson} taught={taughtBefore(c, level, lesson)} />
            <StepNav level={level} step={`conjugation:${lesson}`} />
          </>
        )}
      </Loaded>
    </div>
  )
}

function Rule({ text }: { text: Localized }) {
  return <Loc text={text} className="text-sm leading-relaxed" />
}

/** A table cell: one or more worked examples, or a dash when none of the words taught so far fits. */
function Examples({ items }: { items: ReactNode[] }) {
  return items.length ? <span className="flex flex-col gap-1">{items}</span> : <span className="text-soft">—</span>
}

function Th({ children }: { children: ReactNode }) {
  return <th className="whitespace-nowrap border-b border-line py-2 pr-3 text-left text-sm font-semibold text-soft">{children}</th>
}

function LessonBody({ level, lesson, taught }: { level: Level; lesson: ConjLessonId; taught: VocabItem[] }) {
  const t = useT()
  const content = lessonContent(lesson)
  const pool = useMemo(() => lessonPool(lesson, taught), [lesson, taught])
  const record = useProgress((s) => s.done[doneKey.conjLesson(level, lesson)])
  const examples = useMemo(() => lessonExamples(lesson, taught), [lesson, taught])
  const enough = pool.length >= 4
  // The rules of all forms open at the one of this lesson.
  const form = lessonForms(lesson).find((f) => f !== GROUP_KEY && isVerbForm(f))

  return (
    <div data-testid="conj-lesson">
      <p className="lesson-rule" data-testid="lesson-rule">
        <Loc text={content.rule} />
      </p>

      <section className="page-part">
        <h2>{t(lesson === 'groups' ? 'conjLesson.groupsTable' : 'conjLesson.table')}</h2>
        <div className="overflow-x-auto" data-testid="lesson-table">
          {lesson === 'groups' ? <GroupsTable pool={pool} /> : lesson === 'adj' ? <AdjTable pool={pool} /> : <VerbTable lesson={lesson} pool={pool} />}
        </div>
        {(lesson === 'te' || lesson === 'ta') && <SoundTable lesson={lesson} pool={pool} />}
        <Link to={form ? `/conjugation#form-${form}` : '/conjugation'} className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-act" data-testid="lesson-reference">
          {t('conjLesson.reference')}
          <ChevronRight />
        </Link>
      </section>

      {examples.length > 0 && (
        <section className="page-part">
          <h2>{t('conjLesson.examples')}</h2>
          <ul className="space-y-2" data-testid="lesson-examples">
            {examples.map(({ w, t: target, answer }) => (
              <li key={w.v.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <Arrow from={target.ending ? w.c : drillPrompt(w.c, target.form as ConjForm)} to={answer} className="text-xl" />
                <span className="text-sm text-soft">
                  <GroupName group={w.c.group} />
                  {answer.exception && (
                    <>
                      {' ‧ '}
                      <Loc text={ref.exceptions[answer.exception]} />
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LessonEnd
        practice={enough ? `/level/${level}/conjugation/${lesson}/drill` : undefined}
        label={t('conjLesson.start')}
        testid="lesson-start"
        about={
          <>
            <p>{enough ? t('conjLesson.drillAbout', { n: pool.length, pass: Math.round(PASS_SHARE * 100) }) : t('conjLesson.tooFew')}</p>
            {record && (
              <p className="mt-1 font-semibold text-act" data-testid="lesson-passed">
                {t('conjLesson.passed', { score: record.score ?? 100 })}
              </p>
            )}
          </>
        }
      />
    </div>
  )
}

/** Verb groups: how to tell each group, with the verbs taught so far (the look-alikes marked). */
function GroupsTable({ pool }: { pool: LessonWord[] }) {
  const t = useT()
  const table = lessonContent('groups').table!
  return (
    <table className="w-full min-w-[20rem] border-collapse align-top">
      <thead>
        <tr>
          <Th>{t('conjLesson.col.group')}</Th>
          <Th>{t('conjLesson.col.howToTell')}</Th>
          <Th>{t('conjLesson.col.examples')}</Th>
        </tr>
      </thead>
      <tbody>
        {([1, 2, 3] as const).map((g) => {
          const words = pool.filter((w) => w.c.group === g)
          const shown = [...words.filter((w) => g === 1 && looksIchidan(w.c.reading)), ...words].filter((w, i, all) => all.indexOf(w) === i).slice(0, 4)
          return (
            <tr key={g} className="border-b border-line align-top last:border-b-0" data-group={g}>
              <th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-semibold">
                <span className="flex flex-col">
                  <GroupName group={g} />
                  <Ja text={ref.groups[g - 1].ja} className="text-xs font-normal text-soft" />
                </span>
              </th>
              <td className="py-2 pr-3">
                <Rule text={table[`g${g}`]} />
              </td>
              <td className="py-2">
                <Examples
                  items={shown.map((w) => (
                    <span key={w.v.id} className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                      <Furi w={w.c} />
                      {g === 1 && looksIchidan(w.c.reading) && (
                        <span className="rounded bg-wash px-1 text-[0.7rem] text-ink" data-testid="lookalike">
                          {t('conjLesson.lookalike')}
                        </span>
                      )}
                    </span>
                  ))}
                />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

const targetLabel = (target: LessonTarget) => (target.ending ? `〜${ENDING_JA[target.ending]}` : FORM_JA[target.form as ConjForm])

/** One row per verb group: the rule of each form the lesson teaches, and a taught verb made into it. */
function VerbTable({ lesson, pool }: { lesson: ConjLessonId; pool: LessonWord[] }) {
  const t = useT()
  const forms = lessonForms(lesson).filter((f): f is ConjForm => f !== GROUP_KEY)
  const targets = LESSON_TARGETS[lesson]
  return (
    <table className="w-full min-w-[20rem] border-collapse">
      <thead>
        <tr>
          <Th>{t('conjLesson.col.group')}</Th>
          {forms.map((f) => (
            <Th key={f}>
              <Ja text={FORM_JA[f]} />
            </Th>
          ))}
          <Th>{t('conjLesson.col.examples')}</Th>
        </tr>
      </thead>
      <tbody>
        {([1, 2, 3] as const).map((g) => {
          const w = pool.find((x) => x.c.group === g && targets.every((tg) => targetAnswer(x.c, tg)))
          return (
            <tr key={g} className="border-b border-line align-top last:border-b-0" data-group={g}>
              <th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-semibold">
                <GroupName group={g} />
              </th>
              {forms.map((f) => {
                const rule = ref.forms.find((x) => x.form === f)?.rules[`g${g}`]
                return <td key={f} className="py-2 pr-3">{rule && <Rule text={rule} />}</td>
              })}
              <td className="py-2">
                <Examples
                  items={
                    w
                      ? targets.map((tg) => (
                          <span key={targetLabel(tg)} className="whitespace-nowrap">
                            <Arrow from={tg.ending ? w.c : drillPrompt(w.c, tg.form as ConjForm)} to={targetAnswer(w.c, tg)!} />
                          </span>
                        ))
                      : []
                  }
                />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** い- and な-adjectives: the rule for each form, and a taught adjective made into it. */
function AdjTable({ pool }: { pool: LessonWord[] }) {
  const t = useT()
  const targets = LESSON_TARGETS.adj
  const types: ConjGroup[] = ['i', 'na']
  return (
    <table className="w-full min-w-[20rem] border-collapse">
      <thead>
        <tr>
          <Th>{t('conjLesson.col.type')}</Th>
          {targets.map((tg) => (
            <Th key={tg.form}>{t(`conj.form.${tg.form as 'past'}`)}</Th>
          ))}
        </tr>
      </thead>
      <tbody>
        {types.map((type) => {
          const w = pool.find((x) => x.c.group === type && !targetAnswer(x.c, targets[0])?.exception)
          return (
            <tr key={type} className="border-b border-line align-top last:border-b-0" data-group={type}>
              <th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-semibold">
                <GroupName group={type} />
              </th>
              {targets.map((tg) => {
                const rule = ref.adjectives.forms.find((x) => x.form === tg.form)?.rules[type === 'i' ? 'i' : 'na']
                const answer = w && targetAnswer(w.c, tg)
                return (
                  <td key={tg.form} className="py-2 pr-3">
                    {rule && <Rule text={rule} />}
                    {w && answer && (
                      <div className="mt-1">
                        <Arrow from={w.c} to={answer} />
                      </div>
                    )}
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
      <caption className="caption-bottom pt-2 text-left text-sm text-soft">
        <Loc text={ref.adjectives.types.i.about} />
      </caption>
    </table>
  )
}

/** The て / た sound changes of Group 1, each with a taught verb that ends that way. */
function SoundTable({ lesson, pool }: { lesson: 'te' | 'ta'; pool: LessonWord[] }) {
  const t = useT()
  const lang = useLang()
  const form = lesson
  return (
    <div className="mt-4 overflow-x-auto">
      <h3 className="font-semibold">
        <LangText lang={lang}>{t('conjLesson.soundChanges')}</LangText>
      </h3>
      <table className="mt-1 w-full min-w-[18rem] border-collapse" data-testid="sound-table">
        <thead>
          <tr>
            <Th>{t('conj.teTa.ending')}</Th>
            <Th>
              <Ja text={FORM_JA[form]} />
            </Th>
            <Th>{t('conjLesson.col.examples')}</Th>
          </tr>
        </thead>
        <tbody>
          {ref.teTa.rows.map((row) => {
            const words = pool.filter((w) => w.c.group === 1 && row.endings.includes(w.c.reading.slice(-1)) && !targetAnswer(w.c, { form })?.exception)
            return (
              <tr key={row.endings.join()} className="border-b border-line align-top last:border-b-0">
                <td className="py-2 pr-3">
                  <Ja text={row.endings.join('・')} />
                </td>
                <td className="py-2 pr-3">
                  <Ja text={form === 'te' ? row.te : row.ta} />
                </td>
                <td className="py-2">
                  <Examples items={words.slice(0, 2).map((w) => <Arrow key={w.v.id} from={w.c} to={targetAnswer(w.c, { form })!} />)} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {pool.some((w) => targetAnswer(w.c, { form })?.exception === 'iku') && (
        <p className="mt-2 text-sm">
          <Loc text={ref.exceptions.iku} />
        </p>
      )}
    </div>
  )
}

// ---------- the drill ----------

export function ConjLessonDrillPage() {
  const t = useT()
  const p = useLessonParams()
  const state = useLessonContent(p?.level ?? 'N5', p?.lesson ?? 'groups')
  // A new ?seed= is a new run (the same page stays mounted when only the address changes).
  const seedParam = useSearchParams()[0].get('seed')
  if (!p) return <NotFound />
  return (
    <div>
      <PageHeader title={<Name text={lessonContent(p.lesson).title} />} back={`/level/${p.level}/conjugation/${p.lesson}`} />
      <Loaded state={state}>{(c) => <LessonDrill key={`${p.lesson} ${seedParam ?? ''}`} level={p.level} lesson={p.lesson} content={c} />}</Loaded>
      <span className="sr-only">{t('conjLesson.drill')}</span>
    </div>
  )
}

function LessonDrill({ level, lesson, content }: { level: Level; lesson: ConjLessonId; content: QuizContent }) {
  const taught = useMemo(() => taughtBefore(content, level, lesson), [content, level, lesson])
  // ?seed= gives the same questions again (a shared link, a test); Restart always draws new ones.
  const [params] = useSearchParams()
  const given = Number(params.get('seed'))
  // (A link with a seed is always the same drill.)
  const build = (given?: number) => {
    const seed = given ?? randomSeed()
    return { seed, questions: given ? buildLessonDrill(lesson, taught, mulberry32(seed)) : newStart(freshLessonDrill(lesson, taught, mulberry32(seed), memoryOf(useAsked.getState().map))) }
  }
  const [run, setRun] = useState(() => build(Number.isInteger(given) && given > 0 ? given : undefined))
  const markDone = useProgress((s) => s.markDone)
  const grammar = useMemo(() => new Map(), [])
  return (
    <Session
      key={run.seed}
      questions={run.questions}
      vocab={content.words}
      grammar={grammar}
      mode="practice"
      level={level}
      exitTo={`/level/${level}/conjugation/${lesson}`}
      onRestart={() => setRun(build())}
      lesson={{
        end: (passed) => ({ finished: passed }),
        next: <NextStep level={level} step={`conjugation:${lesson}`} back={`/level/${level}/conjugation/${lesson}`} />,
      }}
      onComplete={(correct, total) => {
        // 80 % or more finishes the lesson's step on the path.
        if (total > 0 && correct >= total * PASS_SHARE) markDone(doneKey.conjLesson(level, lesson), Math.round((correct / total) * 100))
      }}
    />
  )
}

