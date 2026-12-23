import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BLANK } from '../data/schema.ts'
import { KANJI_RE, parseFurigana, segsReading, splitAt, type Seg } from '../lib/furigana.ts'
import { lineBreaks } from '../lib/squares.ts'
import type { Mark } from '../lib/types.ts'
import { useSettings, type FuriganaMode } from '../store/settings.ts'
import { needsReading, useKnownKanji } from './knownKanji.ts'

interface JaProps {
  /** Japanese text in furigana markup (`{漢字|かんじ}`); plain text is fine too. */
  text: string
  mark?: Mark
  /** Override the learner's furigana setting (`never` hides readings even on tap). */
  furigana?: FuriganaMode | 'never'
  /** In "on tap" mode, whether tapping this text reveals the readings. */
  tappable?: boolean
  className?: string
  block?: boolean
  /** Text written into the blank of a fill-in sentence once it is answered. */
  fill?: string
  /** Squares of the blank (the longest answer): it keeps this width once it is filled. */
  blank?: number
}

/** Writes a run of the text with the places where a line may break; `skip` characters are passed over (the blank). */
type Wrap = (run: string, skip?: number) => ReactNode

/**
 * Lines break between phrases, never inside a word. Browsers differ (Chrome has `auto-phrase`, Safari breaks anywhere), so
 * the places are worked out here (lib/squares.ts) and marked with <wbr>; the text in between is kept together.
 */
function wrapper(text: string): Wrap {
  const places = lineBreaks(text)
  let at = 0
  return (run, skip = 0) => {
    const out: ReactNode[] = []
    let from = 0
    for (let i = 0; i < Math.max(run.length, skip ? 1 : 0); i++) {
      if (!places.has(at + i)) continue
      out.push(run.slice(from, i), <wbr key={at + i} />)
      from = i
    }
    out.push(run.slice(from))
    at += run.length + skip
    return out.length === 1 ? run : out
  }
}

/** The blank in plain text: its own squares; the answer is written into them and the text around it stays put. */
function plain(textIn: string, key: string, wrap: Wrap, fill?: string, blank = 2): ReactNode {
  if (!textIn.includes(BLANK)) return <Fragment key={key}>{wrap(textIn)}</Fragment>
  const parts = textIn.split(BLANK)
  const chars = fill === undefined ? undefined : [...fill]
  return (
    <Fragment key={key}>
      {parts.map((p, i) => {
        // A closing mark right after the blank stays on its line.
        const mark = i > 0 ? (/^[。、？！」』）]+/.exec(p)?.[0] ?? '') : ''
        return (
          <Fragment key={i}>
            {i > 0 && wrap('', BLANK.length)}
            {i > 0 && (
              <span className="whitespace-nowrap">
                <span className={`blank-run ${chars ? 'sq-answer' : ''}`} data-testid="blank">
                  {Array.from({ length: Math.max(blank, chars?.length ?? 0) }, (_, k) => (
                    <span key={k}>{chars?.[k] ?? '　'}</span>
                  ))}
                </span>
                {mark}
              </span>
            )}
            {mark && void wrap(mark)}
            {wrap(p.slice(mark.length))}
          </Fragment>
        )
      })}
    </Fragment>
  )
}

/**
 * A reading wider than its base would push the neighbouring characters away (a visible gap in
 * "妹 は"). Where the neighbour is kana, punctuation or the edge of the text, the reading may hang
 * over it, as printed furigana does: a negative margin on the <rt>, in the rt's own em.
 */
function overhangs(segs: Seg[]): Map<Seg, string> {
  const free = (ch: string | undefined) => ch === undefined || !KANJI_RE.test(ch)
  const out = new Map<Seg, string>()
  segs.forEach((s, i) => {
    if (s.rt === undefined) return
    const excess = 0.6 * [...s.rt].length - [...s.base].length
    if (excess <= 0.15) return
    const prev = segs[i - 1]
    const next = segs[i + 1]
    const prevOk = !prev || (prev.rt === undefined && free([...prev.base].pop()))
    const nextOk = !next || (next.rt === undefined && free([...next.base][0]))
    if (!prevOk || !nextOk) return
    out.set(s, `${(-Math.min(excess / 2, 0.5) / 0.6).toFixed(2)}em`)
  })
  return out
}

