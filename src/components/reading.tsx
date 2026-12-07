import { useState } from 'react'
import { useT } from '../i18n/index.ts'
import type { PassageView } from '../lib/types.ts'
import { Ja } from './Ja.tsx'
import { Loc } from './Loc.tsx'

/** A notice, timetable or price list for information retrieval. */
export function NoticeBlock({ notice }: { notice: NonNullable<PassageView['notice']> }) {
  return (
    <div className="rounded-xl border-2 border-slate-300 p-2 sm:p-3 dark:border-slate-600" data-testid="notice">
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
                  <th key={i} className="whitespace-nowrap border border-slate-300 bg-slate-100 px-2 py-1 font-semibold dark:border-slate-600 dark:bg-slate-800">
                    <Ja text={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notice.table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((c, j) => (
                    <td key={j} className="whitespace-nowrap border border-slate-300 px-2 py-1 align-top dark:border-slate-600">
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
export function PassageBlock({ passage, translation = false }: { passage: PassageView; translation?: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900" data-testid="passage">
      <Loc text={passage.title} block className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-400" />
      {passage.textB && <p className="mb-1 text-sm font-bold">A</p>}
      {passage.paragraphs.map((p, i) => (
        <Ja key={i} text={p} block className="mb-2 text-lg leading-loose last:mb-0" />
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
        <div className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-indigo-600 dark:text-indigo-400" onClick={() => setOpen(!open)} aria-expanded={open}>
            {t(open ? 'q.hideTranslation' : 'q.showTranslation')}
          </button>
          {open && <Loc text={passage.translation} block className="mt-2 whitespace-pre-line leading-relaxed" />}
        </div>
      )}
    </div>
  )
}
