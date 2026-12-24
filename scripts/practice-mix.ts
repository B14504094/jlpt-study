/**
 * What a lesson's practice is made of, in per cent of its questions, for each level and reader.
 *
 *   npx tsx scripts/practice-mix.ts [n5 …] [--no-drills]
 *
 * Every lesson of words and of grammar is built a few times, as the app does it for a learner who knows nothing yet.
 */
import { join } from 'node:path'
import { LEVELS, type Drill, type Level } from '../src/data/schema.ts'
import { foldKanji, vocabOrder } from '../src/lib/foldedKanji.ts'
import { lessonCtx } from '../src/lib/practiceGen.ts'
import { buildGrammarPractice, buildVocabPractice } from '../src/lib/practiceSession.ts'
import { mixOf, type MixGroup } from '../src/lib/practiceMix.ts'
import { typePrefs } from '../src/lib/practiceTypes.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { DATA, existsSync, lower, parseLevel, readJson } from './lib/paths.ts'
import { quizLevel } from './lib/pool.ts'

const args = process.argv.slice(2)
const wanted = args.filter((a) => !a.startsWith('--')).map(parseLevel)
const SEEDS = 4
const levels = LEVELS.map(quizLevel)
const folded = foldKanji(levels.map((d) => ({ level: d.level, vocab: d.vocab, kanji: d.kanji, lessons: vocabOrder(d.path!) })))
const drillsAt = (l: Level): Drill[] => {
  const file = join(DATA, 'drills', `${lower(l)}.json`)
  return args.includes('--no-drills') || !existsSync(file) ? [] : readJson<Drill[]>(file)
}
const GROUPS: readonly MixGroup[] = ['typedKanji', 'reading', 'written', 'sentence', 'game', 'other']

console.log(`level  lessons   reader   questions  ${GROUPS.map((g) => g.padStart(10)).join('')}   reading in all`)
for (const level of wanted.length ? wanted : LEVELS) {
  const d = levels.find((x) => x.level === level)!
  const drills = drillsAt(level)
  for (const kind of ['vocab', 'grammar'] as const)
    for (const reader of ['chinese', 'other'] as const) {
      const lessons = [...new Set((kind === 'vocab' ? d.vocab : d.grammar).map((x) => x.lesson))]
      const n: Partial<Record<MixGroup, number>> = {}
      let [all, readings] = [0, 0]
      for (const lesson of lessons)
        for (let seed = 1; seed <= SEEDS; seed++) {
          const opts = {
            prefs: typePrefs([], {}, true),
            ctx: lessonCtx(d as never, kind, lesson),
            reader,
            folded: reader === 'chinese' && kind === 'vocab' ? (folded.get(level)?.[lesson] ?? []) : [],
            drills: drills.filter((x) => x.step === `${kind}:${lesson}`),
          }
          const rng = mulberry32(seed * 1000 + lesson)
          const qs = kind === 'vocab' ? buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), opts, rng) : buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), opts, rng)
          for (const q of qs) {
            const m = mixOf(q)
            n[m.group] = (n[m.group] ?? 0) + 1
            if (m.reading) readings++
            all++
          }
        }
      const pc = (x: number) => `${Math.round((100 * x) / all)}%`.padStart(10)
      console.log(`${level}     ${kind.padEnd(8)}  ${reader.padEnd(8)} ${String(Math.round(all / SEEDS)).padStart(8)}   ${GROUPS.map((g) => pc(n[g] ?? 0)).join('')}   ${pc(readings)}`)
    }
}
