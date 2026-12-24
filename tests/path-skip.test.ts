/** Skipped study-path steps count as complete, carry a "Skipped" label until finished for real, and can be unskipped. */
import { readerPath } from '../src/lib/readerPath.ts'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KanjiFileSchema, ListeningFileSchema, PathFileSchema, ReadingFileSchema } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import {
  doneKey,
  finishedSkips,
  nextStep,
  pathStepKey,
  pathTotals,
  skipKey,
  skippedSteps,
  stepState,
  type PathInput,
} from '../src/lib/path.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { n5 } from './helpers.ts'

const read = (p: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${p}`, import.meta.url)), 'utf8'))
// The path as a learner who does not read Chinese sees it (lib/readerPath.ts).
const path = readerPath(PathFileSchema.parse(read('path/n5.json')), 'other')
const steps = path.stages.flatMap((s) => s.steps)
const step = (key: string) => steps.find((s) => pathStepKey(s) === key)!
const kana = step('kana')
const pronunciation = step('topic:pronunciation')

const input = (over: Partial<PathInput> = {}): PathInput => ({
  level: 'N5',
  vocab: n5.vocab,
  grammar: n5.grammar,
  kanji: KanjiFileSchema.parse(read('kanji/n5.json')).kanji,
  reading: ReadingFileSchema.parse(read('reading/n5.json')),
  listening: ListeningFileSchema.parse(read('listening/n5.json')).items,
  cards: {},
  done: {},
  checkpointPassed: false,
  ...over,
})

describe('skipped path steps', () => {
  const skipped = { [skipKey('N5', kana)]: 1, [skipKey('N5', pronunciation)]: 2 }

  it('a skipped step is complete, with a skipped mark', () => {
    expect(skipKey('N5', kana)).toBe('N5:kana')
    expect(stepState(kana, input())).toMatchObject({ complete: false, skipped: false })
    expect(stepState(kana, input({ skipped }))).toMatchObject({ complete: true, skipped: true })
  })

  it('counts toward the progress and Continue moves past it', () => {
    expect(pathTotals(path, input())).toEqual({ done: 0, total: 121 })
    expect(pathTotals(path, input({ skipped }))).toEqual({ done: 2, total: 121 })
    const next = nextStep(path, input({ skipped }))!
    expect(next.index).toBe(2)
    expect(pathStepKey(path.stages[next.stage].steps[next.step])).toBe('topic:sentence-basics')
  })

  it('a skip at another level does not count here', () => {
    expect(stepState(kana, input({ skipped: { 'N4:kana': 1 } })).complete).toBe(false)
  })

  it('lists the skipped steps in path order', () => {
    expect(skippedSteps(path, input({ skipped: { [skipKey('N5', pronunciation)]: 1, [skipKey('N5', kana)]: 2 } })).map(pathStepKey)).toEqual([
      'kana',
      'topic:pronunciation',
    ])
  })

  it('a skipped step finished for real loses its label and its skip', () => {
    const finished = input({ skipped, done: { [doneKey.kana()]: { at: 3 } } })
    expect(stepState(kana, finished)).toMatchObject({ complete: true, skipped: false })
    expect(skippedSteps(path, finished).map(pathStepKey)).toEqual(['topic:pronunciation'])
    expect(finishedSkips(path, finished)).toEqual(['N5:kana'])
    expect(finishedSkips(path, input({ skipped }))).toEqual([])
    // Still counted once.
    expect(pathTotals(path, finished)).toEqual({ done: 2, total: 121 })
  })

  it('a lesson keeps its real progress numbers while skipped', () => {
    const vocab = steps.find((s) => s.kind === 'vocab')!
    const p = stepState(vocab, input({ skipped: { [skipKey('N5', vocab)]: 1 } }))
    expect(p).toMatchObject({ complete: true, skipped: true, done: 0 })
    expect(p.total).toBeGreaterThan(1)
  })
})

describe('skipped steps in the store and backups', () => {
  const store = new Map<string, string>()
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
  beforeEach(() => {
    store.clear()
    vi.resetModules()
    vi.stubGlobal('localStorage', fake)
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: fake }))
  })

  it('skips, unskips and saves', async () => {
    const { useProgress, PROGRESS_KEY } = await import('../src/store/progress.ts')
    useProgress.getState().skipStep('N5:kana')
    useProgress.getState().skipStep('N5:topic:pronunciation')
    expect(Object.keys(useProgress.getState().skipped)).toEqual(['N5:kana', 'N5:topic:pronunciation'])
    expect(JSON.parse(store.get(PROGRESS_KEY)!).state.skipped).toHaveProperty('N5:kana')
    useProgress.getState().unskipStep('N5:kana')
    expect(Object.keys(useProgress.getState().skipped)).toEqual(['N5:topic:pronunciation'])
    // Unskipping something that is not skipped changes nothing.
    const before = useProgress.getState().skipped
    useProgress.getState().unskipStep('N5:mock')
    expect(useProgress.getState().skipped).toBe(before)
  })

  it('a save with a bad skip entry keeps the good ones', async () => {
    store.set('jlpt.progress.v1', JSON.stringify({ version: 1, state: { skipped: { 'N5:kana': 5, 'N5:mock': 'x' } } }))
    const { useProgress } = await import('../src/store/progress.ts')
    expect(useProgress.getState().skipped).toEqual({ 'N5:kana': 5 })
  })

  it('exports and re-imports skips; older exports have none', () => {
    const progress = { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [], conj: {}, done: {}, skipped: { 'N5:kana': 7 } }
    const back = parseExport(JSON.stringify(buildExport(progress as never, DEFAULT_SETTINGS)))!
    expect(back.progress.skipped).toEqual({ 'N5:kana': 7 })
    const old = { app: 'jlpt-study', version: 1, exportedAt: 'x', progress: { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [] } }
    expect(parseExport(JSON.stringify(old))?.progress.skipped).toEqual({})
  })
})
