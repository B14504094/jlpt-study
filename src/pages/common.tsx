import { useCallback, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { AllData } from '../data/index.ts'
import type { Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { kanjiQuestionForId } from '../lib/kanjiDrill.ts'
import { reloadPage } from '../lib/pwa.ts'
import type { ItemLookup } from '../lib/questions.ts'
import { isNumberId, numberQuestion } from '../lib/practiceGen.ts'
import type { NumberKind } from '../lib/types.ts'
import { quizQuestion, quizRefs } from '../lib/topicDrill.ts'
import { isLearned, type Card as SrsCard } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Button, Card, Spinner, btn } from '../components/ui.tsx'

type Loadable<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' }

/** A page or its data did not load. */
export function LoadFailed() {
  const t = useT()
  return (
    <Card className="text-center" data-testid="load-failed">
      <p className="py-4 text-slate-600 dark:text-slate-300">{t('common.error')}</p>
      <Button variant="secondary" onClick={reloadPage}>
        {t('common.retry')}
      </Button>
    </Card>
  )
}

/** Spinner while lazy data loads, an error card if it fails, otherwise the page. */
export function Loaded<T>({ state, children }: { state: Loadable<T>; children: (data: T) => ReactNode }) {
  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <LoadFailed />
  return <>{children(state.data)}</>
}

/**
 * A start button whose questions need files first (the judged options): `busy` while they load; when they do not,
 * `error` says so and the button can be pressed again.
 */
export function useStart(make: () => Promise<void>): { start: () => void; busy: boolean; error: ReactNode } {
  const t = useT()
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const start = () => {
    if (state === 'busy') return
    setState('busy')
    make().then(
      () => setState('idle'),
      () => setState('failed'),
    )
  }
  return {
    start,
    busy: state === 'busy',
    error:
      state === 'failed' ? (
        <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300" data-testid="start-failed">
          {t('common.error')}
        </p>
      ) : null,
  }
}

export function NotFound() {
  const t = useT()
  return (
    <Card className="text-center">
      <p className="py-6 text-slate-600 dark:text-slate-300">{t('common.notFound')}</p>
      <Link to="/" className={btn('secondary')}>
        {t('common.goHome')}
      </Link>
    </Card>
  )
}

/** Soft locking: N5 is always open; other levels open by checkpoint, placement test or the setting. */
export function useIsUnlocked(): (level: Level) => boolean {
  const unlocked = useProgress((s) => s.unlocked)
  const all = useSettings((s) => s.unlockAll)
  return useCallback((level: Level) => all || level === 'N5' || unlocked.includes(level), [unlocked, all])
}

export function learnedCount(cards: Record<string, SrsCard>, ids: readonly string[]): number {
  let n = 0
  for (const id of ids) if (isLearned(cards[id])) n++
  return n
}

export function lookupOf(all: AllData): ItemLookup {
  return {
    vocab: all.vocab,
    grammar: all.grammar,
    other: (id, rng) => {
      // Numbers by ear: a new number of the same kind.
      if (isNumberId(id)) return numberQuestion(id.slice(4) as NumberKind, 'N5', rng)
      const k = all.kanji.get(id)
      if (k) {
        // the words under a kanji may be from an easier level
        return kanjiQuestionForId(k, all.vocab, rng, useSettings.getState().reader)
      }
      const entry = all.quiz.get(id)
      if (entry) {
        const ref = quizRefs(entry.file, entry.level).find((r) => r.quiz.id === id)
        return ref ? quizQuestion(ref, rng) : undefined
      }
      return undefined
    },
  }
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{children}</h2>
}
