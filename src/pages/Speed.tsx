import { kanjiLessonTitle } from './Kanji.tsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { parseLevelParam, useLoad, type LevelData } from '../data/index.ts'
import { loadOptions, loadSpeed } from '../data/options.ts'
import type { Level } from '../data/schema.ts'
import { translate, useT } from '../i18n/index.ts'
import { speedItems } from '../lib/optionScope.ts'
import { reportableSpeed } from '../lib/reports.ts'
import { ReportButton } from '../components/report.tsx'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { SPEED_SECONDS, speedKanji, speedKey, speedVocab, type SpeedItem } from '../lib/speedRound.ts'
import { gradeFromAnswer } from '../lib/srs.ts'
import type { Txt } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { allowNextLeave, useLeaveGuard } from '../components/leaveGuard.ts'
import { TxtView } from '../components/Loc.tsx'
import { Answer, Answers, answerSize } from '../components/answers.tsx'
import { CheckIcon, CrossIcon } from '../components/icons.tsx'
import { Instruction, Prompt, onControl } from '../components/questions.tsx'
import { Stage, StageBar } from '../components/Stage.tsx'
import { useFocusMode } from '../components/Shell.tsx'
import { VocabCard } from '../components/items.tsx'
import { KanjiRow } from '../components/study.tsx'
import { Button, EmptyState, PageHeader, Result, ShortPage, btn } from '../components/ui.tsx'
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
    if (kind !== 'vocab' && kind !== 'kanji') throw new Error('no such round')
    const data = await loadSpeed(level!, kind, lesson)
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
  // Whether the last answer was right is shown for a moment.
  useEffect(() => {
    if (!flash) return
    const id = setTimeout(() => setFlash(null), 900)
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
      answer([item.itemId], gradeFromAnswer(ok), { kind: 'speed', level })
      if (ok) setRight((n) => n + 1)
      else setMissed((m) => [...m, item.itemId])
      setFlash({ n: index, ok })
      setIndex((i) => i + 1)
    },
    [phase, item, index, answer, level],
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
      <ShortPage>
        <PageHeader title={t('speed.title')} back={exitTo} />
        <EmptyState>
          <p data-testid="speed-empty">{t('speed.empty')}</p>
        </EmptyState>
      </ShortPage>
    )
  }

  const choices: Txt[] | undefined = item && (item.claim ? [0, 1].map((c) => ({ t: 'loc', text: { en: translate('en', c ? 'speed.no' : 'speed.yes'), zhHant: translate('zh-Hant', c ? 'speed.no' : 'speed.yes') } })) : item.options)
  return (
    <ShortPage data-testid="speed" data-phase={phase}>
      <PageHeader title={t('speed.title')} back={phase === 'run' ? undefined : exitTo} />
      {phase !== 'run' && <p className="-mt-2 mb-6 text-soft">{title}</p>}

      {phase === 'ready' && (
        <div className="measure">
          <p>{t(readings ? 'speed.intro.reading' : 'speed.intro')}</p>
          <p className="mt-3 font-semibold" data-testid="speed-best">
            {best !== undefined ? t('speed.best', { n: best }) : t('speed.noBest')}
          </p>
          <div className="actions">
            <Button onClick={start} data-testid="speed-start" autoFocus>
              {t('speed.start')}
            </Button>
          </div>
          <p className="mt-4 hidden text-xs text-soft lg:block">{t('speed.keys')}</p>
        </div>
      )}

      {phase === 'run' && item && choices && (
        <Stage
          kind="speed"
          bar={
            <StageBar
              quit={
                <Link to={exitTo} onClick={() => allowNextLeave()} className="-ml-1 inline-flex min-h-11 min-w-11 shrink-0 items-center px-1 text-soft hover:text-ink hover:underline">
                  {t('practice.quit')}
                </Link>
              }
              value={left}
              max={SPEED_SECONDS}
              count={
                <span className="shrink-0 text-sm font-semibold tabular-nums" data-testid="speed-points">
                  {t('speed.hits', { n: right })}
                </span>
              }
            >
              <span className={`shrink-0 text-sm tabular-nums ${left <= 10 ? 'font-bold text-act' : 'text-soft'}`} data-testid="speed-clock" role="timer">
                {t('speed.left', { n: left })}
              </span>
            </StageBar>
          }
          under={
            <>
              {/* How the last answer went, while the next question is already there. */}
              <p className="min-h-7" role="status">
                {flash?.n === index - 1 && (
                  <span className={`inline-flex items-center gap-1.5 font-bold ${flash.ok ? 'text-good' : 'text-bad'}`} data-testid="speed-flash" data-ok={flash.ok}>
                    {flash.ok ? <CheckIcon /> : <CrossIcon />}
                    {t(flash.ok ? 'practice.correct' : 'practice.wrong')}
                  </span>
                )}
              </p>
              <div className="stage-quiet">
                <button type="button" className="quiet" onClick={skip} data-testid="speed-skip">
                  {t('practice.skip')}
                </button>
                <ReportButton key={index} question={reportableSpeed(item)} />
              </div>
            </>
          }
        >
          <div className="q" data-testid="speed-item" data-kind={item.claim ? 'yesno' : 'two'} key={index}>
            <Instruction>{t(item.asks === 'reading' ? (item.claim ? 'speed.isRead' : 'speed.whichReading') : item.claim ? 'speed.isIt' : 'speed.which')}</Instruction>
            {item.prompt.t === 'ja' ? <Prompt text={item.prompt.furi} as="word" /> : <TxtView value={item.prompt} className="text-title font-bold" tappable={false} />}
            {item.claim && <TxtView value={item.claim} className="mt-4 block text-title font-semibold" tappable={false} />}
          </div>
          <Answers size={item.claim ? 'short' : answerSize(choices)} count={2}>
            {choices.map((o, c) => (
              <Answer key={c} i={c} state="idle" pressed={false} testid={`speed-choice-${c}`} onClick={() => choose(c as 0 | 1)}>
                <TxtView value={o} tappable={false} />
              </Answer>
            ))}
          </Answers>
        </Stage>
      )}

      {phase === 'over' && (
        <div data-testid="speed-over">
          <Result
            title={t('speed.over')}
            value={t('speed.points', { n: right })}
            buddy={{ score: Math.round((100 * right) / Math.max(1, right + wrong)), practice: true }}
            valueProps={{ 'data-testid': 'speed-score', 'data-right': right, 'data-wrong': wrong }}
            note={t('speed.score', { correct: right, wrong })}
            actions={
              <>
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
              </>
            }
          >
            {right > 0 && right > (bestBefore ?? 0) ? (
              <p className="mt-3 font-semibold text-act" data-testid="speed-new-best">
                {t('speed.newBest')}
              </p>
            ) : (
              <p className="mt-3" data-testid="speed-best">
                {t('speed.best', { n: Math.max(right, bestBefore ?? 0) })}
              </p>
            )}
          </Result>
          {missed.length > 0 && (
            <section className="mt-6">
              <h3 className="mb-2 text-lg font-bold">{t('speed.missed')}</h3>
              <div className="item-rows">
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
    </ShortPage>
  )
}
