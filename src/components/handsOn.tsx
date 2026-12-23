import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useT } from '../i18n/index.ts'
import { mulberry32, shuffle } from '../lib/rng.ts'
import { BOX, judgeStroke, strokeStart, type Pt, type StrokeVerdict } from '../lib/strokes.ts'
import type { MemoryQuestion, PartsQuestion, WriteQuestion } from '../lib/types.ts'
import { ResultMark } from './answers.tsx'
import { Loc, TxtView } from './Loc.tsx'
import { Instruction, onControl, type GameProps } from './questions.tsx'
import { Under } from './Stage.tsx'
import { Button } from './ui.tsx'

/** Attempts at one stroke before it is drawn in for the learner. */
const ATTEMPTS = 3

/**
 * Trace a kana or kanji over its outline, stroke by stroke, with a finger, pen or mouse. Each stroke is checked
 * when the pointer lifts: the next stroke, the right way round. A slip shows why and where the stroke starts;
 * after three tries the stroke is drawn in. H shows the next stroke (a slip too).
 */
export function WriteView({ q, revealed, onDone }: { q: WriteQuestion; revealed: boolean; onDone: (slips: number) => void }) {
  const t = useT()
  const [done, setDone] = useState(0)
  const [slips, setSlips] = useState(0)
  const [tries, setTries] = useState(0)
  const [verdict, setVerdict] = useState<StrokeVerdict | null>(null)
  const [hint, setHint] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const track = useRef<Pt[] | null>(null)
  const finished = revealed || done >= q.strokes.length

  // The last stroke ends the question once.
  const reported = useRef(false)
  useEffect(() => {
    if (done >= q.strokes.length && !reported.current && !revealed) {
      reported.current = true
      onDone(slips)
    }
  }, [done, q.strokes.length, slips, revealed, onDone])

  const slip = (v: StrokeVerdict) => {
    setSlips((s) => s + 1)
    setVerdict(v)
    setHint(true)
    if (tries + 1 >= ATTEMPTS) {
      setDone((d) => d + 1)
      setTries(0)
    } else setTries((n) => n + 1)
  }

  const showNext = () => {
    if (finished) return
    slip({ ok: false, why: 'shape', stroke: done })
    setVerdict(null)
  }

  useEffect(() => {
    if (finished) return
    const listener = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || onControl(e.target)) return
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault()
        showNext()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  })

  const toBox = (e: ReactPointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * BOX, y: ((e.clientY - r.top) / r.height) * BOX }
  }

  const paint = () => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const scale = c.width / BOX
    ctx.clearRect(0, 0, c.width, c.height)
    const pts = track.current
    if (!pts || pts.length < 2) return
    ctx.lineWidth = 4 * scale
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = getComputedStyle(c).color
    ctx.beginPath()
    ctx.moveTo(pts[0].x * scale, pts[0].y * scale)
    for (const p of pts.slice(1)) ctx.lineTo(p.x * scale, p.y * scale)
    ctx.stroke()
  }

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (finished) return
    e.preventDefault()
    track.current = [toBox(e)]
    // Keep the stroke's moves when the finger leaves the pad. Best effort: a pointer the browser no longer knows
    // (already cancelled) cannot be captured, and that must not lose the stroke.
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // drawn without capture
    }
  }
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!track.current) return
    track.current.push(toBox(e))
    paint()
  }
  const up = () => {
    const pts = track.current
    track.current = null
    paint()
    if (!pts || finished) return
    const v = judgeStroke(pts, q.strokes, done)
    if (v.ok) {
      setDone((d) => d + 1)
      setTries(0)
      setVerdict(null)
      setHint(false)
    } else slip(v)
  }

  const start = !finished ? strokeStart(q.strokes[done]) : undefined
  const why = verdict && !verdict.ok ? verdict.why : null

  return (
    <div className="q">
      <Instruction>{t(q.meaning ? 'q.write.kanji' : 'q.write.kana')}</Instruction>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4" data-testid="write-prompt">
        {q.meaning ? (
          <>
            <Loc text={q.meaning} className="text-title font-semibold" />
            <span lang="ja" className="text-soft">
              {q.readings.slice(0, 4).join('、')}
            </span>
          </>
        ) : (
          <span className="text-title font-semibold">{q.readings[0]}</span>
        )}
      </div>
      <div className="relative aspect-square w-full max-w-[19rem] lg:max-w-[22rem]" data-testid="write-pad" data-done={done} data-strokes={q.strokes.length}>
        <svg viewBox={`0 0 ${BOX} ${BOX}`} className="absolute inset-0 h-full w-full border border-frame bg-sheet" aria-hidden>
          <path d="M54.5 0v109M0 54.5h109" className="stroke-grid" strokeWidth={0.4} fill="none" />
          {q.strokes.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              strokeWidth={i < done || finished ? 3.6 : 3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={
                i < done || finished
                  ? 'stroke-ink'
                  : hint && i === done
                    ? 'stroke-act'
                    : 'stroke-frame'
              }
            />
          ))}
          {hint && start && <circle cx={start.x} cy={start.y} r={3.4} className="fill-bad" data-testid="write-start" />}
        </svg>
        <canvas
          ref={canvas}
          width={436}
          height={436}
          role="img"
          aria-label={t('q.write.pad', { char: q.char })}
          className="absolute inset-0 h-full w-full touch-none text-act"
          style={{ cursor: finished ? 'default' : 'crosshair' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            track.current = null
            paint()
          }}
          data-testid="write-canvas"
        />
      </div>
      {/* Under the question: it goes when the last stroke is written. */}
      <Under>
        <p className="mb-3" role="status" data-testid="write-status" data-why={why ?? ''}>
          {why ? (
            <span className="font-semibold text-bad">{t(`q.write.${why}`)}</span>
          ) : (
            !finished && <span className="text-soft">{t('q.write.progress', { a: done, b: q.strokes.length })}</span>
          )}
        </p>
        {!finished && (
          <Button variant="secondary" onClick={showNext} data-testid="write-hint">
            {t('q.write.hint')}
          </Button>
        )}
      </Under>
    </div>
  )
}

