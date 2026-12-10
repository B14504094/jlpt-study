import { describe, expect, it } from 'vitest'
import { parseExport, buildExport } from '../src/lib/backup.ts'
import { checkReading, normalizeKana } from '../src/lib/kana.ts'
import { itemPassed } from '../src/lib/path.ts'
import { buildSearchIndex, search } from '../src/lib/search.ts'
import { secondsLeft } from '../src/lib/clock.ts'
import { review } from '../src/lib/srs.ts'
import { longestStreak } from '../src/lib/streak.ts'
import { EMPTY_PROGRESS, useProgress } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { n5 } from './helpers.ts'

describe('typed answers with a doubled final n (IME style)', () => {
  it('reads a final nn as one ん', () => {
    expect(normalizeKana('honn')).toBe('ほん')
    expect(normalizeKana('nihonn')).toBe('にほん')
    expect(checkReading('nihonn', 'にほん')).toBe(true)
    expect(checkReading('hon', 'ほん')).toBe(true)
  })

  it('does not change other words', () => {
    expect(normalizeKana('onna')).toBe('おんな')
    expect(normalizeKana('kinen')).toBe('きねん')
    expect(normalizeKana("kin'en")).toBe('きんえん')
  })
})

describe('dictionary-style English search', () => {
  const index = buildSearchIndex(n5.vocab, n5.grammar)
  const words = (q: string) => search(index, q).vocab.map((v) => v.text)

  it('finds a verb searched as "to eat"', () => {
    expect(words('to eat')).toContain('食べる')
    expect(words('To eat ')).toContain('食べる')
    expect(words('eat')).toContain('食べる')
  })

  it('still finds words that start with "to"', () => {
    expect(words('tomorrow').length).toBeGreaterThan(0)
  })
})

describe('longestStreak in a time zone with a 30-minute offset from noon', () => {
  it('counts ten days in a row across the clock changes in London', () => {
    const before = process.env.TZ
    process.env.TZ = 'Europe/London'
    try {
      const run = (y: number, m: number, d0: number) =>
        Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${y}-${String(m).padStart(2, '0')}-${String(d0 + i).padStart(2, '0')}`, 1]))
      expect(longestStreak(run(2026, 3, 24))).toBe(10) // 29 March 2026: clocks go forward
      expect(longestStreak(run(2026, 10, 20))).toBe(10) // 25 October 2026: clocks go back
    } finally {
      if (before === undefined) delete process.env.TZ
      else process.env.TZ = before
    }
  })
})

describe('the test clock follows a deadline', () => {
  it('is right after the timers were suspended for a while', () => {
    const start = 1_000_000
    const deadline = start + 105 * 60_000
    expect(secondsLeft(deadline, start)).toBe(105 * 60)
    // Ten minutes pass with the tab hidden and no tick: the next tick shows the real time left.
    expect(secondsLeft(deadline, start + 10 * 60_000)).toBe(95 * 60)
    expect(secondsLeft(deadline, start + 10 * 60_000 + 400)).toBe(95 * 60 - 0)
    expect(secondsLeft(deadline, deadline + 5000)).toBe(0)
  })
})

describe('study streak and path rules', () => {
  it('a test or a reading item counts as a day of study', () => {
    useProgress.setState({ ...EMPTY_PROGRESS })
    useProgress.getState().touchDay()
    const days = useProgress.getState().days
    expect(Object.values(days)).toEqual([1])
    expect(useProgress.getState().cards).toEqual({})
  })

  it('a reading or listening item counts for the path only with a good score', () => {
    expect(itemPassed({ at: 1 })).toBe(true)
    expect(itemPassed({ at: 1, score: 100 })).toBe(true)
    expect(itemPassed({ at: 1, score: 80 })).toBe(true)
    expect(itemPassed({ at: 1, score: 0 })).toBe(false)
    expect(itemPassed({ at: 1, score: 50 })).toBe(false)
    expect(itemPassed(undefined)).toBe(false)
  })
})

describe('backup validation', () => {
  const card = { ef: 2.5, iv: 6, reps: 2, due: 20_000, lapses: 0 }
  const file = (c: object) => JSON.stringify(buildExport({ ...EMPTY_PROGRESS, cards: { 'n5-v-0001': c as never } }, DEFAULT_SETTINGS))

  it('accepts a card the app itself could have written', () => {
    expect(parseExport(file(card))).toBeDefined()
  })

  it('rejects values the app never writes', () => {
    expect(parseExport(file({ ...card, ef: 1.0 }))).toBeUndefined()
    expect(parseExport(file({ ...card, iv: 2.5 }))).toBeUndefined()
    expect(parseExport(file({ ...card, due: 9007199254740991 }))).toBeUndefined()
  })

  it('the interval never passes 100 years', () => {
    let c = review(undefined, 5, 20_000)
    for (let i = 0; i < 30; i++) c = review(c, 5, c.due)
    expect(c.iv).toBeLessThanOrEqual(36_500)
  })
})

describe('conjugation drill choices', () => {
  it('does not offer the passive as a wrong potential for a Group 1 verb', async () => {
    const { conjMcQuestion } = await import('../src/lib/conjDrill.ts')
    const { mulberry32 } = await import('../src/lib/rng.ts')
    const v = n5.vocab.find((x) => x.word === '飲む')!
    const c = { word: v.word, reading: v.reading, group: 1 as const }
    for (let seed = 1; seed < 40; seed++) {
      const q = conjMcQuestion(v, c, 'potential', mulberry32(seed))
      if (!q) continue
      const shown = q.options.map((o) => (o.t === 'ja' ? o.furi.replace(/\{([^|]*)\|[^}]*\}/g, '$1') : ''))
      expect(shown, String(seed)).not.toContain('飲まれる')
    }
  })
})
