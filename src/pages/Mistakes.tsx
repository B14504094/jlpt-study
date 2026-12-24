import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { goneIds, loadIndexed, loadKanjiParts, loadKanjiStrokes, useIndexed, useLoad, type AllData } from '../data/index.ts'
import { loadDrillsOf, loadOptions } from '../data/options.ts'
import { scopeOfIds, type DataScope } from '../lib/dataScope.ts'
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
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import type { Question } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { ConjItemRow } from '../components/conj.tsx'
import { ChevronRight } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Session } from '../components/Session.tsx'
import { KanjiRow, QuizRow } from '../components/study.tsx'
import { Name } from '../components/Loc.tsx'
import { Button, EmptyState, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, lookupOf, studiedIn } from './common.tsx'
import { topicTitle } from './Topic.tsx'
import { quizRefs } from '../lib/topicDrill.ts'

/** The levels and topics of the items in the mistakes list (not every level: that took seconds on a phone). */
const mistakesScope = (): DataScope => scopeOfIds(Object.keys(useProgress.getState().mistakes))

export function MistakesPage() {
  const t = useT()
  const state = useIndexed(mistakesScope)
  return (
    <div>
      <PageHeader title={t('mistakes.title')} />
      <Loaded state={state}>{(all) => <MistakesList all={all} />}</Loaded>
    </div>
  )
}

/** A row for any reviewable item: word, grammar point, conjugation, kanji or topic question. */
export function ItemRow({ id, all }: { id: string; all: AllData }): ReactNode {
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

function MistakesList({ all }: { all: AllData }) {
  const t = useT()
  const mistakes = useProgress((s) => s.mistakes)
  const remove = useProgress((s) => s.removeMistake)
  const clear = useProgress((s) => s.clearMistakes)
  const gone = goneIds(useSettings((s) => s.reader))
  const ids = Object.keys(mistakes)
    .filter((id) => !gone.has(id) && isKnownItem(id, all))
    .sort((a, b) => mistakes[b].at - mistakes[a].at)

  if (ids.length === 0) {
    return (
      <EmptyState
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
          {t('quiz.sep')}
          {ids.length}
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
      <ul className="border-t border-line" data-testid="mistakes-list">
        {ids.map((id) => (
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
    </div>
  )
}

export function MistakesPracticePage() {
  const t = useT()
  const state = useLoad('mistakes-practice', async () => {
    const ids = Object.keys(useProgress.getState().mistakes)
    const all = await loadIndexed(scopeOfIds(ids))
    const [drills] = await Promise.all([loadDrillsOf(ids, studiedIn(all, useProgress.getState().cards)), loadOptions(mistakeOptionItems(ids, all))])
    return { all, drills }
  })
  // Parts and strokes of the missed kanji, so they can come back as building or tracing questions (without
  // them, offline before they were saved, only the other kanji questions come).
  const hands = useLoad('mistakes-hands', () => loadHands().catch(() => ({})))
  return (
    <div>
      <PageHeader title={t('mistakes.practice')} back="/mistakes" />
      <Loaded state={state}>{({ all, drills }) => (hands.status === 'loading' ? null : <MistakesRun all={all} drills={drills} hands={hands.status === 'ready' ? hands.data : {}} />)}</Loaded>
    </div>
  )
}

interface Hands {
  parts?: KanjiParts
  strokes?: StrokeFile
}

async function loadHands(): Promise<Hands> {
  const ids = Object.keys(useProgress.getState().mistakes)
  if (!ids.some((id) => /^n[1-5]-k-/.test(id))) return {}
  const all = await loadIndexed(scopeOfIds(ids))
  const keys = new Map<string, { level: AllData['levels'][number]['level']; lesson: number }>()
  for (const id of ids) {
    const k = all.kanji.get(id)
    if (k) keys.set(`${k.level}:${k.lesson}`, { level: k.level, lesson: k.lesson })
  }
  const [parts, ...files] = await Promise.all([loadKanjiParts(), ...[...keys.values()].map((x) => loadKanjiStrokes(x.level, x.lesson))])
  return { parts, strokes: Object.assign({}, ...files) as StrokeFile }
}

function MistakesRun({ all, drills, hands }: { all: AllData; drills: ReadonlyMap<string, readonly Drill[]>; hands: Hands }) {
  const voice = useJapaneseVoice()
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
      questions: buildMistakesPractice(
        ids,
        lookupOf(all),
        { prefs, ctxOf, listening: (id) => listening.get(id), kanji, parts: hands.parts, strokes: hands.strokes, reader, drillsOf: drills },
        mulberry32(seed),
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
      exitTo="/mistakes"
      onRestart={() => setRun(build())}
      renderMissed={(id) => <ItemRow id={id} all={all} />}
    />
  )
}
