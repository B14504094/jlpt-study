/** npm run simulate:reviews: how much is remembered after 90 days, with the reviews as they were and as they are. */
import { compare } from './lib/memoryModel.ts'

const { before, repeats, now, cards } = compare({ days: 90, lessons: 3, perLesson: 7 }, 10)
const say = (name: string, x: number) => console.log(`${name}: ${(x * 100).toFixed(1)}% of ${cards} cards remembered after 90 days (${Math.round(x * cards)})`)
say('before 2026-12-28', before)
say('before 2026-12-29', repeats)
say('now              ', now)
