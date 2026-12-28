/**
 * Chapters, lessons and reviews changed their places on the study paths (content/path/before.json). Nobody is sent back:
 * learners at every place of every old path go on where they were, with what they had saved (lib/movedPath.ts).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CARRY_REVIEWS_KEY, MOVED_PATH_KEY, migrateProgress, movedMarker, newGrammarLessons } from '../src/data/movedIds.ts'
import { NEW_POINTS } from '../src/data/newPoints.ts'
import { LEVELS, type Level } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { decodeQuiz, encodeQuiz, type QuizConfig } from '../src/lib/customQuiz.ts'
import { sameOrder, settlePath } from '../src/lib/movedPath.ts'
import { NEW_BEHIND, NEW_PARTS, STILL_DONE, finishedSkips, nextStep, pathInput, pathStepKey, pathTotals, skipKey, skippedSteps, stepState } from '../src/lib/path.ts'
import { type Reader } from '../src/lib/readerPath.ts'
import { newStepDays } from '../src/lib/stepDays.ts'
import { migrateQuizzes } from '../src/store/quizzes.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { card, finish, newPath, nothing, oldSteps, outlines, upTo, type Saved } from './oldPaths.ts'

const READERS: Reader[] = ['chinese', 'other']
/** The save after the update, once the level was opened. */
const updated = (saved: Saved, level: Level, reader: Reader, version = 6): Saved => {
  const migrated = migrateProgress(structuredClone(saved), version)
  return { ...migrated, ...settlePath(outlines[level], reader, migrated, 5) }
}
const inputOf = (s: Saved, level: Level) => pathInput(outlines[level], { ...s, passed: s.checkpoints[level]?.passed ?? false })
const stepsOf = (level: Level, reader: Reader) => newPath(level, reader).stages.flatMap((s) => s.steps)

