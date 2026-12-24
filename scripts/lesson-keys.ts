/** Under which keys the app remembers every question of a lesson (src/lib/asked.ts), as JSON: for the browser tests.
 *  npx tsx scripts/lesson-keys.ts N5 grammar 2 other */
import { askedKey } from '../src/lib/asked.ts'
import type { Level } from '../src/data/schema.ts'
import { lessonSize, type LessonKind } from './lib/rounds.ts'

const [level, kind, lesson, reader] = process.argv.slice(2)
console.log(JSON.stringify([...lessonSize(level as Level, kind as LessonKind, Number(lesson), reader === 'chinese' ? 'chinese' : 'other')].map(askedKey)))
