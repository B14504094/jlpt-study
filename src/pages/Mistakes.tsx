import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { goneIds, loadKanjiParts, loadKanjiStrokes, useLoad } from '../data/index.ts'
import { loadItems, useItems, type ItemData } from '../data/items.ts'
import { loadDrillsOf, loadOptions } from '../data/options.ts'
import { mistakeOptionItems } from '../lib/optionScope.ts'
import type { Drill, StrokeFile } from '../data/schema.ts'
import type { KanjiParts } from '../lib/kanjiPractice.ts'
import { useT, type Key } from '../i18n/index.ts'
import { isKnownItem } from '../lib/questions.ts'
import { isNumberId, lessonCtx } from '../lib/practiceGen.ts'
import { buildMistakesPractice } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import type { ListeningItem } from '../data/schema.ts'
import { useSettings } from '../store/settings.ts'
import { memoryOf } from '../lib/asked.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useCanListen } from '../lib/speech.ts'
import type { Question } from '../lib/types.ts'
import { useAsked } from '../store/asked.ts'
import { newStart } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { ConjItemRow } from '../components/conj.tsx'
import { ChevronRight } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Session } from '../components/Session.tsx'
import { KanjiRow, QuizRow } from '../components/study.tsx'
import { Name } from '../components/Loc.tsx'
import { Button, EmptyState, PageHeader, ShortPage, btn } from '../components/ui.tsx'
import { Loaded, lookupOf, studiedIn } from './common.tsx'
import { topicTitle } from './Topic.tsx'
import { quizRefs } from '../lib/topicDrill.ts'

const mistakeIds = () => Object.keys(useProgress.getState().mistakes)

/** So many are drawn at once: with all of a long list (1,200) the page took seconds to open on a phone. */
export const MISTAKES_SHOWN = 30

export function MistakesPage() {
  const t = useT()
  const state = useItems(mistakeIds, false)
  const mistakes = useProgress((s) => s.mistakes)
  const gone = goneIds(useSettings((s) => s.reader))
  return (
    <ShortPage on={Object.keys(mistakes).every((id) => gone.has(id))}>
      <PageHeader title={t('mistakes.title')} />
      <Loaded state={state}>{(all) => <MistakesList all={all} />}</Loaded>
    </ShortPage>
  )
}

/** A row for any reviewable item: word, grammar point, conjugation, kanji or topic question. */
export function ItemRow({ id, all }: { id: string; all: ItemData }): ReactNode {
  const t = useT()
  if (id.includes('#')) return <ConjItemRow id={id} vocab={all.vocab} />
  const v = all.vocab.get(id)
  if (v) return <VocabCard item={v} />
  const g = all.grammar.get(id)
  if (g) return <GrammarRow point={g} />
  const k = all.kanji.get(id)
  if (k) return <KanjiRow kanji={k} />
  if (isNumberId(id)) return <NumberRow id={id} />
  const q = all.quiz.get(id)
  const ref = q && quizRefs(q.file, q.level).find((r) => r.quiz.id === id)
  if (q && ref)
    return (
      <QuizRow
        quiz={ref.quiz}
        to={`/topic/${q.topic}?level=${q.level}#${ref.section.id}`}
        title={
          <>
            <Name text={topicTitle(q.topic).title} />
            {t('quiz.sep')}
            {q.level}
          </>
        }
      />
    )
  return null
}

/** A number heard wrong (numbers, times, dates or prices): links to the numbers topic. */
function NumberRow({ id }: { id: `num:${string}` }) {
  const t = useT()
  const kind = id.slice(4)
  return (
    <Link to="/topic/numbers" className="item-row">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t('quiz.type.numbers')}</span>
        <span className="block text-soft">{t(kind === 'number' ? 'q.number' : (`q.number.${kind}` as Key))}</span>
      </span>
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}

