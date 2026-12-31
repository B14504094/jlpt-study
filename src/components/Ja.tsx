import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BLANK } from '../data/schema.ts'
import { KANJI_RE, parseFurigana, segsReading, splitAt, stripFurigana, type Seg } from '../lib/furigana.ts'
import { afterTilde, lineBreaks, type Narrow } from '../lib/squares.ts'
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
  narrow?: Narrow
  /** The blanks of the text, each under what stands between its brackets: a space, or its number in a longer text. */
  blanks?: Blanks
  /** Allow readings wider than their base kanji to overhang adjacent kana (false keeps neighbouring words clearly apart). */
  overhang?: boolean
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

/** What is drawn in a line: characters, or an element that stands for `length` of them (a group with its reading, a blank). */
type Bit = string | { length: number; node: ReactNode }

/** Draws the next bits of the text, with the places where a line may break. */
type Lay = (bits: readonly Bit[]) => ReactNode[]

/** Between one of these and a reading, or a reading and one of these, a line ends only where lib/squares.ts allows it. */
const LETTER = /^[\p{L}\p{N}]/u

/**
 * Lines break between phrases, never inside a word. Browsers differ (Chrome has `auto-phrase`, Safari breaks anywhere), so
 * the places are worked out here (lib/squares.ts) and marked with <wbr>; the text in between is kept together (index.css).
 *
 * Two places need a span that does not wrap as well:
 * - Before a reading (お|待ちください): Chrome before 159 breaks before any <ruby>. The span holds the one character before
 *   it. The <ruby> stays outside: a span that ends with one lets every Chrome break after it (お待|ちください).
 * - After 〜 (〜|てくれる), where every browser breaks: the span holds it and the next character (after a reading, one more).
 *
 * `rubies`: where the groups with a reading start.
 */
function layer(text: string, rubies: ReadonlySet<number>, narrow?: Narrow): Lay {
  const places = lineBreaks(text, narrow)
  const tildes = new Set(afterTilde(text).filter((i) => !places.has(i)))
  let at = 0
  return (bits) => {
    const out: ReactNode[] = []
    let span: ReactNode[] | undefined
    let run = ''
    /** The next character belongs to the span. */
    let held = false
    const write = () => {
      if (run) (span ?? out).push(run)
      run = ''
    }
    const close = () => {
      write()
      if (span) out.push(<span key={`s${at}`} className="whitespace-nowrap">{span}</span>)
      span = undefined
    }
    /** One character or element, `end` is the place after it. */
    const step = (end: number, ch: string, node?: ReactNode) => {
      if (!held) {
        if (span) close()
        if (places.has(at)) {
          write()
          out.push(<wbr key={`w${at}`} />)
        }
      }
      const joined = !places.has(end) && LETTER.test(text.slice(end, end + 2))
      held = tildes.has(end) || (held && rubies.has(at) && joined)
      if (!span && (held || (joined && rubies.has(end) && LETTER.test(ch)))) {
        write()
        span = []
      }
      if (node) {
        write()
        ;(span ?? out).push(<Fragment key={at}>{node}</Fragment>)
      } else run += ch
      at = end
    }
    for (const bit of bits) {
      if (typeof bit !== 'string') step(at + bit.length, '', bit.node)
      else for (const ch of bit) step(at + ch.length, ch)
    }
    close()
    return out
  }
}

/** Where the groups with a reading start. */
function rubyStarts(segs: readonly Seg[]): Set<number> {
  const out = new Set<number>()
  let at = 0
  for (const s of segs) {
    if (s.rt !== undefined) out.add(at)
    at += s.base.length
  }
  return out
}

type WithRt = boolean | ((s: Seg) => boolean)

/** The text as it is drawn: a reading that the learner does not need is left out. */
const shown = (segs: readonly Seg[], withRt: WithRt): Seg[] =>
  segs.map((s) => (s.rt === undefined || (typeof withRt === 'function' ? withRt(s) : withRt) ? s : { base: s.base }))
const baseOf = (segs: readonly Seg[]) => segs.map((s) => s.base).join('')

