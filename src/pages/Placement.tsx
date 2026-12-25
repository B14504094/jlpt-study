import { useNavigate } from 'react-router'
import { availableLevels, loadLevel } from '../data/index.ts'
import { loadOptions } from '../data/options.ts'
import { packRangesOf } from '../data/packs.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { PLACEMENT_PER_LEVEL, buildPlacement, placementLessons, placementPool, scorePlacement, type PlacementResult } from '../lib/checkpoint.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import type { ChoiceQuestion } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Test, type Answers } from '../components/Test.tsx'
import { Button, EmptyState, PageHeader, ProgressBar, ShortPage } from '../components/ui.tsx'
import { AnswerReview } from './Checkpoint.tsx'
import { useStart } from './common.tsx'

export function PlacementPage() {
  const t = useT()
  return (
    <ShortPage>
      <PageHeader title={t('placement.title')} back="/" />
      <PlacementBody />
    </ShortPage>
  )
}

function PlacementBody() {
  const t = useT()
  const navigate = useNavigate()
  const unlock = useProgress((s) => s.unlock)
  const [run, setRun] = useResumable<{ seed: number; questions: ChoiceQuestion[] } | null>('run', null)
  const [done, setDone] = useResumable<{ answers: Answers; result: PlacementResult } | null>('done', null)

  const { start, busy, error } = useStart(async () => {
    const seed = randomSeed()
    const rng = mulberry32(seed)
    // A few lessons of each level and a few words of those: not the lessons and options of all five levels.
    const lessons = availableLevels.map((level) => ({ level, vocab: placementLessons(packRangesOf('vocab', level), rng), grammar: placementLessons(packRangesOf('grammar', level), rng) }))
    const levels = placementPool(await Promise.all(lessons.map(({ level, ...x }) => loadLevel(level, x))), rng)
    await loadOptions(levels.flatMap((l) => l.vocab))
    setDone(null)
    setRun({ seed, questions: buildPlacement(levels, rng, undefined, useSettings.getState().reader) })
    window.scrollTo(0, 0)
  })

  if (availableLevels.length === 0) {
    return (
      <EmptyState>{t('placement.unavailable')}</EmptyState>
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
        <section>
          <h2 className="text-title font-bold">
            {result.clearedAll ? t('placement.result.cleared', { level: from }) : t('placement.result.recommend', { level: from })}
          </h2>
          <div className="mt-6 grid gap-3">
            {result.levels.map((l) => (
              <div key={l.level}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">{l.level}</span>
                  <span className="tabular-nums text-soft">
                    {t('placement.result.row', { correct: l.correct, total: l.total })}
                  </span>
                </div>
                <ProgressBar value={l.correct} max={l.total} />
              </div>
            ))}
          </div>
          <div className="actions">
            <Button
              data-testid="placement-apply"
              onClick={() => {
                unlock(open)
                navigate(`/level/${from}`)
              }}
            >
              {/* N5 is always open: there is nothing to unlock. */}
              {t(from === 'N5' ? 'placement.result.start' : 'placement.result.apply', { level: from })}
            </Button>
            <Button variant="secondary" onClick={start} disabled={busy}>
              {t('checkpoint.result.retake')}
            </Button>
          </div>
        </section>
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
    <div className="measure">
      <p>{t('placement.intro')}</p>
      {availableLevels.length < LEVELS.length && (
        <p className="mt-2 text-sm text-soft">{t('placement.coverage', { levels: availableLevels.join(', ') })}</p>
      )}
      <p className="mt-2 text-sm text-soft">
        {t('placement.count', { n: availableLevels.length * PLACEMENT_PER_LEVEL })}
      </p>
      <div className="actions">
        <Button onClick={start} disabled={busy} data-testid="placement-start">
          {t('placement.start')}
        </Button>
      </div>
      {error}
    </div>
  )

}
