import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { CHECKPOINT_MINUTES } from '../config.ts'
import { levelInfo, loadKanjiUpTo, parseLevelParam, useLevelData, type LevelData } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { conjKeyOf } from '../lib/conjDrill.ts'
import { isKnownItem } from '../lib/questions.ts'
import { DEFAULT_COUNTS, PASS_MARK, buildCheckpoint, scoreCheckpoint, type CheckpointResult } from '../lib/checkpoint.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { SECTIONS, type ChoiceQuestion } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { ConjItemRow } from '../components/conj.tsx'
import { BadgeIcon, CheckIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Loc } from '../components/Loc.tsx'
import { McView, OrderView } from '../components/questions.tsx'
import { Test, type Answers } from '../components/Test.tsx'
import { Button, Card, Chip, PageHeader, ProgressBar, Toggle, btn } from '../components/ui.tsx'
import { Loaded, NotFound, SectionTitle } from './common.tsx'

export function CheckpointPage() {
  const level = parseLevelParam(useParams().level)
  const state = useLevelData(level)
  if (!level) return <NotFound />
  return <Loaded state={state}>{(data) => <CheckpointBody key={level} data={data} />}</Loaded>
}

/** Every question again with the right answer, the learner's answer and the explanation. */
export function AnswerReview({ questions, answers }: { questions: ChoiceQuestion[]; answers: Answers }) {
  const t = useT()
  // The list (a mock exam has over a hundred questions with passages and players) is built only once it is opened.
  const [open, setOpen] = useState(false)
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-6 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{t('checkpoint.result.answers')}</summary>
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {open && questions.map((q, i) => (
          <div key={q.qid} className="p-4">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-400">
              {t('checkpoint.q', { a: i + 1, b: questions.length })}
              {answers[i] === null && <Chip>{t('checkpoint.result.noAnswer')}</Chip>}
            </p>
            {q.kind === 'mc' ? (
              <McView q={q} selected={answers[i]} revealed locked quiet onSelect={() => {}} />
            ) : (
              <OrderView q={q} selected={answers[i]} revealed locked onSelect={() => {}} />
            )}
            {q.translation && <Loc text={q.translation} block className="mt-2 text-sm text-slate-600 dark:text-slate-300" />}
            {q.kind === 'mc' && q.explain && <Loc text={q.explain} block className="mt-2 text-sm leading-relaxed" />}
          </div>
        ))}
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

  const start = async () => {
    const seed = randomSeed()
    // Kanji readings of this and the easier levels give the writing questions per-kanji homophones.
    const kanji = await loadKanjiUpTo(level).catch(() => data.kanji)
    setDone(null)
    setRun({ seed, questions: buildCheckpoint({ ...data, kanji }, mulberry32(seed)) })
    window.scrollTo(0, 0)
  }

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
  const sections = SECTIONS.filter(
    (id) =>
      (id !== 'usage' || (data.checkpoint?.usage?.length ?? 0) > 0) &&
      (id !== 'wordFormation' || (data.checkpoint?.wordFormation?.length ?? 0) > 0),
  )
  const approx = sections.reduce((n, id) => n + (id === 'reading' ? DEFAULT_COUNTS.reading * reading : DEFAULT_COUNTS[id]), 0)
  return (
    <>
      <PageHeader title={title} back={back} />
      <Card>
        {next && <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">{t('checkpoint.route', { from: level, to: next })}</p>}
        <p className="mt-1 leading-relaxed">
          {next ? t('checkpoint.intro', { level, pass: PASS_MARK, next }) : t('checkpoint.introFinal', { pass: PASS_MARK })}
        </p>
        <p className="mt-3 text-sm font-semibold">{t('checkpoint.sections')}</p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {sections.map((id) => (
            <li key={id}>
              <Chip>{t(`section.${id}`)}</Chip>
            </li>
          ))}
        </ul>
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
        <Button className="mt-4 w-full" onClick={start} data-testid="checkpoint-start">
          {t('checkpoint.start')}
        </Button>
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

  return (
    <div data-testid="checkpoint-result" data-passed={result.passed}>
      <PageHeader title={title} back={`/level/${level}`} />
      <Card className="text-center">
        <h2 className={`text-2xl font-bold ${result.passed ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
          {t(result.passed ? 'checkpoint.result.pass' : 'checkpoint.result.fail')}
        </h2>
        <p className="mt-2 text-5xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{result.percent}%</p>
        <p className="mt-1 text-slate-600 dark:text-slate-300">
          {t('checkpoint.result.score', { correct: result.correct, total: result.total, pct: result.percent })}
        </p>
        {!result.passed && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('checkpoint.result.need', { pass: PASS_MARK })}</p>}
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
      <Card className="grid gap-3">
        {result.sections.map((s) => (
          <div key={s.id}>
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
