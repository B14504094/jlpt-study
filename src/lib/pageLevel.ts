import { hasContent } from '../data/index.ts'
import type { Level } from '../data/schema.ts'

/** The level named in a page's address, if any. */
export function levelInAddress(pathname: string, search: string): Level | undefined {
  const fromPath = /\/(?:level|path|guide|mock|checkpoint|practice|speed)\/(N[1-5])\b/.exec(pathname)?.[1]
  const fromQuery = /[?&]level=(N[1-5])\b/.exec(search)?.[1]
  const fromId = /\/(?:grammar|kanji|word|reading|listening)\/(n[1-5])-/.exec(pathname)?.[1]?.toUpperCase()
  const level = (fromPath ?? fromQuery ?? fromId) as Level | undefined
  return level && hasContent(level) ? level : undefined
}
