import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { CHECKPOINT_MINUTES } from '../config.ts'
import { levelInfo, parseLevelParam, useLevelData, type LevelData } from '../data/index.ts'
import { loadOptions } from '../data/options.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import { conjKeyOf } from '../lib/conjDrill.ts'
import { chosenText, reportable } from '../lib/reports.ts'
import { ReportButton } from '../components/report.tsx'
import { isKnownItem } from '../lib/questions.ts'
import { DEFAULT_COUNTS, PASS_MARK, buildCheckpoint, hasConjSection, scoreCheckpoint, type CheckpointResult } from '../lib/checkpoint.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { gradeAnswer, indexesOf, type TestAnswer, type TestQuestion } from '../lib/testAnswers.ts'
import { SECTIONS, type ChoiceQuestion } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { ConjItemRow } from '../components/conj.tsx'
import { BadgeIcon, CheckIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Loc, TxtView } from '../components/Loc.tsx'
import { PartsView } from '../components/handsOn.tsx'
import { Ja } from '../components/Ja.tsx'
import { BuildView, McView, OrderView, SpotView, builtSentence } from '../components/questions.tsx'
import { Test, type Answers } from '../components/Test.tsx'
import { Pager } from '../components/Pager.tsx'
import { Button, Card, Chip, PageHeader, ProgressBar, Toggle, btn } from '../components/ui.tsx'
import { Loaded, NotFound, SectionTitle, useStart } from './common.tsx'

export function CheckpointPage() {
  const level = parseLevelParam(useParams().level)
  const state = useLevelData(level)
  if (!level) return <NotFound />
  return <Loaded state={state}>{(data) => <CheckpointBody key={level} data={data} />}</Loaded>
}

/** Every question again with the right answer, the learner's answer and the explanation. */
/** Questions of a long review shown at a time. */
const REVIEW_PAGE = 25