describe('a learner keeps their place when chapters move', () => {
  const OLD = [...LEVELS.map((l) => [l, 6] as const), ['N5', 7] as const, ['N4', 7] as const, ['N5', 8] as const, ['N3', 8] as const, ['N2', 8] as const, ['N3', 9] as const, ['N2', 9] as const, ['N1', 9] as const]
  it.each(OLD.flatMap(([l, v]) => READERS.map((r) => [l, r, v] as const)))('%s, %s: from every place of the path of version %i', (level, reader, version) => {
    const old = oldSteps(level, reader, version)
    const steps = stepsOf(level, reader)
    const path = newPath(level, reader)
    const at = new Map(steps.map((s, i) => [pathStepKey(s), i]))
    const every = old.length > 150 ? 3 : 1
    for (let n = 1; n <= old.length; n += n + every > old.length && n < old.length ? old.length - n : every) {
      const name = `${n} of ${old.length}`
      const s = updated(upTo(level, reader, n, [], version), level, reader, version)
      const input = inputOf(s, level)
      const next = nextStep(path, input)
      if (n === old.length) {
        expect(next, `${name}: a finished path stays finished`).toBeUndefined()
        continue
      }
      const was = old[n]
      // The next step is the same one, or almost everything they did is behind it: they are not sent back.
      const same = pathStepKey(steps[next!.index]) === pathStepKey(was)
      const doneAhead = old.slice(0, n).filter((x) => x.kind !== 'review' && (at.get(pathStepKey(x)) ?? -1) > next!.index).length
      if (!same) expect(doneAhead, `${name}: next is ${pathStepKey(steps[next!.index])}`).toBeLessThanOrEqual(7)
      // The step that was next still is to do.
      if (was.kind !== 'review') expect(stepState(was, input).complete, `${name}: ${pathStepKey(was)}`).toBe(false)
      // Nothing they finished is to do again.
      for (const x of old.slice(0, n)) if (x.kind !== 'review') expect(stepState(x, input).complete, `${name}: ${pathStepKey(x)}`).toBe(true)
      // What counts as done without them is behind them, and says that it is new; they skipped nothing.
      const last = Math.max(...old.slice(0, n).map((x) => (x.kind === 'review' ? -1 : (at.get(pathStepKey(x)) ?? -1))))
      for (const [i, x] of steps.entries()) if (stepState(x, input).fresh) expect(i, `${name}: ${pathStepKey(x)} is new`).toBeLessThanOrEqual(last)
      expect(skippedSteps(path, input), name).toEqual([])
      // Their number of steps does not fall.
      expect(pathTotals(path, input).done, name).toBeGreaterThanOrEqual(n - 1)
      expect(settlePath(outlines[level], reader, s), `${name}: once`).toBeUndefined()
    }
  })

  it('a reader of Chinese at 57 of the 115 N5 steps goes on with the same step', () => {
    const old = oldSteps('N5', 'chinese')
    expect(old).toHaveLength(115)
    const s = updated(upTo('N5', 'chinese', 57), 'N5', 'chinese')
    const path = newPath('N5', 'chinese')
    const input = inputOf(s, 'N5')
    const steps = stepsOf('N5', 'chinese')
    expect(pathStepKey(old[57])).toBe('conjugation:ta')
    expect(pathStepKey(steps[nextStep(path, input)!.index])).toBe('conjugation:ta')
    // Loanwords came from stage 8 to stage 5, lesson 4 teaches one more point now and the page on sounds has new parts: they are there to open.
    expect(steps.filter((x) => stepState(x, input).fresh).map(pathStepKey)).toEqual(['topic:pronunciation', 'grammar:4', 'topic:loanwords'])
  })

  it('steps left out before their place, and skipped ones, stay as they were', () => {
    for (const reader of READERS) {
      const old = oldSteps('N5', reader)
      for (const hole of [8, 21, 36, 47]) {
        if (old[hole].kind === 'review') continue
        const s = updated(upTo('N5', reader, 70, [hole]), 'N5', reader)
        const steps = stepsOf('N5', reader)
        const next = steps[nextStep(newPath('N5', reader), inputOf(s, 'N5'))!.index]
        expect(pathStepKey(next), `without ${pathStepKey(old[hole])}`).toBe(pathStepKey(old[hole]))
        // The chapters that moved behind them are no more to do than for the others.
        expect(stepState({ kind: 'topic', topic: 'loanwords' }, inputOf(s, 'N5')).fresh).toBe(true)
      }
    }
    const saved = upTo('N5', 'other', 40, [20])
    saved.skipped[skipKey('N5', oldSteps('N5', 'other')[20])] = 1234
    const s = updated(saved, 'N5', 'other')
    expect(skippedSteps(newPath('N5', 'other'), inputOf(s, 'N5')).map(pathStepKey)).toEqual([pathStepKey(oldSteps('N5', 'other')[20])])
  })

  it('who only looked at a chapter further on is not taken there', () => {
    const saved = nothing()
    finish(saved, 'N3', { kind: 'topic', topic: 'keigo' })
    const s = updated(saved, 'N3', 'chinese')
    expect(s.skipped).toEqual({})
    expect(nextStep(newPath('N3', 'chinese'), inputOf(s, 'N3'))).toMatchObject({ index: 0 })
  })
})

