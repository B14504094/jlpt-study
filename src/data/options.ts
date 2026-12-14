/**
 * The judged options of each lesson, in their own small files: loaded only to practise or test the lesson, never by a
 * list, a lesson page or Search (an N1 word lesson's options are about half the size of its words).
 *
 * Loading puts each item's options on the item itself (`checked`), which every page shares, so the generators find
 * them wherever the item came from. What a page has to load is in src/lib/optionScope.ts.
 */
import { lessonData } from 'virtual:lesson-data'
import { optionKind, type OptionItem } from '../lib/optionScope.ts'
import type { Level } from './schema.ts'

type Kind = keyof typeof lessonData.options
type OptionFile = Readonly<Record<string, OptionItem['checked']>>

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