/** Every question with its answer. A list, or (a custom quiz of any size) questions that are asked for when they are shown. */
export function AnswerReview({ questions, answers }: { questions: readonly TestQuestion[] | { total: number; at: (i: number) => TestQuestion }; answers: readonly TestAnswer[] }) {
  const t = useT()
  const lang = useLang()
  // The list (a mock exam has over a hundred questions with passages and players) is built only once it is opened.
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState(0)
  const list = useRef<HTMLDetailsElement>(null)
  const { total, at } = 'at' in questions && 'total' in questions ? questions : { total: questions.length, at: (i: number) => questions[i] }
  const from = page * REVIEW_PAGE
  const shown = open ? Array.from({ length: Math.max(0, Math.min(total, from + REVIEW_PAGE) - from) }, (_, k) => from + k) : []
  const pager = (
    <Pager
      page={page}
      size={REVIEW_PAGE}
      total={total}
      testid="review-pager"
      onPage={(p) => {
        setPage(p)
        list.current?.scrollIntoView({ block: 'start' })
      }}
    />
  )
  return (
    <details ref={list} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-6 rounded-2xl surface">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{t('checkpoint.result.answers')}</summary>
      {open && pager}
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {shown.map((i) => {
          const q = at(i)
          const a = answers[i] ?? null
          const choice = typeof a === 'number' ? a : null
          const text = typeof a === 'string' ? a : ''
          const right = gradeAnswer(q, a)
          return (
            <div key={q.qid} className="p-4" data-testid="review-item" data-kind={q.kind} data-correct={right ?? undefined}>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-400">
                {t('checkpoint.q', { a: i + 1, b: total })}
                {a === null && <Chip>{t('checkpoint.result.noAnswer')}</Chip>}
              </p>
              {q.kind === 'mc' ? (
                <McView q={q} selected={choice} revealed locked quiet onSelect={() => {}} />
              ) : q.kind === 'order' ? (
                <OrderView q={q} selected={choice} revealed locked onSelect={() => {}} />
              ) : q.kind === 'spot' ? (
                <SpotView q={q} selected={choice} revealed locked onSelect={() => {}} />
              ) : q.kind === 'build' ? (
                <>
                  <BuildView q={q} picked={indexesOf(text)} revealed correct={!!right} onSubmit={() => {}} />
                  {!right && (
                    <p className="text-sm" data-testid="review-answer">
                      {t('practice.answer')}
                      {lang === 'en' ? ': ' : '：'}
                      <Ja text={builtSentence(q)} className="text-lg font-semibold" />
                    </p>
                  )}
                </>
              ) : q.kind === 'parts' ? (
                <PartsView q={q} picked={indexesOf(text)} revealed onSubmit={() => {}} />
              ) : q.kind === 'write' ? (
                <p className="text-lg" data-testid="review-answer">
                  <span lang="ja" className="mr-3 text-4xl">
                    {q.char}
                  </span>
                  {a === null ? null : right ? t('q.write.clean') : t('q.write.slips', { n: Number(text) || 0 })}
                </p>
              ) : (
                <div data-testid="review-answer">
                  {q.sentence ? <TxtView value={q.sentence} className="text-lg leading-loose" /> : <Ja text={q.word} furigana="never" className="text-2xl font-semibold" />}
                  {(q.base || q.pattern) && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {q.base && <Ja text={q.base} className="mr-3 font-semibold" />}
                      {q.pattern && <Ja text={q.pattern} className="font-semibold" />}
                    </p>
                  )}
                  {q.hint && <Loc text={q.hint} block className="mt-1 text-sm text-slate-600 dark:text-slate-300" />}
                  <p className="mt-1">
                    {text && (
                      <span lang="ja" className={`mr-3 ${right ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-rose-700 line-through dark:text-rose-400'}`}>
                        {text}
                      </span>
                    )}
                    {!right && (
                      <>
                        {t('practice.answer')}
                        {lang === 'en' ? ': ' : '：'}
                        {q.input === 'romaji' ? (
                          <span className="font-semibold">{q.accept?.[0]}</span>
                        ) : q.answer ? (
                          <Ja text={q.answer} className="font-semibold" />
                        ) : (
                          <span lang="ja" className="font-semibold">
                            {q.reading}
                          </span>
                        )}
                      </>
                    )}
                  </p>
                </div>
              )}
              {q.kind !== 'type' && q.kind !== 'parts' && q.kind !== 'write' && q.translation && (
                <Loc text={q.translation} block className="mt-2 text-sm text-slate-600 dark:text-slate-300" />
              )}
              {(q.kind === 'mc' || q.kind === 'type') && q.explain && <Loc text={q.explain} block className="mt-2 text-sm leading-relaxed" />}
              <ReportButton question={reportable(q)} chosen={chosenText(q, a)} />
            </div>
          )
        })}
      </div>
    </details>
  )
}

