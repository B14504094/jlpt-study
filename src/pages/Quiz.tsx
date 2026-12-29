import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useQuizContent } from '../data/quizContent.ts'
import { num, useT, type Key } from '../i18n/index.ts'
import { QTYPES, canonicalSources, compareScores, decodeQuiz, quizFingerprint, scoreQuiz, type QType, type QuizConfig, type QuizContent } from '../lib/customQuiz.ts'
import { CHUNK, allSlots, newQuiz, pickDeck, quizDeck, resumeDeck, type QuizDeck, type Slot } from '../lib/quizDeck.ts'
import { memoryOf } from '../lib/asked.ts'
import { gradeAnswer, isTestable, type TestAnswer, type TestQuestion } from '../lib/testAnswers.ts'
import { PASS_SHARE, percent, shownPercent, type Score, type Tally } from '../lib/path.ts'
import { randomSeed } from '../lib/rng.ts'
import { useCanListen } from '../lib/speech.ts'
import { ja, type Question } from '../lib/types.ts'
import { beginRound, useAsked } from '../store/asked.ts'
import { useOpened } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { newRunId, readAnswers, runPath, useQuizRuns, type QuizRun as SavedRun, type SavedAnswer } from '../store/quizRuns.ts'
import { useQuizzes } from '../store/quizzes.ts'
import { useSettings } from '../store/settings.ts'
import { Pager } from '../components/Pager.tsx'
import { NoQuestions } from '../components/NoQuestions.tsx'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { Test } from '../components/Test.tsx'
import { Button, Chip, EmptyState, PageHeader, ProgressBar, Result, btn } from '../components/ui.tsx'
import { AnswerReview } from './Checkpoint.tsx'
import { Loaded } from './common.tsx'
import { SharePanel, countSummary, forNewQuestions, quizLink, quizPath, timeSummary, useSourceLabels } from './quizCommon.tsx'

export function QuizRunPage() {
  const t = useT()
  const [params] = useSearchParams()
  const seedParam = useParams().seed
  const shared = useMemo(() => decodeQuiz(params), [params])
  const state = useQuizContent(shared?.config)
  return (
    <div>
      <PageHeader title={t('quiz.title')} back="/quiz" />
      {!shared || String(shared.seed) !== seedParam ? (
        <EmptyState
          action={
            <Link to="/quiz" className={btn('primary')}>
              {t('quiz.make')}
            </Link>
          }
        >
          <p data-testid="quiz-bad-link">{t('quiz.badLink')}</p>
        </EmptyState>
      ) : (
        <Loaded state={state}>{(content) => <QuizRun key={`${seedParam}?${params.toString()}`} shared={shared} content={content} />}</Loaded>
      )}
    </div>
  )
}

interface Run {
  deck: QuizDeck
  /** The questions of a retry (those that were wrong). */
  only?: Slot[]
  key: number
  /** Its place among the unfinished quizzes (none for a path review). */
  id?: string
  recentId?: string
  /** A quiz that is picked up again: what was answered, and where a test was. */
  answers?: SavedAnswer[]
  at?: Pick<SavedRun, 'left' | 'current'>
  /** Answers that were dropped, because an update has changed their question. */
  lost?: number
}

/** A study-path review run through the quiz: where it leaves to, how to start new questions, what passing does. */
export interface ReviewRun {
  /** Its questions: they are not only from its own sources. */
  deck: QuizDeck
  /** The steps it covers, shown before it starts. */
  about: ReactNode
  /** Under the start and under the result: the steps beside it. */
  after: ReactNode
  exitTo: string
  /** The same review with other questions. */
  newPath: (seed: number) => string
  /** Called with the score of a full run (not a retry of the wrong ones). */
  onScore: (percent: number) => void
}

