import { useCallback, useEffect, useState } from 'react'
import type { FoldedKanji, FoldedLevel } from '../lib/foldedKanji.ts'
import { importFile, needsNewPage } from '../lib/loadFile.ts'
import { putPlainBack } from '../lib/plainExample.ts'
import { prepareIndex, type SearchDoc, type SearchIndex } from '../lib/search.ts'
import { lessonData } from 'virtual:lesson-data'
import { lessonsOf, loadLesson, loadLevelFile, loadVerbs } from './packs.ts'
import manifestJson from './manifest.json'
import topicIndexJson from './topics.json'
import {
  LEVELS,
  OLD_LESSON,
  TOPICS,
  type CheckpointData,
  type FalseFriend,
  type GrammarPoint,
  type Guide,
  type Kanji,
  type KanjiWord,
  type KanaNotes,
  type Level,
  type ListeningFile,
  type ListeningItem,
  type Localized,
  type Manifest,
  type MockTexts,
  type MoreTexts,
  type OldWord,
  type PathFile,
  type ReadingFile,
  type StrokeFile,
  type TextSet,
  type TopicFile,
  type TopicId,
  type TopicIndex,
  type VocabItem,
} from './schema.ts'
import type { Reader } from '../lib/readerPath.ts'
import { topicFits } from '../lib/topicReader.ts'

/** Counts per level, bundled with the app shell so the home page needs no lesson data. */
export const manifest = manifestJson as unknown as Manifest
/** Titles of the topic pages and the levels that teach them (small, bundled). */
export const topicIndex = topicIndexJson as TopicIndex

// Vocabulary, grammar and kanji come in packs of several lessons (scripts/vite-lesson-data.ts, ./packs.ts), so a
// lesson or word page does not wait for the whole level (1.3 MB gzip at N1). The other files are
// one lazy chunk per level and type.
const checkpointFiles = import.meta.glob<CheckpointData>('./checkpoint/*.json', { import: 'default' })
const readingFiles = import.meta.glob<ReadingFile>('./reading/*.json', { import: 'default' })
const listeningFiles = import.meta.glob<ListeningFile>('./listening/*.json', { import: 'default' })
// Texts that only mock exams show, and extra practice (content/texts): nothing but the pages for them loads these.
const mockFiles = import.meta.glob<MockTexts>('./mock/*.json', { import: 'default' })
const moreFiles = import.meta.glob<MoreTexts>('./more/*.json', { import: 'default' })
const pathFiles = import.meta.glob<PathFile>('./path/*.json', { import: 'default' })
const topicFiles = import.meta.glob<TopicFile>('./topics/*.json', { import: 'default' })

/** The words people no longer say. A learner who met one keeps its card, but it is not due, missed or practised. */
const oldWordIds = manifest.levels.flatMap((l) => l.oldWords)
/** … and the topic questions that this reader is not asked (lib/topicReader.ts), for whoever met one before or changed the profile. */
const gone = {
  chinese: new Set([...oldWordIds, ...manifest.levels.flatMap((l) => l.notAsked.chinese)]),
  other: new Set([...oldWordIds, ...manifest.levels.flatMap((l) => l.notAsked.other)]),
}
/** The items that are kept but no longer asked. */
export const goneIds = (reader: Reader | undefined): ReadonlySet<string> => gone[reader ?? 'other']

type Code = keyof typeof lessonData.outline
const codeOf = (level: Level) => level.toLowerCase() as Code

/**
 * What a level page and the study path need: every item's id, lesson and headword, without the
 * meanings, examples and notes (about 5 % of the level's size).
 */
export interface LevelOutline {
  level: Level
  vocab: Pick<VocabItem, 'id' | 'lesson' | 'word'>[]
  /** The words people no longer say, which are in no lesson. */
  old: string[]
  grammar: Pick<GrammarPoint, 'id' | 'lesson' | 'pattern' | 'meaning'>[]
  grammarLessons: { lesson: number; title: Localized }[]
  /** `tags` only where a kanji has any. */
  kanji: (Pick<Kanji, 'id' | 'lesson' | 'char'> & { tags?: Kanji['tags'] })[]
  falseFriends: FalseFriend[]
  reading: {
    passages: Pick<ReadingFile['passages'][number], 'id' | 'format' | 'title'>[]
    cloze: Pick<ReadingFile['cloze'][number], 'id' | 'title'>[]
  } | null
  listening: Pick<ListeningItem, 'id' | 'format' | 'title'>[]
  path: PathFile | null
}

