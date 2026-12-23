/** The path's text on manuscript paper, written step by step (lib/sheet.ts). */
import { useMemo, type CSSProperties } from 'react'
import { parseFurigana } from '../lib/furigana.ts'
import { share, writtenText, type SheetLine } from '../lib/sheet.ts'
import { phrases, rowsOf } from '../lib/squares.ts'
import { useFurigana } from './Ja.tsx'

/**
 * One line or the whole sheet: characters of finished steps in ink, of skipped steps in lighter ink, the squares of the
 * step to do now outlined, the rest blank. A reading comes with the last character under it.
 */
export function Sheet({ lines, cols, label }: { lines: readonly SheetLine[]; cols: number; label: string }) {
  const { withRt, className, tap } = useFurigana(useMemo(() => lines.flatMap((l) => parseFurigana(l.text)), [lines]))
  return (
    <div className="written">
      <p className="sr-only">
        {label}
        <span lang="ja">{lines.map(writtenText).join('')}</span>
      </p>
      <span lang="ja" className={`sheet sheet-end ${className}`} style={{ '--cols': cols } as CSSProperties} data-testid="sheet" aria-hidden="true" onClick={tap.onClick}>
        {lines.map((l, i) => (
          <Line key={i} line={l} cols={cols} withRt={withRt} />
        ))}
      </span>
    </div>
  )
}

function Line({ line: { text, inks }, cols, withRt }: { line: SheetLine; cols: number; withRt: (s: { base: string; rt?: string }) => boolean }) {
  const { rows, step } = useMemo(() => {
    const units = phrases(parseFurigana(text))
    return { rows: rowsOf(units, cols), step: share(units.flat().length, inks.length) }
  }, [text, cols, inks.length])
  const ink = (i: number) => inks[step[i]]
  const written = (i: number) => ink(i) === 'done' || ink(i) === 'skipped'
  let at = -1
  return rows.map((row, r) => (
    <span key={r} className="sheet-line">
      {Array.from({ length: cols }, (_, k) => {
        const c = row[k]
        if (!c) return <span key={k} className="sq" />
        const me = ++at
        const hang = c.hang ? ++at : undefined
        const now = ink(me) === 'now'
        // The readings of a word come when all of it is written.
        const read = c.rt !== undefined && withRt({ base: c.group ?? c.ch, rt: c.rt }) && Array.from({ length: c.span! }, (_, j) => me + j).every(written)
        const cls = ['sq', `ink-${ink(me)}`, now && 'sq-blank', now && (k === 0 || ink(me - 1) !== 'now') && 'sq-first', now && (k === row.length - 1 || ink((hang ?? me) + 1) !== 'now') && 'sq-last']
        return (
          <span key={k} className={cls.filter(Boolean).join(' ')}>
            {read && (
              <span className="sq-rt" style={{ width: `calc(var(--c) * ${c.span})` }}>
                {c.rt}
              </span>
            )}
            {written(me) && <span className="sq-ch">{c.ch}</span>}
            {hang !== undefined && written(hang) && <span className="sq-hang">{c.hang}</span>}
          </span>
        )
      })}
    </span>
  ))
}
