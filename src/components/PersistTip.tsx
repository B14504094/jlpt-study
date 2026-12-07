import { useEffect, useState } from 'react'
import { useT } from '../i18n/index.ts'
import { downloadExport } from '../lib/backup.ts'
import { checkPersistence, dismissTip, isIOS, isStandalone, requestPersistence, showPersistTip, tipDismissedAt, usePersistence } from '../lib/persist.ts'
import { dayKey } from '../lib/srs.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { pickSettings, useSettings } from '../store/settings.ts'
import { Button } from './ui.tsx'

/** Asks for persistent storage once there is progress, and shows the home-page tip when storage may be cleared. */
export function PersistTip() {
  const t = useT()
  const status = usePersistence((s) => s.status)
  const hasProgress = useProgress((s) => Object.keys(s.cards).length > 0 || Object.keys(s.done).length > 0)
  const [dismissedAt, setDismissedAt] = useState(tipDismissedAt)

  useEffect(() => {
    void (hasProgress ? requestPersistence() : checkPersistence())
  }, [hasProgress])

  if (!showPersistTip({ status, standalone: isStandalone(), hasProgress, dismissedAt, now: Date.now() })) return null
  const hide = () => {
    dismissTip()
    setDismissedAt(Date.now())
  }
  return (
    <section
      data-testid="persist-tip"
      aria-labelledby="persist-tip-title"
      className="mt-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-800 dark:border-sky-900 dark:bg-sky-950/60 dark:text-slate-100"
    >
      <h2 id="persist-tip-title" className="font-semibold">
        {t('persist.title')}
      </h2>
      <p className="mt-1 leading-relaxed">{t(isIOS() ? 'persist.body.ios' : 'persist.body')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          data-testid="persist-export"
          onClick={() => {
            downloadExport(pickProgress(useProgress.getState()), pickSettings(useSettings.getState()), dayKey())
            hide()
          }}
        >
          {t('persist.export')}
        </Button>
        <Button variant="ghost" data-testid="persist-dismiss" onClick={hide}>
          {t('persist.dismiss')}
        </Button>
      </div>
    </section>
  )
}
