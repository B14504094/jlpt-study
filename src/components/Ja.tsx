import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BLANK } from '../data/schema.ts'
import { KANJI_RE, parseFurigana, segsReading, splitAt, type Seg } from '../lib/furigana.ts'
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
}

function plain(textIn: string, key: string, fill?: string): ReactNode {
  if (!textIn.includes(BLANK)) return <Fragment key={key}>{textIn}</Fragment>
  const parts = textIn.split(BLANK)
  return (
    <Fragment key={key}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && (
            <span
              className={`mx-1 inline-block min-w-10 border-b-2 text-center align-baseline ${
                fill === undefined
                  ? 'border-indigo-500 dark:border-indigo-400'
                  : 'border-emerald-600 font-semibold text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
              }`}
            >
              {fill ?? '　'}
            </span>
          )}
        </Fragment>
      ))}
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

function renderSegs(segs: Seg[], withRt: boolean | ((s: Seg) => boolean), prefix: string, hang: Map<Seg, string>, fill?: string): ReactNode[] {
  return segs.map((s, i) =>
    s.rt !== undefined && (typeof withRt === 'function' ? withRt(s) : withRt) ? (
      <ruby key={prefix + i}>
        {s.base}
        <rt style={hang.has(s) ? { marginInline: hang.get(s) } : undefined}>{s.rt}</rt>
      </ruby>
    ) : (
      plain(s.base, prefix + i, fill)
    ),
  )
}

/** Japanese text: always `lang="ja"` (Japanese glyph forms), with optional furigana. */
export function Ja({ text, mark, furigana, tappable = true, className = '', block = false, fill }: JaProps) {
  const setting = useSettings((s) => s.furigana)
  const mode = furigana ?? setting
  const [revealed, setRevealed] = useState(false)
  const segs = parseFurigana(text)
  const hang = overhangs(segs)
  const hasRuby = segs.some((s) => s.rt !== undefined)
  const known = useKnownKanji((s) => s.chars)
  // "New kanji only": a reading shows unless every kanji under it has been learned.
  const withRt = mode === 'unlearned' ? (s: Seg) => needsReading(s.base, known) : mode === 'always' || mode === 'tap'
  const concealed = mode === 'tap' && !revealed
  const canTap = mode === 'tap' && tappable && hasRuby
  // Inside a link or button the text must not become a second control (nested interactive elements).
  const ref = useRef<HTMLElement>(null)
  const [nested, setNested] = useState(false)
  useLayoutEffect(() => {
    setNested(!!ref.current?.parentElement?.closest('a, button, [role="button"], label'))
  }, [])
  const control = canTap && !nested

  let body: ReactNode
  if (mark) {
    const { before, mid, after } = splitAt(segs, mark.start, mark.end)
    let middle: ReactNode
    if (mark.mode === 'kana') middle = <span className="ja-underline">{segsReading(mid)}</span>
    else if (mark.mode === 'nofuri') middle = <span className="ja-underline">{renderSegs(mid, false, 'm', hang, fill)}</span>
    else if (mark.mode === 'highlight') middle = <mark className="ja-highlight">{renderSegs(mid, withRt, 'm', hang, fill)}</mark>
    else middle = <span className="ja-underline">{renderSegs(mid, withRt, 'm', hang, fill)}</span>
    body = (
      <>
        {renderSegs(before, withRt, 'b', hang, fill)}
        {middle}
        {renderSegs(after, withRt, 'a', hang, fill)}
      </>
    )
  } else body = renderSegs(segs, withRt, 's', hang, fill)

  const Tag = block ? 'p' : 'span'
  return (
    <Tag
      ref={ref as never}
      lang="ja"
      className={`font-ja ${concealed ? 'furi-concealed' : ''} ${canTap ? 'cursor-pointer' : ''} ${className}`}
      onClick={canTap ? () => setRevealed((r) => !r) : undefined}
      role={control ? 'button' : undefined}
      tabIndex={control ? 0 : undefined}
      aria-pressed={control ? revealed : undefined}
      onKeyDown={
        control
          ? (e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              e.stopPropagation()
              setRevealed((r) => !r)
            }
          : undefined
      }
    >
      {body}
    </Tag>
  )
}