function CheckpointBody({ data }: { data: LevelData }) {
  const t = useT()
  const level = data.level
  const next = LEVELS[LEVELS.indexOf(level) + 1] as Level | undefined
  const record = useProgress((s) => s.checkpoints[level])
  const recordCheckpoint = useProgress((s) => s.recordCheckpoint)
  const recordConj = useProgress((s) => s.recordConj)
  const timer = useSettings((s) => s.timer)
  const setSettings = useSettings((s) => s.set)
  const [run, setRun] = useResumable<{ seed: number; questions: ChoiceQuestion[] } | null>('run', null)
  const [done, setDone] = useResumable<{ answers: Answers; result: CheckpointResult } | null>('done', null)

  const title = level === 'N1' ? t('checkpoint.titleFinal') : t('checkpoint.title', { level })
  const available = levelInfo(level).checkpoint && data.checkpoint !== null && data.vocab.length > 0 && data.grammar.length > 0
  const back = `/level/${level}`

  const { start, busy, error } = useStart(async () => {
    const seed = randomSeed()
    // The test draws on the whole level: its words' and grammar points' options.
    await loadOptions([...data.vocab, ...data.grammar])
    setDone(null)
    setRun({ seed, questions: buildCheckpoint(data, mulberry32(seed)) })
    window.scrollTo(0, 0)
  })

  if (!available) {
    return (
      <>
        <PageHeader title={title} back={back} />
        <Card className="text-center">
          <p className="py-6 text-slate-600 dark:text-slate-300">{t('checkpoint.unavailable')}</p>
        </Card>
      </>
    )
  }

  if (run && done) {
    return <ResultView data={data} title={title} next={next} questions={run.questions} done={done} onRetake={start} />
  }

  if (run) {
    return (
      <>
        <PageHeader title={title} />
        <Test
          key={run.seed}
          questions={run.questions}
          minutes={timer ? CHECKPOINT_MINUTES : undefined}
          quitTo={back}
          onFinish={(answers) => {
            const result = scoreCheckpoint(run.questions, answers)
            recordCheckpoint(level, result.percent, result.passed)
            // Conjugation questions count towards the accuracy of their form.
            run.questions.forEach((q, i) => {
              const form = conjKeyOf(q)
              if (form) recordConj(form, answers[i] === q.answer)
            })
            setDone({ answers, result })
            window.scrollTo(0, 0)
          }}
        />
      </>
    )
  }

  const reading = data.checkpoint?.passages[0]?.questions.length ?? 0
  const conj = hasConjSection(level)
  const sections = SECTIONS.filter(
    (id) =>
      (id !== 'usage' || (data.checkpoint?.usage?.length ?? 0) > 0) &&
      (id !== 'wordFormation' || (data.checkpoint?.wordFormation?.length ?? 0) > 0) &&
      // Conjugation (not a JLPT question type) is listed last, on its own.
      id !== 'conjugation',
  )
  const listed = conj ? [...sections, 'conjugation' as const] : sections
  const approx = listed.reduce((n, id) => n + (id === 'reading' ? DEFAULT_COUNTS.reading * reading : DEFAULT_COUNTS[id]), 0)
  return (
    <>
      <PageHeader title={title} back={back} />
      <Card>
        {next && <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">{t('checkpoint.route', { from: level, to: next })}</p>}
        <p className="mt-1 leading-relaxed">
          {next ? t('checkpoint.intro', { level, pass: PASS_MARK, next }) : t('checkpoint.introFinal', { pass: PASS_MARK })}
        </p>
        <p className="mt-3 text-sm font-semibold">{t('checkpoint.sections')}</p>
        <ul className="mt-1 flex flex-wrap gap-1.5" data-testid="checkpoint-sections">
          {listed.map((id) => (
            <li key={id} data-section={id}>
              <Chip className={id === 'conjugation' ? 'ring-1 ring-inset ring-slate-400 dark:ring-slate-500' : undefined}>{t(`section.${id}`)}</Chip>
            </li>
          ))}
        </ul>
        {conj && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300" data-testid="checkpoint-conj-note">
            {t('checkpoint.introConj', { pass: PASS_MARK })}
          </p>
        )}
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t('checkpoint.questions', { n: approx })}</p>
        <label className="mt-4 flex items-center justify-between gap-3">
          <span>{t('checkpoint.timer', { n: CHECKPOINT_MINUTES })}</span>
          <Toggle checked={timer} onChange={(v) => setSettings({ timer: v })} label={t('checkpoint.timer', { n: CHECKPOINT_MINUTES })} />
        </label>
        {record && (
          <p className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            {t('checkpoint.best', { n: record.best })}
            {record.passed && (
              <Chip className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{t('checkpoint.passed')}</Chip>
            )}
          </p>
        )}
        <Button className="mt-4 w-full" onClick={start} disabled={busy} data-testid="checkpoint-start">
          {t('checkpoint.start')}
        </Button>
        {error}
      </Card>
    </>
  )
}

/** A long list of weak items makes the result page several screens tall: the first few, then "show all". */
const WEAK_SHOWN = 8