describe('the chapters for readers of Chinese came later (version 7)', () => {
  const topic = (t: string) => ({ kind: 'topic', topic: t }) as never
  const newOnes = ['noun-clauses', 'done-and-change', 'if-forms', 'seems-heard', 'be-let-make']

  it('at 57 of the 115 N5 steps the next step stays the same, and the new chapters are ahead', () => {
    const old = oldSteps('N5', 'chinese', 7)
    expect(old).toHaveLength(115)
    const s = updated(upTo('N5', 'chinese', 57, [], 7), 'N5', 'chinese', 7)
    const [path, input] = [newPath('N5', 'chinese'), inputOf(s, 'N5')]
    const steps = stepsOf('N5', 'chinese')
    expect(pathStepKey(steps[nextStep(path, input)!.index])).toBe(pathStepKey(old[57]))
    expect(pathTotals(path, input)).toEqual({ done: 57, total: 117 })
    // Only the page on sounds has something new behind them.
    expect(steps.filter((x) => stepState(x, input).fresh).map(pathStepKey)).toEqual(['topic:pronunciation'])
    for (const t of ['noun-clauses', 'done-and-change']) expect(stepState(topic(t), input)).toMatchObject({ complete: false })
  })

  it('a chapter behind the learner counts as done, with 「新」, until they do it', () => {
    for (const [level, reader, at] of [['N5', 'chinese', ['noun-clauses', 'done-and-change']], ['N5', 'other', ['noun-clauses', 'done-and-change']], ['N4', 'chinese', ['if-forms', 'seems-heard', 'be-let-make']]] as const) {
      const n = oldSteps(level, reader, 7).length - 1
      const s = updated(upTo(level, reader, n, [], 7), level, reader, 7)
      for (const t of at) expect(stepState(topic(t), inputOf(s, level)), t).toMatchObject({ complete: true, skipped: false, fresh: true })
      expect(pathStepKey(stepsOf(level, reader)[nextStep(newPath(level, reader), inputOf(s, level))!.index])).toBe('mock')
      s.done[`topic:${at[0]}:${level}`] = { at: 2, score: 90 }
      expect(finishedSkips(newPath(level, reader), inputOf(s, level))).toEqual([`${level}:topic:${at[0]}`])
    }
    // The three of N4 are for readers of Chinese: nobody else has them, or a mark for them.
    const s = updated(upTo('N4', 'other', oldSteps('N4', 'other', 7).length - 1, [], 7), 'N4', 'other', 7)
    expect(stepsOf('N4', 'other').some((x) => x.kind === 'topic' && newOnes.includes(x.topic))).toBe(false)
    expect(Object.keys(s.skipped)).toEqual([])
  })

  it('lesson 9 has one more point: finished stays finished, with 「新」 until it is learned', () => {
    for (const version of [6, 7]) {
      const old = oldSteps('N5', 'other', version)
      const s = updated(upTo('N5', 'other', old.findIndex((x) => pathStepKey(x) === 'grammar:9') + 2, [], version), 'N5', 'other', version)
      const lesson = { kind: 'grammar', lesson: 9 } as const
      expect(stepState(lesson, inputOf(s, 'N5')), `${version}`).toMatchObject({ complete: true, fresh: true })
      s.cards['n5-g-085'] = card
      if (version === 6) s.cards['n5-g-077'] = card
      expect(finishedSkips(newPath('N5', 'other'), inputOf(s, 'N5'))).toContain('N5:grammar:9')
    }
  })

  it('the page on sounds stays done and shows 「新」 to readers of Chinese only, until its questions are passed again', () => {
    const step = topic('pronunciation')
    for (const version of [6, 7]) {
      const s = updated(upTo('N5', 'chinese', 30, [], version), 'N5', 'chinese', version)
      expect(s.skipped['N5:topic:pronunciation']).toBe(NEW_PARTS)
      expect(stepState(step, inputOf(s, 'N5'))).toMatchObject({ complete: true, skipped: false, fresh: true })
      // Its questions were passed before the new sections came: that alone does not take the mark away.
      expect(finishedSkips(newPath('N5', 'chinese'), inputOf(s, 'N5'))).not.toContain('N5:topic:pronunciation')
      const other = updated(upTo('N5', 'other', 30, [], version), 'N5', 'other', version)
      expect(stepState(step, inputOf(other, 'N5'))).toMatchObject({ complete: true, fresh: false })
    }
    // Not finished before: it is a page like any other.
    const s = updated(upTo('N5', 'chinese', 30, [oldSteps('N5', 'chinese', 7).findIndex((x) => pathStepKey(x) === 'topic:pronunciation')], 7), 'N5', 'chinese', 7)
    expect(stepState(step, inputOf(s, 'N5'))).toMatchObject({ complete: false })
  })

  it('a save that still waits to be carried over from version 6 keeps its older marker', () => {
    const waiting = migrateProgress(upTo('N5', 'chinese', 57), 6)
    expect(movedMarker(waiting.done, 'N5')).toMatchObject({ version: 6 })
    expect(movedMarker(migrateProgress(structuredClone(waiting), 7).done, 'N5')).toMatchObject({ version: 6 })
    expect(movedMarker(migrateProgress(upTo('N5', 'chinese', 57, [], 7), 7).done, 'N5')).toMatchObject({ version: 7 })
    // N1 has no new chapter: only its new points (version 10) wait there.
    expect(Object.keys(migrateProgress({ cards: { 'n1-v-0001': card }, done: {}, skipped: {} }, 7).done)).toEqual([MOVED_PATH_KEY(9, 'N1')])
  })
})

