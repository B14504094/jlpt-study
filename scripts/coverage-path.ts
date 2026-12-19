/**
 * npm run coverage:path [-- <level>]
 *
 * For each level with a study path: how many steps it has, and any content of the level the path does not
 * reach (a lesson, topic, reading or listening set, conjugation lesson, the guide, checkpoint or mock exam),
 * reaches twice, or that does not exist, plus the order rules (reviews every 8–10 steps, the checkpoint and
 * then the mock exam last). Exits non-zero on any problem; `npm run validate` fails on the same problems.
 */
import { mainLessons } from './lib/kanjiLayout.ts'
import { join } from 'node:path'
import { LEVELS, TOPICS, type GrammarFile, type KanjiFile, type Level, type ListeningFile, type PathFile, type ReadingFile, type TopicFile, type VocabItem } from '../src/data/schema.ts'
import { CONTENT, DATA, existsSync, lower, readJson } from './lib/paths.ts'
import { levelCounts } from './lib/manifest.ts'
import { coverageProblems, pathCoverage, type PathNeeds } from './lib/pathCoverage.ts'

export function pathNeeds(level: Level): PathNeeds {
  const lv = lower(level)
  const vocab = readJson<VocabItem[]>(join(DATA, 'vocab', `${lv}.json`))
  const grammar = readJson<GrammarFile>(join(DATA, 'grammar', `${lv}.json`))
  const kanji = readJson<KanjiFile>(join(DATA, 'kanji', `${lv}.json`))
  const reading = existsSync(join(DATA, 'reading', `${lv}.json`)) ? readJson<ReadingFile>(join(DATA, 'reading', `${lv}.json`)) : undefined
  const listening = existsSync(join(DATA, 'listening', `${lv}.json`)) ? readJson<ListeningFile>(join(DATA, 'listening', `${lv}.json`)) : undefined
  return {
    vocabLessons: vocab.reduce((m, v) => Math.max(m, v.lesson), 0),
    grammarLessons: grammar.lessons.length,
    kanjiLessons: mainLessons(kanji.kanji),
    topics: TOPICS.filter((t) => {
      const f = join(DATA, 'topics', `${t}.json`)
      return existsSync(f) && readJson<TopicFile>(f).levels.some((l) => l.level === level)
    }),
    reading: [...new Set(reading?.passages.map((p) => p.format) ?? []), ...(reading?.cloze.length ? ['cloze'] : [])],
    listening: [...new Set(listening?.items.map((i) => i.format) ?? [])],
    kana: level === 'N5',
    namedVocab: Object.keys(levelCounts(level).vocabNames ?? {}).map(Number),
  }
}

function main() {
const only = process.argv[2]?.toUpperCase()
let bad = 0
const rows = []
for (const level of LEVELS) {
  if (only && only !== level) continue
  const file = join(CONTENT, 'path', `${lower(level)}.json`)
  if (!existsSync(file)) continue
  const path = readJson<PathFile>(file)
  const c = pathCoverage(path, pathNeeds(level))
  const kinds: Record<string, number> = {}
  for (const s of path.stages.flatMap((x) => x.steps)) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1
  rows.push({ level, stages: path.stages.length, steps: c.steps, ...kinds })
  const problems = coverageProblems(c, level)
  if (problems.length) {
    bad += problems.length
    console.error(`\n${level}:`)
    for (const p of problems) console.error(`  - ${p}`)
  }
}
console.table(rows)
if (bad) {
  console.error(`\n✗ ${bad} path problem(s)`)
  process.exit(1)
}
console.log('✓ every path reaches all of its level once')
}

if (process.argv[1]?.endsWith('coverage-path.ts')) main()