function ResultView({
  data,
  title,
  next,
  questions,
  done,
  onRetake,
}: {
  data: LevelData
  title: string
  next: Level | undefined
  questions: ChoiceQuestion[]
  done: { answers: Answers; result: CheckpointResult }
  onRetake: () => void
}) {
  const t = useT()
  const addMistakes = useProgress((s) => s.addMistakes)
  const [added, setAdded] = useState(false)
  const [allWeak, setAllWeak] = useState(false)
  const { result, answers } = done
  const level = data.level
  const weak = result.weakIds.filter((id) => isKnownItem(id, { vocab: data.vocabById, grammar: data.grammarById }))
  const conj = result.conjugation

  return (
    <div data-testid="checkpoint-result" data-passed={result.passed}>
      <PageHeader title={title} back={`/level/${level}`} />
      <Card className="text-center">
        <h2 className={`text-2xl font-bold ${result.passed ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
          {t(result.passed ? 'checkpoint.result.pass' : 'checkpoint.result.fail')}
        </h2>
        {conj && <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{t('checkpoint.result.jlpt')}</p>}
        <p className={`${conj ? 'mt-1' : 'mt-2'} text-5xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400`} data-testid="checkpoint-percent">
          {result.percent}%
        </p>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          {t('checkpoint.result.score', { correct: result.correct, total: result.total, pct: result.percent })}
        </p>
        {conj && (
          <div className="mx-auto mt-4 max-w-sm rounded-xl bg-slate-100 p-3 dark:bg-slate-800" data-testid="checkpoint-conj" data-passed={conj.percent >= PASS_MARK}>
            <p className="text-sm font-semibold">{t('section.conjugation')}</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums">{conj.percent}%</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('checkpoint.result.score', { correct: conj.correct, total: conj.total, pct: conj.percent })}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('checkpoint.result.conjAbout', { pass: PASS_MARK })}</p>
          </div>
        )}
        {!result.passed && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t(conj ? 'checkpoint.result.needBoth' : 'checkpoint.result.need', { pass: PASS_MARK })}</p>
        )}
        {result.passed && (
          <div className="mt-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-semibold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
              <BadgeIcon /> {t('checkpoint.result.badge', { name: t(`badge.${level}`) })}
            </p>
            {next && <p className="text-sm font-medium">{t('checkpoint.result.unlocked', { level: next })}</p>}
          </div>
        )}
        {/* After a pass the next level is the main step; after a miss it is another try. */}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {result.passed && next ? (
            <Link to={`/level/${next}`} className={btn('primary')}>
              {t('checkpoint.result.toLevel', { level: next })}
            </Link>
          ) : result.passed ? (
            <Link to={`/level/${level}`} className={btn('primary')}>
              {t('checkpoint.result.toLevel', { level })}
            </Link>
          ) : (
            <Button onClick={onRetake} data-testid="checkpoint-retake">
              {t('checkpoint.result.retake')}
            </Button>
          )}
          {result.passed ? (
            <Button variant="secondary" onClick={onRetake} data-testid="checkpoint-retake">
              {t('checkpoint.result.retake')}
            </Button>
          ) : (
            <Link to={`/level/${level}`} className={btn('secondary')}>
              {t('checkpoint.result.toLevel', { level })}
            </Link>
          )}
        </div>
      </Card>

      <SectionTitle>{t('checkpoint.result.sections')}</SectionTitle>
      <Card className="grid gap-3" data-testid="checkpoint-section-scores">
        {result.sections.map((s) => (
          <div key={s.id} data-section={s.id}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{t(`section.${s.id}`)}</span>
              <span className="tabular-nums text-slate-600 dark:text-slate-400">
                {s.correct} / {s.total}
              </span>
            </div>
            <ProgressBar value={s.correct} max={s.total} />
          </div>
        ))}
      </Card>

      <SectionTitle>{t('checkpoint.result.weak')}</SectionTitle>
      {weak.length === 0 ? (
        <Card>
          <p className="text-slate-600 dark:text-slate-300">{t('checkpoint.result.weakNone')}</p>
        </Card>
      ) : (
        <>
          <Button
            variant="secondary"
            className="mb-3 w-full"
            disabled={added}
            onClick={() => {
              addMistakes(weak)
              setAdded(true)
            }}
          >
            {added ? (
              <>
                <CheckIcon /> {t('checkpoint.result.added')}
              </>
            ) : (
              t('checkpoint.result.addMistakes')
            )}
          </Button>
          <div className="grid gap-2.5">
            {(allWeak ? weak : weak.slice(0, WEAK_SHOWN)).map((id) => {
              if (id.includes('#')) return <ConjItemRow key={id} id={id} vocab={data.vocabById} />
              const v = data.vocabById.get(id)
              const g = data.grammarById.get(id)
              return v ? <VocabCard key={id} item={v} showExample={false} /> : g ? <GrammarRow key={id} point={g} /> : null
            })}
          </div>
          {!allWeak && weak.length > WEAK_SHOWN && (
            <Button variant="secondary" className="mt-3 w-full" onClick={() => setAllWeak(true)} data-testid="weak-show-all">
              {t('checkpoint.result.showAll', { n: weak.length })}
            </Button>
          )}
        </>
      )}

      <AnswerReview questions={questions} answers={answers} />
    </div>
  )
}
