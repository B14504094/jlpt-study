/**
 * The judged options of each lesson, in their own files: loaded only to practise or test the lesson, never by a
 * list, a lesson page or Search (an N1 word lesson's options are about half the size of its words).
 *
 * Loading puts each item's options on the item itself (`checked`), which every page shares, so the generators find
 * them wherever the item came from. What a page has to load is in src/lib/optionScope.ts.
 *
 * The written questions of a lesson (src/lib/drills.ts) are in the same file.
 */
import { lessonData } from 'virtual:lesson-data'
import { NO_EXTRA, type KanjiExtra, type LessonExtra } from '../lib/extra.ts'
import { optionKind, type OptionItem } from '../lib/optionScope.ts'
import { positionIn } from '../lib/practiceGen.ts'
import { SPEED_MIN_ITEMS } from '../lib/speedRound.ts'
import { levelOfId, loadGrammarPoint, loadLevel, loadSavedWords, loadWordsUnder, type LevelData } from './index.ts'
import { lessonsOf, loadLesson, loadLevelFile } from './packs.ts'
import type { Drill, GrammarPoint, Kanji, KanjiWordRest, Level, VocabItem } from './schema.ts'

type OptionFile = Readonly<Record<string, OptionItem['checked']>> & {
  readonly drills?: readonly Drill[]
  /** The words and points of other lessons that `drills` are about. */
  readonly others?: readonly (VocabItem | GrammarPoint)[]
  /** More sentences for its items, and a short talk (src/lib/extra.ts). */
  readonly extra?: LessonExtra
  /** Grammar: the verbs its sentences are rewritten with, of any level. */
  readonly verbs?: readonly VocabItem[]
  /** Kanji: what questions use of the words under them. */
  readonly words?: Readonly<Record<string, KanjiWordRest>>
}
/** A kanji lesson's file has other words and sentences in `extra` than a lesson of words (scripts/lib/kanjiExtra.ts). */
type KanjiOptionFile = Omit<OptionFile, 'extra'> & { readonly extra?: KanjiExtra }
const optionFile = (kind: 'vocab' | 'grammar' | 'kanji', level: Level, lesson: number) => loadLesson<OptionFile>(`${kind}-options`, level, lesson, {})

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

/** What a speed round draws on (`speedItems`): the lesson, and as many of the lessons taught before it as it takes. */
export async function loadSpeed(level: Level, kind: 'vocab' | 'kanji', lesson: number): Promise<LevelData> {
  const load = (lessons: readonly number[]) => loadLevel(level, kind === 'vocab' ? { vocab: lessons, path: true } : { kanji: lessons, path: true })
  let data = await load([lesson])
  const at = (n: number) => positionIn(data.path, `${kind}:${n}`)
  const earlier = lessonsOf(kind, level)
    .filter((n) => n !== lesson && at(n) < at(lesson))
    .sort((a, b) => at(b) - at(a))
  for (let n = 1; data[kind].length < SPEED_MIN_ITEMS && n <= earlier.length; n++) data = await load([lesson, ...earlier.slice(0, n)])
  return data
}

/**
 * The words under these kanji, for questions on the kanji: only what such a question uses of a word, from the kanji's own
 * files. (They are no cards: a card is made from the word's own lesson.)
 */
export async function loadKanjiWords(kanji: readonly Kanji[]): Promise<Map<string, VocabItem>> {
  const lessons = new Map(kanji.map((k) => [`${k.level}/${k.lesson}`, k]))
  const [short, files] = await Promise.all([loadWordsUnder(kanji), Promise.all([...lessons.values()].map((k) => optionFile('kanji', k.level, k.lesson)))])
  const out = new Map<string, VocabItem>()
  for (const f of files)
    for (const [id, rest] of Object.entries(f.words ?? {})) {
      const word = short.get(id)
      if (word || rest.word) out.set(id, { ...word, ...rest } as VocabItem)
    }
  // What a version before the packs saved has no words there: they come from their own lessons (those that were found
  // there just now, for `short`).
  if (files.some((f) => !f.words)) {
    const words = await loadSavedWords([...new Set(kanji.flatMap((k) => k.compounds))].filter((id) => short.has(id) && !out.has(id)))
    await Promise.all(words.map((v) => loadOptions([v]).catch(() => {})))
    for (const v of words) out.set(v.id, v)
  }
  // The word of a missing-kanji question only has to be there: the question has its text itself.
  for (const [id, word] of short) if (!out.has(id)) out.set(id, word as VocabItem)
  return out
}

/**
 * More words and sentences for the practice of these kanji lessons. None in a copy that was saved before there were any:
 * its practice has the words on the kanji pages only.
 */
export async function loadKanjiExtra(level: Level, lessons: readonly number[]): Promise<KanjiExtra | undefined> {
  const files = (await Promise.all(lessons.map((l) => optionFile('kanji', level, l)))) as unknown as KanjiOptionFile[]
  const all = files.flatMap((f) => f.extra ?? [])
  if (all.length < files.length) return undefined
  // Two lessons may share a word, and so its sentences.
  const once = <T extends { id: string }>(xs: readonly T[]) => [...new Map([...xs].reverse().map((x) => [x.id, x])).values()].reverse()
  return { words: once(all.flatMap((x) => x.words)), sentences: once(all.flatMap((x) => x.sentences)), later: Object.assign({}, ...all.map((x) => x.later)) }
}

/** What the questions of a lesson need beside its own items: its written questions, what those are about, and the verbs. */
export interface LessonExtras {
  drills: readonly Drill[]
  words: readonly VocabItem[]
  points: readonly GrammarPoint[]
  /** The verbs that the lesson's sentences are rewritten with. */
  verbs: readonly VocabItem[]
  extra: LessonExtra
}

/** For a lesson by its step (`vocab:3`). Fails when the file does not load. */
export async function loadExtras(level: Level, step: string): Promise<LessonExtras> {
  const [kind, lesson] = step.split(':')
  const file: OptionFile = kind === 'vocab' || kind === 'grammar' ? await optionFile(kind, level, Number(lesson)) : {}
  let others = file.others ?? []
  if (file.drills && !file.others) {
    // (Not in what a version before the packs saved: there they come from their own lessons.)
    const ids = [...new Set(file.drills.map((d) => d.items[0]))]
    others = (await Promise.all([loadSavedWords(ids.filter((id) => optionKind(id) === 'vocab')), Promise.all(ids.filter((id) => optionKind(id) === 'grammar').map(loadGrammarPoint))])).flat().filter((x) => x !== undefined)
  }
  return {
    drills: file.drills ?? [],
    words: others.filter((x): x is VocabItem => optionKind(x.id) === 'vocab'),
    points: others.filter((x): x is GrammarPoint => optionKind(x.id) === 'grammar'),
    verbs: file.verbs ?? [],
    extra: file.extra ?? NO_EXTRA,
  }
}

/** The written questions of a lesson; none when the file does not load. */
const loadDrills = (level: Level, step: string): Promise<readonly Drill[]> =>
  loadExtras(level, step).then(
    (x) => x.drills,
    () => [],
  )

const stepFiles = new Map<Level, Promise<Readonly<Record<string, readonly string[]>>>>()
const stepsAt = (level: Level) => {
  let p = stepFiles.get(level)
  if (!p) stepFiles.set(level, (p = loadLevelFile('drill-steps', level, lessonData.drillSteps[level.toLowerCase() as keyof typeof lessonData.drillSteps])))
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
