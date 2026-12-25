/**
 * The next JLPT in Taipei or Hong Kong. Both hold it on the first Sunday of July and of December, so the date is worked
 * out and never goes out of date. src/data/exams.json holds what the organisers have published: a date there takes the
 * place of the worked-out one. All in UTC+8, the time of both cities, wherever the device is.
 */
import { z } from 'zod'
import official from '../data/exams.json'
import { DAY_MS, dateOf, dayOf } from './srs.ts'

export const CITIES = ['taipei', 'hongkong'] as const
export type City = (typeof CITIES)[number]

/** Who holds the exam there: their name is in the interface texts. */
export const ORGANISER: Record<City, string> = {
  taipei: 'https://www.jlpt.tw/',
  hongkong: 'https://www.japanese-edu.org.hk/',
}

/** The only sites that count as a source. */
const OFFICIAL_SITES = ['jlpt.jp', 'jlpt.tw', 'japanese-edu.org.hk']
const isOfficial = (url: string) => {
  const host = /^https:\/\/([^/]+)\//.exec(url)?.[1]
  return OFFICIAL_SITES.some((s) => host === s || host?.endsWith(`.${s}`))
}

const DaySchema = z.string().refine((d) => !Number.isNaN(dayOf(d)), 'not a day (YYYY-MM-DD)')
export const ExamSchema = z
  .strictObject({
    city: z.enum(CITIES),
    date: DaySchema,
    /** The first and the last day to sign up. */
    signUp: z.strictObject({ from: DaySchema, to: DaySchema }).optional(),
    /** The official page that says so, and the day it was read. */
    source: z.string().refine(isOfficial, `only a page of ${OFFICIAL_SITES.join(', ')}`),
    checked: DaySchema,
  })
  .refine((e) => !e.signUp || (e.signUp.from <= e.signUp.to && e.signUp.to < e.date), 'the sign-up comes before the exam')
export type Exam = z.infer<typeof ExamSchema>
export const ExamsSchema = z.array(ExamSchema).superRefine((exams, ctx) => {
  const seen = new Set<string>()
  for (const e of exams) {
    const key = `${e.city} ${sessionOf(e.date)}`
    if (seen.has(key)) ctx.addIssue(`${key}: more than one date`)
    seen.add(key)
  }
})

/** `2027-7` or `2027-12`: the year and which of its two exams. */
function sessionOf(date: string): string {
  const [year, month] = date.split('-').map(Number)
  return `${year}-${month < 10 ? 7 : 12}`
}

const firstSunday = (year: number, month: number): string => {
  const first = Date.UTC(year, month - 1, 1) / DAY_MS
  // Day 0 (1970-01-01) was a Thursday, so day 3 was a Sunday.
  return dateOf(first + ((3 - first) % 7 + 7) % 7)
}

/** The day it is in Taipei and Hong Kong. */
export const examToday = (now: number = Date.now()): number => Math.floor((now + 8 * 3_600_000) / DAY_MS)

export interface NextExam {
  /** `YYYY-MM-DD`. */
  date: string
  /** 0 on the day itself. */
  days: number
  /** What the organiser published; without it the date is only expected. */
  official?: Exam
}

/** The next exam, that of today included. */
export function nextExam(city: City, now: number = Date.now(), published: readonly Exam[] = official as Exam[]): NextExam {
  const today = examToday(now)
  const year = Number(dateOf(today).slice(0, 4))
  const own = published.filter((e) => e.city === city)
  return [year, year + 1]
    .flatMap((y) => [7, 12].map((month) => ({ y, month })))
    .map(({ y, month }): NextExam => {
      const found = own.find((e) => sessionOf(e.date) === `${y}-${month}`)
      const date = found?.date ?? firstSunday(y, month)
      return { date, days: dayOf(date) - today, ...(found && { official: found }) }
    })
    .find((e) => e.days >= 0)!
}

/** Before the learner chooses: by the time zone of the device. The site never asks where they are. */
export function guessCity(zone: string | undefined = timeZone()): City {
  return zone === 'Asia/Hong_Kong' ? 'hongkong' : 'taipei'
}
function timeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return undefined
  }
}
