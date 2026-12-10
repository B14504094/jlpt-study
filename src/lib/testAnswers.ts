/**
 * Answers in Test mode, where nothing is checked until the end: a choice (its index), typed text, the order of
 * tapped tiles or picked parts ("2,0,1"), or for handwriting the slips made ("0" is a clean trace).
 */
import { partsCorrect } from './kanjiPractice.ts'
import { buildCorrect, checkTyped } from './practiceGen.ts'
import type { BuildQuestion, McQuestion, OrderQuestion, PartsQuestion, SpotQuestion, TypeQuestion, WriteQuestion } from './types.ts'

export type TestAnswer = number | string | null

/** The kinds a test can ask: every kind but flash cards and the two games. */
export type TestQuestion = McQuestion | OrderQuestion | SpotQuestion | TypeQuestion | BuildQuestion | PartsQuestion | WriteQuestion

const TESTABLE = new Set(['mc', 'order', 'spot', 'type', 'build', 'parts', 'write'])
export const isTestable = (q: { kind: string }): q is TestQuestion => TESTABLE.has(q.kind)

/** Tile or part numbers from their saved form ("2,0,1"). */
export const indexesOf = (a: string): number[] => (a ? a.split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 0) : [])

/** Right or wrong; null when not answered. */
export function gradeAnswer(q: TestQuestion, a: TestAnswer): boolean | null {
  if (a === null || a === '') return null
  switch (q.kind) {
    case 'mc':
    case 'order':
    case 'spot':
      return a === q.answer
    case 'type':
      return typeof a === 'string' && checkTyped(q, a)
    case 'build':
      return typeof a === 'string' && buildCorrect(q, indexesOf(a))
    case 'parts':
      return typeof a === 'string' && partsCorrect(q, indexesOf(a))
    case 'write':
      // Traced without a slip.
      return a === '0'
  }
}