/** Build a kanji: pick all of its parts among six tiles (1–6 pick, Enter checks). */
export function PartsView({
  q,
  picked,
  revealed,
  onSubmit,
  onChange,
  compact = false,
}: {
  q: PartsQuestion
  compact?: boolean
  picked?: readonly number[]
  revealed: boolean
  onSubmit: (picked: number[]) => void
  /** Test mode: every change is the answer (nothing is checked, there is no Check button). */
  onChange?: (picked: number[]) => void
}) {
  const t = useT()
  const [chosen, setChosen] = useState<number[]>(picked ? [...picked] : [])
  const changed = useRef(onChange)
  changed.current = onChange
  useEffect(() => changed.current?.(chosen), [chosen])
  const toggle = (i: number) => setChosen((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))
  const keys = useRef({ chosen, revealed })
  keys.current = { chosen, revealed }

  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (keys.current.revealed || e.metaKey || e.ctrlKey || e.altKey) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= q.tiles.length) {
        e.preventDefault()
        toggle(n - 1)
      } else if (e.key === 'Enter' && !changed.current && keys.current.chosen.length && !onControl(e.target)) {
        e.preventDefault()
        onSubmit(keys.current.chosen)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [q, onSubmit])

  return (
    <div className={compact ? 'q q-compact' : 'q'}>
      <Instruction>{t('q.parts')}</Instruction>
      <div className="mb-5 flex flex-wrap items-baseline gap-x-4" data-testid="parts-prompt">
        <Loc text={q.meaning} className="text-title font-semibold" />
        <span lang="ja" className="text-soft">
          {q.readings.slice(0, 4).join('、')}
        </span>
      </div>
      <div className="grid max-w-xl grid-cols-3 gap-2" data-testid="parts-tiles" data-answer={revealed ? q.answer.join(',') : undefined}>
        {q.tiles.map((tile, i) => {
          const on = chosen.includes(i)
          const right = q.answer.includes(i)
          const state = revealed ? (right ? 'right' : on ? 'wrong' : 'dim') : on ? 'on' : undefined
          return (
            <button
              key={i}
              type="button"
              disabled={revealed}
              aria-pressed={on}
              onClick={() => toggle(i)}
              data-testid={`part-${i}`}
              data-correct={revealed ? right : undefined}
              className="tile part"
              data-state={state}
            >
              <span className="answer-n absolute left-2 top-1.5">{i + 1}</span>
              <span lang="ja">{tile}</span>
              <span className="absolute right-1.5 top-1.5 text-base">
                <ResultMark state={state === 'right' ? 'correct' : state === 'wrong' ? 'wrong' : 'idle'} small />
              </span>
            </button>
          )
        })}
      </div>
      {!revealed && !onChange && (
        <Under>
          <Button className="w-full sm:w-56" disabled={!chosen.length} onClick={() => onSubmit(chosen)} data-testid="parts-check">
            {t('practice.check')}
          </Button>
        </Under>
      )}
    </div>
  )
}

