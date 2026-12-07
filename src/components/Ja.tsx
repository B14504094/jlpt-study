import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { BLANK } from '../data/schema.ts'
import { parseFurigana, segsReading, splitAt, type Seg } from '../lib/furigana.ts'
import type { Mark } from '../lib/types.ts'
import { useSettings, type FuriganaMode } from '../store/settings.ts'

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
}

function plain(textIn: string, key: string): ReactNode {
  if (!textIn.includes(BLANK)) return <Fragment key={key}>{textIn}</Fragment>
  const parts = textIn.split(BLANK)
  return (
    <Fragment key={key}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && (
            <span className="mx-1 inline-block min-w-14 border-b-2 border-indigo-500 text-center align-baseline dark:border-indigo-400">
              {'　'}
            </span>
          )}
        </Fragment>
      ))}
    </Fragment>
  )
}

function renderSegs(segs: Seg[], withRt: boolean, prefix: string): ReactNode[] {
  return segs.map((s, i) =>
    s.rt !== undefined && withRt ? (
      <ruby key={prefix + i}>
        {s.base}
        <rt>{s.rt}</rt>
      </ruby>
    ) : (
      plain(s.base, prefix + i)
    ),
  )
}

/** Japanese text: always `lang="ja"` (Japanese glyph forms), with optional furigana. */
export function Ja({ text, mark, furigana, tappable = true, className = '', block = false }: JaProps) {
  const setting = useSettings((s) => s.furigana)
  const mode = furigana ?? setting
  const [revealed, setRevealed] = useState(false)
  const segs = parseFurigana(text)
  const hasRuby = segs.some((s) => s.rt !== undefined)
  const withRt = mode === 'always' || mode === 'tap'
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
    else if (mark.mode === 'nofuri') middle = <span className="ja-underline">{renderSegs(mid, false, 'm')}</span>
    else if (mark.mode === 'highlight') middle = <mark className="ja-highlight">{renderSegs(mid, withRt, 'm')}</mark>
    else middle = <span className="ja-underline">{renderSegs(mid, withRt, 'm')}</span>
    body = (
      <>
        {renderSegs(before, withRt, 'b')}
        {middle}
        {renderSegs(after, withRt, 'a')}
      </>
    )
  } else body = renderSegs(segs, withRt, 's')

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