describe('new grammar points came to lessons that were there (versions 8 and 9)', () => {
  const NEW: [Level, number, string[], number][] = [
    ['N5', 12, ['n5-g-086'], 8],
    ['N3', 1, ['n3-g-117'], 8],
    ['N3', 12, ['n3-g-118'], 8],
    ['N3', 16, ['n3-g-119'], 8],
    ['N2', 10, ['n2-g-139'], 8],
    ['N2', 13, ['n2-g-140'], 8],
    ['N3', 10, ['n3-g-120'], 9],
    ['N2', 4, ['n2-g-141'], 9],
    ['N2', 8, ['n2-g-142'], 9],
    ['N1', 1, ['n1-g-133'], 9],
    ['N1', 2, ['n1-g-134'], 9],
    ['N1', 3, ['n1-g-135'], 9],
    ['N1', 4, ['n1-g-136'], 9],
    ['N1', 6, ['n1-g-137'], 9],
    ['N1', 7, ['n1-g-138'], 9],
    ['N1', 8, ['n1-g-139', 'n1-g-140'], 9],
    ['N1', 10, ['n1-g-141'], 9],
    ['N1', 13, ['n1-g-142'], 9],
    ['N1', 14, ['n1-g-143'], 9],
    ['N1', 15, ['n1-g-144'], 9],
    ['N1', 16, ['n1-g-145'], 9],
    ['N1', 17, ['n1-g-146'], 9],
  ]
  it('the lesson page knows the same points as new', () => {
    expect([...NEW_POINTS].sort()).toEqual(NEW.flatMap(([, , ids]) => ids).sort())
    for (const [level, lesson, ids] of NEW) for (const id of ids) expect(outlines[level].grammar.find((g) => g.id === id)?.lesson, id).toBe(lesson)
  })

  it.each(NEW.flatMap(([l, n, ids, v]) => READERS.map((r) => [l, n, r, ids, v] as const)))('%s lesson %i, %s: finished stays finished, with 「新」 until the point is learned', (level, lesson, reader, ids, version) => {
    const step = { kind: 'grammar', lesson } as const
    const old = oldSteps(level, reader, version)
    const n = old.findIndex((x) => pathStepKey(x) === `grammar:${lesson}`)
    // A little behind it: the next step is the one it was.
    const s = updated(upTo(level, reader, n + 3, [], version), level, reader, version)
    const [path, input] = [newPath(level, reader), inputOf(s, level)]
    expect(stepState(step, input)).toMatchObject({ complete: true, skipped: false, fresh: true })
    expect(pathStepKey(stepsOf(level, reader)[nextStep(path, input)!.index])).toBe(pathStepKey(old[n + 3]))
    expect(pathTotals(path, input).done).toBe(n + 3)
    expect(finishedSkips(path, input)).not.toContain(`${level}:grammar:${lesson}`)
    for (const id of ids) s.cards[id] = card
    expect(finishedSkips(path, inputOf(s, level))).toContain(`${level}:grammar:${lesson}`)
    // Not there yet: a lesson with one more point, and nothing new about it.
    const before = updated(upTo(level, reader, n, [], version), level, reader, version)
    expect(stepState(step, inputOf(before, level))).toMatchObject({ complete: false, fresh: false })
  })

  it('the chapter 「どう、どうして」 has a new part: 「新」 for who finished it', () => {
    const step = { kind: 'topic', topic: 'question-how' } as const
    for (const reader of READERS) {
      const n = oldSteps('N5', reader, 8).findIndex((x) => pathStepKey(x) === 'topic:question-how')
      const s = updated(upTo('N5', reader, n + 2, [], 8), 'N5', reader, 8)
      expect(s.skipped['N5:topic:question-how']).toBe(NEW_PARTS)
      expect(stepState(step, inputOf(s, 'N5'))).toMatchObject({ complete: true, skipped: false, fresh: true })
    }
  })

  it('only the levels with new points wait to be carried over, and an older marker stays', () => {
    const cards = Object.fromEntries(['n5', 'n4', 'n3', 'n2', 'n1'].map((l) => [`${l}-v-0001`, card]))
    expect(Object.keys(migrateProgress({ cards, done: {}, skipped: {} }, 8).done).sort()).toEqual([MOVED_PATH_KEY(8, 'N2'), MOVED_PATH_KEY(8, 'N3'), MOVED_PATH_KEY(8, 'N5'), MOVED_PATH_KEY(9, 'N1')])
    expect(Object.keys(migrateProgress({ cards, done: {}, skipped: {} }, 9).done).sort()).toEqual([MOVED_PATH_KEY(9, 'N1'), MOVED_PATH_KEY(9, 'N2'), MOVED_PATH_KEY(9, 'N3')])
    const waiting = migrateProgress(upTo('N3', 'other', 40), 6)
    expect(movedMarker(waiting.done, 'N3')).toMatchObject({ version: 6 })
    expect(movedMarker(migrateProgress(structuredClone(waiting), 8).done, 'N3')).toMatchObject({ version: 6 })
    expect(migrateProgress({ cards: {}, done: {}, skipped: {} }, 8).done).toEqual({})
  })
})