/** A level, or the lessons of it that a page asked for (LevelScope): the rest is missing or empty. */
export interface LevelData {
  level: Level
  vocab: VocabItem[]
  grammar: GrammarPoint[]
  checkpoint: CheckpointData | null
  vocabById: Map<string, VocabItem>
  grammarById: Map<string, GrammarPoint>
  kanji: Kanji[]
  kanjiById: Map<string, Kanji>
  reading: ReadingFile | null
  listening: ListeningItem[]
  /** The texts that only mock exams show, one set for each exam. */
  exams?: TextSet[]
  /** Extra practice beside the study path. */
  more?: TextSet | null
  path: PathFile | null
}

/** Lessons by number, or all of them. */
export type Lessons = 'all' | Iterable<number>
/** What a page needs of a level. A practice session of one lesson loads that lesson's files, not the 45 of its level. */
export interface LevelScope {
  vocab?: Lessons
  grammar?: Lessons
  kanji?: Lessons
  /** The verbs and adjectives of every lesson (conjugation). */
  verbs?: boolean
  path?: boolean
  checkpoint?: boolean
  reading?: boolean
  listening?: boolean
  /** What only a mock exam takes: its own texts, and the extra practice. */
  exams?: boolean
}

export function levelInfo(level: Level) {
  return manifest.levels.find((l) => l.level === level)!
}

/** The name of a vocabulary lesson that is shown by name instead of number (N5's greetings). */
export function vocabLessonName(level: Level, lesson: number): Localized | undefined {
  return levelInfo(level).vocabNames?.[String(lesson)]
}

/** Vocabulary lesson numbers for a list: the first named lesson (it opens the path), the numbered ones, the other named ones. */
export function vocabLessonOrder(level: Level): number[] {
  const all = Array.from({ length: levelInfo(level).vocabLessons }, (_, i) => i + 1)
  const named = all.filter((n) => vocabLessonName(level, n))
  return [...named.slice(0, 1), ...all.filter((n) => !named.includes(n)), ...named.slice(1)]
}

export function hasContent(level: Level): boolean {
  const info = levelInfo(level)
  return info.vocab > 0 || info.grammar > 0
}

export const availableLevels: Level[] = LEVELS.filter(hasContent)

export function parseLevelParam(value: string | undefined): Level | undefined {
  const up = (value ?? '').toUpperCase()
  return (LEVELS as readonly string[]).includes(up) ? (up as Level) : undefined
}

export function levelOfId(id: string): Level {
  return id.slice(0, 2).toUpperCase() as Level
}

export function parseTopicParam(value: string | undefined): TopicId | undefined {
  return (TOPICS as readonly string[]).includes(value ?? '') ? (value as TopicId) : undefined
}

/** Topics that have a page at this level, for this reader. */
export function topicsAt(level: Level, reader: Reader): TopicIndex {
  const counts = levelInfo(level).topics
  return topicIndex.filter((t) => topicFits(t, reader) && (counts[t.id]?.sections ?? 0) > 0)
}

/** One of the files of `import.meta.glob` (`./reading/n5.json`), or `fallback` when there is none. */
function load<T>(files: Record<string, () => Promise<T>>, kind: string, level: Level, fallback: T, optional = false): Promise<T> {
  const file = files[`./${kind}/${codeOf(level)}.json`]
  return file ? cached(levelFiles as Map<string, Promise<T>>, `${kind}/${level}`, () => loadLevelFile(kind, level, file, optional)) : Promise.resolve(fallback)
}
const levelFiles = new Map<string, Promise<unknown>>()

