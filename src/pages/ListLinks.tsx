import { Link } from 'react-router'
import type { Level } from '../data/schema.ts'
import { useT, type Key } from '../i18n/index.ts'
import { btn } from '../components/ui.tsx'

/** Links to the full word, kanji and grammar lists (pages/WordList.tsx, loaded when opened). */
export function ListLinks({ level, testid }: { level?: Level; testid: string }) {
  const t = useT()
  return (
    <div className="flex flex-wrap gap-2">
      {(['vocab', 'kanji', 'grammar'] as const).map((k) => (
        <Link key={k} to={level ? `/list/${k}?level=${level}` : `/list/${k}`} className={btn('secondary')} data-testid={`${testid}-${k}`}>
          {t(`list.link.${k}` as Key)}
        </Link>
      ))}
    </div>
  )
}
