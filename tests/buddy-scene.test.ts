import { beforeEach, describe, expect, it } from 'vitest'
import type { Moment } from '../src/components/Buddy.tsx'
import { nextRounds, PAUSE, sceneOf } from '../src/buddy/scene.ts'
import { newStage, stagesOf } from '../src/buddy/stages.ts'
import { loadOutline } from '../src/data/index.ts'
import { pathInput, skipKeys, stepState } from '../src/lib/path.ts'
import { mergeBuddy, useBuddy } from '../src/store/buddy.ts'
import { useProgress } from '../src/store/progress.ts'

const NOON = new Date('2026-12-25T12:00:00')
const look = async (moment: Moment, at = NOON) => {
  const { mood, says, shown } = await sceneOf(moment, at)
  shown?.()
  return [mood, says?.[0]]
}
const result = (score: number, more: object = {}): Moment => ({ at: 'result', score, ...more })
const home: Moment = { at: 'home', level: 'N5', complete: false }
const STAGE = { kana: { at: 1 }, 'topic:pronunciation:N5': { at: 1 }, 'topic:sentence-basics:N5': { at: 1 }, 'guide:N5': { at: 1 } }

beforeEach(() => {
  useBuddy.setState({ on: true, lively: false, pictures: 1, seen: {}, rounds: { n: 0, at: 0 } })
  useProgress.setState({ cards: {}, done: {}, checkpoints: {}, skipped: {} })
})

describe('what the buddy shows', () => {
  it('after a round: by the score', async () => {
    expect(await look(result(90))).toEqual(['cheer', 'buddy.cheer'])
    expect(await look(result(89))).toEqual(['happy', 'buddy.happy'])
    expect(await look(result(60))).toEqual(['happy', 'buddy.happy'])
    expect(await look(result(59))).toEqual(['comfort', 'buddy.comfort'])
    // The page itself says that all was right.
    expect(await look(result(100, { praised: true }))).toEqual(['cheer', undefined])
  })
  it('a passed checkpoint is celebrated, and a passed test is never comforted', async () => {
    expect(await look(result(72, { passed: 'checkpoint' }))).toEqual(['celebrate', 'buddy.passed'])
    expect(await look(result(52, { passed: 'test' }))).toEqual(['happy', 'buddy.happy'])
    expect(await look(result(52))).toEqual(['comfort', 'buddy.comfort'])
  })
  it('a stage finished since the last look is celebrated once; those of before are no news', async () => {
    useProgress.setState({ done: STAGE })
    expect(await look(home)).toEqual(['hello', 'buddy.hello.day'])
    useBuddy.setState({ seen: { N5: [] } })
    expect(await look(result(95, { praised: true }))).toEqual(['celebrate', 'buddy.stage'])
    expect(await look(home)).toEqual(['hello', 'buddy.hello.day'])
  })
  it('a round that went badly is comforted, also when it finished a stage: Home celebrates that later', async () => {
    useProgress.setState({ done: STAGE })
    useBuddy.setState({ seen: { N5: [] } })
    expect(await look(result(40))).toEqual(['comfort', 'buddy.comfort'])
    expect(await look(home)).toEqual(['celebrate', 'buddy.stage'])
  })
  it('the last stage of a level: the whole level is celebrated, on the result page and on Home', async () => {
    const steps = (await loadOutline('N5')).path!.stages.flatMap((s) => s.steps)
    useProgress.setState({ skipped: Object.fromEntries(steps.flatMap((s) => skipKeys('N5', s)).map((k) => [k, 1])) })
    useBuddy.setState({ seen: { N5: ['start'] } })
    expect(await look(result(80, { passed: 'test' }))).toEqual(['celebrate', 'buddy.level'])
    expect(await look({ at: 'home', level: 'N5', complete: true })).toEqual(['celebrate', 'buddy.level'])
  })
  it('lively: every third practice round in a row suggests a break; quiet never does', async () => {
    const at = (min: number) => new Date(NOON.getTime() + min * 60_000)
    for (let i = 0; i < 4; i++) expect((await look(result(70, { practice: true }), at(i)))[1]).toBe('buddy.happy')
    useBuddy.setState({ lively: true })
    const said = []
    for (let i = 0; i < 6; i++) said.push((await look(result(70, { practice: true }), at(i * 5)))[1])
    expect(said).toEqual(['buddy.happy', 'buddy.happy', 'buddy.break', 'buddy.happy', 'buddy.happy', 'buddy.break'])
    // Half an hour without a round was a break; a clock that was set back is no reason to nag.
    expect(nextRounds({ n: 2, at: 0 }, PAUSE)).toEqual({ n: 1, at: PAUSE })
    expect(nextRounds({ n: 2, at: 1000 }, 500)).toEqual({ n: 1, at: 500 })
    // A test is no practice round.
    useBuddy.setState({ rounds: { n: 2, at: NOON.getTime() } })
    expect((await look(result(70)))[1]).toBe('buddy.happy')
  })
  it('after an answer: happy when it was right, thinking when not; asleep where there is nothing to do', async () => {
    expect((await look({ at: 'answer', outcome: true }))[0]).toBe('happy')
    expect((await look({ at: 'answer', outcome: false }))[0]).toBe('think')
    expect((await look({ at: 'answer', outcome: 'skipped' }))[0]).toBe('study')
    expect(await look({ at: 'empty' })).toEqual(['sleep', undefined])
  })
})

