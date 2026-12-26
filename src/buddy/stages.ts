/** Which stages of the path are finished, by the progress that is saved anyway: for the sticker book and for a small celebration. */
import { loadPathSteps } from '../data/index.ts'
import type { Level, Localized, PathFile } from '../data/schema.ts'
import { pathInput, stepState } from '../lib/path.ts'
import { readerPath } from '../lib/readerPath.ts'
import { useBuddy } from '../store/buddy.ts'
import { loadPlace } from '../store/movedPath.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'

export interface StageState {
  id: string
  title: Localized
  /** Every step of it is finished or skipped, as the path shows it. */
  done: boolean
}

/** Whether anything of a level was studied: if not, none of its stages is finished, and its lists need not be loaded. */
function touched(level: Level): boolean {
  const { cards, done, checkpoints, skipped } = useProgress.getState()
  const code = level.toLowerCase()
  return !!checkpoints[level] || Object.keys(cards).some((k) => k.startsWith(code)) || Object.keys(done).some((k) => k === 'kana' || k.startsWith(code) || k.includes(level)) || Object.keys(skipped).some((k) => k.startsWith(level))
}

export async function stagesOf(level: Level): Promise<StageState[]> {
  const state = (stage: PathFile['stages'][number], done: boolean): StageState => ({ id: stage.id, title: stage.title, done })
  if (!touched(level)) return ((await loadPathSteps(level)).path?.stages ?? []).map((s) => state(s, false))
  const data = await loadPlace(level)
  if (!data.path) return []
  const saved = useProgress.getState()
  const input = pathInput(data, { ...saved, passed: saved.checkpoints[level]?.passed ?? false })
  return readerPath(data.path, useSettings.getState().reader).stages.map((s) => state(s, s.steps.length > 0 && s.steps.every((step) => stepState(step, input).complete)))
}

/**
 * Whether a stage was finished since the buddy last looked; `noted` remembers it, once that was shown. The first look at a
 * level finds what was finished before, and that is no news. `all`: with it the whole level is finished.
 */
export async function newStage(level: Level): Promise<{ is: boolean; all: boolean; noted: () => void }> {
  const stages = await stagesOf(level)
  const done = stages.filter((s) => s.done).map((s) => s.id)
  const known = useBuddy.getState().seen[level]
  const noted = () => useBuddy.setState((s) => ({ seen: { ...s.seen, [level]: [...new Set([...(s.seen[level] ?? []), ...done])] } }))
  if (!known) noted()
  return { is: !!known && done.some((id) => !known.includes(id)), all: done.length === stages.length, noted }
}
