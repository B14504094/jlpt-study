import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useT, type Key } from '../i18n/index.ts'
import { useProgress } from '../store/progress.ts'
import { secondsLeft } from '../lib/clock.ts'
import { chosenText, reportable } from '../lib/reports.ts'
import { ReportButton } from './report.tsx'
import { readResume, useForgetOnUnmount, useForgetRoute, useRouteKey, writeResume } from '../lib/resume.ts'
import type { VocabItem } from '../data/schema.ts'
import { indexesOf, type TestAnswer, type TestQuestion } from '../lib/testAnswers.ts'
import type { ChoiceQuestion } from '../lib/types.ts'
import { PartsView, WriteView } from './handsOn.tsx'
import { CheckIcon } from './icons.tsx'
import { allowNextLeave, LeaveGuard } from './leaveGuard.ts'
import { BuildView, McView, OrderView, SpotView, TypeView, onControl } from './questions.tsx'
import { DESKTOP, SideBox, useFocusMode, useMinWidth } from './Shell.tsx'
import { Button, ProgressBar } from './ui.tsx'

export type Answers = (number | null)[]

/**
 * A test of choice questions gives choice indexes; a custom quiz may also ask typed, built, picked and
 * handwritten questions, whose answers are text (lib/testAnswers.ts).
 */
interface TestProps<A extends TestAnswer> {
  questions: (A extends number | null ? ChoiceQuestion : TestQuestion)[]
  /** Countdown in minutes; no timer when undefined. */
  minutes?: number
  onFinish: (answers: A[]) => void
  quitTo: string
  /** Ask before the learner leaves the page mid-test (off when the page around it guards a longer run). */
  guard?: boolean
  /** Words by id: a typed reading question shows the word's meaning. */
  vocab?: ReadonlyMap<string, VocabItem>
}

