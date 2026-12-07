/**
 * Review helpers: load the published data in Node (no Vite), the same files the app loads.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LEVELS,
  TOPICS,
  type CheckpointData,
  type GrammarFile,
  type GrammarPoint,
  type Guide,
  type Kanji,
  type KanjiFile,
  type Level,
  type ListeningFile,
  type ListeningItem,
  type PathFile,
  type ReadingFile,
  type TopicFile,
  type VocabItem,
} from '../../../src/data/schema.ts'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const DATA = join(ROOT, 'src', 'data')
export const OUT = join(ROOT, 'scripts', 'review', 'out')

export function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T
}

export function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(value, null, 1) + '\n', 'utf8')
}

export interface LevelData {
  level: Level
  vocab: VocabItem[]
  grammar: GrammarPoint[]
  grammarLessons: GrammarFile['lessons']
  checkpoint: CheckpointData | null
  kanji: Kanji[]
  reading: ReadingFile | null
  listening: ListeningItem[]
  path: PathFile | null
  vocabById: Map<string, VocabItem>
  grammarById: Map<string, GrammarPoint>
  kanjiById: Map<string, Kanji>
}

function tryRead<T>(file: string): T | null {
  try {
    return readJson<T>(file)
  } catch {
    return null
  }
}

export function loadLevel(level: Level): LevelData {
  const code = level.toLowerCase()
  const vocab = tryRead<VocabItem[]>(join(DATA, 'vocab', `${code}.json`)) ?? []
  const grammarFile = tryRead<GrammarFile>(join(DATA, 'grammar', `${code}.json`))
  const kanjiFile = tryRead<KanjiFile>(join(DATA, 'kanji', `${code}.json`))
  const grammar = grammarFile?.points ?? []
  const kanji = kanjiFile?.kanji ?? []
  return {
    level,
    vocab,
    grammar,
    grammarLessons: grammarFile?.lessons ?? [],
    checkpoint: tryRead<CheckpointData>(join(DATA, 'checkpoint', `${code}.json`)),
    kanji,
    reading: tryRead<ReadingFile>(join(DATA, 'reading', `${code}.json`)),
    listening: tryRead<ListeningFile>(join(DATA, 'listening', `${code}.json`))?.items ?? [],
    path: tryRead<PathFile>(join(DATA, 'path', `${code}.json`)),
    vocabById: new Map(vocab.map((v) => [v.id, v])),
    grammarById: new Map(grammar.map((g) => [g.id, g])),
    kanjiById: new Map(kanji.map((k) => [k.id, k])),
  }
}

export function loadAllLevels(): LevelData[] {
  return LEVELS.map(loadLevel)
}

export function loadGuide(): Guide {
  return readJson<Guide>(join(DATA, 'guide.json'))
}

export function loadTopics(): TopicFile[] {
  return TOPICS.map((t) => tryRead<TopicFile>(join(DATA, 'topics', `${t}.json`))).filter((t): t is TopicFile => !!t)
}

/** Katakana → hiragana (the long vowel mark stays). */
export function hira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

export const bare = (s: string): string => s.replace(/〜/g, '')
