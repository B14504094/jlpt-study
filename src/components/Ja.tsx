import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BLANK } from '../data/schema.ts'
import { KANJI_RE, parseFurigana, segsReading, splitAt, stripFurigana, type Seg } from '../lib/furigana.ts'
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
  /** In a narrow column: a line may also break at the joints of a phrase (書いて|ください). */
  narrow?: boolean
  /** The blanks of the text, each under what stands between its brackets: a space, or its number in a longer text. */
  blanks?: Blanks
}

/**
 * The blank of a plain sentence: one box that is as wide as the longest answer from the start (on a line of its own if
 * it must be), so it gives nothing away and nothing moves when the answer is written into it.
 */
export interface Blank {
  /** Every answer that may be written here (furigana markup): the box has room for each. */
  options?: readonly string[]
  /** A typed answer: the same width for every question, in characters; a longer answer is written smaller. */
  ems?: number
  /** The answer, once answered (furigana markup). */
  fill?: string
}
export type Blanks = Readonly<Record<string, Blank | undefined>>
/** The key of the one blank of a sentence. */
export const THE_BLANK = '　'

/** Writes a run of the text with the places where a line may break; `skip` characters are passed over (the blank). */
type Wrap = (run: string, skip?: number) => ReactNode

/**
 * Lines break between phrases, never inside a word. Browsers differ (Chrome has `auto-phrase`, Safari breaks anywhere), so
 * the places are worked out here (lib/squares.ts) and marked with <wbr>; the text in between is kept together (index.css).
 */
