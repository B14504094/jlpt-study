import { useEffect, useMemo } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { parseLevelParam, useLoad, type LevelOutline } from '../data/index.ts'
import { useQuizContent } from '../data/quizContent.ts'
import type { Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { reviewConfig, type QuizContent } from '../lib/customQuiz.ts'
import { freshestOf, memoryOf } from '../lib/asked.ts'
import { effectiveOff } from '../lib/practiceTypes.ts'
import { PASS_SHARE, doneKey, reviewCovers } from '../lib/path.ts'
import { allSlots, reviewDeck, type ReviewMix } from '../lib/quizDeck.ts'
import { useForgetOnUnmount, useRouteKey } from '../lib/resume.ts'
import { randomSeed } from '../lib/rng.ts'
import { useAsked } from '../store/asked.ts'
import { usePlace } from '../store/movedPath.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { StepTitle, useLearnerPath } from './Path.tsx'
import { QuizRun } from './Quiz.tsx'
import { dueFirst, joined, loadReviewMix } from './reviewMix.ts'
import { StepNav } from './StepNav.tsx'

const reviewPath = (level: Level, n: number, seed: number) => `/level/${level}/review/${n}/${seed}`

/** Draws of a new review to choose from. */
const REVIEW_DRAWS = 8

/**
 * A review step of the study path: a short quiz (the custom quiz engine, Practice mode) on the steps since the
 * previous review, due cards first, and about a quarter of it on the level below. The seed is part of the address, and
 * what was due is kept in the tab, so a reload resumes the same questions.
 */
export function PathReviewPage() {
  const t = useT()
  const params = useParams()
  const level = parseLevelParam(params.level)
  const n = Number(params.n)
  const state = usePlace(level)
  if (!level || !Number.isInteger(n) || n < 1) return <NotFound />
  if (!params.seed) return <Navigate to={reviewPath(level, n, randomSeed())} state={{ fresh: true }} replace />
  const seed = Number(params.seed)
  if (!Number.isInteger(seed) || seed < 0) return <NotFound />
  return (
    <div>
      <PageHeader title={t('path.review', { n })} back={`/path/${level}`} />
      <Loaded state={state}>{(data) => <ReviewLoader data={data} n={n} seed={seed} />}</Loaded>
    </div>
  )
}

/** The kinds a review leaves out: the switches, and with only JLPT types wanted every other kind. */
function useReviewOff(): string[] {
  const offTypes = useSettings((s) => s.offTypes)
  const scope = useSettings((s) => s.typeScope)
  return useMemo(() => effectiveOff(offTypes, scope), [offTypes, scope])
}

function ReviewLoader({ data, n, seed }: { data: LevelOutline; n: number; seed: number }) {
  const path = useLearnerPath(data.path)
  const covers = useMemo(() => (path ? reviewCovers(path, n) : []), [path, n])
  const off = useReviewOff()
  const config = useMemo(() => reviewConfig(data.level, covers, n, off), [data.level, covers, n, off])
  const state = useQuizContent(config)
  const { state: from } = useLocation() as { state: { fresh?: boolean } | null }
  const key = useRouteKey('mix')
  const session = useRouteKey('session')
  useForgetOnUnmount(key)
  const mix = useLoad(covers.length && !from?.fresh ? key : undefined, () => loadReviewMix(data.level, config.count, key, session))
  if (!covers.length) return <NotFound />
  return (
    <Loaded state={state}>
      {(content) =>
        from?.fresh ? <Draw data={data} n={n} seed={seed} content={content} /> : <Loaded state={mix}>{(mix) => <Review key={seed} data={data} n={n} seed={seed} content={content} mix={mix} />}</Loaded>
      }
    </Loaded>
  )
}

/** A new review: of a few, the one with the fewest questions that were asked before. (A reload keeps its own.) */
function Draw({ data, n, seed, content: loaded }: { data: LevelOutline; n: number; seed: number; content: QuizContent }) {
  const level = data.level
  const path = useLearnerPath(data.path)
  const off = useReviewOff()
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { fresh?: boolean; start?: boolean } | null }
  useEffect(() => {
    if (!path) return
    const content = { ...loaded, pathReview: true }
    const config = reviewConfig(level, reviewCovers(path, n), n, off)
    const first = dueFirst()
    const seeds = [seed, ...Array.from({ length: REVIEW_DRAWS - 1 }, () => randomSeed())]
    const questions = (s: number) => {
      const deck = reviewDeck(config, content, s, { first })
      return allSlots(deck).map((_, i) => deck.at(i)!.q)
    }
    const best = freshestOf((i) => seeds[i], questions, memoryOf(useAsked.getState().map), seeds.length)
    navigate(reviewPath(level, n, best), { replace: true, state: { start: state?.start } })
  }, [state, seed, path, loaded, off, level, n, navigate])
  return null
}

function Review({ data, n, seed, content: loaded, mix }: { data: LevelOutline; n: number; seed: number; content: QuizContent; mix: ReviewMix }) {
  const t = useT()
  const level = data.level
  const own = useMemo(() => ({ ...loaded, pathReview: true }), [loaded])
  const content = useMemo(() => joined(own, mix.below?.content), [own, mix])
  const path = useLearnerPath(data.path)
  const covers = useMemo(() => (path ? reviewCovers(path, n) : []), [path, n])
  const off = useReviewOff()
  const config = useMemo(() => reviewConfig(level, covers, n, off), [level, covers, n, off])
  const markDone = useProgress((s) => s.markDone)
  const deck = useMemo(() => reviewDeck(config, own, seed, mix), [config, own, seed, mix])
  // Only the exam's types (Settings) can make a review shorter than it should be.
  const scope = useSettings((s) => s.typeScope)
  const short = scope === 'jlpt' && deck.total < config.count
  return (
    <QuizRun
      key={seed}
      shared={{ config, seed }}
      content={content}
      review={{
        deck,
        about: (
          <>
            <p>{t('quiz.review.about', { n: covers.length, pass: PASS_SHARE * 100 })}</p>
            {short && (
              <p className="mt-2 text-sm text-ink" data-testid="scope-short">
                {t('practice.scope.short', { n: deck.total })}
              </p>
            )}
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm" data-testid="review-covers">
              {covers.map((s, i) => (
                <li key={i}>
                  <StepTitle step={s} data={data} />
                </li>
              ))}
            </ul>
          </>
        ),
        after: <StepNav level={level} step={`review:${n}`} />,
        exitTo: `/path/${level}`,
        newPath: (s) => reviewPath(level, n, s),
        onScore: (percent) => {
          useProgress.getState().studied(level)
          if (percent >= PASS_SHARE * 100) markDone(doneKey.review(level, n), percent)
        },
      }}
    />
  )
}
