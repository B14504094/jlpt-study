/**
 * Keeps the day on which each study-path step is finished (lib/stepDays.ts). It can only be seen with the outline of the
 * level, so it starts when Home or a path has loaded one, and goes on while the learner is on other pages. What is finished
 * without it is noticed the next time.
 */
import type { LevelOutline } from '../data/index.ts'
import type { Level } from '../data/schema.ts'
import { CARRY_REVIEWS_KEY } from '../data/movedIds.ts'
import { pathInput } from '../lib/path.ts'
import { readerPath } from '../lib/readerPath.ts'
import { newStepDays } from '../lib/stepDays.ts'
import { useProgress } from './progress.ts'
import { useSettings } from './settings.ts'

const outlines = new Map<Level, LevelOutline>()
let timer: ReturnType<typeof setTimeout> | undefined

function found(outline: LevelOutline) {
  const s = useProgress.getState()
  // Reviews that came after the learner had passed them are settled first (pages/Path.tsx).
  if (!outline.path || CARRY_REVIEWS_KEY(outline.level) in s.done) return undefined
  const checkpoint = s.checkpoints[outline.level]
  const input = pathInput(outline, { ...s, passed: checkpoint?.passed ?? false })
  return newStepDays(readerPath(outline.path, useSettings.getState().reader), input, s.stepDays, { days: s.days, checkpointAt: checkpoint?.at })
}

function look() {
  clearTimeout(timer)
  timer = undefined
  for (const outline of outlines.values()) {
    if (!found(outline)) continue
    // Another tab may have saved since: what it saved is read first, and only the days are added to it.
    void useProgress.persist.rehydrate()
    const add = found(outline)
    if (add) useProgress.getState().keepStepDays(add)
  }
}

/** Not while the learner answers one question after the other, and only in the tab they are using. */
function later() {
  if (document.visibilityState === 'hidden') return
  clearTimeout(timer)
  timer = setTimeout(look, 600)
}

export function watchSteps(outline: LevelOutline) {
  const first = !outlines.size
  outlines.set(outline.level, outline)
  look()
  if (!first) return
  useProgress.subscribe((s, before) => {
    if (s.cards !== before.cards || s.done !== before.done || s.checkpoints !== before.checkpoints) later()
  })
  // The page is left before that: at once.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) look()
  })
}
