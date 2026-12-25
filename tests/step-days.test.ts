import { afterEach, describe, expect, test, vi } from 'vitest'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { pathInput, skipKey } from '../src/lib/path.ts'
import { readerPath, type Reader } from '../src/lib/readerPath.ts'
import { dateOf, dayOf, type Card } from '../src/lib/srs.ts'
import { keptSteps, newStepDays, type StepDays } from '../src/lib/stepDays.ts'
import { EMPTY_PROGRESS, PROGRESS_KEY, pickProgress, useProgress, type ProgressState } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS, mergeSaved, pickSettings } from '../src/store/settings.ts'
import { noon, outlineOf, plus } from './learners.ts'

const TODAY = '2026-12-26'
const n5 = outlineOf('N5')
const found = (p: Partial<ProgressState>, { reader = 'other', day = TODAY }: { reader?: Reader; day?: string } = {}): StepDays | undefined => {
  const s = { ...EMPTY_PROGRESS, ...p }
  const test = s.checkpoints.N5
  return newStepDays(readerPath(n5.path, reader), pathInput(n5, { ...s, passed: test?.passed ?? false }), s.stepDays, { days: s.days, checkpointAt: test?.at }, noon(day))
}
/** Cards of a lesson whose latest right answer was on `day`. */
const learned = (ids: { id: string }[], day: string): Record<string, Card> => Object.fromEntries(ids.map(({ id }) => [id, { ef: 2.5, iv: 6, reps: 2, due: dayOf(day) + 6, lapses: 0 }]))
const words = (lesson: number) => n5.vocab.filter((v) => v.lesson === lesson)
const at = (day: string, score?: number) => ({ at: noon(day).getTime(), ...(score === undefined ? {} : { score }) })
const days = (...list: string[]) => Object.fromEntries(list.map((d) => [d, 20]))

describe('the day a step was first finished', () => {
  test('a first visit leaves nothing behind; the first day of study begins the days', () => {
    expect(found({})).toBeUndefined()
    expect(found({ days: days(TODAY) })).toEqual({ N5: TODAY })
  })

  test('noticed at once: today', () => {
    expect(found({ stepDays: { N5: '2026-12-20' }, days: days('2026-12-20', TODAY), cards: learned(words(1), TODAY) })).toEqual({ 'N5:vocab:1': TODAY })
    expect(found({ stepDays: { N5: '2026-12-20' }, days: days(TODAY), done: { kana: at(TODAY, 90) } })).toEqual({ 'N5:kana': TODAY })
  })

  test('noticed later: the last day of study before, not today', () => {
    const p = { stepDays: { N5: '2026-12-10' }, days: days('2026-12-10', '2026-12-20'), cards: learned(words(1), '2026-12-20') }
    expect(found(p)).toEqual({ 'N5:vocab:1': '2026-12-20' })
    // Also when something else was studied today: the lesson's cards say that it was not today.
    expect(found({ ...p, days: { ...p.days, [TODAY]: 5 } })).toEqual({ 'N5:vocab:1': '2026-12-20' })
    // An activity has its own time.
    expect(found({ ...p, cards: {}, done: { 'topic:particles:N5': at('2026-12-15', 85) } })).toEqual({ 'N5:topic:particles': '2026-12-15' })
  })

  test('half a lesson is no step, and neither is a skipped one', () => {
    const half = words(1).slice(0, Math.floor(words(1).length / 2))
    expect(found({ stepDays: { N5: TODAY }, days: days(TODAY), cards: learned(half, TODAY), skipped: { 'N5:vocab:2': 1 } })).toBeUndefined()
  })

  test('done again: the first day stays, and a forgotten lesson keeps it', () => {
    const stepDays = { N5: '2026-12-01', 'N5:kana': '2026-12-02', 'N5:vocab:1': '2026-12-03' }
    expect(found({ stepDays, days: days('2026-12-02', TODAY), done: { kana: at(TODAY, 95) }, cards: learned(words(1), TODAY) })).toBeUndefined()
    useProgress.setState({ ...EMPTY_PROGRESS, stepDays })
    useProgress.getState().keepStepDays({ 'N5:kana': TODAY, 'N5:guide': TODAY })
    expect(useProgress.getState().stepDays).toEqual({ ...stepDays, 'N5:guide': TODAY })
  })

  test('a learner from before: the dates in `done`, no date for lessons, and reviews that were only carried do not count', () => {
    const old = found({
      days: days('2026-11-01', '2026-12-24', '2026-12-25'),
      cards: { ...learned(words(1), '2026-12-24'), ...learned(words(2), '2026-12-25') },
      done: { kana: at('2026-11-02', 90), 'guide:N5': at('2026-11-01'), 'review:N5:1': at('2026-12-01'), 'review:N5:2': at('2026-12-20', 90) },
      checkpoints: { N5: { best: 85, passed: true, attempts: 1, at: noon('2026-12-24').getTime() } },
    })
    expect(old).toEqual({
      N5: TODAY,
      'N5:kana': '2026-11-02',
      'N5:guide': '2026-11-01',
      'N5:vocab:1': '',
      'N5:vocab:2': '',
      'N5:review:1': '-',
      'N5:review:2': '2026-12-20',
      'N5:checkpoint': '2026-12-24',
    })
    // From then on, days are kept.
    const next = plus(TODAY, 3)
    expect(found({ stepDays: old, days: days('2026-11-01', next), cards: { ...learned(words(1), next), ...learned(words(3), next) }, done: {} }, { day: next })).toEqual({ 'N5:vocab:3': next })
  })

  test('reading and listening: the day of the last item', () => {
    const format = n5.path.stages.flatMap((s) => s.steps).find((s) => s.kind === 'reading' && s.format !== 'cloze') as { format: string }
    const ids = n5.reading.passages.filter((p) => p.format === format.format).map((p) => p.id)
    const done = Object.fromEntries(ids.map((id, i) => [id, at(plus('2026-12-10', i), 90)]))
    expect(found({ stepDays: { N5: '2026-12-01' }, days: days('2026-12-10'), done })).toEqual({ [`N5:reading:${format.format}`]: plus('2026-12-10', ids.length - 1) })
  })

  test('a learner who changes to the other path: the same kanji lessons keep their day, and count once', () => {
    const steps = readerPath(n5.path, 'chinese').stages.flatMap((s) => s.steps)
    const long = steps.find((s) => s.kind === 'kanji' && s.to && s.to > s.lesson) as { lesson: number; to: number; kind: 'kanji' }
    const key = skipKey('N5', long)
    const all = n5.kanji.filter((k) => k.lesson >= long.lesson && k.lesson <= long.to)
    const p = { stepDays: { N5: '2026-12-01', [key]: '2026-12-05' }, days: days('2026-12-05', TODAY), cards: learned(all, TODAY) }
    expect(found(p, { reader: 'chinese' })).toBeUndefined()
    const other = found(p, { reader: 'other' })!
    expect(Object.keys(other)).toHaveLength(long.to - long.lesson + 1)
    expect(new Set(Object.values(other))).toEqual(new Set(['2026-12-05']))
    const both = { ...p.stepDays, ...other }
    expect(keptSteps(both, 'N5', 'chinese').map(([k]) => k)).toEqual([key])
    expect(keptSteps(both, 'N5', 'other').map(([k]) => k)).toEqual(Object.keys(other))
  })

  test('a clock that was ahead: never a day in the future', () => {
    expect(found({ stepDays: { N5: TODAY }, days: days(TODAY), done: { kana: at(plus(TODAY, 40), 90) } })).toEqual({ 'N5:kana': TODAY })
  })
})