describe('N5: stages 6 and 7 were cut in two each', () => {
  const NEW = ['plain-forms', 'people', 'reasons', 'natural']
  it('the steps are the same ones in the same order, 8 to 12 in a stage', () => {
    for (const r of READERS) for (const id of NEW) {
      const stage = newPath('N5', r).stages.find((s) => s.id === id)!
      expect(stage.steps.length, `${r} ${id}`).toBeGreaterThanOrEqual(8)
      expect(stage.steps.length, `${r} ${id}`).toBeLessThanOrEqual(r === 'chinese' ? 11 : 12)
    }
    const stages = newPath('N5', 'other').stages
    expect(stages.map((s) => s.id).slice(4, 10)).toEqual(['linking', ...NEW, 'change'])
    // As they stood in the two long stages.
    expect(stages.slice(5, 9).flatMap((s) => s.steps).map(pathStepKey).join(' ')).toBe(
      'vocab:15 vocab:16 vocab:17 kanji:5 review:6 conjugation:dict conjugation:ta grammar:9 topic:question-how topic:noun-clauses vocab:18 topic:polite-plain topic:ending-particles vocab:19 review:7 grammar:10 topic:keigo vocab:20 ' +
        'vocab:21 vocab:22 topic:keigo-situations vocab:23 kanji:6 grammar:11 review:8 topic:conjunctions listening:quick topic:casual vocab:24 vocab:25 kanji:7 topic:onomatopoeia topic:idioms vocab:26 review:9 topic:ending-combinations vocab:27 grammar:12 reading:short reading:medium reading:cloze',
    )
  })

  it('a reader of Chinese half through N5 has the same next step and the same number done', () => {
    const steps = stepsOf('N5', 'chinese')
    const saved = nothing()
    steps.slice(0, 58).forEach((s) => finish(saved, 'N5', s, 8))
    const s = migrateProgress(structuredClone(saved), 10)
    expect(s).toEqual(saved)
    expect(settlePath(outlines.N5, 'chinese', s)).toBeUndefined()
    const [path, input] = [newPath('N5', 'chinese'), inputOf(s, 'N5')]
    const next = nextStep(path, input)!
    expect(pathStepKey(steps[next.index])).toBe('topic:question-how')
    expect(pathTotals(path, input)).toEqual({ done: 58, total: 117 })
    expect(path.stages[next.stage].id).toBe('plain-forms')
  })
})

