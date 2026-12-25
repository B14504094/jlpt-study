import { Link } from 'react-router'
import type { Level } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { speedKey } from '../lib/speedRound.ts'
import { useProgress } from '../store/progress.ts'
import { btn } from './ui.tsx'

/** The link to a lesson's speed round, with the best score so far. */
export function SpeedLink({ level, kind, lesson, className = '' }: { level: Level; kind: 'vocab' | 'kanji'; lesson: number; className?: string }) {
  const t = useT()
  const best = useProgress((s) => s.speed?.[speedKey(level, kind, lesson)])
  return (
    <Link to={`/speed/${level}/${kind}/${lesson}`} className={btn('secondary', className)} data-testid="speed-open">
      {t('speed.open')}
      {best !== undefined && <span className="ml-2 text-sm font-normal opacity-80">{t('speed.best', { n: best })}</span>}
    </Link>
  )
}
