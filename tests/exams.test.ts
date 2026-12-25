import { describe, expect, test } from 'vitest'
import published from '../src/data/exams.json'
import { ExamsSchema, ORGANISER, examToday, guessCity, nextExam, type Exam } from '../src/lib/exams.ts'
import { dateOf, dayOf } from '../src/lib/srs.ts'

/** A moment in Taipei and Hong Kong. */
const there = (day: string, time = '12:00') => Date.parse(`${day}T${time}:00+08:00`)
const byRule = (day: string, time?: string) => {
  const e = nextExam('hongkong', there(day, time), [])
  return [e.date, e.days]
}

describe('the first Sunday of July and December', () => {
  test('the day before, the day of and the day after', () => {
    expect(byRule('2027-07-03')).toEqual(['2027-07-04', 1])
    expect(byRule('2027-07-04')).toEqual(['2027-07-04', 0])
    expect(byRule('2027-07-05')).toEqual(['2027-12-05', 153])
    expect(byRule('2027-12-04')).toEqual(['2027-12-05', 1])
    expect(byRule('2027-12-05')).toEqual(['2027-12-05', 0])
    expect(byRule('2027-12-06')).toEqual(['2028-07-02', 209])
  })
  test('the whole exam day is today, until midnight there', () => {
    expect(byRule('2027-07-04', '00:00')).toEqual(['2027-07-04', 0])
    expect(byRule('2027-07-04', '23:59')).toEqual(['2027-07-04', 0])
    expect(byRule('2027-07-03', '23:59')).toEqual(['2027-07-04', 1])
  })
  test('over New Year', () => {
    expect(byRule('2026-12-26')).toEqual(['2027-07-04', 190])
    expect(byRule('2026-12-31')).toEqual(['2027-07-04', 185])
    expect(byRule('2027-01-01')).toEqual(['2027-07-04', 184])
  })
  test('always a Sunday from the 1st to the 7th, for years to come', () => {
    for (let day = dayOf('2027-01-01'), n = 0; n < 60; n++) {
      const { date } = nextExam('taipei', there(dateOf(day)), [])
      expect(new Date(`${date}T00:00:00Z`).getUTCDay(), date).toBe(0)
      expect(date).toMatch(/^\d{4}-(07|12)-0[1-7]$/)
      day = dayOf(date) + 1
    }
  })
  test('the day is that of Taipei and Hong Kong, wherever the device is', () => {
    // 18:00 on 3 July in New York is 06:00 on 4 July there; 20:00 on 4 July in Los Angeles is 11:00 on 5 July there.
    expect(dateOf(examToday(Date.parse('2027-07-03T18:00:00-04:00')))).toBe('2027-07-04')
    expect(nextExam('taipei', Date.parse('2027-07-03T18:00:00-04:00'), []).days).toBe(0)
    expect(nextExam('taipei', Date.parse('2027-07-04T20:00:00-07:00'), []).date).toBe('2027-12-05')
    expect(nextExam('taipei', Date.parse('2027-07-05T00:30:00+13:00'), []).days).toBe(0)
  })
})

describe('official dates', () => {
  const exam = (x: Partial<Exam>): Exam => ({ city: 'taipei', date: '2027-07-04', source: 'https://www.jlpt.tw/Info/RegInfo.aspx', checked: '2026-12-26', ...x })
  test('take the place of the worked-out date, only in their city', () => {
    const moved = [exam({ date: '2027-07-11' })]
    expect(nextExam('taipei', there('2027-07-05'), moved)).toEqual({ date: '2027-07-11', days: 6, official: moved[0] })
    expect(nextExam('hongkong', there('2027-07-04'), moved)).toEqual({ date: '2027-07-04', days: 0 })
    // Earlier than the rule: it is over.
    expect(nextExam('taipei', there('2027-07-01'), [exam({ date: '2027-06-27' })]).date).toBe('2027-12-05')
    // Old ones stay in the file and do no harm.
    expect(nextExam('taipei', there('2027-07-05'), [exam({})])).toEqual({ date: '2027-12-05', days: 153 })
  })
  test('the file in the project is right, and says where each date is from', () => {
    expect(ExamsSchema.safeParse(published).error).toBeUndefined()
    // jlpt.tw had this one on 26 December 2026; nothing official was found for Hong Kong.
    expect(nextExam('taipei', there('2026-12-26')).official?.source).toBe('https://www.jlpt.tw/Info/RegInfo.aspx')
    expect(nextExam('hongkong', there('2026-12-26')).official).toBeUndefined()
  })
  test('a wrong entry is refused', () => {
    const bad = (x: object) => ExamsSchema.safeParse([exam(x as Partial<Exam>)]).success
    expect(bad({})).toBe(true)
    expect(bad({ signUp: { from: '2027-03-25', to: '2027-04-10' } })).toBe(true)
    expect(bad({ date: '2027-02-30' })).toBe(false)
    expect(bad({ date: '2027/07/04' })).toBe(false)
    expect(bad({ source: 'https://example.com/jlpt.tw/' })).toBe(false)
    expect(bad({ source: 'https://notjlpt.tw/' })).toBe(false)
    expect(bad({ city: 'tokyo' })).toBe(false)
    expect(bad({ signUp: { from: '2027-04-10', to: '2027-03-25' } })).toBe(false)
    expect(bad({ signUp: { from: '2027-07-01', to: '2027-07-20' } })).toBe(false)
    expect(ExamsSchema.safeParse([exam({}), exam({ date: '2027-07-11' })]).success).toBe(false)
  })
})

test('the first guess of the city is by the time zone', () => {
  expect(guessCity('Asia/Hong_Kong')).toBe('hongkong')
  for (const zone of ['Asia/Taipei', 'Asia/Tokyo', 'America/New_York', 'UTC', '']) expect(guessCity(zone)).toBe('taipei')
  expect(['taipei', 'hongkong']).toContain(guessCity())
  for (const url of Object.values(ORGANISER)) expect(url).toMatch(/^https:\/\//)
})