function wrapper(text: string, narrow = false): Wrap {
  const places = lineBreaks(text, narrow)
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

type WithRt = boolean | ((s: Seg) => boolean)

/** What stands in the blank, with its own readings and places to break. */
function words(text: string, withRt: WithRt): ReactNode {
  const segs = parseFurigana(text)
  return renderSegs(segs, withRt, 'w', overhangs(segs), wrapper(segs.map((s) => s.base).join('')))
}

function BlankBox({ blank: { options = [], ems, fill }, label, withRt, closed }: { blank: Blank; label: string; withRt: WithRt; closed: boolean }) {
  const long = ems && fill !== undefined ? [...stripFurigana(fill)].length / ems : 0
  return (
    <span className="blank-box" data-testid="blank" data-done={fill !== undefined || undefined} data-closed={closed || undefined} style={ems ? { width: `${ems + 0.4}em` } : undefined}>
      {/* (Without options: the height of a line with a reading.) */}
      {(options.length ? options : ['{一|い}']).map((o, i) => (
        <span key={i} className="blank-room" aria-hidden="true">
          {words(o, withRt)}
        </span>
      ))}
      {fill === undefined ? (
        <span className="blank-label">{label === THE_BLANK ? <span className="sr-only">{BLANK}</span> : label}</span>
      ) : (
        <span className="blank-words" style={ems ? { whiteSpace: 'nowrap', fontSize: long > 1 ? `${(1 / long).toFixed(3)}em` : undefined } : undefined}>
          {words(fill, withRt)}
        </span>
      )}
    </span>
  )
}

/** Plain text, which may hold blanks. */
function plain(textIn: string, key: string, wrap: Wrap, withRt: WithRt, blanks: Blanks = {}): ReactNode {
  // Every second piece is what stands between the brackets of a blank.
  const parts = textIn.split(/（(　|[１-９])）/)
  if (parts.length === 1) return <Fragment key={key}>{wrap(textIn)}</Fragment>
  return (
    <Fragment key={key}>
      {parts.map((p, i) => {
        if (i % 2) return null
        const label = i > 0 ? parts[i - 1] : undefined
        // The number of another question: as it is printed.
        const other = label !== undefined && label !== THE_BLANK && !blanks[label]
        // A closing mark right after the blank stays on its line.
        const mark = label !== undefined && !other ? (/^[。、？！」』）]+/.exec(p)?.[0] ?? '') : ''
        return (
          <Fragment key={i}>
            {other && wrap(`（${label}）`)}
            {label !== undefined && !other && wrap('', BLANK.length)}
            {label !== undefined && !other && (
              <span className="whitespace-nowrap">
                <BlankBox blank={blanks[label] ?? {}} label={label} withRt={withRt} closed={mark !== ''} />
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
 * over it, as printed furigana does: a negative margin on the <rt>, in the rt's own em. Never over a blank: its box is
 * as high as a reading.
 */
function overhangs(segs: Seg[]): Map<Seg, string> {
  const free = (ch: string | undefined) => ch === undefined || (!KANJI_RE.test(ch) && !'（）'.includes(ch))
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

function renderSegs(segs: Seg[], withRt: WithRt, prefix: string, hang: Map<Seg, string>, wrap: Wrap, blanks?: Blanks): ReactNode[] {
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
      plain(s.base, prefix + i, wrap, withRt, blanks)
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
export function Ja({ text, mark, furigana, tappable = true, className = '', block = false, narrow, blanks }: JaProps) {
  const segs = parseFurigana(text)
  const hang = overhangs(segs)
  const { ref, withRt, className: furi, tap } = useFurigana(segs, furigana, tappable)

  let body: ReactNode
  if (mark) {
    const { before, mid, after } = splitAt(segs, mark.start, mark.end)
    const text = (list: Seg[]) => list.map((s) => s.base).join('')
    const wrap = wrapper(text(before) + (mark.mode === 'kana' ? segsReading(mid) : text(mid)) + text(after))
    // Written in the order they are read: each run moves the place in the text on.
    const start = renderSegs(before, withRt, 'b', hang, wrap, blanks)
    let middle: ReactNode
    if (mark.mode === 'kana') middle = <span className="ja-underline">{wrap(segsReading(mid))}</span>
    else if (mark.mode === 'nofuri') middle = <span className="ja-underline">{renderSegs(mid, false, 'm', hang, wrap, blanks)}</span>
    else if (mark.mode === 'highlight') middle = <mark className="ja-highlight">{renderSegs(mid, withRt, 'm', hang, wrap, blanks)}</mark>
    else middle = <span className="ja-underline">{renderSegs(mid, withRt, 'm', hang, wrap, blanks)}</span>
    body = (
      <>
        {start}
        {middle}
        {renderSegs(after, withRt, 'a', hang, wrap, blanks)}
      </>
    )
  } else body = renderSegs(segs, withRt, 's', hang, wrapper(segs.map((s) => s.base).join(''), narrow), blanks)

  const Tag = block ? 'p' : 'span'
  return (
    <Tag ref={ref as never} lang="ja" className={`font-ja phrased ${block ? 'flow-root' : ''} ${furi} ${className}`} {...tap}>
      {body}
    </Tag>
  )
}

/** Japanese without readings: a pattern, a rule, a sentence quoted in an explanation. */
export function JaText({ text, className, narrow }: { text: string; className?: string; narrow?: boolean }) {
  return (
    <span lang="ja" className={className}>
      {wrapper(text, narrow)(text)}
    </span>
  )
}

/** A longer one (a pattern with its other form) may have to break on a small phone. */
const WHOLE = 12

/** Words in a row (先生、学校、…) or the forms of a pattern (〜は／〜が): a line ends between two of them, never inside one. */
export function JaWords({ words, sep = '、', className = '' }: { words: readonly string[]; sep?: string; className?: string }) {
  return (
    <span lang="ja" className={className}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className={w.length <= WHOLE ? 'whitespace-nowrap' : 'phrased'}>
            {w.length <= WHOLE ? w : wrapper(w)(w)}
            {i < words.length - 1 && sep}
          </span>
          {/* (Safari goes on in the same line without it, and off the page.) */}
          <wbr />
        </Fragment>
      ))}
    </span>
  )
}