/** Load once, forget a failed load so that it is tried again. */
function cached<K, T>(map: Map<K, Promise<T>>, key: K, make: () => Promise<T>): Promise<T> {
  let p = map.get(key)
  if (!p) {
    p = make()
    map.set(key, p)
    p.catch(() => map.delete(key))
  }
  return p
}

/** Some lessons of a kind, in lesson order (the files are sorted by lesson, so this is the original order). */
function loadLessons<T>(kind: 'vocab' | 'grammar' | 'kanji', level: Level, which: Lessons | undefined): Promise<T[]> {
  const lessons = which === 'all' ? lessonsOf(kind, level) : [...new Set(which ?? [])].filter((n) => n !== OLD_LESSON).sort((a, b) => a - b)
  return Promise.all(lessons.map((n) => loadLesson<T[]>(kind, level, n, []))).then((parts) => parts.flat())
}

export const loadVocabLesson = (level: Level, lesson: number) => loadLesson<VocabItem[]>('vocab', level, lesson, [])
/** The words of a level that people no longer say (content/vocab/old.json). */
export const loadOldWords = (level: Level) => loadLesson<OldWord[]>('vocab', level, OLD_LESSON, [])
export const loadGrammarLesson = (level: Level, lesson: number) => loadLesson<GrammarPoint[]>('grammar', level, lesson, [])
export const loadKanjiLesson = (level: Level, lesson: number) => loadLesson<Kanji[]>('kanji', level, lesson, [])
/** Stroke paths of the kanji of one lesson. */
export const loadKanjiStrokes = (level: Level, lesson: number) => loadLesson<StrokeFile>('strokes', level, lesson, {})

const foldedCache = new Map<Level, Promise<FoldedLevel>>()
/** The kanji readers of Chinese meet in a vocabulary lesson (lib/foldedKanji.ts); none when the file does not load. */
export function loadFoldedKanji(level: Level, lesson: number): Promise<FoldedKanji[]> {
  return cached(foldedCache, level, () => loadLevelFile('folded', level, lessonData.folded[codeOf(level)])).then(
    (f) => f[lesson] ?? [],
    () => [],
  )
}

const loadPath = (level: Level) => load<PathFile | null>(pathFiles, 'path', level, null)

const outlineCache = new Map<Level, Promise<LevelOutline>>()
export function loadOutline(level: Level): Promise<LevelOutline> {
  return cached(outlineCache, level, () =>
    Promise.all([loadLevelFile('outline', level, lessonData.outline[codeOf(level)]), loadPath(level)]).then(
      ([o, path]): LevelOutline => ({ ...(o as Omit<LevelOutline, 'level' | 'path'>), level, path }),
    ),
  )
}

export function useOutline(level: Level | undefined): Loadable<LevelOutline> {
  return useLoad(level, () => loadOutline(level!))
}

/** The study path of a level and what its steps are called: small, for the links beside a step (not the whole outline). */
export type PathSteps = Pick<LevelOutline, 'level' | 'grammarLessons' | 'path'>

const stepsCache = new Map<Level, Promise<PathSteps>>()
export function loadPathSteps(level: Level): Promise<PathSteps> {
  return cached(stepsCache, level, () =>
    Promise.all([loadLevelFile('titles', level, lessonData.titles[codeOf(level)]), loadPath(level)]).then(([grammarLessons, path]) => ({ level, grammarLessons, path })),
  )
}

/** A level's reading and listening items, for their own pages. */
export interface SkillData {
  level: Level
  reading: ReadingFile | null
  listening: ListeningItem[]
}
const skillCache = new Map<Level, Promise<SkillData>>()
export function loadSkills(level: Level): Promise<SkillData> {
  return cached(skillCache, level, () =>
    Promise.all([
      load<ReadingFile | null>(readingFiles, 'reading', level, null),
      load<ListeningFile | null>(listeningFiles, 'listening', level, null),
    ]).then(([reading, listeningFile]) => ({ level, reading, listening: listeningFile?.items ?? [] })),
  )
}

