import { useId, useState } from 'react'
import { useT } from '../i18n/index.ts'
import { MAX_NOTE, useReports, type Reportable } from '../lib/reports.ts'
import { FlagIcon } from './icons.tsx'
import { Button } from './ui.tsx'

/**
 * "Report this question": saves the question, its options, the learner's choice and an optional note on this device
 * (exported from Settings). Give it a `key` per question, so the note box closes with the question.
 */
export function ReportButton({ question, chosen = null }: { question: Reportable; chosen?: string | null }) {
  const t = useT()
  const add = useReports((s) => s.add)
  const [state, setState] = useState<'idle' | 'open' | 'sent'>('idle')
  const [note, setNote] = useState('')
  const id = useId()
  return (
    <div className="mt-4 text-sm" data-testid="report" data-report-id={question.id}>
      {state === 'idle' && (
        <div className="flex justify-end">
          <button
            type="button"
            data-testid="report-open"
            onClick={() => setState('open')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
          >
            <FlagIcon className="h-4 w-4" />
            {t('report.open')}
          </button>
        </div>
      )}
      {state === 'open' && (
        <form
          className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700"
          onSubmit={(e) => {
            e.preventDefault()
            add(question, chosen, note)
            setState('sent')
          }}
        >
          <label htmlFor={id} className="font-medium">
            {t('report.note')}
          </label>
          <textarea
            id={id}
            rows={2}
            maxLength={MAX_NOTE}
            value={note}
            autoFocus
            data-testid="report-note"
            placeholder={t('report.placeholder')}
            onChange={(e) => setNote(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base dark:border-slate-600 dark:bg-slate-900"
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setState('idle')}>
              {t('report.cancel')}
            </Button>
            <Button type="submit" data-testid="report-send">
              {t('report.send')}
            </Button>
          </div>
        </form>
      )}
      <p role="status" className={state === 'sent' ? 'text-right text-slate-600 dark:text-slate-300' : 'sr-only'} data-testid="report-done">
        {state === 'sent' ? t('report.done') : ''}
      </p>
    </div>
  )
}
