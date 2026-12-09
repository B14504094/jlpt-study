/** A message in both languages, for text built by a question generator (shown later in either language). */
import type { Localized } from '../data/schema.ts'
import { translate, type Key } from './index.ts'

type BothVars = Record<string, string | number | Localized>

const pickVars = (vars: BothVars | undefined, lang: 'en' | 'zhHant') =>
  vars && Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === 'object' ? v[lang] : v]))

/** `vars` may themselves be in both languages (a category name, a form name). */
export function both(key: Key, vars?: BothVars): Localized {
  return { en: translate('en', key, pickVars(vars, 'en')), zhHant: translate('zh-Hant', key, pickVars(vars, 'zhHant')) }
}