/** Extra practice in reading and listening; null when the level has none (the manifest says so: `more`). */
export const loadMore = (level: Level): Promise<MoreTexts | null> => load<MoreTexts | null>(moreFiles, 'more', level, null)

export type GrammarIndex = ReadonlyMap<string, LevelOutline['grammar'][number]>
let grammarIndexPromise: Promise<GrammarIndex> | undefined
/** Pattern and meaning of every grammar point of every level, from the outlines (for links). */
export function loadGrammarIndex(): Promise<GrammarIndex> {
  grammarIndexPromise ??= Promise.all(availableLevels.map(loadOutline)).then((os) => new Map(os.flatMap((o) => o.grammar.map((g) => [g.id, g]))))
  grammarIndexPromise.catch(() => (grammarIndexPromise = undefined))
  return grammarIndexPromise
}

/** The lesson an item is in, from the level outline. */
async function lessonOfId(kind: 'vocab' | 'grammar' | 'kanji', id: string): Promise<number | undefined> {
  const outline = await loadOutline(levelOfId(id))
  return (outline[kind] as { id: string; lesson: number }[]).find((x) => x.id === id)?.lesson
}

/** One vocabulary item by id, loading only its lesson; a word people no longer say comes from the list of old words. */
export async function loadVocabItem(id: string): Promise<VocabItem | OldWord | undefined> {
  const lesson = await lessonOfId('vocab', id)
  return (await loadVocabLesson(levelOfId(id), lesson ?? OLD_LESSON)).find((v) => v.id === id)
}

/**
 * Vocabulary items by id (any levels), loading only their lessons; unknown ids are left out, and those whose lesson does
 * not load. For what a version before the packs saved: the words under an N1 kanji may be from a level that is not.
 */
export async function loadSavedWords(ids: readonly string[]): Promise<VocabItem[]> {
  const items = await Promise.allSettled(
    ids.map(async (id) => {
      const lesson = await lessonOfId('vocab', id)
      const items = lesson === undefined ? [] : await loadLesson<VocabItem[]>('vocab', levelOfId(id), lesson, [], true)
      return items.filter((v) => v.id === id)
    }),
  )
  return items.flatMap((x) => (x.status === 'fulfilled' ? x.value : []))
}

/** One grammar point by id, loading only its lesson. */
export async function loadGrammarPoint(id: string): Promise<GrammarPoint | undefined> {
  const lesson = await lessonOfId('grammar', id)
  return lesson === undefined ? undefined : (await loadGrammarLesson(levelOfId(id), lesson)).find((g) => g.id === id)
}

/** One kanji by id, loading only its lesson. */
export async function loadKanji(id: string): Promise<Kanji | undefined> {
  const lesson = await lessonOfId('kanji', id)
  return lesson === undefined ? undefined : (await loadKanjiLesson(levelOfId(id), lesson)).find((k) => k.id === id)
}

/** The words under these kanji by id, as the kanji pages show them: they come with the kanji. */
export async function loadWordsUnder(kanji: readonly Kanji[]): Promise<ReadonlyMap<string, KanjiWord>> {
  // (Not in what a version before the packs saved: there they are looked up in their lessons.)
  const without = kanji.filter((k) => !k.words).flatMap((k) => k.compounds)
  const found = without.length ? await loadSavedWords(without) : []
  return new Map([...kanji.flatMap((k) => k.words ?? []), ...found].map((w) => [w.id, w]))
}

const docsCache = new Map<Level, Promise<SearchDoc[]>>()
/** One level's search index: one small file, not its lessons. */
function loadLevelDocs(level: Level): Promise<SearchDoc[]> {
  return cached(docsCache, level, () => loadLevelFile('search', level, lessonData.search[codeOf(level)], true).then((docs) => (docs as Omit<SearchDoc, 'level'>[]).map((d): SearchDoc => ({ ...d, level }))))
}

