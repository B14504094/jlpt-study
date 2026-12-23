/** The text a study path writes: each stage has a line (`sheet` in content/path), and each of its steps writes some of the characters. */
import type { PathFile } from '../data/schema.ts'
import { stripFurigana } from './furigana.ts'
import { stepState, type PathInput, type PathPosition } from './path.ts'

/** What stands in a square: ink, lighter ink (the step was skipped), the step to do now, or nothing yet. */
export type Ink = 'done' | 'skipped' | 'now' | 'todo'

/** The step (0…n−1) that writes each of m characters: in order, as evenly as they divide. Every step writes one when m ≥ n. */
export function share(m: number, n: number): number[] {
  const out: number[] = []
  for (let k = 0; k < n; k++) for (let c = Math.floor((k * m) / n); c < Math.floor(((k + 1) * m) / n); c++) out.push(k)
  return out
}

/** The state of each step of a stage. */
export function stageInks(stage: PathFile['stages'][number], input: PathInput, current?: number): Ink[] {
  return stage.steps.map((step, i) => {
    if (i === current) return 'now'
    const s = stepState(step, input)
    return s.complete ? (s.skipped ? 'skipped' : 'done') : 'todo'
  })
}

export interface SheetLine {
  /** Furigana markup. */
  text: string
  inks: Ink[]
}

/** The lines of the whole path. */
export const sheetLines = (path: PathFile, input: PathInput, next?: PathPosition): SheetLine[] =>
  path.stages.map((stage, i) => ({ text: stage.sheet, inks: stageInks(stage, input, next?.stage === i ? next.step : undefined) }))

const written = (ink: Ink) => ink === 'done' || ink === 'skipped'

/** What can be read of a line so far (for screen readers). */
export function writtenText({ text, inks }: SheetLine): string {
  const chars = [...stripFurigana(text)]
  const step = share(chars.length, inks.length)
  return chars.map((c, i) => (written(inks[step[i]]) ? c : '…')).join('').replace(/…+/g, '…')
}
