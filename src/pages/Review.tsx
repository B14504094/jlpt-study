import { useMemo } from 'react'
import { Link } from 'react-router'
import { goneIds } from '../data/index.ts'
import type { VocabItem } from '../data/schema.ts'
import { useItems, type ItemData } from '../data/items.ts'
import { loadDrillsOf, loadOptions } from '../data/options.ts'
import { useT } from '../i18n/index.ts'
import { drillAllowed, drillQuestion } from '../lib/drills.ts'
import { reviewOptionItems } from '../lib/optionScope.ts'
import { buildReviewSession, isKnownItem } from '../lib/questions.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { memoryOf, oldestFirst } from '../lib/asked.ts'
import { signature } from '../lib/practiceMix.ts'
import { harderReview } from '../lib/practiceSession.ts'
import { mulberry32, randomSeed, shuffle } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { dayNumber, dueIds } from '../lib/srs.ts'
import type { Question } from '../lib/types.ts'
import { useAsked } from '../store/asked.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Session } from '../components/Session.tsx'
import { Button, EmptyState, PageHeader, ShortPage, btn } from '../components/ui.tsx'
import { Loaded, lookupOf, studiedIn, useStart } from './common.tsx'
import { ItemRow } from './Mistakes.tsx'

/** Cards in one review. */
const REVIEW_SIZE = 20

interface Run {
  seed: number
  questions: Question[]
}

export function ReviewPage() {
  const t = useT()
  // The cards that are due, not all that were studied.
  const state = useItems(() => dueIds(useProgress.getState().cards, dayNumber(), goneIds(useSettings.getState().reader)), true)
  // The question list is frozen when a run starts; answering changes what is due.
  const [run, setRun] = useResumable<Run | null>('run', null)
  const cards = useProgress((s) => s.cards)
  const gone = goneIds(useSettings((s) => s.reader))
  const none = useMemo(() => dueIds(cards, dayNumber(), gone).length === 0, [cards, gone])
  return (
    <ShortPage on={none && !run}>
      <PageHeader title={t('review.title')} />
      <Loaded state={state}>{(all) => <ReviewBody all={all} run={run} setRun={setRun} />}</Loaded>
    </ShortPage>
  )
}

function ReviewBody({ all, run, setRun }: { all: ItemData; run: Run | null; setRun: (run: Run | null) => void }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  const gone = goneIds(useSettings((s) => s.reader))
  const due = useMemo(() => dueIds(cards, dayNumber(), gone).filter((id) => isKnownItem(id, all)), [cards, all, gone])

  const voice = useJapaneseVoice()
  const { start, busy, error } = useStart(async () => {
    const seed = randomSeed()
    const rng = mulberry32(seed)
    const { offTypes, typeScope } = useSettings.getState()
    const prefs = typePrefs(offTypes, {}, voice, typeScope)
    const memory = memoryOf(useAsked.getState().map)
    const [drills] = await Promise.all([loadDrillsOf(due.slice(0, REVIEW_SIZE), studiedIn(all, cards)), loadOptions(reviewOptionItems(due, all))])
    // Some of the words and grammar points come back in a written question of a lesson studied.
    const written = (id: string) => {
      const [q] = oldestFirst(shuffle(drills.get(id) ?? [], rng).filter((x) => drillAllowed(x, prefs)).map((d) => drillQuestion(d, rng)), memory)
      // (One that was right already leaves the place to another word's.)
      return q && memory.of(signature(q))?.result !== 'right' ? q : undefined
    }
    const more = { harder: (v: VocabItem) => harderReview(v, prefs, memory), best: (qs: Question[]) => oldestFirst(qs, memory)[0] }
    setRun({ seed, questions: buildReviewSession(due, lookupOf(all), rng, REVIEW_SIZE, written, more) })
  })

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
  if (due.length === 0) {
    return (
      <EmptyState
        asleep
        action={
          <Link to="/" className={btn('primary')}>
            {t('common.goHome')}
          </Link>
        }
      >
        <p className="font-semibold text-ink">{t('review.none')}</p>
        <p className="mt-1">{t('review.explain')}</p>
      </EmptyState>
    )
  }
  return (
    <div className="measure">
      <p className="text-title font-bold" data-testid="review-count">
        {t('review.intro', { n: due.length })}
      </p>
      <p className="mt-2 text-soft">{t('review.explain')}</p>
      <div className="actions">
        <Button data-testid="review-start" disabled={busy} onClick={start}>
          {t('review.start')}
        </Button>
      </div>
      {error}
    </div>
  )
}
