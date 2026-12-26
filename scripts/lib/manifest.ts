/**
 * The manifest (src/data/manifest.json) counts what the built data under src/data
 * holds for each level. merge.ts writes it, validate.ts checks that it is current,
 * and coverage.ts prints it.
 */
import { mainLessons } from './kanjiLayout.ts'
import { join } from 'node:path'
import { CONTENT, DATA, existsSync, lower, readJson } from './paths.ts'
import {
  LEVELS,
  TOPICS,
  type GrammarFile,
  type KanjiFile,
  type Level,
  type ListeningFile,
  type Localized,
  type Manifest,
  type ManifestReading,
  type MoreTexts,
  type OldWord,
  type PathFile,
  type ReadingFile,
  type TopicFile,
  type VocabItem,
} from '../../src/data/schema.ts'
import { stepCounts } from '../../src/lib/readerPath.ts'
import { notAsked } from '../../src/lib/topicReader.ts'

const optional = <T>(file: string): T | undefined => (existsSync(file) ? readJson<T>(file) : undefined)

function tally<K extends string>(keys: K[]): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {}
  for (const k of keys) out[k] = (out[k] ?? 0) + 1
  return out
}

export type LevelCounts = Manifest['levels'][number]

/**
 * content/vocab/pinned.json: per level code, words studied together in lessons of their own, shown by name (N5's
 * greetings). They are numbered after the numbered lessons, in the order of the file.
 */
export interface PinnedLesson {
  title: Localized
  ids: string[]
}
export function readPinned(): Partial<Record<string, PinnedLesson[]>> {
  return optional<Record<string, PinnedLesson[]>>(join(CONTENT, 'vocab', 'pinned.json')) ?? {}
}

export function levelCounts(level: Level): LevelCounts {
  const code = lower(level)
  const vocab = optional<VocabItem[]>(join(DATA, 'vocab', `${code}.json`)) ?? []
  // The lessons of pinned words are shown by their names instead of their numbers.
  const vocabNames = Object.fromEntries(
    (readPinned()[code] ?? []).flatMap((p) => {
      const lesson = vocab.find((v) => p.ids.includes(v.id))?.lesson
      return lesson ? [[String(lesson), p.title]] : []
    }),
  )
  const grammar = optional<GrammarFile>(join(DATA, 'grammar', `${code}.json`))
  const kanji = optional<KanjiFile>(join(DATA, 'kanji', `${code}.json`))
  const reading = optional<ReadingFile>(join(DATA, 'reading', `${code}.json`))
  const listen = optional<ListeningFile>(join(DATA, 'listening', `${code}.json`))
  const more = optional<MoreTexts>(join(DATA, 'more', `${code}.json`))
  const path = optional<PathFile>(join(DATA, 'path', `${code}.json`))
  const topics: LevelCounts['topics'] = {}
  const skipped: LevelCounts['notAsked'] = { chinese: [], other: [] }
  for (const id of TOPICS) {
    const t = optional<TopicFile>(join(DATA, 'topics', `${id}.json`))?.levels.find((x) => x.level === level)
    if (!t) continue
    topics[id] = { sections: t.sections.length, quiz: t.sections.reduce((n, s) => n + s.quiz.length, 0) }
    for (const reader of ['chinese', 'other'] as const) skipped[reader].push(...notAsked(t.sections, reader))
  }
  return {
    level,
    vocab: vocab.length,
    vocabLessons: vocab.reduce((m, v) => Math.max(m, v.lesson), 0),
    ...(Object.keys(vocabNames).length ? { vocabNames } : {}),
    oldWords: optional<OldWord[]>(join(DATA, 'old', `${code}.json`))?.map((w) => w.id) ?? [],
    notAsked: skipped,
    grammar: grammar?.points.length ?? 0,
    grammarLessons: grammar?.lessons.length ?? 0,
    checkpoint: existsSync(join(DATA, 'checkpoint', `${code}.json`)),
    kanji: kanji?.kanji.length ?? 0,
    kanjiLessons: mainLessons(kanji?.kanji ?? []),
    extraKanjiLessons: (kanji?.kanji.reduce((m, k) => Math.max(m, k.lesson), 0) ?? 0) - mainLessons(kanji?.kanji ?? []),
    reading: tally<ManifestReading>([
      ...(reading?.passages.map((p) => p.format) ?? []),
      ...(reading?.cloze.map(() => 'cloze' as const) ?? []),
    ]),
    listening: tally(listen?.items.map((i) => i.format) ?? []),
    ...(more && {
      more: {
        reading: tally<ManifestReading>([...more.passages.map((p) => p.format), ...more.cloze.map(() => 'cloze' as const)]),
        listening: tally(more.items.map((i) => i.format)),
      },
    }),
    topics,
    steps: path ? stepCounts(path) : { other: 0, chinese: 0 },
    path: path?.stages.reduce((n, s) => n + s.steps.length, 0) ?? 0,
  }
}

/** Level phases marked finished in content/levels.json. */
export function doneLevels(): Level[] {
  return optional<{ done: Level[] }>(join(CONTENT, 'levels.json'))?.done ?? []
}

export function computeManifest(): Manifest {
  const sources = {
    ...readJson<{ jmdictVersion: string; jmdictDate: string }>(join(CONTENT, 'vocab', 'sources.json')),
    ...(optional<Record<string, string>>(join(CONTENT, 'kanji', 'sources.json')) ?? {}),
  }
  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    sources,
    done: doneLevels(),
    levels: LEVELS.map((l) => levelCounts(l as Level)),
  }
}

/** True when two manifests hold the same counts (the date they were generated is ignored). */
export function sameCounts(a: Manifest, b: Manifest): boolean {
  const strip = (m: Manifest) => JSON.stringify({ ...m, generatedAt: '' })
  return strip(a) === strip(b)
}