function renderSegs(segs: Seg[], withRt: boolean | ((s: Seg) => boolean), prefix: string, hang: Map<Seg, string>, wrap: Wrap, fill?: string, blank?: number): ReactNode[] {
  return segs.map((s, i) =>
    s.rt !== undefined && (typeof withRt === 'function' ? withRt(s) : withRt) ? (
      <Fragment key={prefix + i}>
        {wrap('', s.base.length)}
        <ruby>
          {s.base}
          <rt style={hang.has(s) ? { marginInline: hang.get(s) } : undefined}>{s.rt}</rt>
        </ruby>
      </Fragment>
    ) : (
      plain(s.base, prefix + i, wrap, fill, blank)
    ),
  )
}

/**
 * The learner's furigana setting for one text: which readings to write, whether they are concealed ("on tap"), and the
 * props that make the text a button that shows them.
 */
export function useFurigana(segs: readonly Seg[], furigana?: FuriganaMode | 'never', tappable = true) {
  const setting = useSettings((s) => s.furigana)
  const mode = furigana ?? setting
  const [revealed, setRevealed] = useState(false)
  const hasRuby = segs.some((s) => s.rt !== undefined)
  const known = useKnownKanji((s) => s.chars)
  // "New kanji only": a reading shows unless every kanji under it has been learned.
  const withRt = (s: Seg) => (mode === 'unlearned' ? needsReading(s.base, known) : mode === 'always' || mode === 'tap')
  const concealed = mode === 'tap' && !revealed
  const canTap = mode === 'tap' && tappable && hasRuby
  // Inside a link or button the text must not become a second control (nested interactive elements).
  const ref = useRef<HTMLElement>(null)
  const [nested, setNested] = useState(false)
  useLayoutEffect(() => {
    setNested(!!ref.current?.parentElement?.closest('a, button, [role="button"], label'))
  }, [])
  const control = canTap && !nested
  return {
    ref,
    withRt,
    className: `${concealed ? 'furi-concealed' : ''} ${canTap ? 'cursor-pointer' : ''}`,
    tap: {
      onClick: canTap ? () => setRevealed((r) => !r) : undefined,
      role: control ? 'button' : undefined,
      tabIndex: control ? 0 : undefined,
      'aria-pressed': control ? revealed : undefined,
      onKeyDown: control
        ? (e: KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            e.stopPropagation()
            setRevealed((r) => !r)
          }
        : undefined,
    },
  }
}

/** Japanese text: always `lang="ja"` (Japanese glyph forms), with optional furigana. */
export function Ja({ text, mark, furigana, tappable = true, className = '', block = false, fill, blank }: JaProps) {
  const segs = parseFurigana(text)
  const hang = overhangs(segs)
  const { ref, withRt, className: furi, tap } = useFurigana(segs, furigana, tappable)

  let body: ReactNode
  if (mark) {
    const { before, mid, after } = splitAt(segs, mark.start, mark.end)
    const text = (list: Seg[]) => list.map((s) => s.base).join('')
    const wrap = wrapper(text(before) + (mark.mode === 'kana' ? segsReading(mid) : text(mid)) + text(after))
    // Written in the order they are read: each run moves the place in the text on.
    const start = renderSegs(before, withRt, 'b', hang, wrap, fill, blank)
    let middle: ReactNode
    if (mark.mode === 'kana') middle = <span className="ja-underline">{wrap(segsReading(mid))}</span>
    else if (mark.mode === 'nofuri') middle = <span className="ja-underline">{renderSegs(mid, false, 'm', hang, wrap, fill, blank)}</span>
    else if (mark.mode === 'highlight') middle = <mark className="ja-highlight">{renderSegs(mid, withRt, 'm', hang, wrap, fill, blank)}</mark>
    else middle = <span className="ja-underline">{renderSegs(mid, withRt, 'm', hang, wrap, fill, blank)}</span>
    body = (
      <>
        {start}
        {middle}
        {renderSegs(after, withRt, 'a', hang, wrap, fill, blank)}
      </>
    )
  } else body = renderSegs(segs, withRt, 's', hang, wrapper(segs.map((s) => s.base).join('')), fill, blank)

  const Tag = block ? 'p' : 'span'
  return (
    <Tag ref={ref as never} lang="ja" className={`font-ja phrased ${block ? 'flow-root' : ''} ${furi} ${className}`} {...tap}>
      {body}
    </Tag>
  )
}
