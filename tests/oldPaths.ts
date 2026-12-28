/**
 * Learners from before the chapters changed their places (content/path/before.json): what the site had saved for them
 * at every place of the old paths. For tests/moved-path.test.ts and e2e/moved-path.spec.ts.
 */
import { readFileSync } from 'node:fs'
import former from '../src/data/formerPaths.json' with { type: 'json' }
import { LEVELS, PathFileSchema, type FormerPaths, type GrammarFile, type KanjiFile, type Level, type ListeningFile, type PathStep, type ReadingFile, type VocabItem } from '../src/data/schema.ts'
import { formerPath } from '../src/lib/movedPath.ts'
import { stepDoneKey, stepItemIds } from '../src/lib/path.ts'
import { readerPath, stepKanji, type Reader } from '../src/lib/readerPath.ts'
import type { ProgressState } from '../src/store/progress.ts'

const read = <T,>(p: string): T => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')) as T
const outlineOf = (level: Level) => {
  const f = level.toLowerCase()
  return {
    level,
    path: PathFileSchema.parse(read(`src/data/path/${f}.json`)),
    vocab: read<VocabItem[]>(`src/data/vocab/${f}.json`),
    grammar: read<GrammarFile>(`src/data/grammar/${f}.json`).points,
    kanji: read<KanjiFile>(`src/data/kanji/${f}.json`).kanji,
    reading: read<ReadingFile>(`src/data/reading/${f}.json`),
    listening: read<ListeningFile>(`src/data/listening/${f}.json`).items,
  }
}
export const outlines = Object.fromEntries(LEVELS.map((l) => [l, outlineOf(l)])) as Record<Level, ReturnType<typeof outlineOf>>
export const card = { ef: 2.5, iv: 6, reps: 2, due: 20500, lapses: 0 }
export type Saved = Pick<ProgressState, 'cards' | 'done' | 'skipped' | 'checkpoints' | 'stepDays'>
export const nothing = (): Saved => ({ cards: {}, done: {}, skipped: {}, checkpoints: {} })

/** The path as a former version of the saved progress knew it: 6, before the chapters were put in order; 7, before the new chapters; 8 and 9, before new grammar points. */
export const oldSteps = (level: Level, reader: Reader, version = 6) => readerPath(formerPath(outlines[level].path, version)!, reader).stages.flatMap((s) => s.steps)
export const newPath = (level: Level, reader: Reader) => readerPath(outlines[level].path, reader)

/** What the site saved when a step of the old path was finished. */
export function finish(saved: Saved, level: Level, step: PathStep, version = 6) {
  const o = outlines[level]
  const items = (former as FormerPaths)[level]?.[version]?.items ?? {}
  const was = new Set(Object.values(items).flat())
  const learned = (ids: string[]) => ids.forEach((id) => (saved.cards[id] = card))
  if (step.kind === 'vocab') learned(o.vocab.filter((v) => v.lesson === step.lesson).map((v) => v.id))
  else if (step.kind === 'grammar') learned(items[`grammar:${step.lesson}`] ?? o.grammar.filter((g) => g.lesson === step.lesson && !was.has(g.id)).map((g) => g.id))
  else if (step.kind === 'kanji') learned(stepKanji(step, o.kanji).map((k) => k.id))
  else if (step.kind === 'checkpoint') saved.checkpoints[level] = { best: 90, passed: true, attempts: 1, at: 1 }
  else if (step.kind === 'reading' || step.kind === 'listening') stepItemIds(step, o).forEach((id) => (saved.done[id] = { at: 1, score: 100 }))
  else saved.done[stepDoneKey(step, level)!] = { at: 1, score: 85 }
}
/** Everything before place `n` finished, but for the steps `without`. */
export const upTo = (level: Level, reader: Reader, n: number, without: number[] = [], version = 6): Saved => {
  const saved = nothing()
  oldSteps(level, reader, version).slice(0, n).forEach((s, i) => without.includes(i) || finish(saved, level, s, version))
  return saved
}
