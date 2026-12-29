import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { GrammarPoint, Level, VocabItem } from '../data/schema.ts'
import { num, useLang, useT } from '../i18n/index.ts'
import { baseItemId, conjKeyOf } from '../lib/conjDrill.ts'
import { chosenText, reportable } from '../lib/reports.ts'
import { ReportButton } from './report.tsx'
import { PASS_SHARE, scoreOf, percent, shownPercent } from '../lib/path.ts'
import { buildCorrect, checkTyped } from '../lib/practiceGen.ts'
import { practiceType } from '../lib/practiceTypes.ts'
import { readResume, useForgetOnUnmount, useForgetRoute, useRouteKey, writeResume } from '../lib/resume.ts'
import { gradeFromAnswer, type Grade } from '../lib/srs.ts'
import type { Question } from '../lib/types.ts'
import { beginRound, useAsked, useSeen } from '../store/asked.ts'
import { useOpened } from '../store/opened.ts'
import { textOf } from '../lib/seenTexts.ts'
import { useProgress } from '../store/progress.ts'
import { ConjItemRow } from './conj.tsx'
import { Feedback, type Outcome } from './Feedback.tsx'
import { MemoryView, PartsView, WriteView } from './handsOn.tsx'
import { GrammarRow, VocabCard } from './items.tsx'
import { allowNextLeave, useLeaveGuard } from './leaveGuard.ts'
import { BuildView, FlashView, MatchView, McView, OrderView, QuestionLabel, SpotView, TypeView, onControl } from './questions.tsx'
import { useFocusMode } from './Shell.tsx'
import { Keys, Stage, StageBar } from './Stage.tsx'
import { NoQuestions } from './NoQuestions.tsx'
import { Button, Result, btn } from './ui.tsx'
import { partsCorrect } from '../lib/kanjiPractice.ts'

/** A quiz of any length: its questions are asked for one at a time, and its results are saved by the page. */
export interface SessionDeck {
  total: number
  at: (i: number) => Question | undefined
  /** The results so far (a quiz that is picked up again goes on after them). */
  results: readonly (boolean | null)[]
  /** Called with every result, before the next question. */
  onResult: (i: number, result: boolean | null) => void
}

export interface SessionProps {
  questions: Question[]
  /** Used instead of `questions`: leaving such a session loses nothing, so it does not ask first. */
  deck?: SessionDeck
  vocab: ReadonlyMap<string, VocabItem>
  grammar: ReadonlyMap<string, GrammarPoint>
  /** In a mistakes session a correct answer removes the item from the mistakes list. */
  mode: 'practice' | 'review' | 'mistakes'
  exitTo: string
  onRestart: () => void
  /** The questions are of a lesson or path step of this level: it is the one studied last. */
  level?: Level
  /** Record answers in spaced repetition and the mistakes list (kana drills do not). Default true. */
  track?: boolean
  /** Called with each question that comes on the screen. */
  onShown?: (q: Question) => void
  /** Called once when the last question is answered. */
  onComplete?: (correct: number, total: number) => void
  /** Rows for missed items that are not words, grammar points or conjugations (kanji, topic questions). */
  renderMissed?: (id: string) => ReactNode
  /**
   * Replaces the summary at the end: gets each question's result (true right, false wrong, null
   * skipped) in question order.
   */
  summary?: (results: (boolean | null)[]) => ReactNode
  /** Something to know before starting, shown with the first question. */
  note?: ReactNode
  /** The practice is a lesson's: its end says whether the lesson is finished, and the main button does what comes next. */
  lesson?: LessonOf
  /** The question types switched off in Settings are not asked here: when there is nothing to ask, that is why. */
  switchable?: boolean
  /** The daily round of reviews: what its end says, and whether there is another round. */
  round?: { title: string; again?: string }
}

export interface LessonOf {
  /** Asked when the last question is answered; `passed`: enough of the round was right. */
  end: (passed: boolean) => LessonEnd
  /** The button to the next step of the study path. */
  next: ReactNode
}
export interface LessonEnd {
  finished: boolean
  /** How many of its words, grammar points or kanji are left; `missed`: some of them were asked, and wrong. */
  left?: number
  missed?: boolean
  /** Every question the lesson has was asked. */
  allAsked?: boolean
}

