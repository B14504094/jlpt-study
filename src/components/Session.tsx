import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { GrammarPoint, VocabItem } from '../data/schema.ts'
import { labelled, num, useLang, useT } from '../i18n/index.ts'
import { baseItemId, conjKeyOf } from '../lib/conjDrill.ts'
import { chosenText, reportable } from '../lib/reports.ts'
import { ReportButton } from './report.tsx'
import { buildCorrect, checkTyped } from '../lib/practiceGen.ts'
import { practiceType } from '../lib/practiceTypes.ts'
import { readResume, useForgetOnUnmount, useForgetRoute, useRouteKey, writeResume } from '../lib/resume.ts'
import { gradeFromAnswer, type Grade } from '../lib/srs.ts'
import type { Question } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { Ja } from './Ja.tsx'
import { allowNextLeave, useLeaveGuard } from './leaveGuard.ts'
import { Loc } from './Loc.tsx'
import { ConjItemRow } from './conj.tsx'
import { CheckIcon, CrossIcon } from './icons.tsx'
import { GrammarBrief, GrammarRow, VocabCard } from './items.tsx'
import { MemoryView, PartsView, WriteView } from './handsOn.tsx'
import { partsCorrect } from '../lib/kanjiPractice.ts'
import { BuildView, FlashView, MatchView, McView, OrderView, SpotView, TypeView, builtSentence, completedSentence, onControl, spotFixed } from './questions.tsx'
import { DESKTOP, SideBox, useFocusMode, useMinWidth } from './Shell.tsx'
import { Button, Card, ProgressBar, btn } from './ui.tsx'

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
  /** Record answers in spaced repetition and the mistakes list (kana drills do not). Default true. */
  track?: boolean
  /** Called once when the last question is answered. */
  onComplete?: (correct: number, total: number) => void
  /** Rows for missed items that are not words, grammar points or conjugations (kanji, topic questions). */
  renderMissed?: (id: string) => ReactNode
  /** Offer a Skip button (and the S key): a skipped question counts as not answered, not as a mistake. */
  allowSkip?: boolean
  /**
   * Replaces the summary at the end: gets each question's result (true right, false wrong, null
   * skipped) in question order.
   */
  summary?: (results: (boolean | null)[]) => ReactNode
}

interface Result {
  correct: boolean
  missedIds: string[]
  /** Skipped: not answered (only with allowSkip). */
  skipped?: boolean
}

