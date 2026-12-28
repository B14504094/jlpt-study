/**
 * The long topic pages were split (src/data/topicSplits.ts). What a learner saved on the old pages (finished and
 * skipped steps, mistakes, review cards, saved quizzes) and old links must lead to the new ones.
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CARRY_REVIEWS_KEY, migrateMovedIds, migrateProgress } from '../src/data/movedIds.ts'
import { LEVELS, PathFileSchema, type Level, type TopicFile, type TopicIndex } from '../src/data/schema.ts'
import { MOVED_QUIZ_IDS, TOPIC_SPLITS, movedSection, splitParts } from '../src/data/topicSplits.ts'
import { parseExport } from '../src/lib/backup.ts'
import { topicsNeeded } from '../src/lib/customQuiz.ts'
import { topicOfQuizId } from '../src/lib/dataScope.ts'
import { topicSections } from '../src/lib/topicReader.ts'
import { reviewsToCarry, type PathInput } from '../src/lib/path.ts'
import { migrateQuizzes } from '../src/store/quizzes.ts'

const read = <T,>(p: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8')) as T
const index = read<TopicIndex>('src/data/topics.json')
const page = (topic: string, level: Level) => read<TopicFile>(`src/data/topics/${topic}.json`).levels.find((l) => l.level === level)!
const pathOf = (l: Level) => PathFileSchema.parse(read(`src/data/path/${l.toLowerCase()}.json`))

describe('the split topic pages', () => {
  it('Numbers and time and Counters each teach and ask only their own content', () => {
    const ids = (t: string, l: Level) => page(t, l).sections.map((s) => s.id)
    expect(ids('numbers', 'N5')).toEqual(['basic-numbers', 'big-numbers', 'money', 'phone-numbers', 'clock-time', 'dates', 'lengths-of-time'])
    expect(ids('counters', 'N5')).toEqual(['tsu-counter', 'people', 'choosing-counters', 'counters-h', 'counters-k-s', 'ages', 'counter-word-order'])
    const at = (t: string) => pathOf('N5').stages.flatMap((s) => s.steps).findIndex((s) => s.kind === 'topic' && s.topic === t)
    expect(at('counters')).toBeGreaterThan(at('numbers') + 5)
  })

  it('no page is as long as the ones that were split (N5 numbers and counters were divided by subject)', () => {
    const long = index.flatMap((t) =>
      t.levels.filter((l) => {
        // (As the reader who has more to read sees it: some sections are for one kind of reader.)
        const [sections] = (['chinese', 'other'] as const).map((r) => topicSections(page(t.id, l).sections, r)).sort((a, b) => b.length - a.length)
        const tables = sections.flatMap((s) => s.blocks).filter((b) => b.type === 'table' && b.rows.length >= 8).length
        return sections.length >= 6 || tables >= 3
      }).map((l) => `${l} ${t.id}`),
    )
    // The sounds: four short sections for everybody and four for readers of Chinese, about what their ear mixes up.
    expect(long).toEqual(['N5 pronunciation', 'N5 numbers', 'N5 counters'])
  })

  it('every moved section and question is where the table says, once', () => {
    for (const [level, from, to, quiz, sections] of TOPIC_SPLITS) {
      const now = page(to, level)
      const ids = now.sections.map((s) => s.id)
      for (const s of sections) {
        expect(page(from, level).sections.map((x) => x.id), `${level} ${from}`).not.toContain(s)
        expect(movedSection(from, level, s), `${level} ${from}#${s}`).toMatchObject({ topic: to })
        expect(ids, `${level} ${to}`).toContain(movedSection(from, level, s)!.section)
      }
      // (Questions written since then follow after them.)
      expect(now.sections.flatMap((s) => s.quiz.map((q) => q.id)).sort().slice(0, quiz.length)).toEqual(quiz.map((_, i) => `${level.toLowerCase()}-q-${to}-${String(i + 1).padStart(2, '0')}`))
    }
    expect(new Set(Object.values(MOVED_QUIZ_IDS)).size).toBe(Object.keys(MOVED_QUIZ_IDS).length)
    // An old number is never used again for a new question: a saved mistake would turn into another question.
    for (const id of Object.keys(MOVED_QUIZ_IDS)) {
      const topic = topicOfQuizId(id)!
      expect(page(topic, id.slice(0, 2).toUpperCase() as Level).sections.flatMap((s) => s.quiz).some((q) => q.id === id), id).toBe(false)
    }
  })
})

describe('saved progress across the split', () => {
  const state = () => ({
    done: { 'topic:numbers:N5': { at: 5, score: 90 }, 'topic:particles:N5': { at: 6, score: 80 } },
    skipped: { 'N3:topic:numbers': 7 },
    cards: { 'n5-q-numbers-07': { id: 'n5-q-numbers-07', box: 2 } },
    mistakes: { 'n5-q-particles-09': { id: 'n5-q-particles-09', n: 1 } },
  })

  it('a finished or skipped old topic finishes or skips every part', () => {
    const out = migrateProgress(state() as never, 3) as unknown as ReturnType<typeof state> & { done: Record<string, unknown>; skipped: Record<string, number> }
    expect(out.done['topic:numbers:N5']).toEqual({ at: 5, score: 90 })
    expect(out.done['topic:counters:N5']).toEqual({ at: 5, score: 90 })
    for (const t of ['particles-place', 'particles-linking']) expect(out.done[`topic:${t}:N5`]).toEqual({ at: 6, score: 80 })
    // Only at the level that was finished.
    expect(out.done['topic:counters:N4']).toBeUndefined()
    expect(out.skipped['N3:topic:counters']).toBe(7)
    expect(out.done[CARRY_REVIEWS_KEY('N5')]).toBeDefined()
  })

  it('a save made after the split is left alone', () => {
    const s = state()
    expect(migrateProgress(s as never, 10)).toBe(s)
  })

  it('mistakes and review cards keep their question under its new id', () => {
    const out = migrateMovedIds(state() as never) as unknown as { cards: object; mistakes: object }
    expect(Object.keys(out.cards)).toEqual(['n5-q-counters-01'])
    expect(Object.keys(out.mistakes)).toEqual(['n5-q-particles-place-01'])
  })

  it('a backup from before the split is converted on import', () => {
    const empty = { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [], conj: {}, done: {}, skipped: {} }
    const old = { app: 'jlpt-study', version: 3, exportedAt: 'x', progress: { ...empty, done: { 'topic:numbers:N5': { at: 3 } } } }
    expect(parseExport(JSON.stringify(old))?.progress.done['topic:counters:N5']).toEqual({ at: 3 })
    expect(parseExport(JSON.stringify({ ...old, version: 4 }))?.progress.done['topic:counters:N5']).toBeUndefined()
  })

  it('a part finished through the old page does not count the reviews before it as done', () => {
    const path = pathOf('N5')
    const input = { level: 'N5', vocab: [], grammar: [], kanji: [], listening: [], reading: { passages: [], cloze: [] }, cards: {}, checkpointPassed: false } as unknown as PathInput
    // Finished numbers only: counters, two reviews later, is finished with it.
    const done = { 'topic:numbers:N5': { at: 1, score: 90 }, 'topic:counters:N5': { at: 1, score: 90 } }
    const steps = path.stages.flatMap((s) => s.steps)
    const before = steps.slice(0, steps.findIndex((s) => s.kind === 'topic' && s.topic === 'numbers')).filter((s) => s.kind === 'review').length
    expect(reviewsToCarry(path, { ...input, done } as PathInput)).toHaveLength(before)
  })
})

describe('old links and saved quizzes', () => {
  it('a link to a section that moved opens the new topic', () => {
    expect(movedSection('numbers', 'N5', 'tsu-counter')).toEqual({ topic: 'counters', section: 'tsu-counter' })
    expect(movedSection('particles', 'N5', 'ka-or')).toEqual({ topic: 'particles-linking', section: 'to-and-ya' })
    expect(movedSection('numbers', 'N5', 'ages-money')).toEqual({ topic: 'numbers', section: 'money' })
    expect(movedSection('numbers', 'N5', 'dates')).toBeUndefined()
    expect(movedSection('counters', 'N5', 'tsu-counter')).toBeUndefined()
  })

  it('a topic question finds its own topic, not one whose name it starts with', () => {
    expect(topicOfQuizId('n5-q-particles-place-03')).toBe('particles-place')
    expect(topicOfQuizId('n5-q-particles-03')).toBe('particles')
    expect(topicOfQuizId('n5-q-nothing-03')).toBeUndefined()
    expect(topicsNeeded({ sources: [], lists: { mistakes: ['n5-q-particles-place-03', 'n1-q-keigo-situations-02'] } })).toEqual(['particles-place', 'keigo-situations'])
  })

  it('a saved quiz on an old topic asks every part of it', () => {
    const config = { sources: ['vocab:N5:1', 'topic:N5:numbers', 'topic:N4:kosoado'], types: ['topic'], count: 20, order: 'mixed', mode: 'practice' }
    const saved = { presets: [{ id: 'a', name: 'A', config, at: 1 }], recent: [] }
    const out = migrateQuizzes(saved, 1)
    expect(out.presets[0]?.config.sources).toEqual(['vocab:N5:1', 'topic:N5:numbers', 'topic:N5:counters', 'topic:N4:kosoado'])
    expect(migrateQuizzes(saved, 2).presets[0]?.config.sources).toEqual(config.sources)
    expect(splitParts('particles', 'N5')).toEqual(['particles-place', 'particles-linking'])
  })
})

it('every topic of the index has its file, and every level its step on the path', () => {
  for (const t of index) {
    expect(existsSync(fileURLToPath(new URL(`../src/data/topics/${t.id}.json`, import.meta.url))), t.id).toBe(true)
    for (const l of LEVELS) {
      const onPath = pathOf(l).stages.flatMap((s) => s.steps).some((s) => s.kind === 'topic' && s.topic === t.id)
      expect(onPath, `${l} ${t.id}`).toBe(t.levels.includes(l))
    }
  }
})