interface Result {
  correct: boolean
  missedIds: string[]
  /** Skipped: not answered, which is not a mistake. */
  skipped?: boolean
}

/** What a reload (for example to apply an update) needs to resume the session in the same tab. */
interface SavedSession {
  questions: Question[]
  index: number
  selected: number | null
  typed: string
  feedback: Outcome | null
  results: Result[]
}

/** Is a saved session (from this or an older build, or edited by hand) safe to resume? */
function isSavedSession(s: SavedSession | undefined): s is SavedSession {
  return (
    !!s &&
    typeof s === 'object' &&
    Array.isArray(s.questions) &&
    s.questions.every((q) => !!q && typeof q === 'object' && typeof q.kind === 'string' && Array.isArray(q.itemIds)) &&
    Number.isInteger(s.index) &&
    s.index >= 0 &&
    s.index < s.questions.length &&
    Array.isArray(s.results)
  )
}

/**
 * Runs a practice session: one question at a time with feedback, then a summary. Any question can be skipped (the
 * button, or S): its answer is shown, and nothing is recorded in spaced repetition or the mistakes list.
 */
export function Session({ questions: given, deck, vocab, grammar, mode, exitTo, onRestart: restart, level, track = true, onShown, onComplete, renderMissed, summary, note, lesson, switchable = false, round: daily }: SessionProps) {
  const t = useT()
  const lang = useLang()
  const answer = useProgress((s) => s.answer)
  const recordConj = useProgress((s) => s.recordConj)
  const resumeKey = useRouteKey('session')
  const forgetRoute = useForgetRoute()
  useForgetOnUnmount(resumeKey)
  const [saved] = useState(() => {
    const s = deck ? undefined : readResume<SavedSession>(resumeKey)
    return isSavedSession(s) ? s : undefined
  })
  // The question list is fixed for the life of the session (the saved one after a reload).
  const [questions] = useState(() => saved?.questions ?? given)
  const [index, setIndex] = useState(saved?.index ?? deck?.results.length ?? 0)
  const [stopped, setStopped] = useState(false)
  const [selected, setSelected] = useState<number | null>(saved?.selected ?? null)
  const [typed, setTyped] = useState(saved?.typed ?? '')
  const [feedback, setFeedback] = useState<Outcome | null>(saved?.feedback ?? null)
  // A game that has ended (its Continue button shows) can no longer be skipped.
  const [over, setOver] = useState(false)
  const [results, setResults] = useState<Result[]>(() => saved?.results ?? deck?.results.map((r) => ({ correct: r === true, missedIds: [], ...(r === null && { skipped: true }) })) ?? [])
  const clearMistake = mode === 'mistakes'
  // What was asked is remembered, so that the next round has other questions.
  const [round] = useState(beginRound)
  const remember = useCallback(
    (question: Question, result: 'right' | 'wrong' | 'skipped') => {
      if (track) useAsked.getState().add(question, result, round)
    },
    [track, round],
  )
  const hasMistakes = useProgress((s) => Object.keys(s.mistakes).length > 0)

  const total = deck ? deck.total : questions.length
  const done = stopped || index >= total
  const q = (deck ? deck.at(index) : questions[index])!
  useSeen(done ? undefined : textOf(q))
  // The next exercise begins with another question than this one (lib/opening.ts).
  const first = index === 0 && results.length === 0 ? q : undefined
  useEffect(() => {
    if (first) useOpened.getState().began(first)
  }, [first])
  const shown = done ? undefined : q
  const latestShown = useRef(onShown)
  latestShown.current = onShown
  useEffect(() => {
    if (shown) latestShown.current?.(shown)
  }, [shown])
  const latestDeck = useRef(deck)
  latestDeck.current = deck
  useLeaveGuard(!deck && !done && results.length > 0, t('practice.leaveConfirm'))
  // One question on the screen and nothing else: no navigation while the session runs.
  useFocusMode(!done && total !== 0)

  useEffect(() => {
    if (latestDeck.current) return
    writeResume(resumeKey, done || questions.length === 0 ? null : ({ questions, index, selected, typed, feedback, results } satisfies SavedSession))
  }, [resumeKey, done, questions, index, selected, typed, feedback, results])

  const onRestart = () => {
    forgetRoute()
    restart()
  }

  const next = useCallback(() => {
    setSelected(null)
    setTyped('')
    setFeedback(null)
    setOver(false)
    setIndex((i) => i + 1)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  const record = (question: Question, correct: boolean) => {
    const itemIds = track ? question.itemIds : []
    // The screen state goes first so a failing save below can never stall the session.
    setResults((r) => [...r, { correct, missedIds: correct ? [] : itemIds }])
    setFeedback(correct)
    deck?.onResult(index, correct)
    remember(question, correct ? 'right' : 'wrong')
    // Untracked answers still count towards the day's streak.
    answer(itemIds, gradeFromAnswer(correct), { clearMistake, kind: practiceType(question), level, round: !!daily })
    // Conjugation questions also count towards the accuracy of their form.
    const form = conjKeyOf(question)
    if (form) recordConj(form, correct)
  }

  useEffect(() => {
    if (feedback === null) return
    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !onControl(e.target)) {
        e.preventDefault()
        next()
      }
    }
    // Wait a tick so the Enter that submitted a typed answer does not also skip the feedback.
    const id = setTimeout(() => window.addEventListener('keydown', listener), 150)
    return () => {
      clearTimeout(id)
      window.removeEventListener('keydown', listener)
    }
  }, [feedback, next])

  const skip = useCallback(() => {
    // Not an answer: nothing goes to spaced repetition or the mistakes list.
    setSelected(null)
    setTyped('')
    setResults((r) => [...r, { correct: false, missedIds: [], skipped: true }])
    setFeedback('skipped')
    latestDeck.current?.onResult(index, null)
    const question = latestDeck.current ? latestDeck.current.at(index) : questions[index]
    if (question) remember(question, 'skipped')
  }, [index, questions, remember])

  // S skips the question while it is unanswered (not while typing an answer).
  const canSkip = feedback === null && !over && !done && total > 0
  useEffect(() => {
    if (!canSkip) return
    const listener = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select, dialog')) return
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault()
        skip()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [canSkip, skip])

  const ended = useCallback(() => setOver(true), [])

  const completed = useRef(false)
  useEffect(() => {
    if (!done || completed.current || results.length === 0) return
    completed.current = true
    onComplete?.(results.filter((r) => r.correct).length, results.length)
  }, [done, results, onComplete])

  if (total === 0) {
    return <NoQuestions back={exitTo} switchable={switchable} />
  }

  if (done && summary) return <>{summary(results.map((r) => (r.skipped ? null : r.correct)))}</>

  if (done) {
    const score = scoreOf(results.map((r) => (r.skipped ? null : r.correct)))
    const perfect = score.total > 0 && score.correct === score.total && score.skipped === 0
    const missed = [...new Set(results.flatMap((r) => r.missedIds))]
    // The main button goes on once enough was right, and repeats the practice until then. (The cards of other lessons in
    // it do not count for that. After the daily round of reviews, it is always enough.)
    const own = deck ? results : results.filter((_, i) => questions[i]?.label !== 'review')
    const passed = !!daily || own.filter((r) => r.correct).length >= own.length * PASS_SHARE
    // A lesson: another round while something of it is left, then on to the next step.
    const end = lesson?.end(passed)
    const all = !!end?.allAsked
    const onward = end ? end.finished : passed
    const again = (!daily || daily.again) && (
      <Button variant={onward ? 'secondary' : 'primary'} onClick={onRestart} data-testid="session-again">
        {daily?.again ?? t(end?.left ? 'practice.summary.round' : 'practice.summary.again')}
      </Button>
    )
    const leave = (end?.finished && lesson?.next) || (
      <Link to={exitTo} className={btn(onward ? 'primary' : 'secondary')}>
        {t('practice.summary.done')}
      </Link>
    )
    return (
      <div data-testid="session-summary">
        <Result
          title={daily?.title ?? t('practice.summary.title')}
          value={shownPercent(score)}
          buddy={score.total > 0 ? { score: percent(score), practice: true, praised: perfect } : undefined}
          note={
            <>
              {score.total > 0 && t(perfect ? 'practice.summary.perfect' : 'practice.summary.score', { correct: score.correct, total: score.total })}
              {score.total > 0 && score.skipped > 0 && t('quiz.sep')}
              {score.skipped > 0 && <span className="whitespace-nowrap">{t('quiz.result.skipped', { n: score.skipped })}</span>}
              {!!end?.left && (
                <span className="mt-2 block font-semibold text-ink" data-testid="lesson-left" data-n={end.left}>
                  {t(end.missed ? 'practice.summary.toRepeat' : 'practice.summary.left', { n: end.left })}
                </span>
              )}
              {end?.finished && (
                <span className="mt-2 block font-semibold text-ink" data-testid="lesson-finished" data-all={all || undefined}>
                  {t(all ? 'practice.summary.allAsked' : 'practice.summary.finished')}
                </span>
              )}
            </>
          }
          actions={
            <>
              {onward ? leave : again}
              {onward ? again : leave}
              {all && hasMistakes && (
                <Link to="/mistakes" className={btn('secondary')} data-testid="to-mistakes">
                  {t('practice.summary.mistakes')}
                </Link>
              )}
            </>
          }
        />
        {missed.length > 0 && (
          <section className="mt-10">
            <h3 className="mb-3 text-lg font-bold">{t('practice.summary.missed')}</h3>
            <div className="item-rows">
              {missed.map((id) => {
                if (id.includes('#')) return <ConjItemRow key={id} id={id} vocab={vocab} />
                const v = vocab.get(id)
                const g = grammar.get(id)
                return v ? <VocabCard key={id} item={v} /> : g ? <GrammarRow key={id} point={g} /> : <div key={id}>{renderMissed?.(id)}</div>
              })}
            </div>
          </section>
        )}
      </div>
    )
  }

  // Kana questions carry no item ids.
  const firstId: string | undefined = q.itemIds[0]
  const v = firstId ? vocab.get(baseItemId(firstId)) : undefined
  const g = firstId ? grammar.get(firstId) : undefined
  // (The tiles of a skipped sentence stand in their right order.)
  const picked = (q.kind === 'build' || q.kind === 'parts') && typed ? typed.split(',').map(Number) : q.kind === 'build' && feedback === 'skipped' ? q.orders[0] : undefined
  const correct = typeof feedback === 'boolean' ? feedback : undefined

  const quit = (
    <Link
      to={exitTo}
      onClick={() => {
        allowNextLeave()
        forgetRoute()
      }}
      className="-ml-1 inline-flex min-h-11 min-w-11 shrink-0 items-center px-1 text-soft hover:text-ink hover:underline"
    >
      {t(deck ? 'quiz.leave' : 'practice.quit')}
    </Link>
  )
  const count = (
    <span className="shrink-0 text-right text-sm leading-tight tabular-nums text-soft" data-testid={deck && 'quiz-progress'}>
      <span className="font-semibold text-ink">{t('practice.progress', { a: num(index + 1), b: num(total) })}</span>
      {deck && <span className="block text-xs">{t('quiz.left', { n: num(total - results.length) })}</span>}
    </span>
  )
  const last = index + 1 >= total
  const answered = feedback !== null
  // The least of the links under a question: what is rarely needed.
  const quiet = (
    <div className="stage-quiet">
      {canSkip && (
        <button type="button" className="quiet" onClick={skip} data-testid="skip">
          {t('practice.skip')}
        </button>
      )}
      {deck && results.length > 0 && !(last && answered) && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            if (!window.confirm(t('quiz.stop.confirm', { n: num(results.length) }))) return
            setStopped(true)
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          data-testid="quiz-stop"
        >
          {t('quiz.stop')}
        </button>
      )}
      <ReportButton key={`report-${q.qid}`} question={reportable(q)} chosen={chosenText(q, selected ?? typed)} />
    </div>
  )

  return (
    <Stage
      at={`${index} ${feedback !== null}`}
      top={q.kind === 'flash' ? 'always' : q.kind === 'type' ? 'phone' : undefined}
      kind={q.kind}
      bar={<StageBar quit={quit} value={index} max={total} count={count} />}
      under={
        answered ? (
          <Feedback
            key={q.qid}
            q={q}
            outcome={feedback}
            typed={typed}
            item={v}
            point={g}
            card={!v && !g && firstId && renderMissed && /-k-/.test(firstId) ? renderMissed(firstId) : undefined}
            last={last}
            onNext={next}
          >
            {quiet}
          </Feedback>
        ) : (
          <>
            {quiet}
            {index === 0 && note}
            {q.kind !== 'type' && canSkip && (
              <Keys>
                {[
                  ...(q.kind === 'build' ? [t('q.build.keys')] : q.kind === 'mc' || q.kind === 'order' || q.kind === 'spot' ? [t('practice.keysChoose'), t('practice.keysNext')] : []),
                  t('practice.keysSkip'),
                ].join(lang === 'en' ? ' · ' : ' ‧ ')}
              </Keys>
            )}
          </>
        )
      }
    >
      <div key={q.qid} data-testid="question" data-kind={q.kind} data-type={practiceType(q)} data-items={q.itemIds.join(",")}>
        {q.label && (
          <p className="q-label">
            <QuestionLabel of={q} />
          </p>
        )}
        {q.kind === 'mc' && (
          <McView
            q={q}
            selected={selected}
            revealed={feedback !== null}
            onSelect={(i) => {
              setSelected(i)
              record(q, i === q.answer)
            }}
          />
        )}
        {q.kind === 'order' && (
          <OrderView
            q={q}
            selected={selected}
            revealed={feedback !== null}
            onSelect={(i) => {
              setSelected(i)
              record(q, i === q.answer)
            }}
          />
        )}
        {q.kind === 'type' && (
          <TypeView
            q={q}
            item={v}
            // After a reload on the feedback: what was typed is still there.
            initial={typed}
            revealed={feedback !== null}
            correct={correct}
            onSubmit={(input) => {
              setTyped(input)
              record(q, checkTyped(q, input))
            }}
          />
        )}
        {q.kind === 'build' && (
          <BuildView
            q={q}
            picked={picked}
            revealed={feedback !== null}
            correct={correct}
            onSubmit={(order) => {
              setTyped(order.join(','))
              record(q, buildCorrect(q, order))
            }}
          />
        )}
        {q.kind === 'spot' && (
          <SpotView
            q={q}
            selected={selected}
            revealed={feedback !== null}
            onSelect={(i) => {
              setSelected(i)
              record(q, i === q.answer)
            }}
          />
        )}
        {q.kind === 'write' && (
          <WriteView
            q={q}
            revealed={feedback !== null}
            onDone={(slips) => {
              setTyped(String(slips))
              record(q, slips === 0)
            }}
          />
        )}
        {q.kind === 'parts' && (
          <PartsView
            q={q}
            picked={picked}
            revealed={feedback !== null}
            onSubmit={(chosen) => {
              setTyped(chosen.join(','))
              record(q, partsCorrect(q, chosen))
            }}
          />
        )}
        {q.kind === 'memory' && (
          <MemoryView
            q={q}
            revealed={feedback !== null}
            onOver={ended}
            onDone={(missed) => {
              for (const id of q.itemIds) answer([id], gradeFromAnswer(!missed.includes(id)), { clearMistake, kind: 'memory', level })
              remember(q, missed.length ? 'wrong' : 'right')
              setResults((r) => [...r, { correct: missed.length === 0, missedIds: missed }])
              next()
            }}
          />
        )}
        {q.kind === 'flash' && (
          <FlashView
            vocab={v}
            grammar={g}
            revealed={feedback !== null}
            onGrade={(grade: Grade) => {
              answer(q.itemIds, grade, { clearMistake, level, round: !!daily })
              remember(q, grade >= 3 ? 'right' : 'wrong')
              setResults((r) => [...r, { correct: grade >= 3, missedIds: grade >= 3 ? [] : q.itemIds }])
              next()
            }}
          />
        )}
        {q.kind === 'match' && (
          <MatchView
            q={q}
            revealed={feedback !== null}
            onOver={ended}
            onDone={(missed) => {
              for (const id of q.itemIds) answer([id], gradeFromAnswer(!missed.includes(id)), { clearMistake, kind: 'match', level })
              remember(q, missed.length ? 'wrong' : 'right')
              setResults((r) => [...r, { correct: missed.length === 0, missedIds: missed }])
              next()
            }}
          />
        )}
      </div>
    </Stage>
  )
}
