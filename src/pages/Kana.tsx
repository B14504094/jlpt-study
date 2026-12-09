import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { loadKanaNotes, loadStrokes, useLoad } from '../data/index.ts'
import { KANA_GROUPS, type KanaGroup, type KanaNotes, type StrokeFile } from '../data/schema.ts'
import { useT, type Key } from '../i18n/index.ts'
import { examplesFor } from '../lib/kanaExamples.ts'
import { KANA_TABLES, inScript, type KanaCell, type KanaTable, type Script } from '../lib/kanaChart.ts'
import { KANA_MODES, SKIP_PASS, SKIP_TEST_SIZE, buildKanaSession, buildKanaSkipTest, type KanaMode } from '../lib/kanaDrill.ts'
import { doneKey } from '../lib/path.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { speak, useJapaneseVoice } from '../lib/speech.ts'
import type { ChoiceQuestion, Question } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { useDialogFocus } from '../components/dialog.ts'
import { CheckIcon } from '../components/icons.tsx'
import { Ja } from '../components/Ja.tsx'
import { Loc, Term } from '../components/Loc.tsx'
import { Session } from '../components/Session.tsx'
import { StrokeOrder } from '../components/study.tsx'
import { Test, type Answers } from '../components/Test.tsx'
import { Button, Card, Chip, PageHeader, Segmented, SpeakButton, btn } from '../components/ui.tsx'
import { AnswerReview } from './Checkpoint.tsx'
import { Loaded, SectionTitle } from './common.tsx'

const EMPTY = new Map()

function useKanaData() {
  return useLoad('kana', () => Promise.all([loadKanaNotes(), loadStrokes('kana')]).then(([notes, strokes]) => ({ notes, strokes })))
}

export function KanaPage() {
  const t = useT()
  const state = useKanaData()
  return (
    <div>
      <PageHeader title={t('kana.title')} back="/learn" />
      <Loaded state={state}>{({ notes, strokes }) => <KanaBody notes={notes} strokes={strokes} />}</Loaded>
    </div>
  )
}