describe('saves and export files', () => {
  const stepDays = { N5: TODAY, 'N5:kana': '2026-12-02', 'N5:vocab:1': '', 'N5:review:1': '-' }
  afterEach(() => vi.unstubAllGlobals())

  test('an export has the days, and a file from before loads as it was', () => {
    const p: ProgressState = { ...EMPTY_PROGRESS, stepDays, days: days(TODAY), cards: learned(words(1), TODAY) }
    const file = JSON.stringify(buildExport(p, { ...DEFAULT_SETTINGS, estimate: false, examCity: 'hongkong' }))
    const back = parseExport(file)!
    expect(back.progress).toEqual({ ...pickProgress(p), last: undefined })
    expect(back.settings).toMatchObject({ estimate: false, examCity: 'hongkong' })
    const old = JSON.parse(file)
    delete old.progress.stepDays
    delete old.settings.estimate
    delete old.settings.examCity
    const loaded = parseExport(JSON.stringify(old))!
    expect(loaded.progress.stepDays).toBeUndefined()
    expect(loaded.progress.cards).toEqual(p.cards)
    // The import replaces everything: the days of the learner before are not mixed in.
    useProgress.setState({ stepDays })
    useProgress.getState().replace(loaded.progress)
    expect(useProgress.getState().stepDays).toBeUndefined()
  })

  test('an old save loads with everything in it; one odd day does not cost the others', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
    // (The tests above had no storage: what they kept in memory is not of this one.)
    useProgress.persist.clearStorage()
    const { stepDays: _, ...old } = { ...pickProgress(EMPTY_PROGRESS), cards: learned(words(1), TODAY), done: { kana: at(TODAY, 90) }, days: days(TODAY), skipped: { 'N5:vocab:2': 5 } }
    store.set(PROGRESS_KEY, JSON.stringify({ state: old, version: 6 }))
    await useProgress.persist.rehydrate()
    expect(useProgress.getState()).toMatchObject(JSON.parse(JSON.stringify(old)))
    expect(useProgress.getState().stepDays).toBeUndefined()
    store.set(PROGRESS_KEY, JSON.stringify({ state: { ...old, stepDays: { ...stepDays, 'N5:guide': 'yesterday' } }, version: 6 }))
    await useProgress.persist.rehydrate()
    expect(useProgress.getState().stepDays).toEqual(stepDays)
    expect(useProgress.getState().cards).toEqual(old.cards)
  })

  test('settings from before: the line is on, and no city was chosen', () => {
    const s = mergeSaved({ lang: 'en' }, DEFAULT_SETTINGS)
    expect(s).toMatchObject({ estimate: true, examCity: undefined })
    expect(pickSettings(s)).not.toHaveProperty('examCity')
    expect(mergeSaved({ estimate: false, examCity: 'hongkong' }, DEFAULT_SETTINGS)).toMatchObject({ estimate: false, examCity: 'hongkong' })
    expect(mergeSaved({ examCity: 'tokyo' }, DEFAULT_SETTINGS).examCity).toBeUndefined()
  })
})

test('a day number and its name are the same day', () => {
  for (const d of ['1970-01-01', '2024-02-29', '2026-12-31', '2027-07-04']) expect(dateOf(dayOf(d))).toBe(d)
  for (const d of ['2027-02-29', '2027-13-01', '', '-', 'x']) expect(dayOf(d)).toBeNaN()
})
