import { num, useT } from '../i18n/index.ts'
import { Button } from './ui.tsx'

/** "51–100 of 1000" with a button each way, for a list shown a part at a time. Nothing when one part holds it all. */
export function Pager({ page, size, total, onPage, testid }: { page: number; size: number; total: number; onPage: (page: number) => void; testid?: string }) {
  const t = useT()
  if (total <= size) return null
  const from = page * size
  const to = Math.min(total, from + size)
  return (
    <div className="flex items-center justify-between gap-2" data-testid={testid}>
      <Button variant="ghost" className="min-h-11! min-w-11 px-4!" disabled={from === 0} onClick={() => onPage(page - 1)} aria-label={t('quiz.page.prev')}>
        <span aria-hidden="true" className="text-2xl leading-none">‹</span>
      </Button>
      <span className="text-sm tabular-nums" aria-live="polite">
        {t('quiz.page.range', { a: num(from + 1), b: num(to), n: num(total) })}
      </span>
      <Button variant="ghost" className="min-h-11! min-w-11 px-4!" disabled={to >= total} onClick={() => onPage(page + 1)} aria-label={t('quiz.page.next')}>
        <span aria-hidden="true" className="text-2xl leading-none">›</span>
      </Button>
    </div>
  )
}
