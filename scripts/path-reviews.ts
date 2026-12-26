/**
 * npm run data:reviews -- <level>
 *
 * (Re)places the review steps of content/path/<level>.json: one after every 8–10 steps, at the end of a stage
 * where one falls in that range, otherwise after the 9th step, and one before the exam stage when at least
 * three steps are left. Each review quizzes the steps since the previous one (lib/customQuiz.ts reviewConfig).
 * REVIEW_AFTER names steps a review must follow, because what comes next needs a rest before it.
 * Run it after moving steps, then `npm run data:merge -- <level>`.
 */
import { join } from 'node:path'
import type { Level, PathFile, PathStep } from '../src/data/schema.ts'
import { pathStepKey } from '../src/lib/path.ts'
import { CONTENT, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import { REVIEW_GAP } from './lib/pathCoverage.ts'

/** The passive and its lesson, then words and a review, then the causative: too many new forms to take at once. */
const REVIEW_AFTER: Partial<Record<Level, readonly string[]>> = { N4: ['grammar:8'] }

/** The path with its reviews placed afresh. */
export function placeReviews(path: PathFile): PathFile {
  const exam = path.stages.findIndex((s) => s.steps.some((x) => x.kind === 'checkpoint'))
  let count = 0
  let n = 0
  const review = (): PathStep => ({ kind: 'review', n: ++n })
  const pinned = new Set(REVIEW_AFTER[path.level] ?? [])
  /** How many of these steps lead up to one a review must follow. */
  const toPinned = (steps: readonly PathStep[] = []) => steps.filter((x) => x.kind !== 'review').findIndex((x) => pinned.has(pathStepKey(x))) + 1 || Infinity
  const stages = path.stages.map((stage, si) => {
    const steps = stage.steps.filter((x) => x.kind !== 'review')
    if (si === exam) return { ...stage, steps }
    const out: PathStep[] = []
    steps.forEach((step, i) => {
      out.push(step)
      count++
      const left = steps.length - 1 - i
      // Mid-stage only when the stage would not end within the allowed run.
      if (pinned.has(pathStepKey(step)) || (count >= REVIEW_GAP.max - 1 && left > 0 && count + left > REVIEW_GAP.max && count + toPinned(steps.slice(i + 1)) > REVIEW_GAP.max)) {
        out.push(review())
        count = 0
      }
    })
    const lastContent = si === exam - 1
    if ((count >= 8 && count + toPinned(path.stages[si + 1]?.steps) > REVIEW_GAP.max) || (lastContent && count >= REVIEW_GAP.min)) {
      out.push(review())
      count = 0
    }
    return { ...stage, steps: out }
  })
  return { ...path, stages }
}

if (process.argv[1]?.endsWith('path-reviews.ts')) {
  const level: Level = parseLevel(process.argv[2])
  const file = join(CONTENT, 'path', `${lower(level)}.json`)
  const path = placeReviews(readJson<PathFile>(file))
  writeJson(file, path)
  const steps = path.stages.flatMap((s) => s.steps)
  console.log(`${level}: ${steps.length} steps, ${steps.filter((s) => s.kind === 'review').length} reviews → ${file}`)
}