function MistakesList({ all }: { all: ItemData }) {
  const t = useT()
  const mistakes = useProgress((s) => s.mistakes)
  const remove = useProgress((s) => s.removeMistake)
  const clear = useProgress((s) => s.clearMistakes)
  const gone = goneIds(useSettings((s) => s.reader))
  const ids = Object.keys(mistakes)
    .filter((id) => !gone.has(id) && isKnownItem(id, all))
    .sort((a, b) => mistakes[b].at - mistakes[a].at)
  const [shown, setShown] = useState(MISTAKES_SHOWN)
  // After "30 more" the keyboard goes on with the first of the new ones.
  const list = useRef<HTMLUListElement>(null)
  const more = () => {
    setShown(shown + MISTAKES_SHOWN)
    requestAnimationFrame(() => list.current?.children[shown]?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true }))
  }

  if (ids.length === 0) {
    return (
      <EmptyState
        asleep
        action={
          <Link to="/" className={btn('primary')}>
            {t('common.goHome')}
          </Link>
        }
      >
        <p className="font-semibold text-ink" data-testid="mistakes-none">{t('mistakes.none')}</p>
      </EmptyState>
    )
  }
  return (
    <div>
      <p className="measure text-soft">{t('mistakes.intro')}</p>
      <div className="actions mb-8">
        <Link to="/mistakes/practice" className={btn('primary')} data-testid="mistakes-practice">
          {t('mistakes.practice')}
        </Link>
        <Button
          variant="ghost"
          onClick={() => {
            if (window.confirm(t('mistakes.clearConfirm'))) clear()
          }}
        >
          {t('mistakes.clear')}
        </Button>
      </div>
      <ul className="border-t border-line" data-testid="mistakes-list" ref={list}>
        {ids.slice(0, shown).map((id) => (
          <li key={id} className="mistake">
            <ItemRow id={id} all={all} />
            <p>
              <span>{t('mistakes.count', { n: mistakes[id].n })}</span>
              <button type="button" onClick={() => remove(id)}>
                {t('mistakes.remove')}
              </button>
            </p>
          </li>
        ))}
      </ul>
      {ids.length > shown && (
        <Button variant="secondary" className="mt-5" onClick={more} data-testid="mistakes-more">
          {t('mistakes.more', { n: Math.min(MISTAKES_SHOWN, ids.length - shown) })}
        </Button>
      )}
    </div>
  )
}

export function MistakesPracticePage() {
  const t = useT()
  const state = useLoad('mistakes-practice', async () => {
    const ids = mistakeIds()
    const all = await loadItems(ids, true)
    // (Parts and strokes of the missed kanji, so they can come back as building or tracing questions. Without them,
    // offline before they were saved, only the other kanji questions come.)
    const [drills, hands] = await Promise.all([
      loadDrillsOf(ids, studiedIn(all, useProgress.getState().cards)),
      loadHands(ids, all).catch(() => ({})),
      loadOptions(mistakeOptionItems(ids, all)),
    ])
    return { all, drills, hands }
  })
  return (
    <div>
      <PageHeader title={t('mistakes.practice')} back="/mistakes" />
      <Loaded state={state}>{(run) => <MistakesRun {...run} />}</Loaded>
    </div>
  )
}

interface Hands {
  parts?: KanjiParts
  strokes?: StrokeFile
}

async function loadHands(ids: readonly string[], all: ItemData): Promise<Hands> {
  const keys = new Map(ids.flatMap((id) => all.kanji.get(id) ?? []).map((k) => [`${k.level}:${k.lesson}`, k]))
  if (!keys.size) return {}
  const [parts, ...files] = await Promise.all([loadKanjiParts(), ...[...keys.values()].map((x) => loadKanjiStrokes(x.level, x.lesson))])
  return { parts, strokes: Object.assign({}, ...files) as StrokeFile }
}

function MistakesRun({ all, drills, hands }: { all: ItemData; drills: ReadonlyMap<string, readonly Drill[]>; hands: Hands }) {
  const voice = useCanListen()
  const build = (): { seed: number; questions: Question[] } => {
    const seed = randomSeed()
    const { mistakes } = useProgress.getState()
    const gone = goneIds(useSettings.getState().reader)
    const ids = Object.keys(mistakes).filter((id) => !gone.has(id))
    // Each item is asked about with what was taught by its own lesson.
    const ctxOf = (id: string) => {
      const item = all.vocab.get(id) ?? all.grammar.get(id)
      const data = item && all.byLevel.get(item.level)
      return data && item ? lessonCtx(data, all.vocab.has(id) ? 'vocab' : 'grammar', item.lesson) : undefined
    }
    const listening = new Map<string, ListeningItem>(all.levels.flatMap((l) => l.listening.map((it) => [it.id, it] as const)))
    const { offTypes, typeScope, reader } = useSettings.getState()
    const prefs = typePrefs(offTypes, mistakes, voice, typeScope)
    const kanji = (id: string) => {
      const k = all.kanji.get(id)
      const data = k && all.byLevel.get(k.level)
      return k && data ? { kanji: k, taught: data.kanji.filter((o) => o.lesson <= k.lesson) } : undefined
    }
    return {
      seed,
      questions: newStart(
        buildMistakesPractice(
          ids,
          lookupOf(all),
          { prefs, ctxOf, listening: (id) => listening.get(id), kanji, parts: hands.parts, strokes: hands.strokes, reader, drillsOf: drills, memory: memoryOf(useAsked.getState().map) },
          mulberry32(seed),
        ),
      ),
    }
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
      switchable
      exitTo="/mistakes"
      onRestart={() => setRun(build())}
      renderMissed={(id) => <ItemRow id={id} all={all} />}
    />
  )
}
