import { useEffect } from 'react'
import { LEVELS } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { downloadAll, refreshOffline, useOffline } from '../lib/offline.ts'
import { Button, ProgressBar } from './ui.tsx'

/** Settings: which levels are saved on this device, and a button that saves them all (src/lib/offline.ts). */
export function OfflineCard() {
  const t = useT()
  const { state, progress, failed } = useOffline()
  useEffect(() => {
    void refreshOffline().catch(() => {})
  }, [])
  if (state === 'unsupported') return <p className="text-sm text-slate-600 dark:text-slate-300">{t('offline.unsupported')}</p>
  const all = !!state && state.saved.length === LEVELS.length
  // One decimal, as download sizes are usually given (1 MB = 1,000,000 bytes).
  const size = state ? Math.max(0.1, state.bytes / 1e6).toFixed(1) : undefined
  return (
    <>
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('offline.desc')}</p>
      {state && (
        <p className="mt-1 text-sm font-medium" data-testid="offline-saved">
          {all ? t('offline.all') : t('offline.saved', { levels: state.saved.join(t('offline.sep')) })}
        </p>
      )}
      {progress ? (
        <div className="mt-3" data-testid="offline-progress">
          <ProgressBar value={progress.done} max={Math.max(1, progress.total)} />
          <p role="status" className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {t('offline.progress', { p: progress.total ? Math.floor((progress.done / progress.total) * 100) : 0 })}
          </p>
        </div>
      ) : (
        !all && (
          <Button variant="secondary" className="mt-3" disabled={!state} onClick={() => void downloadAll()} data-testid="offline-download">
            {size ? t('offline.download', { size }) : t('offline.download.plain')}
          </Button>
        )
      )}
      {failed && !progress && (
        <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">
          {t('offline.failed')}
        </p>
      )}
    </>
  )
}
