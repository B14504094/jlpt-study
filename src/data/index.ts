import { useEffect, useState } from 'react'
import manifestJson from './manifest.json'
import topicIndexJson from './topics.json'
import {
  LEVELS,
  TOPICS,
  type CheckpointData,
  type FalseFriend,
  type GrammarFile,
  type GrammarPoint,
  type Guide,
  type Kanji,
  type KanjiFile,
  type KanaNotes,
  type Level,
  type ListeningFile,
  type ListeningItem,
  type Localized,
  type Manifest,
  type PathFile,
  type ReadingFile,
  type StrokeFile,
  type TopicFile,
  type TopicId,
  type TopicIndex,
  type VocabItem,
} from './schema.ts'

/** Counts per level, bundled with the app shell so the home page needs no lesson data. */
export const manifest = manifestJson as Manifest
/** Titles of the topic pages and the levels that teach them (small, bundled). */
export const topicIndex = topicIndexJson as TopicIndex

// Lesson data is split into one lazy chunk per level and type.
const vocabFiles = import.meta.glob<VocabItem[]>('./vocab/*.json', { import: 'default' })
const grammarFiles = import.meta.glob<GrammarFile>('./grammar/*.json', { import: 'default' })
const checkpointFiles = import.meta.glob<CheckpointData>('./checkpoint/*.json', { import: 'default' })
const kanjiFiles = import.meta.glob<KanjiFile>('./kanji/*.json', { import: 'default' })
const readingFiles = import.meta.glob<ReadingFile>('./reading/*.json', { import: 'default' })
const listeningFiles = import.meta.glob<ListeningFile>('./listening/*.json', { import: 'default' })
const pathFiles = import.meta.glob<PathFile>('./path/*.json', { import: 'default' })
const topicFiles = import.meta.glob<TopicFile>('./topics/*.json', { import: 'default' })
const strokeFiles = import.meta.glob<StrokeFile>('./strokes/*.json', { import: 'default' })

export interface LevelData {
  level: Level
  vocab: VocabItem[]
  grammar: GrammarPoint[]
  grammarLessons: { lesson: number; title: Localized }[]
  checkpoint: CheckpointData | null
  vocabById: Map<string, VocabItem>
  grammarById: Map<string, GrammarPoint>
  kanji: Kanji[]
  kanjiById: Map<string, Kanji>
  falseFriends: FalseFriend[]
  reading: ReadingFile | null
  listening: ListeningItem[]
  path: PathFile | null
}

