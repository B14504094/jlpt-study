import { useCallback, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ItemData } from '../data/items.ts'
import type { Loadable } from '../data/index.ts'
import type { Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { kanjiQuestionForId } from '../lib/kanjiDrill.ts'
import { retrying } from '../lib/loadFile.ts'
import { reloadPage, updateWaiting } from '../lib/pwa.ts'
import type { ItemLookup } from '../lib/questions.ts'
import { isNumberId, numberQuestion } from '../lib/practiceGen.ts'
import type { NumberKind } from '../lib/types.ts'
import { quizQuestion, quizRefs } from '../lib/topicDrill.ts'
import { isLearned, type Card as SrsCard } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Button, EmptyState, Spinner, btn } from '../components/ui.tsx'

/**
 * A page or its data did not load, after several tries (lib/loadFile.ts). The button asks for it again; when that is no
 * use, because this version's files are not on the server any more, it gets the new version.
 */
export function LoadFailed({ retry, gone }: { retry: () => void; gone: boolean }) {
  const t = useT()
  return (
    <EmptyState data-testid="load-failed" action={<Button onClick={gone || updateWaiting() ? reloadPage : retry}>{t('common.retry')}</Button>}>
      <p className="text-ink">{t('common.error')}</p>
    </EmptyState>
  )
}

/** Spinner while lazy data loads, an error card if it fails, otherwise the page. */
export function Loaded<T>({ state, children }: { state: Loadable<T>; children: (data: T) => ReactNode }) {
  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error') return <LoadFailed retry={state.retry} gone={state.gone} />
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
  const again = useSyncExternalStore(retrying.subscribe, retrying.now)
  return {
    start,
    busy: state === 'busy',
    error:
      state === 'busy' && again ? (
        <p role="status" className="mt-3 text-sm text-soft">
          {t('common.retrying')}
        </p>
      ) : state === 'failed' ? (
        <p role="alert" className="mt-3 text-sm text-ink" data-testid="start-failed">
          {t('common.error')}
        </p>
      ) : null,
  }
}

/** There is no such page (or, as `text` says, no such word or pattern). */
export function NotFound({ text }: { text?: string }) {
  const t = useT()
  return (
    <EmptyState
      action={
        <Link to="/" className={btn('primary')}>
          {t('common.goHome')}
        </Link>
      }
    >
      <h1 className="text-title font-bold text-ink">{text ?? t('common.notFound')}</h1>
    </EmptyState>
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

/** Has the learner studied a lesson (`vocab:3`): every word or grammar point of it. */
export const studiedIn =
  (all: ItemData, cards: Readonly<Record<string, unknown>>) =>
  (level: Level, step: string): boolean => {
    const [kind, lesson] = step.split(':')
    const data = all.outlines.get(level)
    const items: readonly { id: string; lesson: number }[] = ((kind === 'vocab' ? data?.vocab : data?.grammar) ?? []).filter((x) => x.lesson === Number(lesson))
    return items.length > 0 && items.every((x) => x.id in cards)
  }

export function lookupOf(all: ItemData): ItemLookup {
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
