import { useEffect, useState } from 'react'
import manifestJson from './manifest.json'
import {
  LEVELS,
  type CheckpointData,
  type GrammarFile,
  type GrammarPoint,
  type Level,
  type Localized,
  type Manifest,
  type VocabItem,
} from './schema.ts'

/** Counts per level, bundled with the app shell so the home page needs no lesson data. */
export const manifest = manifestJson as Manifest

// Lesson data is split into one lazy chunk per level and type.
const vocabFiles = import.meta.glob<VocabItem[]>('./vocab/*.json', { import: 'default' })
const grammarFiles = import.meta.glob<GrammarFile>('./grammar/*.json', { import: 'default' })
const checkpointFiles = import.meta.glob<CheckpointData>('./checkpoint/*.json', { import: 'default' })

export interface LevelData {
  level: Level
  vocab: VocabItem[]
  grammar: GrammarPoint[]
  grammarLessons: { lesson: number; title: Localized }[]
  checkpoint: CheckpointData | null
  vocabById: Map<string, VocabItem>
  grammarById: Map<string, GrammarPoint>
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

const cache = new Map<Level, Promise<LevelData>>()

export function loadLevel(level: Level): Promise<LevelData> {
  let p = cache.get(level)
  if (!p) {
    const code = level.toLowerCase()
    p = Promise.all([
      vocabFiles[`./vocab/${code}.json`]?.() ?? Promise.resolve([] as VocabItem[]),
      grammarFiles[`./grammar/${code}.json`]?.() ?? Promise.resolve(null),
      checkpointFiles[`./checkpoint/${code}.json`]?.() ?? Promise.resolve(null),
    ]).then(([vocab, grammarFile, checkpoint]) => {
      const grammar = grammarFile?.points ?? []
      return {
        level,
        vocab,
        grammar,
        grammarLessons: grammarFile?.lessons ?? [],
        checkpoint,
        vocabById: new Map(vocab.map((v) => [v.id, v])),
        grammarById: new Map(grammar.map((g) => [g.id, g])),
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

type Loadable<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' }

export function useLevelData(level: Level | undefined): Loadable<LevelData> {
  const [state, setState] = useState<Loadable<LevelData>>({ status: 'loading' })
  useEffect(() => {
    if (!level) return
    let alive = true
    setState({ status: 'loading' })
    loadLevel(level).then(
      (data) => alive && setState({ status: 'ready', data }),
      () => alive && setState({ status: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [level])
  return state
}

export interface AllData {
  levels: LevelData[]
  vocab: Map<string, VocabItem>
  grammar: Map<string, GrammarPoint>
  byLevel: Map<Level, LevelData>
}

let allPromise: Promise<AllData> | undefined

export function loadAllIndexed(): Promise<AllData> {
  allPromise ??= loadAll().then((levels) => {
    const vocab = new Map<string, VocabItem>()
    const grammar = new Map<string, GrammarPoint>()
    for (const l of levels) {
      for (const v of l.vocab) vocab.set(v.id, v)
      for (const g of l.grammar) grammar.set(g.id, g)
    }
    return { levels, vocab, grammar, byLevel: new Map(levels.map((l) => [l.level, l])) }
  })
  allPromise.catch(() => (allPromise = undefined))
  return allPromise
}

export function useAllData(): Loadable<AllData> {
  const [state, setState] = useState<Loadable<AllData>>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    loadAllIndexed().then(
      (data) => alive && setState({ status: 'ready', data }),
      () => alive && setState({ status: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}
