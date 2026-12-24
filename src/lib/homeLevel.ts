/** Which level Home shows: the one the learner is studying, not the hardest one that is open. */
import { hasContent, levelInfo } from '../data/index.ts'
import { LEVELS, type Level } from '../data/schema.ts'
import type { ProgressState } from '../store/progress.ts'

/**
 * The level of the lesson or path step studied last; before the first one, the highest level a checkpoint or the placement
 * test opened, or N5. (The setting that opens all levels is not asked: it opens them, and the learner stays where they are.)
 */
export function homeLevel({ last, unlocked }: Pick<ProgressState, 'last' | 'unlocked'>): Level | undefined {
  const earned = [...LEVELS].reverse().filter((l) => l === 'N5' || unlocked.includes(l))
  return [...(last ? [last] : []), ...earned].find((l) => hasContent(l) && levelInfo(l).path > 0)
}
