/**
 * The kanji steps merged on the path of readers of Chinese (src/lib/readerPath.ts), kept in
 * content/path/reader.json as runs of lessons per level ({"N5": [[1, 2], [3, 4]]}): every lesson of a run but the
 * last gets `readWith` the next one. Written by npm run data:reader-path; applied by the merge.
 */
import type { Level, PathFile } from '../../src/data/schema.ts'

export type ReaderRuns = Partial<Record<Level, number[][]>>

export function applyReaderRuns(path: PathFile, runs: readonly (readonly number[])[] = []): PathFile {
  const next = new Map<number, number>()
  for (const run of runs) for (let i = 0; i + 1 < run.length; i++) next.set(run[i], run[i + 1])
  return {
    ...path,
    stages: path.stages.map((st) => ({
      ...st,
      steps: st.steps.map((s) => {
        if (s.kind !== 'kanji') return s
        const { readWith: _old, ...rest } = s
        const to = next.get(s.lesson)
        return to ? { ...rest, readWith: to } : rest
      }),
    })),
  }
}
