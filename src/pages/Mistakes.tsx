import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { loadIndexed, loadKanjiParts, loadKanjiStrokes, useIndexed, useLoad, type AllData } from '../data/index.ts'
import { loadOptions } from '../data/options.ts'
import { scopeOfIds, type DataScope } from '../lib/dataScope.ts'
import { mistakeOptionItems } from '../lib/optionScope.ts'
import type { StrokeFile } from '../data/schema.ts'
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
import { CrossIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Session } from '../components/Session.tsx'
import { KanjiRow, QuizRow } from '../components/study.tsx'
import { Name } from '../components/Loc.tsx'
import { Button, Card, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, lookupOf } from './common.tsx'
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
            <Name text={topicTitle(q.topic).title} /> · {q.level}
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
    <Card className="flex items-center justify-between gap-3 py-3">
      <span className="font-semibold">{t('quiz.type.numbers')}</span>
      <Link to="/topic/numbers" className="text-sm text-indigo-700 underline dark:text-indigo-300">
        {t(kind === 'number' ? 'q.number' : (`q.number.${kind}` as Key))}
      </Link>
    </Card>
  )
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
  const state = useLoad('mistakes-practice', async () => {
    const ids = Object.keys(useProgress.getState().mistakes)
    const all = await loadIndexed(scopeOfIds(ids))
    await loadOptions(mistakeOptionItems(ids, all))
    return all
  })
  // Parts and strokes of the missed kanji, so they can come back as building or tracing questions (without
  // them, offline before they were saved, only the other kanji questions come).
  const hands = useLoad('mistakes-hands', () => loadHands().catch(() => ({})))
  return (
    <div>
      <PageHeader title={t('mistakes.practice')} back="/mistakes" />
      <Loaded state={state}>{(all) => (hands.status === 'loading' ? null : <MistakesRun all={all} hands={hands.status === 'ready' ? hands.data : {}} />)}</Loaded>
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

function MistakesRun({ all, hands }: { all: AllData; hands: Hands }) {
  const voice = useJapaneseVoice()
  const build = (): { seed: number; questions: Question[] } => {
    const seed = randomSeed()
    const { mistakes } = useProgress.getState()
    const ids = Object.keys(mistakes)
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
        { prefs, ctxOf, listening: (id) => listening.get(id), kanji, parts: hands.parts, strokes: hands.strokes, reader },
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