interface Card {
  pair: number
  side: 'left' | 'right'
}

/**
 * Memory pairs: the cards lie face down; turn two at a time to find each word and its meaning (or kanji and its
 * reading). A pair counts as missed when a card of it is turned wrongly after its partner was seen, so a first
 * guess is never a mistake. Arrow keys move between cards, Enter or Space turns one.
 */
export function MemoryView({ q, revealed = false, onOver, onDone }: GameProps & { q: MemoryQuestion }) {
  const t = useT()
  const cards = useMemo<Card[]>(() => {
    const rng = mulberry32(q.pairs.length * 7907 + q.qid.length * 31 + q.pairs[0].itemId.charCodeAt(q.pairs[0].itemId.length - 1))
    return shuffle(
      q.pairs.flatMap((_, pair) => [
        { pair, side: 'left' as const },
        { pair, side: 'right' as const },
      ]),
      rng,
    )
  }, [q])
  const [up, setUp] = useState<number[]>([])
  const [matched, setMatched] = useState<number[]>([])
  const [seen, setSeen] = useState<Set<number>>(new Set())
  const [missed, setMissed] = useState<Set<number>>(new Set())
  const [turns, setTurns] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const over = matched.length === q.pairs.length
  useEffect(() => {
    if (over) onOver?.()
  }, [over, onOver])

  const flip = (i: number) => {
    if (up.length >= 2 || up.includes(i) || matched.includes(cards[i].pair)) return
    const next = [...up, i]
    setUp(next)
    if (next.length < 2) return
    setTurns((n) => n + 1)
    const [a, b] = next.map((k) => cards[k])
    if (a.pair === b.pair) {
      setMatched((m) => [...m, a.pair])
      setUp([])
    } else {
      // A slip only when the partner of the first card turned had been seen: the learner could have found it.
      const partner = cards.findIndex((c, j) => j !== next[0] && c.pair === a.pair)
      if (seen.has(partner)) setMissed((m) => new Set([...m, a.pair]))
      setTimeout(() => setUp([]), 900)
    }
    setSeen((s) => new Set([...s, ...next]))
  }

  const cols = 4
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
    if (move === undefined) return
    e.preventDefault()
    buttons.current[Math.min(cards.length - 1, Math.max(0, i + move))]?.focus()
  }

  return (
    <div className="q">
      <div className="flex items-start justify-between gap-3">
        <Instruction>{t('q.memory')}</Instruction>
        <span className="shrink-0 tabular-nums text-soft">{t('q.memory.turns', { n: turns })}</span>
      </div>
      <div className="grid grid-cols-4 gap-2" data-testid="memory-grid">
        {cards.map((c, i) => {
          const face = up.includes(i) || matched.includes(c.pair)
          const isMatched = matched.includes(c.pair)
          const p = q.pairs[c.pair]
          return (
            <button
              key={i}
              ref={(el) => {
                buttons.current[i] = el
              }}
              type="button"
              data-testid={`memory-card-${i}`}
              data-pair={c.pair}
              data-face={face}
              aria-label={face ? undefined : t('q.memory.card', { n: i + 1 })}
              aria-pressed={face}
              disabled={isMatched || over || revealed}
              onClick={() => flip(i)}
              onKeyDown={(e) => onKey(e, i)}
              className="tile card"
              data-state={isMatched ? 'right' : face ? 'on' : undefined}
            >
              {face ? (
                <TxtView value={c.side === 'left' ? p.left : p.right} className={c.side === 'left' ? undefined : 'text-sm leading-snug sm:text-base'} tappable={false} />
              ) : (
                <span aria-hidden className="card-back" />
              )}
              {isMatched && <ResultMark state="correct" small />}
            </button>
          )
        })}
      </div>
      {over && (
        <Under>
          <div className="feedback" data-testid="memory-done">
            <p className="text-xl font-bold">{t('q.memory.done', { n: turns })}</p>
            {missed.size > 0 && <p className="text-soft">{t('practice.match.missed', { n: missed.size })}</p>}
          </div>
          <div className="stage-next">
            <Button className="w-full lg:w-56" onClick={() => onDone([...missed].map((k) => q.pairs[k].itemId))} data-testid="next" autoFocus>
              {t('common.continue')}
            </Button>
          </div>
        </Under>
      )}
    </div>
  )
}
