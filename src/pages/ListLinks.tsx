import type { Level } from '../data/schema.ts'
import { useT, type Key } from '../i18n/index.ts'
import { ListRow } from '../components/ui.tsx'

/** Rows (in a `rows` list) that open the full word, kanji and grammar lists (pages/WordList.tsx, loaded when opened). */
export function ListLinks({ level, testid }: { level?: Level; testid: string }) {
  const t = useT()
  return (['vocab', 'kanji', 'grammar'] as const).map((k) => (
    <li key={k}>
      <ListRow to={level ? `/list/${k}?level=${level}` : `/list/${k}`} data-testid={`${testid}-${k}`}>
        {t(`list.link.${k}` as Key)}
      </ListRow>
    </li>
  ))
}