/** Index entries of some levels, and the levels that did not load: without a connection there are only the saved ones. */
export interface LoadedDocs {
  docs: SearchDoc[]
  missing: Level[]
}
/** The index entries of some levels (the lists, Search); fails only when none of the levels loads. */
export async function loadDocs(levels: readonly Level[]): Promise<LoadedDocs> {
  const parts = await Promise.allSettled(levels.map(loadLevelDocs))
  const missing = levels.filter((_, i) => parts[i].status === 'rejected')
  if (missing.length === levels.length) throw (parts[0] as PromiseRejectedResult).reason
  return { docs: parts.flatMap((p) => (p.status === 'fulfilled' ? p.value : [])), missing }
}

/** The search index, and the levels that are not in it: without a connection only the saved levels can be searched. */
export interface LoadedSearch {
  index: SearchIndex
  missing: Level[]
}
let searchPromise: Promise<LoadedSearch> | undefined
/** The search index of every level with content: five small files, not the lessons (src/lib/search.ts). */
export function loadSearchIndex(): Promise<LoadedSearch> {
  const make = async (): Promise<LoadedSearch> => {
    const { docs, missing } = await loadDocs(availableLevels)
    // Asked for again when Search is opened next: the connection may be back.
    if (missing.length) searchPromise = undefined
    return { index: prepareIndex(docs), missing }
  }
  searchPromise ??= make()
  searchPromise.catch(() => (searchPromise = undefined))
  return searchPromise
}

const conjCache = new Map<Level, Promise<VocabItem[]>>()
/** The verbs and adjectives of a level (the conjugation drill), without the rest of the level. */
export function loadConjVocab(level: Level): Promise<VocabItem[]> {
  return cached(conjCache, level, () =>
    loadVerbs(level, lessonData.conj[codeOf(level)]).then((words) => {
      putPlainBack(words)
      return words
    }),
  )
}

/** The verbs and adjectives of the levels, in level order. */
export function loadConjVocabOf(levels: readonly Level[]): Promise<VocabItem[]> {
  return Promise.all(LEVELS.filter((l) => levels.includes(l) && hasContent(l)).map(loadConjVocab)).then((parts) => parts.flat())
}

/** What a page needs of a level. */
export async function loadLevel(level: Level, scope: LevelScope): Promise<LevelData> {
  // (A quiz on every lesson has every verb.)
  const allWords = scope.vocab === 'all' || new Set(scope.vocab).size === lessonsOf('vocab', level).length
  // (Without a connection, and until they are saved after an update, an exam does without them: it was so before they came.)
  const orNot = <T>(p: Promise<T | null>) => p.catch(() => null)
  const [lessons, verbs, grammar, kanji, checkpoint, reading, listening, path, exams, more] = await Promise.all([
    loadLessons<VocabItem>('vocab', level, scope.vocab),
    scope.verbs && !allWords ? loadConjVocab(level) : [],
    loadLessons<GrammarPoint>('grammar', level, scope.grammar),
    loadLessons<Kanji>('kanji', level, scope.kanji),
    scope.checkpoint ? load<CheckpointData | null>(checkpointFiles, 'checkpoint', level, null) : null,
    scope.reading ? load<ReadingFile | null>(readingFiles, 'reading', level, null) : null,
    scope.listening ? load<ListeningFile | null>(listeningFiles, 'listening', level, null) : null,
    scope.path ? loadPath(level) : null,
    scope.exams ? orNot(load<MockTexts | null>(mockFiles, 'mock', level, null, true)) : null,
    scope.exams ? orNot(load<MoreTexts | null>(moreFiles, 'more', level, null, true)) : null,
  ])
  return levelData(level, { vocab: withWords(lessons, verbs), grammar, kanji, checkpoint, reading, listening: listening?.items ?? [], path, ...(exams && { exams: exams.sets }), ...(more && { more }) })
}

const levelData = (level: Level, x: Omit<LevelData, 'level' | 'vocabById' | 'grammarById' | 'kanjiById'>): LevelData => ({
  ...x,
  level,
  vocabById: new Map(x.vocab.map((v) => [v.id, v])),
  grammarById: new Map(x.grammar.map((g) => [g.id, g])),
  kanjiById: new Map(x.kanji.map((k) => [k.id, k])),
})

/**
 * A level with some words and grammar points of other lessons beside its own. Those of another level are only found by
 * their id: they are in lesson 29 of that level, not of this one.
 */
