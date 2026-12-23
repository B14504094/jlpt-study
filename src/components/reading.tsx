import { useState } from 'react'
import { useT } from '../i18n/index.ts'
import type { PassageView } from '../lib/types.ts'
import { Ja, type Blanks } from './Ja.tsx'
import { Loc, Name } from './Loc.tsx'

/** A notice, timetable or price list for information retrieval. */
export function NoticeBlock({ notice }: { notice: NonNullable<PassageView['notice']> }) {
  return (
    <div className="rounded-sm border-2 border-edge p-2 sm:p-3" data-testid="notice">
      <Ja text={notice.title} block className="mb-2 text-center text-lg font-bold leading-loose" />
      {notice.lines.map((l, i) => (
        <Ja key={i} text={l} block className="leading-loose" />
      ))}
      {notice.table && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                {notice.table.head.map((h, i) => (
                  <th key={i} className="whitespace-nowrap border border-edge bg-shade px-2 py-1 font-semibold">
                    <Ja text={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notice.table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((c, j) => (
                    <td key={j} className="whitespace-nowrap border border-edge px-2 py-1 align-top">
                      <Ja text={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** A reading passage: title, text (and second text or notice), translation on request. */
export function PassageBlock({
  passage,
  translation = false,
  blanks,
}: {
  passage: PassageView
  translation?: boolean
  /** The numbered blanks that are asked about: their answers are written into the text. */
  blanks?: Blanks
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <div className="mb-5 border-y border-line py-4" data-testid="passage">
      <Name text={passage.title} block className="mb-2 text-sm font-semibold text-soft" />
      {passage.textB && <p className="mb-1 text-sm font-bold">A</p>}
      {passage.paragraphs.map((p, i) => (
        <Ja key={i} text={p} blanks={blanks} block className="mb-2 text-lg leading-loose last:mb-0" />
      ))}
      {passage.textB && (
        <>
          <p className="mb-1 mt-4 text-sm font-bold">B</p>
          {passage.textB.map((p, i) => (
            <Ja key={i} text={p} block className="mb-2 text-lg leading-loose last:mb-0" />
          ))}
        </>
      )}
      {passage.notice && (
        <div className="mt-3">
          <NoticeBlock notice={passage.notice} />
        </div>
      )}
      {translation && (
        <div className="mt-3 text-sm text-soft">
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-act" onClick={() => setOpen(!open)} aria-expanded={open}>
            {t(open ? 'q.hideTranslation' : 'q.showTranslation')}
          </button>
          {open && <Loc text={passage.translation} block className="mt-2 whitespace-pre-line leading-relaxed" />}
        </div>
      )}
    </div>
  )
}