function KanaBody({ notes, strokes }: { notes: KanaNotes; strokes: StrokeFile }) {
  const t = useT()
  const done = useProgress((s) => s.done[doneKey.kana()])
  const [script, setScript] = useState<Script>('hiragana')
  const [open, setOpen] = useState<string | null>(null)

  return (
    <div>
      <Card>
        <Loc text={notes.intro} block className="leading-relaxed" />
        {done && (
          <p className="mt-2">
            <Chip className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckIcon /> {t('kana.done')}
            </Chip>
          </p>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Link to="/kana/drill" className={btn('primary')} data-testid="kana-drill">
            {t('kana.drill')}
          </Link>
          <Link to="/kana/test" className={btn('secondary')} data-testid="kana-test">
            {t('kana.test')}
          </Link>
        </div>
      </Card>

      <div className="sticky top-14 z-10 -mx-4 mt-4 bg-slate-50/95 px-4 py-2 backdrop-blur dark:bg-slate-950/95">
        <Segmented<Script>
          label={t('kana.script')}
          value={script}
          onChange={setScript}
          options={[
            { value: 'hiragana', label: t('kana.hiragana') },
            { value: 'katakana', label: t('kana.katakana') },
          ]}
        />
      </div>

      {KANA_TABLES.filter((tb) => !tb.only || tb.only === script).map((table) => {
        const group = notes.groups.find((g) => g.id === table.group)!
        return (
          <section key={table.group} className="mt-6" data-testid={`kana-group-${table.group}`}>
            <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-bold">
              <Term title={group.title} ja={group.ja} />
            </h2>
            <Loc text={group.about} block className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200" />
            {table.symbol ? null : <KanaChart table={table} script={script} onOpen={setOpen} />}
            <div className="mt-3 flex flex-wrap gap-2">
              {examplesFor(group.id, group.examples, script).map((ex, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 shadow-sm dark:bg-slate-900">
                  <Ja text={ex.ja} className="text-lg" />
                  <Loc text={{ en: ex.en, zhHant: ex.zhHant }} className="text-sm text-slate-600 dark:text-slate-400" />
                  <SpeakButton text={ex.ja} />
                </span>
              ))}
            </div>
          </section>
        )
      })}

      <SectionTitle>{t('kana.lookAlike')}</SectionTitle>
      <div className="grid gap-2">
        {notes.lookAlike.map((l, i) => (
          <Card key={i} className="flex items-start gap-3">
            <span lang="ja" className="shrink-0 text-3xl font-semibold tracking-widest">
              {l.chars.join('')}
            </span>
            <Loc text={l.tip} block className="text-sm leading-relaxed" />
          </Card>
        ))}
      </div>

      <SectionTitle>{t('kana.typing')}</SectionTitle>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 dark:bg-slate-800">
            <tr>
              <th className="px-3 py-2">{t('kana.typing.keys')}</th>
              <th className="min-w-[5rem] whitespace-nowrap px-3 py-2">{t('kana.typing.kana')}</th>
              <th className="px-3 py-2">{t('kana.typing.note')}</th>
            </tr>
          </thead>
          <tbody>
            {notes.typing.map((r, i) => (
              <tr key={i} className="border-t border-slate-200 align-top dark:border-slate-800">
                <td className="px-3 py-2 font-mono">{r.keys}</td>
                <td lang="ja" className="whitespace-nowrap px-3 py-2 text-lg">
                  {r.kana}
                </td>
                <td className="px-3 py-2">
                  <Loc text={r.note} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {open && <KanaDetail kana={open} strokes={strokes} onClose={() => setOpen(null)} />}
    </div>
  )
}

function KanaChart({ table, script, onOpen }: { table: KanaTable; script: Script; onOpen: (kana: string) => void }) {
  // The katakana-only extras are a scattering of single cells: laid out in the table's columns they
  // leave holes, so they are packed into a plain grid instead.
  const packed = table.group === 'extended'
  const cols = packed ? 5 : table.columns.length
  const cell = (c: KanaCell | null, key: string) => {
    if (!c) return <span key={key} />
    const kana = inScript(c, script)
    return (
      <button
        key={key}
        type="button"
        onClick={() => {
          speak(kana)
          onOpen(kana)
        }}
        data-testid={`kana-${kana}`}
        className="flex min-h-16 flex-col items-center justify-center rounded-xl surface hover:border-indigo-400"
      >
        <span lang="ja" className="text-2xl font-semibold leading-tight">
          {kana}
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400">{c.romaji}</span>
      </button>
    )
  }
  return (
    <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {table.rows.flatMap((r, ri) => r.cells.flatMap((c, ci) => (packed && !c ? [] : [cell(c, `${ri}-${ci}`)])))}
    </div>
  )
}

function KanaDetail({ kana, strokes, onClose }: { kana: string; strokes: StrokeFile; onClose: () => void }) {
  const t = useT()
  const cell = KANA_TABLES.flatMap((tb) => tb.rows.flatMap((r) => r.cells)).find(
    (c) => c && (c.kana === kana || inScript(c, 'katakana') === kana),
  )
  const dialog = useRef<HTMLDivElement>(null)
  useDialogFocus(dialog, onClose)
  const chars = [...kana].filter((c) => strokes[c])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose} role="presentation">
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={kana}
        className="max-h-[90dvh] outline-none w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
        data-testid="kana-detail"
      >
        <div className="flex items-center gap-3">
          <span lang="ja" className="text-6xl font-semibold">
            {kana}
          </span>
          <div className="flex-1">
            <p className="text-2xl font-semibold">{cell?.romaji}</p>
            {cell?.sameSound && <p className="text-sm text-slate-600 dark:text-slate-400">{t('kana.sameSound', { kana: cell.sameSound })}</p>}
          </div>
          <SpeakButton text={kana} size="lg" />
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {chars.map((c) => (
            <StrokeOrder key={c} paths={strokes[c]} size={chars.length > 1 ? 140 : 180} label={t('stroke.label', { char: c })} showCount />
          ))}
        </div>
        <p className="mt-3 text-center text-xs text-slate-600 dark:text-slate-400">{t('stroke.credit')}</p>
        <Button variant="secondary" className="mt-4 w-full" onClick={onClose}>
          {t('common.close')}
        </Button>
      </div>
    </div>
  )
}

// ---------- drill ----------

type ScriptChoice = Script | 'both'
const SIZES = ['10', '20', '30'] as const

export function KanaDrillPage() {
  const t = useT()
  const state = useLoad('kana-notes', loadKanaNotes)
  // Strokes for writing: loaded beside the notes; without them (offline before they were saved) Write is off.
  const strokes = useLoad('kana-strokes', () => loadStrokes('kana').catch(() => undefined))
  return (
    <div>
      <PageHeader title={t('kana.drill')} back="/kana" />
      <Loaded state={state}>{(notes) => <KanaDrill notes={notes} strokes={strokes.status === 'ready' ? strokes.data : undefined} />}</Loaded>
    </div>
  )
}

function KanaDrill({ notes, strokes }: { notes: KanaNotes; strokes?: StrokeFile }) {
  const t = useT()
  const voice = useJapaneseVoice()
  const [scripts, setScripts] = useState<ScriptChoice>('hiragana')
  const [groups, setGroups] = useState<KanaGroup[]>(['seion'])
  const [mode, setMode] = useState<KanaMode>('read')
  const [size, setSize] = useState<(typeof SIZES)[number]>('20')
  const [run, setRun] = useResumable<{ seed: number; questions: Question[] } | null>('drill', null)
  const choosable = KANA_GROUPS.filter((g) => g !== 'sokuon' && g !== 'choon')

  const choice = { scripts: (scripts === 'both' ? ['hiragana', 'katakana'] : [scripts]) as Script[], groups, mode, size: Number(size), strokes }
  // Some choices have no kana at all (hiragana with only the katakana-only extended sounds): Start would open an empty session.
  const empty = useMemo(() => buildKanaSession(choice, mulberry32(1)).length === 0, [scripts, groups, mode, size, strokes]) // eslint-disable-line react-hooks/exhaustive-deps
  const build = () => {
    const seed = randomSeed()
    setRun({ seed, questions: buildKanaSession(choice, mulberry32(seed)) })
  }

  if (run) {
    return (
      <Session
        key={run.seed}
        questions={run.questions}
        vocab={EMPTY}
        grammar={EMPTY}
        mode="practice"
        exitTo="/kana"
        track={false}
        onRestart={build}
      />
    )
  }
  return (
    <Card className="grid gap-4">
      <div>
        <p className="mb-1.5 text-sm font-semibold">{t('kana.script')}</p>
        <Segmented<ScriptChoice>
          label={t('kana.script')}
          value={scripts}
          onChange={setScripts}
          options={[
            { value: 'hiragana', label: t('kana.hiragana') },
            { value: 'katakana', label: t('kana.katakana') },
            { value: 'both', label: t('kana.both') },
          ]}
        />
      </div>
      <div>
        <p className="mb-1.5 text-sm font-semibold">{t('kana.drill.groups')}</p>
        <div className="flex flex-wrap gap-2">
          {choosable.map((g) => {
            const on = groups.includes(g)
            const title = notes.groups.find((x) => x.id === g)!
            return (
              <button
                key={g}
                type="button"
                aria-pressed={on}
                onClick={() => setGroups(on ? groups.filter((x) => x !== g) : [...groups, g])}
                className={`min-h-11 rounded-full border px-3 py-2 text-sm ${on ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-300' : 'border-slate-300 dark:border-slate-600'}`}
              >
                <Term title={title.title} ja={title.ja} sep=" · " />
              </button>
            )
          })}
        </div>
        {groups.includes('extended') && scripts === 'hiragana' && <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">{t('kana.drill.extendedNote')}</p>}
      </div>
      <div>
        <p className="mb-1.5 text-sm font-semibold">{t('kana.drill.mode')}</p>
        <Segmented<KanaMode>
          label={t('kana.drill.mode')}
          value={mode}
          onChange={setMode}
          options={KANA_MODES.map((m) => ({ value: m, label: t(`kana.mode.${m}` as Key) }))}
        />
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t(`kana.mode.${mode}.about` as Key)}</p>
        {mode === 'listen' && !voice && <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">{t('listen.noVoice')}</p>}
      </div>
      <div>
        <p className="mb-1.5 text-sm font-semibold">{t('kana.drill.size')}</p>
        <Segmented label={t('kana.drill.size')} value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s, label: s }))} />
      </div>
      {empty && (
        <p className="text-sm text-amber-700 dark:text-amber-300" role="status" data-testid="kana-drill-empty">
          {t(groups.length === 0 ? 'kana.drill.noGroup' : 'kana.drill.empty')}
        </p>
      )}
      <Button onClick={build} disabled={empty || (mode === 'listen' && !voice)} data-testid="kana-drill-start">
        {t('common.start')}
      </Button>
    </Card>
  )
}

