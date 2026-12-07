import { useState } from 'react'
import { useT, type Key } from '../i18n/index.ts'
import { checkForUpdate, useUpdateAvailable } from '../lib/pwa.ts'
import type { UpdateCheck } from '../lib/updatePolicy.ts'
import { BUILD_COMMIT, BUILD_TIME, taipeiTime } from '../lib/version.ts'
import { Button } from './ui.tsx'

const MESSAGE: Record<UpdateCheck, Key> = {
  available: 'build.available',
  downloading: 'build.downloading',
  current: 'build.current',
  offline: 'build.offline',
  unsupported: 'build.unsupported',
}

/** "版本 4dd9597 ‧ 2026-12-07 17:30" with a "Check for updates" button (Settings and About). */
export function BuildInfo({ className = '' }: { className?: string }) {
  const t = useT()
  const available = useUpdateAvailable()
  const [state, setState] = useState<UpdateCheck | 'idle' | 'checking'>('idle')
  const result = available ? 'available' : state
  const check = async () => {
    setState('checking')
    setState(await checkForUpdate().catch((): UpdateCheck => 'offline'))
  }
  const time = taipeiTime(BUILD_TIME)
  return (
    <div className={className} data-testid="build-info">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300" data-testid="build-version">
          {time ? t('build.version', { commit: BUILD_COMMIT, time }) : t('build.versionNoTime', { commit: BUILD_COMMIT })}
        </p>
        <Button variant="secondary" className="shrink-0" onClick={() => void check()} disabled={state === 'checking'} data-testid="check-updates">
          {state === 'checking' ? t('build.checking') : t('build.check')}
        </Button>
      </div>
      <p
        role="status"
        data-testid="update-status"
        className={`text-sm font-medium empty:hidden ${result === 'offline' ? 'text-rose-600 dark:text-rose-400' : result === 'available' || result === 'downloading' ? 'text-indigo-700 dark:text-indigo-300' : 'text-emerald-700 dark:text-emerald-400'} ${result === 'idle' || result === 'checking' ? '' : 'mt-2'}`}
      >
        {result === 'idle' || result === 'checking' ? '' : t(MESSAGE[result])}
      </p>
    </div>
  )
}
