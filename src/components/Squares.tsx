/** Japanese on manuscript paper: one square a character (layout in lib/squares.ts, look in styles/squares.css). */
import { useMemo } from 'react'
import { BLANK } from '../data/schema.ts'
import { parseFurigana, segsReading, splitAt, stripFurigana } from '../lib/furigana.ts'
import { bestCols, isShort, PHONE_COLS, phrases, rowsOf, WORD_COLS, type Cell, type Part } from '../lib/squares.ts'
import type { Mark } from '../lib/types.ts'
import type { FuriganaMode } from '../store/settings.ts'
import { useFurigana } from './Ja.tsx'
import { DESKTOP, useMinWidth } from './Shell.tsx'

/** Squares in a row at most: 8 on a phone (glyphs of 28 px and more), 12 on a tablet, 16 on a computer. */
export function useCols(): number {
  const desktop = useMinWidth(DESKTOP)
  const tablet = useMinWidth(768)
  return desktop ? 16 : tablet ? 12 : PHONE_COLS
}

function partsOf(text: string, mark?: Mark): Part[] {
  const segs = parseFurigana(text)
  if (!mark) return segs
  const { before, mid, after } = splitAt(segs, mark.start, mark.end)
  const middle: Part[] =
    mark.mode === 'kana' ? [{ base: segsReading(mid), mark: true }] : mid.map((s) => ({ ...(mark.mode === 'nofuri' ? { base: s.base } : s), mark: true }))
  return [...before, ...middle, ...after]
}

/** Would this sentence stay short enough for squares (two rows on a phone)? */
export function fitsSquares(text: string, blank = 0, mark?: Mark): boolean {
  return isShort(phrases(partsOf(text, mark), blank))
}

interface SquaresProps {
  /** Furigana markup; may hold one blank. */
  text: string
  mark?: Mark
  /** Squares of the blank: the longest answer, so the sheet never gives the right one away. */
  blank?: number
  /** The answer written into the blank (furigana markup), once answered. */
  fill?: string
  cols?: number
  max?: number
  furigana?: FuriganaMode | 'never'
  tappable?: boolean
  /** No room for readings: a headword, a pattern, a spelling. */
  tight?: boolean
  /** Keep the room for readings even while none is shown. */
  roomy?: boolean
  /** Characters to point out in a comparison (positions in the plain text). */
  lit?: readonly number[]
  /** The Taiwan spelling of a word, in Taiwan glyphs. */
  chinese?: boolean
  className?: string
}

export function Squares({ text, mark, blank = 0, fill, cols, max = PHONE_COLS, furigana, tappable = true, tight = false, roomy = false, lit, chinese = false, className = '' }: SquaresProps) {
  const { ref, withRt, className: furi, tap } = useFurigana(parseFurigana(text), tight ? 'never' : furigana, tappable)
  const { rows, n } = useMemo(() => {
    const units = phrases(partsOf(text, mark), blank)
    const n = cols ?? bestCols(units, max, 1)
    return { rows: rowsOf(units, n), n }
  }, [text, mark, blank, cols, max])
  const answer = fill === undefined ? undefined : phrases(parseFurigana(fill)).flat()
  // The answer may bring a reading of its own: a sentence with a blank always has the room.
  const has = roomy || blank > 0 || rows.some((r) => r.some((c) => c.rt !== undefined && withRt({ base: c.group ?? c.ch, rt: c.rt })))
  let at = -1

  const square = (c: Cell | undefined, k: number) => {
    if (c && c.blank === undefined) at += 1
    const written = c?.blank === undefined ? undefined : answer?.[c.blank]
    const cell = written ?? c
    const showRt = cell?.rt !== undefined && withRt({ base: cell.group ?? cell.ch, rt: cell.rt })
    const cls = [
      'sq',
      c?.blank !== undefined && 'sq-blank',
      c?.blank === 0 && 'sq-first',
      c?.blank === blank - 1 && 'sq-last',
      c?.blank !== undefined && answer && 'sq-answer',
      c?.blank !== undefined && answer && !written && 'sq-unused',
      c?.mark && 'sq-mark',
      c && c.blank === undefined && lit?.includes(at) && 'sq-lit',
    ]
    return (
      <span key={k} className={cls.filter(Boolean).join(' ')}>
        {showRt && (
          <span className="sq-rt" style={{ width: `calc(var(--c) * ${cell.span})` }}>
            {cell.rt}
          </span>
        )}
        {cell?.ch && <span className="sq-ch">{cell.ch}</span>}
        {c?.hang && <span className="sq-hang">{c.hang}</span>}
      </span>
    )
  }

  return (
    <span
      ref={ref as never}
      lang={chinese ? 'zh-Hant' : 'ja'}
      className={`sheet ${tight || !has ? 'sheet-tight' : 'sheet-end'} ${furi} ${className}`}
      style={{ '--cols': n } as React.CSSProperties}
      data-testid="squares"
      {...tap}
    >
      {/* Read and copied as one sentence; the squares are its picture. */}
      <span className="sr-only">{stripFurigana(text).replace(BLANK, fill === undefined ? BLANK : stripFurigana(fill))}</span>
      <span aria-hidden="true">
        {rows.map((r, i) => (
          <span key={i} className="sheet-line">
            {Array.from({ length: n }, (_, k) => square(r[k], k))}
          </span>
        ))}
      </span>
    </span>
  )
}

/** A headword, always in one row. The 〜 of 〜さん or 〜人 stands for another word, so it has no square. */
export function WordSquares({ text, max = PHONE_COLS, ...rest }: SquaresProps) {
  const [, before, word, after] = /^(〜?)(.*?)(〜?)$/.exec(text)!
  const props = { ...rest, max: Math.max(max, WORD_COLS) }
  if ((!before && !after) || !word) return <Squares text={text} {...props} />
  const mark = (
    <span lang="ja" className="affix">
      〜
    </span>
  )
  return (
    <span className="affixed">
      {before && mark}
      <Squares text={word} {...props} />
      {after && mark}
    </span>
  )
}

/** The longest pattern that is written in squares on a phone (28 px each). */
const PATTERN_MAX = 11

/**
 * A grammar pattern. The 〜 stands for other words, so it has no square; alternatives (あります／います) follow each other
 * on one line. A long pattern is plain large text that breaks only after a ／.
 */
export function Pattern({ text }: { text: string }) {
  const chars = [...text].filter((c) => !/[〜／・（）() ]/.test(c)).length
  const marks = [...text].length - chars
  if (chars + marks * 0.6 > PATTERN_MAX || /[A-Za-z＋+]/.test(text)) {
    return (
      <span lang="ja" className="q-text block font-ja" data-testid="pattern">
        {text.split(/(?<=[／、])/).map((alt, i) => (
          <span key={i} className="inline-block">
            {alt}
          </span>
        ))}
      </span>
    )
  }
  return (
    <span lang="ja" className="pattern" style={{ '--n': chars + marks * 0.6 } as React.CSSProperties} data-testid="pattern">
      <span className="sr-only">{text}</span>
      {text.split(/([〜／・（）() ])/).filter(Boolean).map((part, i) =>
        /^[〜／・（）() ]$/.test(part) ? (
          <span key={i} className="pattern-mark" aria-hidden="true">
            {part}
          </span>
        ) : (
          <span key={i} className="sheet sheet-tight" style={{ '--cols': [...part].length } as React.CSSProperties} aria-hidden="true">
            <span className="sheet-line">
              {[...part].map((c, k) => (
                <span key={k} className="sq">
                  <span className="sq-ch">{c}</span>
                </span>
              ))}
            </span>
          </span>
        ),
      )}
    </span>
  )
}