/** What a reload (for example to apply an update) needs to resume the session in the same tab. */
interface SavedSession {
  questions: Question[]
  index: number
  selected: number | null
  typed: string
  feedback: boolean | null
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

/** Runs a practice session: one question at a time with feedback, then a summary. */
export function Session({ questions: given, deck, vocab, grammar, mode, exitTo, onRestart: restart, track = true, onComplete, renderMissed, allowSkip = false, summary }: SessionProps) {
  const t = useT()
  const lang = useLang()
  const verdictId = useId()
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
  const [feedback, setFeedback] = useState<boolean | null>(saved?.feedback ?? null)
  const [results, setResults] = useState<Result[]>(() => saved?.results ?? deck?.results.map((r) => ({ correct: r === true, missedIds: [], ...(r === null && { skipped: true }) })) ?? [])
  const feedbackRef = useRef<HTMLDivElement>(null)
  const clearMistake = mode === 'mistakes'

  const total = deck ? deck.total : questions.length
  const done = stopped || index >= total
  const q = (deck ? deck.at(index) : questions[index])!
  const latestDeck = useRef(deck)
  latestDeck.current = deck
  useLeaveGuard(!deck && !done && results.length > 0, t('practice.leaveConfirm'))
  // One question on the screen and nothing else: no navigation while the session runs.
  useFocusMode(!done && total !== 0)
  const desktop = useMinWidth(DESKTOP)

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
    setIndex((i) => i + 1)
    window.scrollTo(0, 0)
  }, [])

  const record = (question: Question, correct: boolean) => {
    const itemIds = track ? question.itemIds : []
    // The screen state goes first so a failing save below can never stall the session.
    setResults((r) => [...r, { correct, missedIds: correct ? [] : itemIds }])
    setFeedback(correct)
    deck?.onResult(index, correct)
    // Untracked answers still count towards the day's streak.
    answer(itemIds, gradeFromAnswer(correct), { clearMistake, kind: practiceType(question) })
    // Conjugation questions also count towards the accuracy of their form.
    const form = conjKeyOf(question)
    if (form) recordConj(form, correct)
  }

  useEffect(() => {
    if (feedback === null) return
    feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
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
    setResults((r) => [...r, { correct: false, missedIds: [], skipped: true }])
    latestDeck.current?.onResult(index, null)
    next()
  }, [next, index])

  // S skips the question while it is unanswered (not while typing an answer).
  useEffect(() => {
    if (!allowSkip || feedback !== null || done) return
    const listener = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || onControl(e.target)) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault()
        skip()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [allowSkip, feedback, done, skip])

  const completed = useRef(false)
  useEffect(() => {
    if (!done || completed.current || results.length === 0) return
    completed.current = true
    onComplete?.(results.filter((r) => r.correct).length, results.length)
  }, [done, results, onComplete])

  if (total === 0) {
    return (
      <Card className="text-center">
        <p className="py-6 text-slate-600 dark:text-slate-300">{t('practice.empty')}</p>
        <Link to={exitTo} className={btn('secondary')}>
          {t('common.back')}
        </Link>
      </Card>
    )
  }

  if (done && summary) return <>{summary(results.map((r) => (r.skipped ? null : r.correct)))}</>

  if (done) {
    const correct = results.filter((r) => r.correct).length
    const missed = [...new Set(results.flatMap((r) => r.missedIds))]
    return (
      <div data-testid="session-summary">
        <Card className="text-center">
          <h2 className="text-2xl font-bold">{t('practice.summary.title')}</h2>
          <p className="mt-2 text-4xl font-bold text-indigo-600 dark:text-indigo-400">
            {Math.round((correct / results.length) * 100)}%
          </p>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            {t('practice.summary.score', { correct, total: results.length })}
          </p>
          {missed.length === 0 && <p className="mt-2 font-semibold text-emerald-700 dark:text-emerald-400">{t('practice.summary.perfect')}</p>}
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <Button onClick={onRestart}>{t('practice.summary.again')}</Button>
            <Link to={exitTo} className={btn('secondary')}>
              {t('practice.summary.done')}
            </Link>
          </div>
        </Card>
        {missed.length > 0 && (
          <section className="mt-6">
            <h3 className="mb-2 text-lg font-bold">{t('practice.summary.missed')}</h3>
            <div className="grid gap-2.5">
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
  const sentence =
    q.kind === 'mc' || q.kind === 'order' ? completedSentence(q) : q.kind === 'build' ? builtSentence(q) : q.kind === 'spot' ? spotFixed(q) : undefined
  const picked = (q.kind === 'build' || q.kind === 'parts') && typed ? typed.split(',').map(Number) : undefined

  const quit = (
    <Link
      to={exitTo}
      onClick={() => {
        allowNextLeave()
        forgetRoute()
      }}
      className="-my-2 inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
      {t(deck ? 'quiz.leave' : 'practice.quit')}
    </Link>
  )
  const count = (
    <span className="shrink-0 text-sm tabular-nums text-slate-600 dark:text-slate-400" data-testid={deck && 'quiz-progress'}>
      {t('practice.progress', { a: num(index + 1), b: num(total) })}
      {deck && <span className="block text-xs">{t('quiz.left', { n: num(total - results.length) })}</span>}
    </span>
  )

  const bar = <ProgressBar value={index} max={total} />
  const last = index + 1 >= total

  // On a computer the question is centred and the progress, Quit and the keys sit in a side panel.
  return (
    <div className={desktop ? 'grid grid-cols-[minmax(0,1fr)_15rem] gap-10' : undefined}>
      {desktop && (
        <aside className="order-last" data-testid="session-side">
          <div className="sticky top-6 grid gap-4">
            <SideBox>
              {bar}
              <div className="mt-2 flex items-center justify-between gap-2">
                {count}
                {quit}
              </div>
            </SideBox>
            <SideBox title={t('practice.keysTitle')}>
              <ul className="grid gap-1 text-sm text-slate-600 dark:text-slate-300">
                <li>{t('practice.keysChoose')}</li>
                <li>{t('practice.keysNext')}</li>
                {allowSkip && <li>{t('practice.keysSkip')}</li>}
              </ul>
            </SideBox>
          </div>
        </aside>
      )}
      <div className={desktop ? 'mx-auto w-full max-w-2xl' : undefined}>
      {!desktop && (
        <div className="mb-5 flex items-center gap-3">
          {bar}
          {count}
          {quit}
        </div>
      )}

      <div key={q.qid} data-testid="question" data-kind={q.kind} data-type={practiceType(q)} data-items={q.itemIds.join(",")}>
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
            revealed={feedback !== null}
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
            correct={feedback ?? undefined}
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
            onDone={(missed) => {
              for (const id of q.itemIds) answer([id], gradeFromAnswer(!missed.includes(id)), { clearMistake, kind: 'memory' })
              setResults((r) => [...r, { correct: missed.length === 0, missedIds: missed }])
              next()
            }}
          />
        )}
        {q.kind === 'flash' && (
          <FlashView
            vocab={v}
            grammar={g}
            onGrade={(grade: Grade) => {
              answer(q.itemIds, grade, { clearMistake })
              setResults((r) => [...r, { correct: grade >= 3, missedIds: grade >= 3 ? [] : q.itemIds }])
              next()
            }}
          />
        )}
        {q.kind === 'match' && (
          <MatchView
            q={q}
            onDone={(missed) => {
              for (const id of q.itemIds) answer([id], gradeFromAnswer(!missed.includes(id)), { clearMistake, kind: 'match' })
              setResults((r) => [...r, { correct: missed.length === 0, missedIds: missed }])
              next()
            }}
          />
        )}
      </div>

      <ReportButton key={`report-${q.qid}`} question={reportable(q)} chosen={chosenText(q, selected ?? typed)} />

      {allowSkip && feedback === null && (
        <div className="mt-4 text-center">
          <Button variant="ghost" onClick={skip} data-testid="skip">
            {t('practice.skip')}
          </Button>
        </div>
      )}

      {feedback !== null && (
        <div ref={feedbackRef} className="mt-5 scroll-mb-28" data-testid="feedback" data-correct={feedback}>
          <div
            className={`rounded-2xl p-4 ${
              feedback
                ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
                : 'bg-rose-50 text-rose-900 dark:bg-rose-950 dark:text-rose-100'
            }`}
          >
            <p id={verdictId} className="flex items-center gap-2 text-lg font-bold">
              {feedback ? <CheckIcon /> : <CrossIcon />}
              {t(feedback ? 'practice.correct' : 'practice.wrong')}
            </p>
            {q.kind === 'type' && (
              <p className="mt-1" data-testid="type-answer" data-reading={q.reading}>
                {!feedback && typed && (
                  <span lang="ja" className="mr-3 line-through">
                    {typed}
                  </span>
                )}
                {labelled(lang, t('practice.answer'))}
                {q.input === 'romaji' ? (
                  <span className="text-xl font-semibold">{q.accept?.[0]}</span>
                ) : q.input === 'digits' ? (
                  <span className="text-xl font-semibold">
                    {q.reading}
                    <span lang="ja" className="ml-2 text-base font-normal">
                      （{q.word}）
                    </span>
                  </span>
                ) : q.answer ? (
                  <Ja text={q.answer} className="text-xl font-semibold" />
                ) : (
                  <span lang="ja" className="text-xl font-semibold">
                    {q.reading}
                  </span>
                )}
              </p>
            )}
            {q.kind === 'write' && (
              <p className="mt-1" data-testid="write-result">
                {feedback ? t('q.write.clean') : t('q.write.slips', { n: Number(typed) || 0 })}
              </p>
            )}
            {sentence && (
              <div className="mt-2">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide">{t('practice.fullSentence')}</p>
                <Ja text={sentence} block className="pt-1 text-lg leading-loose" />
              </div>
            )}
            {(q.kind === 'mc' || q.kind === 'order' || q.kind === 'build' || q.kind === 'spot') && q.translation && <Loc text={q.translation} block className="mt-1 text-sm" />}
            {(q.kind === 'mc' || q.kind === 'type') && q.explain && (
              <div className="mt-2 text-sm leading-relaxed" data-testid="explain">
                <Loc text={q.explain} block />
              </div>
            )}
            <Button className="mt-3 w-full" onClick={next} data-testid="next" autoFocus aria-describedby={verdictId}>
              {last ? t('practice.results') : t('common.next')}
            </Button>
            {!desktop && (
              <p className="mt-2 hidden text-center text-xs opacity-60 sm:block">
                {t(q.kind === 'mc' || q.kind === 'order' || q.kind === 'spot' ? 'practice.kbd' : 'practice.kbdType')}
              </p>
            )}
          </div>
          <div className="mt-3">
            {v ? <VocabCard item={v} detailLink={false} /> : g ? <GrammarBrief point={g} /> : firstId && renderMissed && /-k-/.test(firstId) ? renderMissed(firstId) : null}
          </div>
        </div>
      )}

      {deck && results.length > 0 && !(last && feedback !== null) && (
        <div className="mt-4 text-center">
          <Button
            variant="secondary"
            onClick={() => {
              if (!window.confirm(t('quiz.stop.confirm', { n: num(results.length) }))) return
              setStopped(true)
              window.scrollTo(0, 0)
            }}
            data-testid="quiz-stop"
          >
            {t('quiz.stop')}
          </Button>
        </div>
      )}
      </div>
    </div>
  )
}
