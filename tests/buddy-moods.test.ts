import { describe, expect, it } from 'vitest'
import { hourOf, moodOfScore, MOODS, picturesFor, type Mood } from '../src/buddy/moods.ts'

const p = (id: string, ...moods: Mood[]) => ({ id, moods })

describe('the picture for a moment', () => {
  it('is one with that mood; one picture can have several', () => {
    const all = [p('a', 'hello', 'happy'), p('b', 'happy'), p('c', 'sleep')]
    expect(picturesFor('happy', all).map((x) => x.id)).toEqual(['a', 'b'])
    expect(picturesFor('sleep', all).map((x) => x.id)).toEqual(['c'])
  })
  it('is the closest one when there is none, and there is always one when there is any picture', () => {
    expect(picturesFor('celebrate', [p('a', 'sleep'), p('b', 'cheer')]).map((x) => x.id)).toEqual(['b'])
    for (const has of MOODS) for (const wants of MOODS) expect(picturesFor(wants, [p('a', has)]), `${wants} with ${has} only`).toHaveLength(1)
    expect(picturesFor('happy', [])).toEqual([])
  })
  it('after a low score it is a laughing one only when there is nothing else', () => {
    for (const calm of ['hello', 'study', 'think', 'sticker', 'sleep'] as const)
      expect(picturesFor('comfort', [p('laughs', 'happy', 'cheer', 'celebrate'), p('calm', calm)]).map((x) => x.id)).toEqual(['calm'])
  })
})

it('a score of 90 cheers, 60 is happy, and less is comforted', () => {
  expect([100, 90, 89, 60, 59, 0].map(moodOfScore)).toEqual(['cheer', 'cheer', 'happy', 'happy', 'comfort', 'comfort'])
})

it('says hello by the hour', () => {
  expect([4, 5, 10, 11, 17, 18, 22, 23, 0].map(hourOf)).toEqual(['night', 'morning', 'morning', 'day', 'day', 'evening', 'evening', 'night', 'night'])
})