export function withItems(d: LevelData, vocab: readonly VocabItem[], grammar: readonly GrammarPoint[]): LevelData {
  const here = (x: { level: Level }) => x.level === d.level
  const out = levelData(d.level, { ...d, vocab: withWords(d.vocab, vocab.filter(here)), grammar: [...d.grammar, ...grammar.filter((g) => here(g) && !d.grammarById.has(g.id))] })
  for (const v of vocab) out.vocabById.set(v.id, v)
  for (const g of grammar) out.grammarById.set(g.id, g)
  return out
}

/** Words of whole lessons with some more beside them, in lesson order. */
function withWords(lessons: VocabItem[], more: readonly VocabItem[]): VocabItem[] {
  const have = new Set(lessons.map((v) => v.id))
  const rest = more.filter((v) => !have.has(v.id))
  return rest.length ? [...lessons, ...rest].sort((a, b) => a.lesson - b.lesson) : lessons
}

const topicCache = new Map<TopicId, Promise<TopicFile | null>>()

export function loadTopic(id: TopicId): Promise<TopicFile | null> {
  let p = topicCache.get(id)
  if (!p) {
    const file = topicFiles[`./topics/${id}.json`]
    p = file ? importFile(file) : Promise.resolve(null)
    topicCache.set(id, p)
    p.catch(() => topicCache.delete(id))
  }
  return p
}

const strokeCache = new Map<string, Promise<StrokeFile>>()

/** Stroke paths for the kana (the kanji strokes come per lesson: loadKanjiStrokes). */
export function loadStrokes(set: 'kana'): Promise<StrokeFile> {
  return cached(strokeCache, set, () => importFile(() => import('./strokes/kana.json')).then((m) => m.default as StrokeFile))
}

let partsPromise: Promise<Readonly<Record<string, readonly string[]>>> | undefined
/** The parts each kanji is first split into (from KanjiVG; for building a kanji). */
export function loadKanjiParts(): Promise<Readonly<Record<string, readonly string[]>>> {
  partsPromise ??= importFile(() => import('./kanjiParts.json')).then((m) => m.default as Record<string, string[]>)
  partsPromise.catch(() => (partsPromise = undefined))
  return partsPromise
}

let guidePromise: Promise<Guide> | undefined
export function loadGuide(): Promise<Guide> {
  guidePromise ??= importFile(() => import('./guide.json')).then((m) => m.default as Guide)
  guidePromise.catch(() => (guidePromise = undefined))
  return guidePromise
}

let kanaPromise: Promise<KanaNotes> | undefined
export function loadKanaNotes(): Promise<KanaNotes> {
  kanaPromise ??= importFile(() => import('./kana.json')).then((m) => m.default as KanaNotes)
  kanaPromise.catch(() => (kanaPromise = undefined))
  return kanaPromise
}

/**
 * `retry` asks for what did not come again. `gone`: it is not on the server any more (an update replaced it), so only a
 * new page helps.
 */
export type Loadable<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; retry: () => void; gone: boolean }

const LOADING = { status: 'loading' } as const

/** Load something lazily; reloads when `key` changes. */
export function useLoad<T>(key: string | undefined, loader: () => Promise<T>): Loadable<T> {
  const [state, setState] = useState<{ key?: string; is: Loadable<T> }>({ is: LOADING })
  const [tries, setTries] = useState(0)
  const retry = useCallback(() => setTries((n) => n + 1), [])
  useEffect(() => {
    if (key === undefined) return
    let alive = true
    setState({ key, is: LOADING })
    loader().then(
      (data) => alive && setState({ key, is: { status: 'ready', data } }),
      (e: unknown) => alive && setState({ key, is: { status: 'error', retry, gone: needsNewPage(e) } }),
    )
    return () => {
      alive = false
    }
  }, [key, tries]) // eslint-disable-line react-hooks/exhaustive-deps
  // What was loaded for another key (the lesson before) is never shown as this one's.
  return key === undefined || state.key === key ? state.is : LOADING
}