interface SavedTest {
  qids: string
  index: number
  answers: TestAnswer[]
  left: number
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Test mode: no feedback until the end, free navigation, optional countdown. */
export function Test<A extends TestAnswer = number | null>({ questions, minutes, onFinish, quitTo, guard = true, vocab }: TestProps<A>) {
  const t = useT()
  const navigate = useNavigate()
  // A reload (for example to apply an update) resumes the test where it was, timer included.
  const resumeKey = useRouteKey('test')
  const forgetRoute = useForgetRoute()
  useForgetOnUnmount(resumeKey)
  const qids = questions.map((q) => q.qid).join(',')
  const [saved] = useState(() => {
    const s = readResume<SavedTest>(resumeKey)
    return s && s.qids === qids && s.answers.length === questions.length ? s : undefined
  })
  const [index, setIndex] = useState(saved?.index ?? 0)
  const [answers, setAnswers] = useState<TestAnswer[]>(() => saved?.answers ?? questions.map(() => null))
  const [left, setLeft] = useState(saved?.left ?? (minutes ? minutes * 60 : 0))
  // The clock follows a deadline, not the number of timer ticks: a hidden tab or a locked phone
  // throttles timers, and counting ticks would let the section run on past the stated time.
  const deadline = useRef(Date.now() + left * 1000)
  const latest = useRef(answers)
  latest.current = answers
  const finished = useRef(false)
  // One question on the screen and nothing else: no navigation during a test.
  useFocusMode()
  const desktop = useMinWidth(DESKTOP)

  useEffect(() => {
    if (!finished.current) writeResume(resumeKey, { qids, index, answers, left } satisfies SavedTest)
  }, [resumeKey, qids, index, answers, left])

  const finish = (force = false) => {
    if (finished.current) return
    const blank = latest.current.filter((a) => a === null).length
    if (!force && blank > 0 && !window.confirm(t('checkpoint.unanswered', { n: blank }))) return
    finished.current = true
    writeResume(resumeKey, null)
    // A test is a day of study for the streak.
    useProgress.getState().touchDay()
    onFinish(latest.current as A[])
  }

  useEffect(() => {
    if (!minutes) return
    const tick = () => setLeft(secondsLeft(deadline.current))
    const id = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [minutes])
  useEffect(() => {
    if (minutes && left <= 0) finish(true)
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !onControl(e.target)) {
        e.preventDefault()
        setIndex((i) => Math.min(i + 1, questions.length - 1))
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [questions.length])

  const q: TestQuestion = questions[index]
  const select = (i: TestAnswer) => setAnswers((a) => (a[index] === i ? a : a.map((x, k) => (k === index ? i : x))))
  // Typed text, or tiles in order: an empty answer is no answer.
  const keep = (s: string) => select(s.trim() ? s : null)
  const saved_ = answers[index]
  const text = typeof saved_ === 'string' ? saved_ : undefined
  const choice = typeof saved_ === 'number' ? saved_ : null
  const answered = answers.filter((a) => a !== null).length
  const last = index === questions.length - 1

  const quit = (
    <button
      type="button"
      className="-my-2 inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-2 font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
      onClick={() => {
        if (window.confirm(t('checkpoint.quitConfirm'))) {
          finished.current = true
          forgetRoute()
          allowNextLeave()
          navigate(quitTo)
        }
      }}
    >
      {t('practice.quit')}
    </button>
  )
  const timer = minutes !== undefined && (
    <span
      role="timer"
      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 font-semibold tabular-nums ${left <= 60 ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-200 dark:bg-slate-800'}`}
      aria-label={t('checkpoint.timeLeft')}
    >
      {clock(Math.max(left, 0))}
    </span>
  )
  const count = <span className="whitespace-nowrap font-semibold">{t('checkpoint.q', { a: index + 1, b: questions.length })}</span>
  const about = (
    <>
      {q.section && <span>· {t(`section.${q.section}` as Key)} </span>}
      {q.itemType && <span>· {t(`item.${q.itemType}` as Key)} </span>}
      {q.level && <span>· {q.level}</span>}
    </>
  )
  const question = (
    <div key={q.qid} data-testid="question" data-kind={q.kind}>
      {q.kind === 'mc' ? (
        <McView q={q} exam selected={choice} revealed={false} onSelect={select} />
      ) : q.kind === 'order' ? (
        <OrderView q={q} selected={choice} revealed={false} onSelect={select} />
      ) : q.kind === 'spot' ? (
        <SpotView q={q} selected={choice} revealed={false} onSelect={select} />
      ) : q.kind === 'type' ? (
        <TypeView
          q={q}
          item={vocab?.get(q.itemIds[0])}
          revealed={false}
          initial={text}
          onChange={keep}
          onSubmit={(s) => {
            keep(s)
            if (!last) setIndex(index + 1)
          }}
        />
      ) : q.kind === 'build' ? (
        <BuildView q={q} revealed={false} initial={text ? indexesOf(text) : undefined} onChange={(p) => keep(p.join(','))} onSubmit={() => {}} />
      ) : q.kind === 'parts' ? (
        <PartsView q={q} revealed={false} picked={text ? indexesOf(text) : undefined} onChange={(p) => keep(p.join(','))} onSubmit={() => {}} />
      ) : text !== undefined ? (
        // Traced already: the kanji, finished (tracing it again would undo the slips).
        <WriteView q={q} revealed onDone={() => {}} />
      ) : (
        <WriteView q={q} revealed={false} onDone={(slips) => select(String(slips))} />
      )}
      <ReportButton key={`report-${q.qid}`} question={reportable(q)} chosen={chosenText(q, saved_)} />
    </div>
  )
  const prevNext = (
    <div className="mt-5 grid grid-cols-2 gap-2">
      <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
        {t('checkpoint.prev')}
      </Button>
      {last ? (
        <Button onClick={() => finish()} data-testid="finish">
          {t('checkpoint.finish')}
        </Button>
      ) : (
        <Button onClick={() => setIndex(index + 1)} data-testid="test-next">
          {t('common.next')}
        </Button>
      )}
    </div>
  )
  const grid = (
    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('checkpoint.sections')}>
      {questions.map((x, i) => (
        <button
          key={x.qid}
          type="button"
          onClick={() => setIndex(i)}
          aria-current={i === index ? 'step' : undefined}
          aria-label={answers[i] !== null ? `${t('checkpoint.q', { a: i + 1, b: questions.length })} · ${t('checkpoint.answered')}` : t('checkpoint.q', { a: i + 1, b: questions.length })}
          className={`relative h-11 w-11 rounded-lg text-sm font-semibold tabular-nums ${
            i === index
              ? 'bg-indigo-600 text-white'
              : answers[i] !== null
                ? 'bg-indigo-100 text-indigo-800 ring-2 ring-inset ring-indigo-500 dark:bg-indigo-950 dark:text-indigo-200 dark:ring-indigo-400'
                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {i + 1}
          {answers[i] !== null && <CheckIcon className="absolute right-0.5 top-0.5 h-3 w-3" />}
        </button>
      ))}
    </div>
  )
  const finishEarly = !last && (
    <Button variant="secondary" className="mt-4 w-full" onClick={() => finish()}>
      {t('checkpoint.finish')}
    </Button>
  )
  const leftText = <p className="mt-5 text-sm text-slate-600 dark:text-slate-300">{t('checkpoint.left', { n: questions.length - answered })}</p>

  // On a computer the question is centred; the clock, progress and question list sit in a side panel.
  if (desktop)
    return (
      <div data-testid="test" className="grid grid-cols-[minmax(0,1fr)_17rem] gap-10">
        {guard && <LeaveGuard active message={t('checkpoint.quitConfirm')} />}
        <div className="mx-auto w-full max-w-2xl">
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
            {count} {about}
          </p>
          {question}
          {prevNext}
        </div>
        <aside data-testid="test-side">
          <div className="sticky top-6 grid gap-4">
            <SideBox>
              <div className="flex items-center gap-2 text-sm">
                {count}
                <span className="ml-auto" />
                {timer}
                {quit}
              </div>
              <ProgressBar value={answered} max={questions.length} className="mt-3" />
              {leftText}
              {grid}
              {finishEarly}
            </SideBox>
            <SideBox title={t('practice.keysTitle')}>
              <ul className="grid gap-1 text-sm text-slate-600 dark:text-slate-300">
                <li>{t('practice.keysChoose')}</li>
                <li>{t('practice.keysNext')}</li>
              </ul>
            </SideBox>
          </div>
        </aside>
      </div>
    )

  return (
    <div data-testid="test">
      {guard && <LeaveGuard active message={t('checkpoint.quitConfirm')} />}
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {count}
        {/* On a phone the section and question type take a row of their own. */}
        <span className="order-last basis-full text-slate-600 sm:order-none sm:basis-auto dark:text-slate-400">{about}</span>
        <span className="ml-auto" />
        {timer}
        {quit}
      </div>
      <ProgressBar value={answered} max={questions.length} className="mb-5" />
      {question}
      {prevNext}
      {leftText}
      {grid}
      {finishEarly}
    </div>
  )
}