export function levelInfo(level: Level) {
  return manifest.levels.find((l) => l.level === level)!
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

/** Topics that have a page at this level. */
export function topicsAt(level: Level): TopicIndex {
  const counts = levelInfo(level).topics
  return topicIndex.filter((t) => (counts[t.id]?.sections ?? 0) > 0)
}

const load = <T>(files: Record<string, () => Promise<T>>, path: string, fallback: T): Promise<T> => files[path]?.() ?? Promise.resolve(fallback)

const cache = new Map<Level, Promise<LevelData>>()

export function loadLevel(level: Level): Promise<LevelData> {
  let p = cache.get(level)
  if (!p) {
    const code = level.toLowerCase()
    p = Promise.all([
      load(vocabFiles, `./vocab/${code}.json`, [] as VocabItem[]),
      load<GrammarFile | null>(grammarFiles, `./grammar/${code}.json`, null),
      load<CheckpointData | null>(checkpointFiles, `./checkpoint/${code}.json`, null),
      load<KanjiFile | null>(kanjiFiles, `./kanji/${code}.json`, null),
      load<ReadingFile | null>(readingFiles, `./reading/${code}.json`, null),
      load<ListeningFile | null>(listeningFiles, `./listening/${code}.json`, null),
      load<PathFile | null>(pathFiles, `./path/${code}.json`, null),
    ]).then(([vocab, grammarFile, checkpoint, kanjiFile, reading, listeningFile, path]) => {
      const grammar = grammarFile?.points ?? []
      const kanji = kanjiFile?.kanji ?? []
      return {
        level,
        vocab,
        grammar,
        grammarLessons: grammarFile?.lessons ?? [],
        checkpoint,
        vocabById: new Map(vocab.map((v) => [v.id, v])),
        grammarById: new Map(grammar.map((g) => [g.id, g])),
        kanji,
        kanjiById: new Map(kanji.map((k) => [k.id, k])),
        falseFriends: kanjiFile?.falseFriends ?? [],
        reading,
        listening: listeningFile?.items ?? [],
        path,
      }
    })
    cache.set(level, p)
    p.catch(() => cache.delete(level))
  }
  return p
}

export function loadAll(): Promise<LevelData[]> {
  return Promise.all(availableLevels.map(loadLevel))
}

const topicCache = new Map<TopicId, Promise<TopicFile | null>>()

export function loadTopic(id: TopicId): Promise<TopicFile | null> {
  let p = topicCache.get(id)
  if (!p) {
    p = load<TopicFile | null>(topicFiles, `./topics/${id}.json`, null)
    topicCache.set(id, p)
    p.catch(() => topicCache.delete(id))
  }
  return p
}

const strokeCache = new Map<string, Promise<StrokeFile>>()

/** Stroke paths for the kanji of a level, or for the kana (`'kana'`). */
export function loadStrokes(set: Level | 'kana'): Promise<StrokeFile> {
  let p = strokeCache.get(set)
  if (!p) {
    p = load<StrokeFile>(strokeFiles, `./strokes/${set.toLowerCase()}.json`, {})
    strokeCache.set(set, p)
    p.catch(() => strokeCache.delete(set))
  }
  return p
}

let guidePromise: Promise<Guide> | undefined
export function loadGuide(): Promise<Guide> {
  guidePromise ??= import('./guide.json').then((m) => m.default as Guide)
  guidePromise.catch(() => (guidePromise = undefined))
  return guidePromise
}

let kanaPromise: Promise<KanaNotes> | undefined
export function loadKanaNotes(): Promise<KanaNotes> {
  kanaPromise ??= import('./kana.json').then((m) => m.default as KanaNotes)
  kanaPromise.catch(() => (kanaPromise = undefined))
  return kanaPromise
}

export type Loadable<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' }

/** Load something lazily; reloads when `key` changes. */
export function useLoad<T>(key: string | undefined, loader: () => Promise<T>): Loadable<T> {
  const [state, setState] = useState<Loadable<T>>({ status: 'loading' })
  useEffect(() => {
    if (key === undefined) return
    let alive = true
    setState({ status: 'loading' })
    loader().then(
      (data) => alive && setState({ status: 'ready', data }),
      () => alive && setState({ status: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return state
}

export function useLevelData(level: Level | undefined): Loadable<LevelData> {
  return useLoad(level, () => loadLevel(level!))
}

export interface QuizEntry {
  topic: TopicId
  level: Level
  file: TopicFile
}

export interface AllData {
  levels: LevelData[]
  vocab: Map<string, VocabItem>
  grammar: Map<string, GrammarPoint>
  kanji: Map<string, Kanji>
  /** Topic quiz question id → its topic file (for review and mistakes). */
  quiz: Map<string, QuizEntry>
  topics: Map<TopicId, TopicFile>
  byLevel: Map<Level, LevelData>
}

let allPromise: Promise<AllData> | undefined

export function loadAllIndexed(): Promise<AllData> {
  allPromise ??= Promise.all([loadAll(), Promise.all(TOPICS.map(loadTopic))]).then(([levels, topicList]) => {
    const vocab = new Map<string, VocabItem>()
    const grammar = new Map<string, GrammarPoint>()
    const kanji = new Map<string, Kanji>()
    const quiz = new Map<string, QuizEntry>()
    const topics = new Map<TopicId, TopicFile>()
    for (const l of levels) {
      for (const v of l.vocab) vocab.set(v.id, v)
      for (const g of l.grammar) grammar.set(g.id, g)
      for (const k of l.kanji) kanji.set(k.id, k)
    }
    for (const file of topicList) {
      if (!file) continue
      topics.set(file.id, file)
      for (const lv of file.levels) for (const s of lv.sections) for (const q of s.quiz) quiz.set(q.id, { topic: file.id, level: lv.level, file })
    }
    return { levels, vocab, grammar, kanji, quiz, topics, byLevel: new Map(levels.map((l) => [l.level, l])) }
  })
  allPromise.catch(() => (allPromise = undefined))
  return allPromise
}

export function useAllData(): Loadable<AllData> {
  return useLoad('all', loadAllIndexed)
}