describe('what was saved with the steps', () => {
  it('N4 grammar 8 was divided: skips and days go to the lessons that hold the points now', () => {
    expect([7, 8, 9, 16].map((n) => newGrammarLessons('N4', n))).toEqual([[7], [8, 9], [10], [17]])
    expect(newGrammarLessons('N5', 9)).toEqual([9])
    const s = migrateProgress({ done: {}, skipped: { 'N4:grammar:8': 5, 'N4:grammar:9': 6, 'N5:grammar:9': 7 }, stepDays: { N4: '2026-12-01', 'N4:grammar:8': '2026-12-02', 'N4:grammar:16': '2026-12-20', 'N3:grammar:9': '-' } }, 6)
    expect(s.skipped).toEqual({ 'N4:grammar:8': 5, 'N4:grammar:9': 5, 'N4:grammar:10': 6, 'N5:grammar:9': 7 })
    expect(s.stepDays).toEqual({ N4: '2026-12-01', 'N4:grammar:8': '2026-12-02', 'N4:grammar:17': '2026-12-20', 'N3:grammar:9': '-' })
  })

  it('who learned lesson 8 but for one point has finished the lessons it became', () => {
    for (const left of ['n4-g-050', 'n4-g-053', 'n4-g-055']) {
      const old = oldSteps('N4', 'chinese')
      const saved = upTo('N4', 'chinese', old.findIndex((s) => pathStepKey(s) === 'grammar:8') + 1)
      delete saved.cards[left]
      const s = updated(saved, 'N4', 'chinese')
      const input = inputOf(s, 'N4')
      for (const lesson of [8, 9]) expect(stepState({ kind: 'grammar', lesson }, input), `${left} ${lesson}`).toMatchObject({ complete: true, skipped: false, fresh: false })
      expect(stepState({ kind: 'grammar', lesson: 17 }, input).complete).toBe(false)
      expect(Object.values(s.skipped).filter((v) => v === STILL_DONE)).toHaveLength(left === 'n4-g-055' ? 0 : 1)
    }
  })

  it('a point that came to a lesson behind the learner is new until it is learned', () => {
    const old = oldSteps('N5', 'other')
    const saved = upTo('N5', 'other', old.findIndex((s) => pathStepKey(s) === 'grammar:10') + 1)
    const s = updated(saved, 'N5', 'other')
    const lesson4 = { kind: 'grammar', lesson: 4 } as const
    expect(stepState(lesson4, inputOf(s, 'N5'))).toMatchObject({ complete: true, fresh: true })
    expect(finishedSkips(newPath('N5', 'other'), inputOf(s, 'N5'))).toEqual([])
    s.cards['n5-g-076'] = card
    expect(finishedSkips(newPath('N5', 'other'), inputOf(s, 'N5'))).toEqual(['N5:grammar:4'])
    // Who had learned it with lesson 13 has nothing new there.
    const later = updated(upTo('N5', 'other', old.findIndex((x) => pathStepKey(x) === 'grammar:13') + 1), 'N5', 'other')
    expect(stepState(lesson4, inputOf(later, 'N5'))).toMatchObject({ complete: true, fresh: false })
  })

  it('reviews keep their results and their days under the new numbers', () => {
    for (const level of LEVELS) {
      const old = oldSteps(level, 'other')
      const n = Math.floor(old.length * 0.8)
      const saved = upTo(level, 'other', n)
      const reviews = old.slice(0, n).filter((s) => s.kind === 'review')
      saved.stepDays = { [level]: '2026-12-01', ...Object.fromEntries(reviews.map((s) => [skipKey(level, s), '2026-12-05'])) }
      const s = updated(saved, level, 'other')
      const now = Object.entries(s.done).filter(([k]) => k.startsWith(`review:${level}:`))
      expect(Math.abs(now.length - reviews.length), level).toBeLessThanOrEqual(1)
      expect(now.filter(([, r]) => r.score === 85).length, level).toBeGreaterThanOrEqual(reviews.length - 1)
      expect(Object.entries(s.stepDays!).filter(([k, d]) => k.includes(':review:') && d === '2026-12-05').length, level).toBeGreaterThanOrEqual(reviews.length - 1)
    }
  })

  it('what counts as done without the learner has no day, and is no speed', () => {
    const s = updated(upTo('N5', 'chinese', 57), 'N5', 'chinese')
    const found = newStepDays(newPath('N5', 'chinese'), inputOf(s, 'N5'), { N5: '2026-12-01' }, { days: { '2026-12-02': 3 } }, new Date(2026, 11, 27, 12))!
    expect(found['N5:topic:loanwords']).toBeUndefined()
    expect(found['N5:topic:particles']).toBeDefined()
  })
})

