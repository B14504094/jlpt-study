/**
 * Kanji lessons: ten kanji each, in the order of content/kanji/<level>/notes.json. Kanji that no word in the app uses
 * (mostly for names: 藤, 浩) come after all the others, in optional lessons of their own (`extra`): no step of the
 * study path covers them.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS } from '../../src/data/schema.ts'
import { CONTENT, lower, readJson } from './paths.ts'

export const KANJI_LESSON_SIZE = 10

export interface PlacedKanji<T> {
  kanji: T
  lesson: number
  extra?: true
}

/**
 * Kanji whose first word came after the lessons were numbered (准: 准教授). They close the last lesson of the path, so
 * that no other kanji changes its lesson under saved progress. Add a kanji here when a new word brings one in.
 */
export const LATE: readonly string[] = ['准', '紋']

const lessonsOf = (n: number) => Math.max(1, Math.round(n / KANJI_LESSON_SIZE))

/** The kanji with their lessons, in lesson order. `used`: every character of the app's words. */
export function kanjiLayout<T extends { char: string }>(kanji: readonly T[], used: ReadonlySet<string>): PlacedKanji<T>[] {
  const inWords = kanji.filter((k) => used.has(k.char))
  const main = [...inWords.filter((k) => !LATE.includes(k.char)), ...inWords.filter((k) => LATE.includes(k.char))]
  const extra = kanji.filter((k) => !used.has(k.char))
  const place = (i: number, n: number) => Math.min(Math.floor(i / KANJI_LESSON_SIZE) + 1, lessonsOf(n))
  const before = main.length ? lessonsOf(main.length) : 0
  return [
    ...main.map((k, i) => ({ kanji: k, lesson: place(i, main.length) })),
    ...extra.map((k, i) => ({ kanji: k, lesson: before + place(i, extra.length), extra: true as const })),
  ]
}

/** Every character used to write a word of any level. */
export function wordChars(): Set<string> {
  return new Set(
    LEVELS.flatMap((l) => {
      const f = join(CONTENT, 'vocab', lower(l), 'base.json')
      return existsSync(f) ? readJson<{ word: string }[]>(f).flatMap((w) => [...w.word]) : []
    }),
  )
}

/** The last lesson on the study path: every lesson but the optional ones. */
export const mainLessons = (kanji: readonly { lesson: number; extra?: true }[]): number => kanji.reduce((m, k) => (k.extra ? m : Math.max(m, k.lesson)), 0)
