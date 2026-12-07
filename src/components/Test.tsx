import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useT, type Key } from '../i18n/index.ts'
import { readResume, useForgetOnUnmount, useForgetRoute, useRouteKey, writeResume } from '../lib/resume.ts'
import type { ChoiceQuestion } from '../lib/types.ts'
import { McView, OrderView, onControl } from './questions.tsx'
import { Button, ProgressBar } from './ui.tsx'

export type Answers = (number | null)[]

interface TestProps {
  questions: ChoiceQuestion[]
  /** Countdown in minutes; no timer when undefined. */
  minutes?: number
  onFinish: (answers: Answers) => void
  quitTo: string
}

interface SavedTest {
  qids: string
  index: number
  answers: Answers
  left: number
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Test mode: no feedback until the end, free navigation, optional countdown. */
export function Test({ questions, minutes, onFinish, quitTo }: TestProps) {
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
  const [answers, setAnswers] = useState<Answers>(() => saved?.answers ?? questions.map(() => null))
  const [left, setLeft] = useState(saved?.left ?? (minutes ? minutes * 60 : 0))
  const latest = useRef(answers)
  latest.current = answers
  const finished = useRef(false)

  useEffect(() => {
    if (!finished.current) writeResume(resumeKey, { qids, index, answers, left } satisfies SavedTest)
  }, [resumeKey, qids, index, answers, left])

  const finish = (force = false) => {
    if (finished.current) return
    const blank = latest.current.filter((a) => a === null).length
    if (!force && blank > 0 && !window.confirm(t('checkpoint.unanswered', { n: blank }))) return
    finished.current = true
    writeResume(resumeKey, null)
    onFinish(latest.current)
  }

  useEffect(() => {
    if (!minutes) return
    const id = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(id)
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

  const q = questions[index]
  const select = (i: number) => setAnswers((a) => a.map((x, k) => (k === index ? i : x)))
  const answered = answers.filter((a) => a !== null).length
  const last = index === questions.length - 1

  return (
    <div data-testid="test">
      <div className="mb-2 flex items-center gap-3 text-sm">
        <span className="font-semibold">{t('checkpoint.q', { a: index + 1, b: questions.length })}</span>
        {q.section && <span className="text-slate-600 dark:text-slate-400">· {t(`section.${q.section}` as Key)}</span>}
        {q.itemType && <span className="text-slate-600 dark:text-slate-400">· {t(`item.${q.itemType}` as Key)}</span>}
        {q.level && <span className="text-slate-600 dark:text-slate-400">· {q.level}</span>}
        <span className="ml-auto" />
        {minutes !== undefined && (
          <span
            className={`rounded-full px-3 py-1 font-semibold tabular-nums ${left <= 60 ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-200 dark:bg-slate-800'}`}
            aria-label={t('checkpoint.timeLeft')}
          >
            {clock(Math.max(left, 0))}
          </span>
        )}
        <button
          type="button"
          className="-my-2 inline-flex min-h-11 items-center px-2 font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          onClick={() => {
            if (window.confirm(t('checkpoint.quitConfirm'))) {
              finished.current = true
              forgetRoute()
              navigate(quitTo)
            }
          }}
        >
          {t('practice.quit')}
        </button>
      </div>
      <ProgressBar value={answered} max={questions.length} className="mb-5" />

      <div key={q.qid} data-testid="question" data-kind={q.kind}>
        {q.kind === 'mc' ? (
          <McView q={q} exam selected={answers[index]} revealed={false} onSelect={select} />
        ) : (
          <OrderView q={q} selected={answers[index]} revealed={false} onSelect={select} />
        )}
      </div>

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

      <div className="mt-5 flex flex-wrap gap-1.5" aria-label={t('checkpoint.sections')}>
        {questions.map((x, i) => (
          <button
            key={x.qid}
            type="button"
            onClick={() => setIndex(i)}
            aria-current={i === index}
            className={`h-11 w-11 rounded-lg text-sm font-semibold tabular-nums ${
              i === index
                ? 'bg-indigo-600 text-white'
                : answers[i] !== null
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {!last && (
        <button type="button" onClick={() => finish()} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-indigo-600 dark:text-indigo-400">
          {t('checkpoint.finish')}
        </button>
      )}
    </div>
  )
}