describe('older saves and backups', () => {
  it('only levels with something studied wait to be carried over', () => {
    const s = migrateProgress({ cards: { 'n5-v-0001': card }, done: { 'topic:keigo:N2': { at: 1 } }, skipped: {} }, 6)
    expect(LEVELS.filter((l) => movedMarker(s.done, l))).toEqual(['N5', 'N2'])
    expect((s.done as Record<string, unknown>)[MOVED_PATH_KEY(6, 'N5')]).toEqual({ at: 0 })
    expect(migrateProgress({ cards: {}, done: {}, skipped: {} }, 6).done).toEqual({})
    // Once is enough: a save of this version is left alone.
    expect(migrateProgress(s, 10)).toBe(s)
  })

  it('reviews from before there were any are carried over on the old path, then moved', () => {
    const old = oldSteps('N5', 'other')
    const n = old.findIndex((s) => pathStepKey(s) === 'grammar:10') + 1
    const saved = upTo('N5', 'other', n)
    for (const k of Object.keys(saved.done)) if (k.startsWith('review:')) delete saved.done[k]
    saved.done[CARRY_REVIEWS_KEY('N5')] = { at: 0 }
    const s = updated(saved, 'N5', 'other')
    expect(movedMarker(s.done, 'N5')).toBeUndefined()
    expect(CARRY_REVIEWS_KEY('N5') in s.done).toBe(false)
    const next = stepsOf('N5', 'other')[nextStep(newPath('N5', 'other'), inputOf(s, 'N5'))!.index]
    expect(pathStepKey(next)).toBe(pathStepKey(old.slice(n).find((x) => x.kind !== 'review')!))
  })

  it('a backup of version 6 is converted, and a new one comes back as it was', () => {
    const empty = { mistakes: {}, days: {}, unlocked: [], conj: {}, speed: {} }
    const saved = { ...empty, ...upTo('N4', 'chinese', 60) }
    const old = parseExport(JSON.stringify({ app: 'jlpt-study', version: 6, exportedAt: 'x', progress: saved }))!
    expect(movedMarker(old.progress.done, 'N4')).toBeDefined()
    const settled = { ...saved, ...updated(upTo('N4', 'chinese', 60), 'N4', 'chinese') }
    expect(Object.values(settled.skipped)).toContain(NEW_BEHIND)
    const again = parseExport(JSON.stringify(buildExport(settled as never, DEFAULT_SETTINGS)))!
    expect(again.version).toBe(10)
    expect(again.progress.skipped).toEqual(settled.skipped)
    expect(movedMarker(again.progress.done, 'N4')).toBeUndefined()
  })

  it('saved quizzes and old links on N4 grammar ask the lessons that hold those points now', () => {
    const config: QuizConfig = { sources: ['grammar:N4:7', 'grammar:N4:8', 'grammar:N4:12', 'grammar:N5:12', 'kanji:N2:40'], types: ['pattern'], count: 20, order: 'mixed', mode: 'practice', v: 3 }
    const now = ['grammar:N4:7', 'grammar:N4:8', 'grammar:N4:9', 'grammar:N4:13', 'grammar:N5:12', 'kanji:N2:40']
    const preset = { id: 'a', name: 'x', at: 1, config }
    expect(migrateQuizzes({ presets: [preset], recent: [] }, 3).presets[0].config.sources).toEqual(now)
    expect(migrateQuizzes({ presets: [preset], recent: [] }, 4).presets[0].config.sources).toEqual(config.sources)
    const link = encodeQuiz({ config, seed: 3 })
    expect(new Set(decodeQuiz(link)!.config.sources)).toEqual(new Set(config.sources))
    expect(new Set(decodeQuiz(link.replace('&g=2', ''))!.config.sources)).toEqual(new Set(now))
  })
})

describe('the store', () => {
  const kept = new Map<string, string>()
  const fake = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: () => null, length: 0 }
  beforeEach(() => {
    kept.clear()
    vi.resetModules()
    vi.stubGlobal('localStorage', fake)
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: fake }))
  })

  it('a save of version 6 is carried over when its level is opened, and stays so', async () => {
    kept.set('jlpt.progress.v1', JSON.stringify({ version: 6, state: { ...upTo('N5', 'chinese', 57), unlocked: ['N5'] } }))
    kept.set('jlpt.settings.v1', JSON.stringify({ version: 0, state: { reader: 'chinese' } }))
    const { useProgress } = await import('../src/store/progress.ts')
    const { useSettings } = await import('../src/store/settings.ts')
    useSettings.setState({ reader: 'chinese' })
    const { settleMoved } = await import('../src/store/movedPath.ts')
    expect(movedMarker(useProgress.getState().done, 'N5')).toBeDefined()
    await settleMoved(outlines.N5 as never)
    const s = useProgress.getState()
    expect(movedMarker(s.done, 'N5')).toBeUndefined()
    expect(s.skipped['N5:topic:loanwords']).toBe(NEW_BEHIND)
    expect(JSON.parse(kept.get('jlpt.progress.v1')!)).toMatchObject({ version: 10, state: { skipped: { 'N5:topic:loanwords': 0 } } })
    await settleMoved(outlines.N5 as never)
    expect(useProgress.getState()).toBe(s)
  })
})

it('the steps that kept their order are the longest run', () => {
  expect(sameOrder([0, 5, 1, 2, undefined, 3])).toEqual([true, false, true, true, false, true])
  expect(sameOrder([])).toEqual([])
})
