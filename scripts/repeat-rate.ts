/**
 * How much of a lesson's practice was asked before, when it is practised again and again: every lesson of words, grammar
 * and kanji, 6 rounds, as the app builds them (scripts/lib/rounds.ts). Two questions are the same when the kind, the item
 * and the sentence are; other wrong options do not make a question new. Then the same for the topic chapters, the extra
 * practice of reading and listening (「再練一組」), and mock exams taken after all the practice was done.
 *
 *   npx tsx scripts/repeat-rate.ts [n5 …] [--only vocab|grammar|kanji|topics|texts|mocks] [--forget] [--lessons] [--rounds 6]
 *
 * `--forget`: as it was before the app remembered what it asked. `--lessons`: the lessons with the fewest questions.
 */
import { LEVELS, type Level } from '../src/data/schema.ts'
import { parseLevel } from './lib/paths.ts'
import { lessonSize, lessonsOf, rounds, type LessonKind } from './lib/rounds.ts'
import { mocks, practiceTexts, setsBeforeRepeat, topicRounds, topicsOf } from './lib/textRounds.ts'

const args = process.argv.slice(2)
const at = args.indexOf('--rounds')
const ROUNDS = at >= 0 ? Number(args[at + 1]) : 6
const wanted = args.filter((a, i) => /^n[1-5]$/i.test(a) && (at < 0 || i !== at + 1)).map(parseLevel)
const forget = args.includes('--forget')
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined
const pc = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`

if (only !== 'texts' && only !== 'mocks') console.log(`level  lessons   reader   asked before in round 2 to ${ROUNDS}${' '.repeat(Math.max(0, 7 * (ROUNDS - 1) - 27))}  different questions, in rounds (mean, least)`)
const levels = (wanted.length ? wanted : LEVELS) as Level[]
for (const level of levels)
  for (const kind of (['vocab', 'grammar', 'kanji'] as const).filter((k) => !only || only === k) as LessonKind[])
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

for (const level of only && only !== 'topics' ? [] : levels)
  for (const reader of ['chinese', 'other'] as const) {
    const all = topicsOf(level).map((id) => ({ id, ...topicRounds(id, level, reader, ROUNDS) }))
    const row = Array.from({ length: ROUNDS - 1 }, (_, i) => pc(all.reduce((n, t) => n + t.rounds[i + 1].repeats, 0), all.reduce((n, t) => n + t.rounds[i + 1].asked, 0)).padStart(7))
    const worth = all.map((t) => t.size / t.rounds[0].asked)
    console.log(`${level}     topics    ${reader.padEnd(8)}${row.join('')}     ${(worth.reduce((a, b) => a + b, 0) / worth.length).toFixed(1).padStart(5)}  ${Math.min(...worth).toFixed(1)}`)
    if (args.includes('--lessons')) for (const t of all) console.log(`         ${t.id.padEnd(22)} ${t.size} questions; asked before: ${t.rounds.slice(1).map((r) => `${r.repeats}/${r.asked}`).join(' ')}`)
  }

if (!only || only === 'texts') {
  console.log('\nlevel  texts to practise       on the path   extra   sets of extra practice before one comes again')
  for (const level of levels) {
    const { path, more } = practiceTexts(level)
    const sets = setsBeforeRepeat(level)
    for (const skill of ['reading', 'listening'] as const)
      console.log(`${level}     ${skill.padEnd(22)}  ${String(path.filter((x) => x.skill === skill).length).padStart(11)} ${String(more.filter((x) => x.skill === skill).length).padStart(7)}   ${sets.filter((s) => s.skill === skill).map((s) => `${s.format} ${s.sets}`).join(', ')}`)
  }
}

if (!only || only === 'mocks') {
  console.log('\nlevel  mock exams after all the practice: reading texts and recordings met before, exam 1 to 4')
  for (const level of levels) console.log(`${level}     ${mocks(level).map((m) => `${m.before}/${m.taken.length}`.padStart(7)).join('')}`)
}