// ---------- skip test ----------

export function KanaTestPage() {
  const t = useT()
  const markDone = useProgress((s) => s.markDone)
  const [run, setRun] = useResumable<{ seed: number; questions: ChoiceQuestion[] } | null>('skip', null)
  const [answers, setAnswers] = useResumable<Answers | null>('skip-answers', null)
  const start = () => {
    const seed = randomSeed()
    setAnswers(null)
    setRun({ seed, questions: buildKanaSkipTest(mulberry32(seed)) })
  }
  const result = useMemo(() => {
    if (!run || !answers) return null
    const correct = run.questions.filter((q, i) => answers[i] === q.answer).length
    return { correct, total: run.questions.length, pct: Math.round((correct / run.questions.length) * 100) }
  }, [run, answers])

  if (run && answers && result) {
    const passed = result.correct / result.total >= SKIP_PASS
    return (
      <div data-testid="kana-test-result" data-passed={passed}>
        <PageHeader title={t('kana.test')} back="/kana" />
        <Card className="text-center">
          <p className="text-5xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{result.pct}%</p>
          <p className="mt-1 text-slate-600 dark:text-slate-300">{t('practice.summary.score', { correct: result.correct, total: result.total })}</p>
          <p className="mt-3 font-semibold">{t(passed ? 'kana.test.pass' : 'kana.test.fail')}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Link to={passed ? '/path/N5' : '/kana'} className={btn('primary')}>
              {t(passed ? 'kana.test.next' : 'kana.test.study')}
            </Link>
            <Button variant="secondary" onClick={start}>
              {t('checkpoint.result.retake')}
            </Button>
          </div>
        </Card>
        <AnswerReview questions={run.questions} answers={answers} />
      </div>
    )
  }
  if (run) {
    return (
      <div>
        <PageHeader title={t('kana.test')} />
        <Test
          key={run.seed}
          questions={run.questions}
          quitTo="/kana"
          onFinish={(a) => {
            const correct = run.questions.filter((q, i) => a[i] === q.answer).length
            if (correct / run.questions.length >= SKIP_PASS) markDone(doneKey.kana(), Math.round((correct / run.questions.length) * 100))
            setAnswers(a)
            window.scrollTo(0, 0)
          }}
        />
      </div>
    )
  }
  return (
    <div>
      <PageHeader title={t('kana.test')} back="/kana" />
      <Card>
        <p className="leading-relaxed">{t('kana.test.intro', { n: SKIP_TEST_SIZE, pct: Math.round(SKIP_PASS * 100) })}</p>
        <Button className="mt-4 w-full" onClick={start} data-testid="kana-test-start">
          {t('checkpoint.start')}
        </Button>
      </Card>
    </div>
  )
}