it('stages that were cut in two are no news: what the buddy knew of N5 is forgotten once, the other levels stay', async () => {
  const { migrate, version, merge } = useBuddy.persist.getOptions()
  expect(version).toBe(3)
  const saved = { on: true, lively: true, pictures: 2, seen: { N5: ['start', 'people'], N4: ['start'] }, rounds: { n: 1, at: 5 } }
  const now = merge!(await migrate!(saved, 2), useBuddy.getState())
  expect(now).toMatchObject({ on: true, lively: true, pictures: 2, seen: { N4: ['start'] }, rounds: { n: 1, at: 5 } })
  expect(now.seen.N5).toBeUndefined()
  expect(merge!(await migrate!(saved, 1), useBuddy.getState()).seen).toEqual({})
  // The first look finds the finished stages and says nothing.
  useProgress.setState({ done: STAGE })
  useBuddy.setState(now)
  expect((await newStage('N5')).is).toBe(false)
  expect(useBuddy.getState().seen.N5).toEqual(['start'])
})

describe('the stages of the sticker book', () => {
  it('are finished exactly when the path shows them so, for steps done and steps skipped', async () => {
    expect((await stagesOf('N5')).filter((s) => s.done)).toEqual([])
    useProgress.setState({ done: STAGE })
    expect((await stagesOf('N5')).filter((s) => s.done).map((s) => s.id)).toEqual(['start'])
    const data = await loadOutline('N5')
    const second = data.path!.stages[1]
    useProgress.setState({ skipped: Object.fromEntries(second.steps.flatMap((s) => skipKeys('N5', s)).map((k) => [k, 1])) })
    const input = pathInput(data, { ...useProgress.getState(), passed: false })
    expect(second.steps.every((s) => stepState(s, input).complete)).toBe(true)
    expect((await stagesOf('N5')).filter((s) => s.done).map((s) => s.id)).toEqual(['start', second.id])
  })
  it('a level that was not touched still has its squares', async () => {
    const all = await stagesOf('N1')
    expect(all.length).toBeGreaterThan(5)
    expect(all.some((s) => s.done)).toBe(false)
  })
})

it('a damaged save is as at the start, and only a clear yes switches it on', () => {
  const start = { on: false, lively: false, pictures: 0, seen: {}, rounds: { n: 0, at: 0 } }
  for (const x of [undefined, null, 'x', [], { on: 'yes', lively: 1, pictures: -2, seen: 'x', rounds: null }]) expect(mergeBuddy(x, start)).toEqual(start)
  expect(mergeBuddy({ on: true, pictures: 3, seen: { N5: ['start', 4], N9: ['x'] }, rounds: { n: 2, at: 9 } }, start)).toEqual({ ...start, on: true, pictures: 3, seen: { N5: ['start'] }, rounds: { n: 2, at: 9 } })
})
