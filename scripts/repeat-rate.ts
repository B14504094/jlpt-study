/**
 * How much of a lesson's practice was asked before, when it is practised again and again: every lesson of words, grammar
 * and kanji, 6 rounds, as the app builds them (scripts/lib/rounds.ts). Two questions are the same when the kind, the item
 * and the sentence are; other wrong options do not make a question new.
 *
 *   npx tsx scripts/repeat-rate.ts [n5 …] [--only kanji] [--forget] [--lessons] [--rounds 6]
 *
 * `--forget`: as it was before the app remembered what it asked. `--lessons`: the lessons with the fewest questions.
 */
import { LEVELS, type Level } from '../src/data/schema.ts'
import { parseLevel } from './lib/paths.ts'
import { lessonSize, lessonsOf, rounds, type LessonKind } from './lib/rounds.ts'

const args = process.argv.slice(2)
const at = args.indexOf('--rounds')
const ROUNDS = at >= 0 ? Number(args[at + 1]) : 6
const wanted = args.filter((a, i) => /^n[1-5]$/i.test(a) && (at < 0 || i !== at + 1)).map(parseLevel)
const forget = args.includes('--forget')
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined
const pc = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`

console.log(`level  lessons   reader   asked before in round 2 to ${ROUNDS}${' '.repeat(Math.max(0, 7 * (ROUNDS - 1) - 27))}  different questions, in rounds (mean, least)`)
for (const level of (wanted.length ? wanted : LEVELS) as Level[])
  for (const kind of (only ? [only] : ['vocab', 'grammar', 'kanji']) as LessonKind[])
    for (const reader of ['chinese', 'other'] as const) {
      const lessons = lessonsOf(level, kind).map((lesson) => {
        const rs = rounds(level, kind, lesson, reader, ROUNDS, { forget })
        const size = lessonSize(level, kind, lesson, reader).size
        return { lesson, rs, size, worth: size / (rs.reduce((n, r) => n + r.questions.length, 0) / rs.length) }
      })
      const row = Array.from({ length: ROUNDS - 1 }, (_, i) => pc(lessons.reduce((n, l) => n + l.rs[i + 1].repeats, 0), lessons.reduce((n, l) => n + l.rs[i + 1].questions.length, 0)).padStart(7))
      const worth = lessons.map((l) => l.worth)
      console.log(`${level}     ${kind.padEnd(8)}  ${reader.padEnd(8)}${row.join('')}     ${(worth.reduce((a, b) => a + b, 0) / worth.length).toFixed(1).padStart(5)}  ${Math.min(...worth).toFixed(1)}`)
      if (args.includes('--lessons'))
        for (const l of [...lessons].sort((a, b) => a.worth - b.worth).slice(0, 5))
          console.log(`         lesson ${String(l.lesson).padEnd(4)} ${l.size} questions, ${l.worth.toFixed(1)} rounds; asked before: ${l.rs.slice(1).map((r) => `${r.repeats}/${r.questions.length}`).join(' ')}`)
    }
