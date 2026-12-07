/** The JLPT level each kanji is taught at, read once from the merged kanji lists in src/data/kanji. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Level } from '../../src/data/schema.ts'
import { DATA } from './paths.ts'

let cache: Map<string, Level> | undefined

export function kanjiLevels(): ReadonlyMap<string, Level> {
  if (cache) return cache
  cache = new Map()
  // Easiest level first, so a kanji listed twice keeps its easier level.
  for (const level of LEVELS) {
    const file = join(DATA, 'kanji', `${level.toLowerCase()}.json`)
    if (!existsSync(file)) continue
    const data = JSON.parse(readFileSync(file, 'utf8')) as { kanji: { char: string }[] }
    for (const k of data.kanji) if (!cache.has(k.char)) cache.set(k.char, level)
  }
  return cache
}

const KANJI = /[㐀-䶿一-鿿々]/g

/**
 * Kanji in `text` that a learner at `level` has not been taught: listed at a harder level, or
 * not listed at all. 々 repeats the kanji before it, so it is judged with that kanji.
 */
export function kanjiAboveLevel(text: string, level: Level, levels: ReadonlyMap<string, Level> = kanjiLevels()): string[] {
  const rank = LEVELS.indexOf(level)
  const above = new Set<string>()
  let prev = ''
  for (const ch of text.match(KANJI) ?? []) {
    const c = ch === '々' ? prev : ch
    prev = c
    if (!c) continue
    const at = levels.get(c)
    if (at === undefined || LEVELS.indexOf(at) > rank) above.add(c)
  }
  return [...above]
}
