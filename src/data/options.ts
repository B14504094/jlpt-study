/**
 * The judged options of each lesson, in their own small files: loaded only to practise or test the lesson, never by a
 * list, a lesson page or Search (an N1 word lesson's options are about half the size of its words).
 *
 * Loading puts each item's options on the item itself (`checked`), which every page shares, so the generators find
 * them wherever the item came from. What a page has to load is in src/lib/optionScope.ts.
 *
 * The written questions of a lesson (src/lib/drills.ts) are in the same file.
 */
import { lessonData } from 'virtual:lesson-data'
import { optionKind, type OptionItem } from '../lib/optionScope.ts'
import { levelOfId } from './index.ts'
import type { Drill, Level } from './schema.ts'

type Kind = keyof typeof lessonData.options
type OptionFile = Readonly<Record<string, OptionItem['checked']>> & { readonly drills?: readonly Drill[] }

const files = new Map<string, Promise<OptionFile>>()
function optionFile(kind: Kind, level: Level, lesson: number): Promise<OptionFile> {
  const key = `${kind}/${level}/${lesson}`
  let p = files.get(key)
  if (!p) {
    const loaders = lessonData.options[kind][level.toLowerCase() as keyof (typeof lessonData.options)[Kind]] as Record<number, (() => Promise<OptionFile>) | undefined>
    p = loaders[lesson]?.() ?? Promise.resolve({})
    files.set(key, p)
    // A failed load is tried again next time.
    p.catch(() => files.delete(key))
  }
  return p
}

/** Load the options of these items (their lessons' files) and put them on the items. Fails when a file does not load. */
export async function loadOptions(items: readonly OptionItem[]): Promise<void> {
  const lessons = new Map<string, OptionItem[]>()
  for (const x of items) {
    const key = `${optionKind(x.id)}/${x.level}/${x.lesson}`
    const list = lessons.get(key)
    if (list) list.push(x)
    else lessons.set(key, [x])
  }
  await Promise.all(
    [...lessons.values()].map(async (list) => {
      const [{ id, level, lesson }] = list
      const file = await optionFile(optionKind(id), level, lesson)
      for (const x of list) if (file[x.id]) (x as { checked?: unknown }).checked = file[x.id]
    }),
  )
}

/** The written questions of a lesson; none when the file does not load. */
export async function loadDrills(level: Level, step: string): Promise<readonly Drill[]> {
  const [kind, lesson] = step.split(':')
  if (kind !== 'vocab' && kind !== 'grammar') return []
  return optionFile(kind, level, Number(lesson)).then(
    (f) => f.drills ?? [],
    () => [],
  )
}

const stepFiles = new Map<Level, Promise<Readonly<Record<string, readonly string[]>>>>()
const stepsAt = (level: Level) => {
  let p = stepFiles.get(level)
  if (!p) stepFiles.set(level, (p = lessonData.drillSteps[level.toLowerCase() as keyof typeof lessonData.drillSteps]()))
  p.catch(() => stepFiles.delete(level))
  return p.catch(() => ({}) as Record<string, string[]>)
}

/**
 * Written questions about these items, by item, from the lessons the learner has studied. At most `most` lessons are
 * looked in, those of the first items first.
 */
export async function loadDrillsOf(ids: readonly string[], studied: (level: Level, step: string) => boolean, most = 6): Promise<Map<string, Drill[]>> {
  const levels = [...new Set(ids.map(levelOfId))]
  const steps = new Map(await Promise.all(levels.map(async (l) => [l, await stepsAt(l)] as const)))
  const wanted = new Map<string, { level: Level; step: string }>()
  for (const id of ids) {
    const level = levelOfId(id)
    for (const step of steps.get(level)?.[id] ?? []) if (wanted.size < most && studied(level, step)) wanted.set(`${level}:${step}`, { level, step })
  }
  const out = new Map<string, Drill[]>()
  const asked = new Set(ids)
  for (const d of (await Promise.all([...wanted.values()].map((x) => loadDrills(x.level, x.step)))).flat())
    if (asked.has(d.items[0])) out.set(d.items[0], [...(out.get(d.items[0]) ?? []), d])
  return out
}
