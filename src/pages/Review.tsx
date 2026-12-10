import { useMemo } from 'react'
import { Link } from 'react-router'
import { useIndexed, type AllData } from '../data/index.ts'
import { scopeOfIds } from '../lib/dataScope.ts'
import { useT } from '../i18n/index.ts'
import { buildReviewSession, isKnownItem } from '../lib/questions.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { dayNumber, dueIds } from '../lib/srs.ts'
import type { Question } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { Button, Card, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, lookupOf } from './common.tsx'
import { ItemRow } from './Mistakes.tsx'

export function ReviewPage() {
  const t = useT()
  // The levels and topics of the cards studied so far: only those can be due.
  const state = useIndexed(() => scopeOfIds(Object.keys(useProgress.getState().cards)))
  return (
    <div>
      <PageHeader title={t('review.title')} />
      <Loaded state={state}>{(all) => <ReviewBody all={all} />}</Loaded>
    </div>
  )
}

function ReviewBody({ all }: { all: AllData }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  const due = useMemo(() => dueIds(cards, dayNumber()).filter((id) => isKnownItem(id, all)), [cards, all])
  // The question list is frozen when a run starts; answering changes what is due.
  const [run, setRun] = useResumable<{ seed: number; questions: Question[] } | null>('run', null)

  if (run) {
    return (
      <Session
        key={run.seed}
        questions={run.questions}
        vocab={all.vocab}
        grammar={all.grammar}
        mode="review"
        exitTo="/"
        onRestart={() => setRun(null)}
        renderMissed={(id) => <ItemRow id={id} all={all} />}
      />
    )
  }
  return (
    <Card>
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('review.explain')}</p>
      {due.length > 0 ? (
        <>
          <p className="mt-3 text-lg font-semibold" data-testid="review-count">
            {t('review.intro', { n: due.length })}
          </p>
          <Button
            className="mt-3 w-full"
            data-testid="review-start"
            onClick={() => {
              const seed = randomSeed()
              setRun({ seed, questions: buildReviewSession(due, lookupOf(all), mulberry32(seed)) })
            }}
          >
            {t('review.start')}
          </Button>
        </>
      ) : (
        <>
          <p className="mt-3 font-medium">{t('review.none')}</p>
          <Link to="/" className={btn('secondary', 'mt-3')}>
            {t('nav.home')}
          </Link>
        </>
      )}
    </Card>
  )
}
