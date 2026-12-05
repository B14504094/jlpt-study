import { describe, expect, it } from 'vitest'
import { MIN_EASE, dayKey, dayNumber, dueIds, gradeFromAnswer, isDue, isLearned, newCard, review, type Card } from '../src/lib/srs.ts'
import { currentStreak, longestStreak } from '../src/lib/streak.ts'

describe('SM-2 scheduling', () => {
  const today = 20_000

  it('starts a new card due today with the default ease', () => {
    expect(newCard(today)).toEqual({ ef: 2.5, iv: 0, reps: 0, due: today, lapses: 0 })
  })

  it('grows the interval 1 → 6 → previous × ease on correct answers', () => {
    const a = review(undefined, 4, today)
    expect(a).toMatchObject({ reps: 1, iv: 1, due: today + 1, ef: 2.5 })
    const b = review(a, 4, a.due)
    expect(b).toMatchObject({ reps: 2, iv: 6, due: today + 7 })
    const c = review(b, 4, b.due)
    expect(c).toMatchObject({ reps: 3, iv: 15, due: b.due + 15 })
  })

  it('resets repetitions and keeps the card due today after a wrong answer', () => {
    let card = review(undefined, 4, today)
    card = review(card, 4, today + 1)
    const lapsed = review(card, 1, today + 7)
    expect(lapsed).toMatchObject({ reps: 0, iv: 0, due: today + 7, lapses: 1 })
    expect(lapsed.ef).toBeLessThan(card.ef)
    expect(isDue(lapsed, today + 7)).toBe(true)
    expect(isLearned(lapsed)).toBe(false)
    // The next correct answer starts again from one day.
    expect(review(lapsed, 4, today + 7)).toMatchObject({ reps: 1, iv: 1, lapses: 1 })
  })

  it('raises ease for easy answers and lowers it for hard ones', () => {
    const base = review(undefined, 4, today)
    expect(review(base, 5, today).ef).toBeCloseTo(2.6)
    expect(review(base, 4, today).ef).toBeCloseTo(2.5)
    expect(review(base, 3, today).ef).toBeCloseTo(2.36)
  })

  it('never lets ease fall below the minimum', () => {
    let card: Card | undefined
    for (let i = 0; i < 30; i++) card = review(card, 0, today)
    expect(card!.ef).toBe(MIN_EASE)
    expect(card!.lapses).toBe(30)
  })

  it('gives a shorter step for "hard" than for "good" on a mature card', () => {
    let card = review(undefined, 4, today)
    card = review(card, 4, today + 1)
    const hard = review(card, 3, today + 7)
    const good = review(card, 4, today + 7)
    expect(hard.iv).toBeGreaterThan(card.iv)
    expect(hard.iv).toBeLessThan(good.iv)
  })

  it('always moves a correctly answered card forward', () => {
    let card: Card | undefined
    let day = today
    for (let i = 0; i < 12; i++) {
      const next = review(card, 3, day)
      expect(next.due).toBeGreaterThan(day)
      if (card) expect(next.iv).toBeGreaterThan(card.iv)
      card = next
      day = next.due
    }
  })

  it('maps right / wrong answers to grades', () => {
    expect(gradeFromAnswer(true)).toBe(4)
    expect(gradeFromAnswer(false)).toBe(1)
  })

  it('lists due cards, most overdue first', () => {
    const cards: Record<string, Card> = {
      a: { ef: 2.5, iv: 1, reps: 1, due: today, lapses: 0 },
      b: { ef: 2.5, iv: 6, reps: 2, due: today + 3, lapses: 0 },
      c: { ef: 2.5, iv: 1, reps: 1, due: today - 4, lapses: 0 },
    }
    expect(dueIds(cards, today)).toEqual(['c', 'a'])
    expect(dueIds(cards, today + 3)).toEqual(['c', 'a', 'b'])
  })

  it('counts a card as learned after one correct answer', () => {
    expect(isLearned(undefined)).toBe(false)
    expect(isLearned(review(undefined, 1, today))).toBe(false)
    expect(isLearned(review(undefined, 4, today))).toBe(true)
  })
})

describe('local days and streaks', () => {
  it('uses the local calendar day', () => {
    const lateEvening = new Date(2026, 11, 5, 23, 30)
    const nextMorning = new Date(2026, 11, 6, 0, 30)
    expect(dayKey(lateEvening)).toBe('2026-12-05')
    expect(dayNumber(nextMorning) - dayNumber(lateEvening)).toBe(1)
    expect(dayNumber(new Date(2026, 11, 5, 0, 1))).toBe(dayNumber(lateEvening))
  })

  it('counts consecutive days back from today', () => {
    const now = new Date(2026, 11, 5, 9)
    const days = { '2026-12-05': 3, '2026-12-04': 10, '2026-12-03': 1, '2026-12-01': 5 }
    expect(currentStreak(days, now)).toBe(3)
  })

  it('keeps yesterday’s streak alive until the end of today', () => {
    const now = new Date(2026, 11, 5, 9)
    expect(currentStreak({ '2026-12-04': 2, '2026-12-03': 2 }, now)).toBe(2)
    expect(currentStreak({ '2026-12-03': 2 }, now)).toBe(0)
    expect(currentStreak({}, now)).toBe(0)
  })

  it('finds the longest run, across a month boundary', () => {
    expect(longestStreak({ '2026-11-29': 1, '2026-11-30': 1, '2026-12-01': 1, '2026-12-03': 1, '2026-12-04': 1 })).toBe(3)
    expect(longestStreak({})).toBe(0)
  })
})
