import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useAllData, type AllData } from '../data/index.ts'
import { useT } from '../i18n/index.ts'
import { buildMistakesSession, isKnownItem } from '../lib/questions.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import type { Question } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { ConjItemRow } from '../components/conj.tsx'
import { CrossIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Session } from '../components/Session.tsx'
import { KanjiRow, QuizRow } from '../components/study.tsx'
import { Loc } from '../components/Loc.tsx'
import { Button, Card, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, lookupOf } from './common.tsx'
import { topicTitle } from './Topic.tsx'
import { quizRefs } from '../lib/topicDrill.ts'

export function MistakesPage() {
  const t = useT()
  const state = useAllData()
  return (
    <div>
      <PageHeader title={t('mistakes.title')} />
      <Loaded state={state}>{(all) => <MistakesList all={all} />}</Loaded>
    </div>
  )
}

/** A row for any reviewable item: word, grammar point, conjugation, kanji or topic question. */
export function ItemRow({ id, all }: { id: string; all: AllData }): ReactNode {
  if (id.includes('#')) return <ConjItemRow id={id} vocab={all.vocab} />
  const v = all.vocab.get(id)
  if (v) return <VocabCard item={v} />
  const g = all.grammar.get(id)
  if (g) return <GrammarRow point={g} />
  const k = all.kanji.get(id)
  if (k) return <KanjiRow kanji={k} />
  const q = all.quiz.get(id)
  const ref = q && quizRefs(q.file, q.level).find((r) => r.quiz.id === id)
  if (q && ref)
    return (
      <QuizRow
        quiz={ref.quiz}
        to={`/topic/${q.topic}?level=${q.level}#${ref.section.id}`}
        title={
          <>
            <Loc text={topicTitle(q.topic).title} /> · {q.level}
          </>
        }
      />
    )
  return null
}

function MistakesList({ all }: { all: AllData }) {
  const t = useT()
  const mistakes = useProgress((s) => s.mistakes)
  const remove = useProgress((s) => s.removeMistake)
  const clear = useProgress((s) => s.clearMistakes)
  const ids = Object.keys(mistakes)
    .filter((id) => isKnownItem(id, all))
    .sort((a, b) => mistakes[b].at - mistakes[a].at)

  if (ids.length === 0) {
    return (
      <Card className="text-center">
        <p className="py-6 text-slate-600 dark:text-slate-300" data-testid="mistakes-none">
          {t('mistakes.none')}
        </p>
      </Card>
    )
  }
  return (
    <div>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('mistakes.intro')}</p>
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <Link to="/mistakes/practice" className={btn('primary')} data-testid="mistakes-practice">
          {t('mistakes.practice')} · {ids.length}
        </Link>
        <Button
          variant="danger"
          onClick={() => {
            if (window.confirm(t('mistakes.clearConfirm'))) clear()
          }}
        >
          {t('mistakes.clear')}
        </Button>
      </div>
      <div className="grid gap-2.5" data-testid="mistakes-list">
        {ids.map((id) => {
          return (
            <div key={id}>
              <div className="flex items-center justify-between px-1 text-xs text-slate-600 dark:text-slate-400">
                <span>{t('mistakes.count', { n: mistakes[id].n })}</span>
                <button type="button" onClick={() => remove(id)} className="-mr-2 inline-flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-rose-600">
                  <CrossIcon /> {t('mistakes.remove')}
                </button>
              </div>
              <ItemRow id={id} all={all} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function MistakesPracticePage() {
  const t = useT()
  const state = useAllData()
  return (
    <div>
      <PageHeader title={t('mistakes.practice')} back="/mistakes" />
      <Loaded state={state}>{(all) => <MistakesRun all={all} />}</Loaded>
    </div>
  )
}

function MistakesRun({ all }: { all: AllData }) {
  const voice = useJapaneseVoice()
  const build = (): { seed: number; questions: Question[] } => {
    const seed = randomSeed()
    const ids = Object.keys(useProgress.getState().mistakes)
    return { seed, questions: buildMistakesSession(ids, lookupOf(all), { listen: voice }, mulberry32(seed)) }
  }
  // Frozen per run: answering correctly removes items from the list while the session is open.
  const [run, setRun] = useState(build)
  return (
    <Session
      key={run.seed}
      questions={run.questions}
      vocab={all.vocab}
      grammar={all.grammar}
      mode="mistakes"
      exitTo="/mistakes"
      onRestart={() => setRun(build())}
      renderMissed={(id) => <ItemRow id={id} all={all} />}
    />
  )
}
