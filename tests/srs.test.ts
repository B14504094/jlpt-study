import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../src/lib/rng.ts'
import { MAX_INTERVAL, MIN_EASE, byNeed, dayKey, dayNumber, dueIds, roundDone, roundLeft, gradeFromAnswer, isDue, isLearned, newCard, review, type Card } from '../src/lib/srs.ts'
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

  it('a right answer that comes late counts for the days that really passed', () => {
    const six: Card = { ef: 2.5, iv: 6, reps: 2, due: today, lapses: 0 }
    expect(review(six, 4, today).iv).toBe(15)
    expect(review(six, 4, today + 14)).toMatchObject({ iv: 50, due: today + 64, reps: 3 })
    // "Hard" too, but less.
    expect(review(six, 3, today + 14).iv).toBe(24)
    // The second answer: 6 days on its day, never less than that, more when it was known after a long time.
    const one: Card = { ef: 2.5, iv: 1, reps: 1, due: today, lapses: 0 }
    expect([0, 1, 2, 9].map((late) => review(one, 4, today + late).iv)).toEqual([6, 6, 8, 25])
    // A forgotten card that is known again after ten days.
    expect(review({ ef: 2, iv: 0, reps: 0, due: today, lapses: 2 }, 4, today + 10)).toMatchObject({ iv: 10, reps: 1, lapses: 2 })
    // Forgotten late: it starts again, as before.
    expect(review(six, 1, today + 14)).toMatchObject({ iv: 0, reps: 0, due: today + 14, lapses: 1 })
    expect(review({ ...six, iv: 30_000 }, 4, today + 5000).iv).toBe(MAX_INTERVAL)
  })

  it('the daily round takes forgotten cards first, then those that are latest for their interval', () => {
    const c = (iv: number, late: number, reps = 2): Card => ({ ef: 2.5, iv, reps, due: today - late, lapses: reps ? 0 : 1 })
    const cards = { old: c(200, 60), ten: c(10, 12), one: c(1, 9), fresh: c(1, 0), lost: c(0, 1, 0), lostToday: c(0, 0, 0) }
    expect(byNeed(cards, Object.keys(cards), today, mulberry32(1))).toEqual(['lost', 'lostToday', 'one', 'ten', 'old', 'fresh'])
    // Equals come in any order, so that no level is always first.
    const same = Object.fromEntries(['n1', 'n2', 'n3', 'n4', 'n5'].flatMap((l) => Array.from({ length: 20 }, (_, i) => [`${l}-v-${i}`, c(6, 3)])))
    const first = byNeed(same, Object.keys(same), today, mulberry32(7)).slice(0, 20)
    expect(new Set(first.map((id) => id.slice(0, 2))).size).toBe(5)
    expect([...byNeed(same, Object.keys(same), today, mulberry32(7))].sort()).toEqual(Object.keys(same).sort())
  })

  it('one round a day: done when it was finished or all its cards were answered, and only today', () => {
    expect(roundDone(undefined, '2026-12-28', 20)).toBe(false)
    expect(roundDone({ day: '2026-12-28', n: 12 }, '2026-12-28', 20)).toBe(false)
    expect(roundLeft({ day: '2026-12-28', n: 12 }, '2026-12-28', 20)).toBe(8)
    expect(roundDone({ day: '2026-12-28', n: 20 }, '2026-12-28', 20)).toBe(true)
    expect(roundDone({ day: '2026-12-28', n: 3, done: true }, '2026-12-28', 20)).toBe(true)
    expect(roundLeft({ day: '2026-12-28', n: 3, done: true }, '2026-12-28', 20)).toBe(20)
    expect(roundDone({ day: '2026-12-28', n: 20, done: true }, '2026-12-29', 20)).toBe(false)
    expect(roundLeft({ day: '2026-12-28', n: 12 }, '2026-12-29', 30)).toBe(30)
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
