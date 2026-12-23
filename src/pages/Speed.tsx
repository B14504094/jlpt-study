import { kanjiLessonTitle } from './Kanji.tsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { loadLevel, parseLevelParam, useLoad, type LevelData } from '../data/index.ts'
import { loadOptions } from '../data/options.ts'
import type { Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { speedItems } from '../lib/optionScope.ts'
import { reportableSpeed } from '../lib/reports.ts'
import { ReportButton } from '../components/report.tsx'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { SPEED_SECONDS, speedKanji, speedKey, speedVocab, type SpeedItem } from '../lib/speedRound.ts'
import { gradeFromAnswer } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { allowNextLeave, useLeaveGuard } from '../components/leaveGuard.ts'
import { TxtView } from '../components/Loc.tsx'
import { onControl } from '../components/questions.tsx'
import { useFocusMode } from '../components/Shell.tsx'
import { VocabCard } from '../components/items.tsx'
import { KanjiRow } from '../components/study.tsx'
import { Button, Card, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

type Kind = 'vocab' | 'kanji'

/** The link to a lesson's speed round, with the best score so far. */
export function SpeedLink({ level, kind, lesson, className = '' }: { level: Level; kind: Kind; lesson: number; className?: string }) {
  const t = useT()
  const best = useProgress((s) => s.speed?.[speedKey(level, kind, lesson)])
  return (
    <Link to={`/speed/${level}/${kind}/${lesson}`} className={btn('secondary', className)} data-testid="speed-open">
      {t('speed.open')}
      {best !== undefined && <span className="ml-2 text-sm font-normal opacity-80">{t('speed.best', { n: best })}</span>}
    </Link>
  )
}

export function SpeedPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const kind = params.kind
  const lesson = Number(params.lesson)
  const state = useLoad(level ? `speed-${level}-${kind}-${lesson}` : undefined, async () => {
    const data = await loadLevel(level!)
    await loadOptions(kind === 'kanji' ? speedItems(data.kanji, 'kanji', lesson, data.path) : speedItems(data.vocab, 'vocab', lesson, data.path))
    return data
  })
  if (!level || (kind !== 'vocab' && kind !== 'kanji') || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(data) => <SpeedRun key={`${level}-${kind}-${lesson}`} data={data} kind={kind} lesson={lesson} />}</Loaded>
}

type Phase = 'ready' | 'run' | 'over'

function SpeedRun({ data, kind, lesson }: { data: LevelData; kind: Kind; lesson: number }) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  const level = data.level
  const key = speedKey(level, kind, lesson)
  const best = useProgress((s) => s.speed?.[key])
  const recordSpeed = useProgress((s) => s.recordSpeed)
  const answer = useProgress((s) => s.answer)
  const reader = useSettings((s) => s.reader)
  const [seed, setSeed] = useState(randomSeed)
  const [phase, setPhase] = useState<Phase>('ready')
  const [index, setIndex] = useState(0)
  const [right, setRight] = useState(0)
  const [missed, setMissed] = useState<string[]>([])
  const [endAt, setEndAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [flash, setFlash] = useState<{ n: number; ok: boolean } | null>(null)
  const [bestBefore, setBestBefore] = useState<number | undefined>(undefined)
  useFocusMode(phase === 'run')
  useLeaveGuard(phase === 'run', t('practice.leaveConfirm'))

  const items: SpeedItem[] = useMemo(() => {
    // The lesson's items, topped up with the lessons taught just before it.
    const rng = mulberry32(seed)
    return kind === 'vocab' ? speedVocab(speedItems(data.vocab, 'vocab', lesson, data.path), rng, undefined, reader) : speedKanji(speedItems(data.kanji, 'kanji', lesson, data.path), rng)
  }, [data, kind, lesson, seed, reader])
  const readings = items.some((x) => x.asks === 'reading')
  const item = items[index] as SpeedItem | undefined
  const wrong = missed.length
  const left = Math.max(0, Math.ceil((endAt - now) / 1000))

  const start = useCallback(() => {
    setBestBefore(useProgress.getState().speed?.[key])
    setIndex(0)
    setRight(0)
    setMissed([])
    setFlash(null)
    setEndAt(Date.now() + SPEED_SECONDS * 1000)
    setNow(Date.now())
    setPhase('run')
  }, [key])

  // The clock: the round ends at 0 (or when the questions run out).
  useEffect(() => {
    if (phase !== 'run') return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [phase])
  useEffect(() => {
    if (phase === 'run' && (now >= endAt || index >= items.length)) setPhase('over')
  }, [phase, now, endAt, index, items.length])
  // The ring that says whether the last answer was right fades quickly.
  useEffect(() => {
    if (!flash) return
    const id = setTimeout(() => setFlash(null), 400)
    return () => clearTimeout(id)
  }, [flash])

  const finished = useRef(false)
  useEffect(() => {
    if (phase === 'over' && !finished.current) {
      finished.current = true
      recordSpeed(key, right)
    }
    if (phase !== 'over') finished.current = false
  }, [phase, key, right, recordSpeed])

  const choose = useCallback(
    (choice: 0 | 1) => {
      if (phase !== 'run' || !item) return
      const ok = choice === item.answer
      answer([item.itemId], gradeFromAnswer(ok), { kind: 'speed' })
      if (ok) setRight((n) => n + 1)
      else setMissed((m) => [...m, item.itemId])
      setFlash({ n: index, ok })
      setIndex((i) => i + 1)
    },
    [phase, item, index, answer],
  )
  const skip = useCallback(() => {
    if (phase === 'run') setIndex((i) => i + 1)
  }, [phase])

  const keys = useRef({ phase, choose, skip, start })
  keys.current = { phase, choose, skip, start }
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // Writing the note of a report is not answering.
      if (e.target instanceof Element && e.target.closest('textarea, input')) return
      const k = keys.current
      if (k.phase === 'run') {
        if (e.key === '1' || e.key === 'ArrowLeft') k.choose(0)
        else if (e.key === '2' || e.key === 'ArrowRight') k.choose(1)
        else if (e.key === 's' || e.key === 'S') k.skip()
        else return
        e.preventDefault()
      } else if (e.key === 'Enter' && !onControl(e.target)) {
        e.preventDefault()
        k.start()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const exitTo = `/level/${level}/${kind}/${lesson}`
  const title = kind === 'vocab' ? vocabLabel.title(level, lesson) : kanjiLessonTitle(t, level, lesson)
  if (items.length === 0) {
    return (
      <div>
        <PageHeader title={t('speed.title')} back={exitTo} />
        <Card className="text-center">
          <p className="py-4" data-testid="speed-empty">
            {t('speed.empty')}
          </p>
        </Card>
      </div>
    )
  }

  const answerButton = 'min-h-16 w-full rounded-2xl border-2 px-3 py-3 text-lg font-semibold transition-colors'
  return (
    <div className="mx-auto max-w-xl" data-testid="speed" data-phase={phase}>
      <PageHeader title={t('speed.title')} back={phase === 'run' ? undefined : exitTo} />
      <p className="-mt-2 mb-4 text-sm text-slate-600 dark:text-slate-300">{title}</p>

      {phase === 'ready' && (
        <Card className="text-center">
          <p className="text-slate-700 dark:text-slate-200">{t(readings ? 'speed.intro.reading' : 'speed.intro')}</p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t('speed.keys')}</p>
          <p className="mt-3 font-semibold" data-testid="speed-best">
            {best !== undefined ? t('speed.best', { n: best }) : t('speed.noBest')}
          </p>
          <Button className="mt-4 w-full" onClick={start} data-testid="speed-start" autoFocus>
            {t('speed.start')}
          </Button>
        </Card>
      )}

      {phase === 'run' && item && (
        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${left <= 10 ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
              data-testid="speed-clock"
              role="timer"
            >
              {t('speed.left', { n: left })}
            </span>
            <span className="text-sm font-semibold tabular-nums" data-testid="speed-points">
              {t('speed.points', { n: right })}
            </span>
            <Link
              to={exitTo}
              onClick={() => allowNextLeave()}
              className="-my-2 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              {t('practice.quit')}
            </Link>
          </div>
          <Card
            className={`text-center transition-colors ${flash?.n === index - 1 ? (flash.ok ? 'ring-4 ring-emerald-400' : 'ring-4 ring-rose-400') : ''}`}
          >
            <div data-testid="speed-item" data-kind={item.claim ? 'yesno' : 'two'} key={index}>
              <TxtView value={item.prompt} className="text-4xl leading-loose" tappable={false} />
              <p className="mt-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300">{t(item.asks === 'reading' ? (item.claim ? 'speed.isRead' : 'speed.whichReading') : item.claim ? 'speed.isIt' : 'speed.which')}</p>
              {item.claim && <TxtView value={item.claim} className="mt-2 block text-xl" tappable={false} />}
            </div>
          </Card>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[0, 1].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => choose(c as 0 | 1)}
                data-testid={`speed-choice-${c}`}
                className={`${answerButton} border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900`}
              >
                <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{c + 1}</span>
                {item.claim ? t(c === 0 ? 'speed.yes' : 'speed.no') : <TxtView value={item.options![c]} className="text-base" tappable={false} />}
              </button>
            ))}
          </div>
          <div className="mt-3 text-center">
            <Button variant="ghost" onClick={skip} data-testid="speed-skip">
              {t('practice.skip')}
            </Button>
          </div>
          <ReportButton key={index} question={reportableSpeed(item)} />
        </div>
      )}

      {phase === 'over' && (
        <div data-testid="speed-over">
          <Card className="text-center">
            <h2 className="text-xl font-bold">{t('speed.over')}</h2>
            <p className="mt-2 text-4xl font-bold text-indigo-600 dark:text-indigo-400" data-testid="speed-score" data-right={right} data-wrong={wrong}>
              {t('speed.points', { n: right })}
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{t('speed.score', { correct: right, wrong })}</p>
            {right > 0 && right > (bestBefore ?? 0) && (
              <p className="mt-2 font-semibold text-emerald-700 dark:text-emerald-400" data-testid="speed-new-best">
                {t('speed.newBest')}
              </p>
            )}
            <p className="mt-1 text-sm" data-testid="speed-best">
              {t('speed.best', { n: Math.max(right, bestBefore ?? 0) })}
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button
                onClick={() => {
                  setSeed(randomSeed())
                  start()
                }}
                data-testid="speed-again"
              >
                {t('speed.again')}
              </Button>
              <Link to={exitTo} className={btn('secondary')}>
                {t('speed.back')}
              </Link>
            </div>
          </Card>
          {missed.length > 0 && (
            <section className="mt-6">
              <h3 className="mb-2 text-lg font-bold">{t('speed.missed')}</h3>
              <div className="grid gap-2.5">
                {[...new Set(missed)].map((id) => {
                  const v = data.vocabById.get(id)
                  const k = data.kanjiById.get(id)
                  return v ? <VocabCard key={id} item={v} /> : k ? <KanjiRow key={id} kanji={k} /> : null
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
