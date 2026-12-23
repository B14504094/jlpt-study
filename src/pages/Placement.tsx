import { useNavigate } from 'react-router'
import { availableLevels, useAllData, type AllData } from '../data/index.ts'
import { loadOptions } from '../data/options.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { PLACEMENT_PER_LEVEL, buildPlacement, placementPool, scorePlacement, type PlacementResult } from '../lib/checkpoint.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import type { ChoiceQuestion } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Test, type Answers } from '../components/Test.tsx'
import { Button, Card, PageHeader, ProgressBar } from '../components/ui.tsx'
import { AnswerReview } from './Checkpoint.tsx'
import { Loaded, useStart } from './common.tsx'

export function PlacementPage() {
  const t = useT()
  const state = useAllData()
  return (
    <div>
      <PageHeader title={t('placement.title')} back="/" />
      <Loaded state={state}>{(all) => <PlacementBody all={all} />}</Loaded>
    </div>
  )
}

function PlacementBody({ all }: { all: AllData }) {
  const t = useT()
  const navigate = useNavigate()
  const unlock = useProgress((s) => s.unlock)
  const [run, setRun] = useResumable<{ seed: number; questions: ChoiceQuestion[] } | null>('run', null)
  const [done, setDone] = useResumable<{ answers: Answers; result: PlacementResult } | null>('done', null)

  const { start, busy, error } = useStart(async () => {
    const seed = randomSeed()
    const rng = mulberry32(seed)
    // A few words of each level, so that only their lessons' options load and not those of every lesson.
    const levels = placementPool(all.levels, rng)
    await loadOptions(levels.flatMap((l) => l.vocab))
    setDone(null)
    setRun({ seed, questions: buildPlacement(levels, rng, undefined, useSettings.getState().reader) })
    window.scrollTo(0, 0)
  })

  if (availableLevels.length === 0) {
    return (
      <Card className="text-center">
        <p className="py-6 text-slate-600 dark:text-slate-300">{t('placement.unavailable')}</p>
      </Card>
    )
  }

  if (run && done) {
    const { result } = done
    const tested = result.levels.map((l) => l.level)
    const top = tested[tested.length - 1]
    // Passing every tested level also opens the level after the hardest one tested.
    const after = result.clearedAll && top ? (LEVELS[LEVELS.indexOf(top) + 1] as Level | undefined) : undefined
    const from = result.recommended ?? 'N5'
    const open = LEVELS.slice(0, LEVELS.indexOf(after ?? from) + 1)
    return (
      <div data-testid="placement-result">
        <Card>
          <h2 className="text-xl font-bold">{t('placement.result.title')}</h2>
          <p className="mt-2 text-lg font-semibold text-indigo-600 dark:text-indigo-400">
            {result.clearedAll ? t('placement.result.cleared', { level: from }) : t('placement.result.recommend', { level: from })}
          </p>
          <div className="mt-4 grid gap-3">
            {result.levels.map((l) => (
              <div key={l.level}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">{l.level}</span>
                  <span className="tabular-nums text-slate-600 dark:text-slate-400">
                    {t('placement.result.row', { correct: l.correct, total: l.total })}
                  </span>
                </div>
                <ProgressBar value={l.correct} max={l.total} />
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <Button
              data-testid="placement-apply"
              onClick={() => {
                unlock(open)
                navigate(`/level/${from}`)
              }}
            >
              {t('placement.result.apply', { level: from })}
            </Button>
            <Button variant="secondary" onClick={start} disabled={busy}>
              {t('checkpoint.result.retake')}
            </Button>
          </div>
        </Card>
        <AnswerReview questions={run.questions} answers={done.answers} />
      </div>
    )
  }

  if (run) {
    return (
      <Test
        key={run.seed}
        questions={run.questions}
        quitTo="/"
        onFinish={(answers) => {
          setDone({ answers, result: scorePlacement(run.questions, answers) })
          window.scrollTo(0, 0)
        }}
      />
    )
  }

  return (
    <Card>
      <p className="leading-relaxed">{t('placement.intro')}</p>
      {availableLevels.length < LEVELS.length && (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('placement.coverage', { levels: availableLevels.join(', ') })}</p>
      )}
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        {t('placement.count', { n: availableLevels.length * PLACEMENT_PER_LEVEL })}
      </p>
      <Button className="mt-4 w-full" onClick={start} disabled={busy} data-testid="placement-start">
        {t('placement.start')}
      </Button>
      {error}
    </Card>
  )

}
