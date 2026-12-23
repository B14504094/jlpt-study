/**
 * npm run data:path -- <level>
 *
 * Writes a first draft of content/path/<level>.json from the built data of the level: one stage per
 * grammar lesson (titled after it) with the vocabulary and kanji lessons spread evenly over the stages,
 * the level's topics in between, reading and listening formats in the second half, then the mock exam
 * and the checkpoint. Run `npm run data:merge -- <level>` first (the counts come from src/data), then
 * merge again to copy the path. Edit the draft by hand where a better order helps, and write the `sheet` lines.
 */
import { mainLessons } from './lib/kanjiLayout.ts'
import { join } from 'node:path'
import type { GrammarFile, KanjiFile, Level, ListeningFile, PathFile, PathStep, ReadingFile, TopicFile, TopicIndex, VocabItem } from '../src/data/schema.ts'
import { CONTENT, DATA, existsSync, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'

const level: Level = parseLevel(process.argv[2])
const lv = lower(level)
const need = <T>(file: string): T => {
  if (!existsSync(file)) {
    console.error(`${file} not found — run npm run data:merge -- ${lv} first.`)
    process.exit(1)
  }
  return readJson<T>(file)
}

const vocab = need<VocabItem[]>(join(DATA, 'vocab', `${lv}.json`))
const grammar = need<GrammarFile>(join(DATA, 'grammar', `${lv}.json`))
const kanji = need<KanjiFile>(join(DATA, 'kanji', `${lv}.json`))
const reading = need<ReadingFile>(join(DATA, 'reading', `${lv}.json`))
const listening = need<ListeningFile>(join(DATA, 'listening', `${lv}.json`))
const index = readJson<TopicIndex>(join(CONTENT, 'topics', 'index.json'))

const vocabLessons = vocab.reduce((m, v) => Math.max(m, v.lesson), 0)
const kanjiLessons = mainLessons(kanji.kanji)
const topics = index
  .map((t) => t.id)
  .filter((id) => {
    const f = join(DATA, 'topics', `${id}.json`)
    return existsSync(f) && readJson<TopicFile>(f).levels.some((l) => l.level === level)
  })
const readingFormats = [...new Set(reading.passages.map((p) => p.format)), ...(reading.cloze.length ? (['cloze'] as const) : [])]
const listeningFormats = [...new Set(listening.items.map((i) => i.format))]

const G = grammar.lessons.length
/** Lessons first … last of `count` that belong to stage i (1-based) of G. */
const share = (count: number, i: number) => {
  const from = Math.floor((count * (i - 1)) / G) + 1
  const to = Math.floor((count * i) / G)
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k)
}
/** Spread n items over stages from `start` to G (1-based), returning the stage of item k. */
const spread = (n: number, start: number) => (k: number) => Math.min(G, start + Math.floor(((k + 0.5) * (G - start + 1)) / n))

const topicStage = spread(topics.length, 1)
const skills: PathStep[] = [
  ...readingFormats.map((format): PathStep => ({ kind: 'reading', format })),
  ...listeningFormats.map((format): PathStep => ({ kind: 'listening', format })),
]
const skillStage = spread(skills.length, Math.ceil(G / 2))

const stages: Omit<PathFile['stages'][number], 'sheet'>[] = [
  {
    id: 'start',
    title: { en: `Getting started with ${level}`, zhHant: `${level} 入門準備` },
    about: {
      en: `See what the ${level} test looks like and review the conjugation forms before the first lessons.`,
      zhHant: `先了解 ${level} 考試的樣子，並在第一課之前複習動詞變化。`,
    },
    steps: [...(level === 'N5' ? [{ kind: 'kana' } as const] : []), { kind: 'guide' }, { kind: 'conjugation' }],
  },
]
grammar.lessons.forEach((l, idx) => {
  const i = idx + 1
  const words = share(vocabLessons, i).map((lesson): PathStep => ({ kind: 'vocab', lesson }))
  const chars = share(kanjiLessons, i).map((lesson): PathStep => ({ kind: 'kanji', lesson }))
  const half = Math.ceil(words.length / 2)
  const steps: PathStep[] = [
    ...words.slice(0, half),
    { kind: 'grammar', lesson: l.lesson },
    ...chars,
    ...words.slice(half),
    ...topics.filter((_, k) => topicStage(k) === i).map((topic): PathStep => ({ kind: 'topic', topic })),
    ...skills.filter((_, k) => skillStage(k) === i),
  ]
  stages.push({
    id: `lesson-${l.lesson}`,
    title: l.title,
    about: {
      en: `Grammar lesson ${l.lesson} with the words and kanji that go with it.`,
      zhHant: `文法第 ${l.lesson} 課，以及搭配的單字與漢字。`,
    },
    steps,
  })
})
stages.push({
  id: 'exam',
  title: { en: 'Exam practice', zhHant: '模擬考與總複習' },
  about: {
    en: `Take the timed ${level} mock exam, review what you missed, then pass the checkpoint to finish ${level}.`,
    zhHant: `完成限時的 ${level} 模擬考並複習錯題，再通過檢定測驗，完成 ${level}。`,
  },
  steps: [{ kind: 'mock' }, { kind: 'checkpoint' }],
})

// The level's text (a line a stage) is written by hand: a draft keeps the lines there are.
const file = join(CONTENT, 'path', `${lv}.json`)
const lines = existsSync(file) ? readJson<PathFile>(file).stages.map((s) => s.sheet) : []
const out: PathFile = { level, stages: stages.map((s, i) => ({ ...s, sheet: lines[i] ?? 'おわり' })) }
writeJson(file, out)
console.log(`${level}: ${stages.length} stages, ${stages.reduce((n, s) => n + s.steps.length, 0)} steps → content/path/${lv}.json`)