/** What stands in the blank, with its own readings and places to break. */
function words(text: string, withRt: WithRt): ReactNode {
  const all = parseFurigana(text)
  const segs = shown(all, withRt)
  return layer(baseOf(segs), rubyStarts(segs))(bitsOf(segs, withRt, overhangs(all)))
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
function plain(textIn: string, withRt: WithRt, blanks: Blanks): Bit[] {
  // Every second piece is what stands between the brackets of a blank.
  const parts = textIn.split(/（(　|[１-９])）/)
  return parts.flatMap((p, i): Bit[] => {
    if (i % 2) return []
    if (i === 0) return [p]
    const label = parts[i - 1]
    // The number of another question: as it is printed.
    if (label !== THE_BLANK && !blanks[label]) return [`（${label}）`, p]
    // A closing mark right after the blank stays on its line.
    const mark = /^[。、？！」』）]+/.exec(p)?.[0] ?? ''
    const node = (
      <span className="whitespace-nowrap">
        <BlankBox blank={blanks[label] ?? {}} label={label} withRt={withRt} closed={mark !== ''} />
        {mark}
      </span>
    )
    return [{ length: BLANK.length + mark.length, node }, p.slice(mark.length)]
  })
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

function bitsOf(segs: readonly Seg[], withRt: WithRt, hang: Map<Seg, string>, blanks: Blanks = {}): Bit[] {
  return segs.flatMap((s): Bit[] => {
    if (s.rt === undefined) return plain(s.base, withRt, blanks)
    const node = (
      <ruby>
        {s.base}
        <rt style={hang.has(s) ? { marginInline: hang.get(s) } : undefined}>{s.rt}</rt>
      </ruby>
    )
    return [{ length: s.base.length, node }]
  })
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
export function Ja({ text, mark, furigana, tappable = true, className = '', block = false, narrow, blanks, overhang = true }: JaProps) {
  const segs = parseFurigana(text)
  const hang = overhang ? overhangs(segs) : new Map<Seg, string>()
  const { ref, withRt, className: furi, tap } = useFurigana(segs, furigana, tappable)

  let body: ReactNode
  if (mark) {
    const { before, mid, after } = splitAt(segs, mark.start, mark.end)
    const parts = [
      shown(before, withRt),
      mark.mode === 'kana' ? [{ base: segsReading(mid) }] : shown(mid, mark.mode === 'nofuri' ? false : withRt),
      shown(after, withRt),
    ]
    const lay = layer(parts.map(baseOf).join(''), rubyStarts(parts.flat()))
    // Drawn in the order they are read: each part moves the place in the text on.
    const [start, middle, end] = parts.map((p) => lay(bitsOf(p, withRt, hang, blanks)))
    body = (
      <>
        {start}
        {mark.mode === 'highlight' ? <mark className="ja-highlight">{middle}</mark> : <span className="ja-underline">{middle}</span>}
        {end}
      </>
    )
  } else {
    const list = shown(segs, withRt)
    body = layer(baseOf(list), rubyStarts(list), narrow)(bitsOf(list, withRt, hang, blanks))
  }

  const Tag = block ? 'p' : 'span'
  return (
    <Tag ref={ref as never} lang="ja" className={`font-ja phrased ${block ? 'flow-root' : ''} ${furi} ${className}`} {...tap}>
      {body}
    </Tag>
  )
}

const NO_RUBIES: ReadonlySet<number> = new Set()
const plainWords = (text: string, narrow?: Narrow) => layer(text, NO_RUBIES, narrow)([text])

/** Japanese without readings: a pattern, a rule, a sentence quoted in an explanation. */
export function JaText({ text, className, narrow }: { text: string; className?: string; narrow?: Narrow }) {
  return (
    <span lang="ja" className={className}>
      {plainWords(text, narrow)}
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
            {w.length <= WHOLE ? w : plainWords(w)}
            {i < words.length - 1 && sep}
          </span>
          {/* (Safari goes on in the same line without it, and off the page.) */}
          <wbr />
        </Fragment>
      ))}
    </span>
  )
}
