/**
 * content/vocab/old.json: words of the old lists that people no longer say, or avoid (word id → what they say now).
 * They keep their ids and are shown on an optional list per level (src/data/old, the page /level/<level>/old).
 */
import { join } from 'node:path'
import type { Localized } from '../../src/data/schema.ts'
import { CONTENT, existsSync, readJson } from './paths.ts'

export interface OldWordEntry {
  /** What people say now, with furigana; empty when the thing itself is gone. */
  now: string[]
  /** One sentence: why it is on the list. */
  note: Localized
  /**
   * A new word that takes its place in the lesson. Never a word that has a lesson already: it would leave a gap there,
   * and every word after it would move to another lesson.
   */
  by?: string
}

export const OLD_FILE = join(CONTENT, 'vocab', 'old.json')

export function readOldWords(): Record<string, OldWordEntry> {
  return existsSync(OLD_FILE) ? readJson<Record<string, OldWordEntry>>(OLD_FILE) : {}
}