export function QuizRun({ shared, content, review }: { shared: NonNullable<ReturnType<typeof decodeQuiz>>; content: QuizContent; review?: ReviewRun }) {
  const t = useT()
  const location = useLocation()
  const labels = useSourceLabels()
  const { config, seed } = shared
  const path = runPath(`${location.pathname}${location.search}`)
  const given = review?.deck
  const deck = useMemo(() => given ?? quizDeck(config, content, seed), [given, config, content, seed])
  // (A link to the old endless mode with fewer questions than a chunk also counted the start of its second round.)
  const uncertain = /[?&]n=endless(&|$)/.test(location.search) && deck.total < CHUNK
  const differs = useMemo(() => !!shared.fingerprint && !uncertain && shared.fingerprint !== deck.fingerprint(), [shared, uncertain, deck])
  const addRecent = useQuizzes((s) => s.addRecent)
  // This quiz, when it was left half done. Read once: from here on this page is what changes it.
  const [left] = useState(() => (review ? undefined : useQuizRuns.getState().runs.find((r) => r.path === path)))
  const [run, setRun] = useState<Run | null>(null)
  const begin = () => {
    // A path review is not one of the learner's own quizzes: it stays out of Recent quizzes, and is not kept for later.
    setRun({ deck, key: Date.now(), ...(!review && { id: newRunId(), recentId: addRecent(config, seed) }) })
  }
  const resume = (saved: SavedRun) => {
    const { answers, only } = readAnswers(saved.id)
    // A quiz from before some questions were taken out: those answered already stay, the others are not asked.
    const kept = deck.keeping?.(answers as { id: string; type: QType }[]) ?? deck
    const own = only ? pickDeck(kept, only as Slot[], answers as { id: string; type: QType }[]) : kept
    const current = (saved.current && deck.now?.(saved.current)?.id) || saved.current
    const again = { key: Date.now(), id: saved.id, recentId: saved.recentId, ...(only && { only: deck.now ? allSlots(own) : (only as Slot[]) }) }
    if (saved.mode === 'test') {
      // An answer is kept when its question is still the same one.
      const same = answers.filter((x) => {
        const q = own.find(x.id, x.type as QType)
        return !!q && (!x.fp || x.fp === quizFingerprint([q]))
      })
      setRun({ ...again, deck: own, answers: same, at: { left: saved.left, current }, lost: answers.length - same.length })
    } else {
      const r = resumeDeck(own, answers as { id: string; type: QType }[], saved.total !== null && saved.answered >= saved.total)
      setRun({ ...again, deck: r.deck, answers: answers.filter((_, i) => r.kept[i]), lost: r.kept.filter((k) => !k).length })
    }
  }
  // Started from the builder, a preset or a recent quiz, or picked up from Home: no intro. A reload goes on too.
  // `fresh`: a new quiz, not one that was made before. It asks what the learner was not asked yet, or longest ago.
  const from = location.state as { start?: boolean; resume?: boolean; fresh?: boolean } | null
  const navigate = useNavigate()
  const started = useRef(false)
  useEffect(() => {
    if (started.current || deck.total === 0 || !(from?.start || from?.resume)) return
    started.current = true
    if (left) resume(left)
    else if (from.start) {
      const made = from.fresh && !review ? newQuiz(config, content, seed, memoryOf(useAsked.getState().map), useOpened.getState().starts) : undefined
      if (made && (made.config !== config || made.seed !== seed)) navigate(quizPath(made.config, made.seed), { replace: true, state: { start: true } })
      else begin()
    }
  }) // eslint-disable-line react-hooks/exhaustive-deps

  if (deck.total === 0) {
    // (A review of the study path has no choice of its own: the switches in Settings decide.)
    if (review) return <NoQuestions back={review.exitTo} switchable />
    return (
      <EmptyState
        action={
          <Link to="/quiz" className={btn('primary')}>
            {t('quiz.title')}
          </Link>
        }
      >
        <p data-testid="quiz-empty">{t('quiz.empty')}</p>
      </EmptyState>
    )
  }

  if (!run && review) {
    return (
      <div className="measure">
        <div className="text-soft" data-testid="quiz-about">
          {review.about}
        </div>
        <div className="actions">
          <Button onClick={begin} data-testid="quiz-begin">
            {t('quiz.begin')}
          </Button>
        </div>
        {review.after}
      </div>
    )
  }

  if (!run) {
    const shown = canonicalSources(config.sources)
    return (
      <div className="measure">
        <h2 className="text-title font-bold">{t(shared.fingerprint ? 'quiz.sharedTitle' : 'quiz.readyTitle')}</h2>
        <p className="mt-1 text-soft" data-testid="quiz-about">
          {[...(config.count === 'all' ? [t('quiz.count.all')] : []), countSummary(t, deck.total), t(`quiz.mode.${config.mode}`), ...timeSummary(t, config)].join(t('quiz.sep'))}
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {shown.slice(0, 12).map((k) => (
            <li key={k}>
              <Chip>{labels.full(k)}</Chip>
            </li>
          ))}
          {shown.length > 12 && <li className="text-sm text-soft">{t('quiz.andMore', { n: shown.length - 12 })}</li>}
        </ul>
        {shared.vs && (
          <p className="mt-4 border-l-2 border-act pl-4 font-semibold" data-testid="quiz-vs">
            {t('quiz.vs.intro', { correct: shared.vs.correct, total: shared.vs.total })}
          </p>
        )}
        {differs && (
          <p className="mt-4 border-l-2 border-edge pl-4" data-testid="quiz-differs" role="status">
            {t('quiz.differs')}
          </p>
        )}
        {left && (
          <p className="mt-4" data-testid="quiz-left">
            {t('quiz.resume.here')} {t('quiz.resume.progress', { a: num(left.answered), b: num(left.total ?? deck.total) })}
          </p>
        )}
        <div className="actions">
          {left && (
            <Button onClick={() => resume(left)} data-testid="quiz-resume">
              {t('quiz.resume.go')}
            </Button>
          )}
          <Button variant={left ? 'secondary' : 'primary'} onClick={begin} data-testid="quiz-begin">
            {t(left ? 'quiz.resume.restart' : 'quiz.begin')}
          </Button>
          <Link to="/quiz" state={{ config }} className={btn('ghost')}>
            {t('quiz.editCopy')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <QuizSession
      key={run.key}
      run={run}
      path={path}
      config={config}
      seed={seed}
      vs={shared.vs}
      content={content}
      review={review}
      onRetry={(wrong) => setRun({ deck: pickDeck(run.deck, wrong), only: wrong, key: Date.now(), ...(!review && { id: newRunId() }) })}
      onAgain={begin}
    />
  )
}

/** Without a Japanese voice a "hear the word" question shows the word in kana instead. */
/** Without a Japanese voice, what would be heard is shown instead. */
function withoutVoice(q: Question): Question {
  if (q.kind === 'mc' && q.audio && q.said) return { ...q, audio: undefined, said: undefined, prompt: ja(q.said) }
  if (q.kind === 'mc' && q.variant === 'listen' && q.audio && !q.prompt) return { ...q, prompt: ja(q.audio) }
  // Which word is written with this reading? (The options lose the reading they show after the word.)
  if (q.kind === 'mc' && q.variant === 'minimalPair' && q.audio)
    return { ...q, audio: undefined, prompt: ja(q.audio), options: q.options.map((o) => (o.t === 'ja' ? ja(o.furi.replace(/（[^）]*）$/, '')) : o)) }
  // Dictation becomes writing the reading of the word shown; numbers, the digits of the number shown.
  if (q.kind === 'type' && q.audio) return { ...q, audio: undefined }
  return q
}

function QuizSession({
  run,
  path,
  config,
  seed,
  content,
  review,
  onRetry,
  onAgain,
  vs,
}: {
  run: Run
  path: string
  config: QuizConfig
  seed: number
  vs?: Tally
  content: QuizContent
  review?: ReviewRun
  onRetry: (wrong: Slot[]) => void
  onAgain: () => void
}) {
  const t = useT()
  const voice = useCanListen()
  const addMistakes = useProgress((s) => s.addMistakes)
  const [testResult, setTestResult] = useState<{ answers: TestAnswer[]; results: (boolean | null)[] } | null>(null)
  const maps = useMemo(() => {
    const grammar = new Map<string, import('../data/schema.ts').GrammarPoint>()
    const kanji = new Map<string, import('../data/schema.ts').Kanji>()
    for (const l of content.levels.values()) {
      for (const g of l.grammar) grammar.set(g.id, g)
      for (const k of l.kanji) kanji.set(k.id, k)
    }
    for (const g of content.points ?? []) if (!grammar.has(g.id)) grammar.set(g.id, g)
    return { grammar, kanji }
  }, [content])
  const { deck } = run
  // Read once: a voice that loads mid-quiz must not change the questions on the screen.
  const [question] = useState(() => {
    const silent = new WeakMap<Question, Question>()
    return (i: number): Question | undefined => {
      const q = deck.at(i)?.q
      if (!q || voice) return q
      let shown = silent.get(q)
      if (!shown) silent.set(q, (shown = withoutVoice(q)))
      return shown
    }
  })
  // A path review has at most 15 questions, made at once.
  const [reviewQuestions] = useState(() => (review ? Array.from({ length: deck.total }, (_, i) => question(i)!) : []))

  /** Where this quiz is. The answers are written only when one has changed. */
  const save = (answers: SavedAnswer[], changed: boolean, at: Pick<SavedRun, 'left' | 'current'> = {}) => {
    if (!run.id) return
    useQuizRuns.getState().save(
      {
        id: run.id,
        path,
        mode: config.mode,
        total: deck.total,
        answered: answers.length,
        ...(run.only && { retry: true }),
        ...(run.recentId && { recentId: run.recentId }),
        ...at,
      },
      changed ? { answers, ...(run.only && { only: run.only }) } : undefined,
    )
  }
  const practiced = useRef<SavedAnswer[]>([...(run.answers ?? [])])
  // What each question of the test was answered with, as it is saved.
  const tested = useRef<(SavedAnswer | undefined)[]>([])
  const [testStart] = useState(() => {
    if (config.mode !== 'test' || !run.answers) return undefined
    const byId = new Map(run.answers.map((x) => [x.id, x]))
    const slots = allSlots(deck)
    tested.current = slots.map((s) => byId.get(s.id))
    const answers = tested.current.map((x) => (x?.a ?? null) as TestAnswer)
    const at = slots.findIndex((s) => s.id === run.at?.current)
    return { answers, index: at >= 0 ? at : Math.max(0, answers.indexOf(null)), ...(run.at?.left !== undefined && { left: run.at.left }) }
  })
  const touched = useRef(!!run.answers)
  // (In Practice mode the session remembers what it began with.)
  useEffect(() => {
    const q = config.mode === 'test' && !run.answers ? question(0) : undefined
    if (q) useOpened.getState().began(q)
  }, [config.mode, run.answers, question])

  const results = (res: (boolean | null)[], answers?: TestAnswer[]) => (
    <QuizResults
      run={run}
      results={res}
      config={config}
      seed={seed}
      vs={vs}
      pathReview={review}
      onRetry={onRetry}
      onAgain={onAgain}
      review={answers && <AnswerReview questions={{ total: res.length, at: (i) => question(i) as TestQuestion }} answers={answers} />}
    />
  )
  const lost = !!run.lost && (
    <p className="border-l-2 border-edge py-1 pl-4 text-sm" data-testid="quiz-lost" role="status">
      {t('quiz.resume.changed', { n: run.lost })}
    </p>
  )

  if (config.mode === 'test') {
    if (testResult) return results(testResult.results, testResult.answers)
    return (
      <>
        {lost}
        <Test<TestAnswer>
          questions={[]}
          deck={{
            total: deck.total,
            // Every kind a quiz asks can be answered in a test (flash cards and games are never in a quiz).
            at: (i) => question(i) as TestQuestion,
            saved: testStart,
            onChange: ({ index, answers, left }) => {
              let changed = false
              answers.forEach((a, i) => {
                if ((tested.current[i]?.a ?? null) === a) return
                changed = true
                const s = deck.slot(i)!
                tested.current[i] = a === null ? undefined : { id: s.id, type: s.type, a, fp: quizFingerprint([deck.at(i)!]) }
              })
              // It was only opened: nothing to keep yet (but with a clock it has started).
              if (!touched.current && !changed && index === 0 && left === undefined) return
              const first = !touched.current
              touched.current = true
              save(tested.current.filter((x) => x !== undefined), changed || first, { left, current: deck.slot(index)?.id })
            },
          }}
          minutes={config.minutes}
          perQuestion={config.perQuestion}
          quitTo="/quiz"
          vocab={content.words}
          onFinish={(answers) => {
            // Typed, built and traced answers are checked here, with the choices.
            const wrong = new Set<string>()
            const res = answers.map((a, i) => {
              if (a === null) return null
              const q = question(i)!
              const ok = isTestable(q) ? gradeAnswer(q, a) : null
              // Wrong answers go to the mistakes list; blanks do not.
              if (ok === false) for (const id of q.itemIds) wrong.add(id)
              return ok
            })
            addMistakes([...wrong])
            const round = beginRound()
            answers.forEach((_, i) => useAsked.getState().add(question(i)!, res[i] === null ? 'skipped' : res[i] ? 'right' : 'wrong', round))
            setTestResult({ answers, results: res })
            window.scrollTo(0, 0)
          }}
        />
      </>
    )
  }
  return (
    <>
      {lost}
      <Session
        questions={reviewQuestions}
        deck={
          review
            ? undefined
            : {
                total: deck.total,
                at: question,
                results: (run.answers ?? []).map((x) => (typeof x.a === 'boolean' ? x.a : null)),
                onResult: (i, a) => {
                  const s = deck.slot(i)!
                  practiced.current.length = i
                  practiced.current.push({ id: s.id, type: s.type, a })
                  save(practiced.current, true)
                },
              }
        }
        vocab={content.words}
        grammar={maps.grammar}
        mode="practice"
        exitTo={review?.exitTo ?? '/quiz'}
        onRestart={onAgain}
        summary={(res) => results(res)}
        renderMissed={(id) => {
          const k = maps.kanji.get(id)
          return k ? <KanjiRow kanji={k} /> : null
        }}
      />
    </>
  )
}

function TallyRow({ label, tally, testid }: { label: ReactNode; tally: Score; testid?: string }) {
  const t = useT()
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2" data-testid={testid}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="text-sm tabular-nums text-soft">
        {tally.total > 0 ? `${tally.correct}/${tally.total}` : t('quiz.result.skipped', { n: num(tally.skipped) })}
        {shownPercent(tally) && t('quiz.sep') + shownPercent(tally)}
      </span>
      <ProgressBar value={tally.correct} max={tally.total} className="col-span-2 h-1.5" />
    </li>
  )
}

/** 80%, or 3/4 when that is all there is. */
const scoreText = (tally: Tally) => shownPercent(tally) ?? `${tally.correct}/${tally.total}`

/** Rows of the score by source shown at a time (a quiz on everything has hundreds of sources). */
const SOURCES_PAGE = 25

function QuizResults({
  run,
  results,
  config,
  seed,
  pathReview,
  onRetry,
  onAgain,
  review,
  vs,
}: {
  run: Run
  results: (boolean | null)[]
  config: QuizConfig
  seed: number
  /** The score of the friend who shared the quiz. */
  vs?: Tally
  pathReview?: ReviewRun
  onRetry: (wrong: Slot[]) => void
  onAgain: () => void
  review?: ReactNode
}) {
  const t = useT()
  const navigate = useNavigate()
  const labels = useSourceLabels()
  const finishRecent = useQuizzes((s) => s.finishRecent)
  const savePreset = useQuizzes((s) => s.savePreset)
  const reader = useSettings((s) => s.reader)
  const { recentId } = run
  // Counted once (the results are final): what was asked is all of it, or as far as the learner got before Stop.
  const [{ score, wrong, sources }] = useState(() => {
    const asked = results.map((_, i) => run.deck.slot(i)!)
    const score = scoreQuiz(asked, results)
    return {
      score,
      wrong: asked.filter((_, i) => results[i] !== true).map(({ id, type, source }): Slot => ({ id, type, source })),
      sources: canonicalSources([...score.bySource.keys()]),
    }
  })
  const [page, setPage] = useState(0)
  // It is finished: nothing to pick up later.
  useEffect(() => {
    if (run.id) useQuizRuns.getState().remove(run.id)
  }, [run.id])
  const [showShare, setShowShare] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [saved, setSaved] = useState(false)
  const recorded = useRef(false)
  useEffect(() => {
    if (recentId && !recorded.current) {
      recorded.current = true
      finishRecent(recentId, score.overall)
    }
  }, [recentId, finishRecent, score.overall])
  // A step of the path is finished by the share of all its questions: nobody finishes it by skipping.
  const ofAll = percent({ correct: score.overall.correct, total: results.length })
  const scored = useRef(false)
  useEffect(() => {
    if (pathReview && !run.only && !scored.current) {
      scored.current = true
      pathReview.onScore(ofAll)
    }
  }, [pathReview, run.only, ofAll])
  // For a friend: only when there is one.
  const given = score.overall.total > 0 ? score.overall : undefined
  const passed = ofAll >= PASS_SHARE * 100
  // A passed review step: the main button goes on along the path.
  const onwards = !!pathReview && passed && !run.only
  const newQuestions = () => navigate(pathReview ? pathReview.newPath(randomSeed()) : quizPath(forNewQuestions(config, reader), randomSeed()), { state: { start: true, fresh: true } })

  return (
    <div data-testid="quiz-results">
      <Result
        title={t(run.only ? 'quiz.result.retryTitle' : 'quiz.result.title')}
        value={shownPercent(score.overall)}
        buddy={score.overall.total > 0 ? { score: percent(score.overall), practice: true, praised: wrong.length === 0 } : undefined}
        valueProps={{ 'data-testid': 'quiz-percent' }}
        note={
          <>
            {score.overall.total > 0 && t('quiz.result.score', { correct: num(score.overall.correct), total: num(score.overall.total) })}
            {score.overall.total > 0 && score.skipped > 0 && t('quiz.sep')}
            {score.skipped > 0 && <span className="whitespace-nowrap">{t('quiz.result.skipped', { n: num(score.skipped) })}</span>}
          </>
        }
        noteProps={{ 'data-testid': 'quiz-score' }}
        actions={
          <>
            {onwards && (
              <Link to={pathReview.exitTo} className={btn('primary')} data-testid="quiz-leave">
                {t('quiz.backToPath')}
              </Link>
            )}
            {wrong.length > 0 && (
              <Button variant={onwards ? 'secondary' : 'primary'} onClick={() => onRetry(wrong)} data-testid="quiz-retry-wrong">
                {t(score.skipped === 0 ? 'quiz.result.retryWrong' : score.skipped === wrong.length ? 'quiz.result.retrySkipped' : 'quiz.result.retryBoth', { n: num(wrong.length) })}
              </Button>
            )}
            {!onwards && (
              <Button variant={wrong.length > 0 ? 'secondary' : 'primary'} onClick={newQuestions} data-testid="quiz-new">
                {t('quiz.result.newQuestions')}
              </Button>
            )}
            {/* Less often wanted: links, not two more buttons. */}
            <div className="stage-quiet">
              <button type="button" className="quiet" onClick={onAgain} data-testid="quiz-again">
                {t('quiz.result.again')}
              </button>
              {onwards ? (
                <button type="button" className="quiet" onClick={newQuestions} data-testid="quiz-new">
                  {t('quiz.result.newQuestions')}
                </button>
              ) : (
                <Link to={pathReview?.exitTo ?? '/quiz'} className="quiet" data-testid="quiz-leave">
                  {pathReview ? t('quiz.backToPath') : t('quiz.result.builder')}
                </Link>
              )}
            </div>
          </>
        }
      >
        {wrong.length === 0 && <p className="mt-3 font-semibold">{t('practice.summary.perfect')}</p>}
        {vs && !run.only && score.overall.total > 0 && (
          <div className="mt-4 max-w-md border-l-2 border-act pl-4" data-testid="quiz-vs-result" data-verdict={compareScores(score.overall, vs)}>
            <p className="tabular-nums">{t('quiz.vs.line', { theirs: scoreText(vs), mine: scoreText(score.overall) })}</p>
            <p className="font-semibold">{t(`quiz.vs.${compareScores(score.overall, vs)}`)}</p>
          </div>
        )}
        {pathReview && !run.only && (
          <p
            className="mt-3 font-semibold"
            data-testid="review-verdict"
            data-passed={passed}
          >
            {t(passed ? 'quiz.review.passed' : 'quiz.review.notYet', { pass: PASS_SHARE * 100 })}
          </p>
        )}
        {results.includes(false) && <p className="mt-3">{t('quiz.result.toMistakes')}</p>}
      </Result>

      <div className="mt-10 grid gap-x-12 gap-y-8 lg:grid-cols-2">
        <section>
          <h3 className="mb-1 text-lg font-bold">{t('quiz.result.bySource')}</h3>
          <ul className="divide-y divide-line" data-testid="by-source">
            {sources.slice(page * SOURCES_PAGE, (page + 1) * SOURCES_PAGE).map((k) => (
              <TallyRow key={k} label={labels.full(k)} tally={score.bySource.get(k)!} testid={`by-source-${k}`} />
            ))}
          </ul>
          <Pager page={page} size={SOURCES_PAGE} total={sources.length} onPage={setPage} testid="sources-pager" />
        </section>
        <section>
          <h3 className="mb-1 text-lg font-bold">{t('quiz.result.byType')}</h3>
          <ul className="divide-y divide-line" data-testid="by-type">
            {QTYPES.filter((x) => score.byType.has(x)).map((x) => (
              <TallyRow key={x} label={t(`quiz.type.${x}` as Key)} tally={score.byType.get(x)!} testid={`by-type-${x}`} />
            ))}
          </ul>
        </section>
      </div>

      {!run.only && !pathReview && (
        <section className="mt-10">
          <h3 className="text-lg font-bold">{t('quiz.result.shareTitle')}</h3>
          {showShare ? (
            <div className="mt-2">
              <SharePanel link={quizLink(config, seed, run.deck.fingerprint(), given)} score={given} />
            </div>
          ) : (
            <Button variant="secondary" className="mt-2" onClick={() => setShowShare(true)} data-testid="result-share">
              {t('quiz.share')}
            </Button>
          )}
          <form
            className="mt-3 flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!presetName.trim()) return
              savePreset(presetName, config)
              setSaved(true)
              setPresetName('')
            }}
          >
            <input
              value={presetName}
              onChange={(e) => {
                setPresetName(e.target.value)
                setSaved(false)
              }}
              maxLength={60}
              placeholder={t('quiz.presetName')}
              aria-label={t('quiz.presetName')}
              className="min-h-11 min-w-0 flex-1 rounded-sm border border-edge bg-sheet px-3 text-base"
            />
            <Button type="submit" variant="secondary" disabled={!presetName.trim()}>
              {saved ? t('quiz.saved') : t('quiz.savePreset')}
            </Button>
          </form>
        </section>
      )}
      {review}
      {pathReview?.after}
    </div>
  )
}
