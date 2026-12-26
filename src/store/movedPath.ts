/**
 * Carries the learner's place at a level over to the path as it is now (lib/movedPath.ts), once, before anything of it is
 * shown. That code and the old paths are only loaded for a learner whose save is from before the path changed.
 */
import { loadOutline, useLoad, type LevelOutline, type Loadable } from '../data/index.ts'
import { movedMarker } from '../data/movedIds.ts'
import type { Level } from '../data/schema.ts'
import { useProgress } from './progress.ts'
import { useSettings } from './settings.ts'

export async function settleMoved(outline: LevelOutline): Promise<void> {
  if (!movedMarker(useProgress.getState().done, outline.level)) return
  const { settlePath } = await import('../lib/movedPath.ts')
  const settled = settlePath(outline, useSettings.getState().reader, useProgress.getState())
  if (settled) useProgress.setState(settled)
}

/** The outline of a level for a page that shows the learner's steps. */
export async function loadPlace(level: Level): Promise<LevelOutline> {
  const outline = await loadOutline(level)
  // (The code did not come, on a bad connection: the page shows what it can, and it is tried again the next time.)
  await settleMoved(outline).catch(() => {})
  return outline
}

export function usePlace(level: Level | undefined): Loadable<LevelOutline> {
  return useLoad(level, () => loadPlace(level!))
}
