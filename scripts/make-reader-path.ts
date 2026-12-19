/**
 * Which kanji lessons readers of Chinese take together (src/lib/readerPath.ts), written to content/path/reader.json.
 *
 * A step has only the kanji that differ from Chinese (those with tags). Lessons that follow on are put in one step
 * while it has at most STEP_KANJI of them, from at most MAX_MERGED lessons. A merged step sits where its
 * last lesson was, so its kanji come later on this path: any question in between that then uses a kanji not
 * taught yet (npm run audit:taught on that path) splits the run again, until both paths pass the audit.
 *
 * Run: npm run data:reader-path (then npm run data:merge for every level).
 */
import { kanjiLayout, wordChars } from './lib/kanjiLayout.ts'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Level, type PathFile } from '../src/data/schema.ts'
import { MAX_MERGED, differs, readerPath, type Reader } from '../src/lib/readerPath.ts'
import type { KanjiNotes } from './lib/checks.ts'
import { loadTokenizer } from './lib/particles.ts'
import { CONTENT, lower, readJson } from './lib/paths.ts'
import { applyReaderRuns, type ReaderRuns } from './lib/readerMerge.ts'
import { loadLevel, loadTopics, type FullTokenizer, type LevelData } from './lib/taught.ts'
import { baselineKey, wordAudit } from './lib/taughtWords.ts'

/** Kanji in one step: about a full lesson. */
const STEP_KANJI = 12
const used = wordChars()

/** First guess: lessons that follow on, in path order, up to the size limits. */
function guess(path: PathFile, notes: KanjiNotes): number[][] {
  const placed = kanjiLayout(notes.kanji, used)
  const inLesson = (lesson: number) => placed.filter((k) => k.lesson === lesson && differs(k.kanji)).length
  const lessons = path.stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'kanji' ? [s.lesson] : []))
  const runs: number[][] = []
  let run: number[] = []
  let w = 0
  for (const lesson of lessons) {
    const lw = inLesson(lesson)
    if (run.length && (run.at(-1) !== lesson - 1 || run.length >= MAX_MERGED || w + lw > STEP_KANJI)) {
      runs.push(run)
      run = []
      w = 0
    }
    run.push(lesson)
    w += lw
  }
  if (run.length) runs.push(run)
  return runs.filter((r) => r.length > 1)
}

const tok = (await loadTokenizer()) as unknown as FullTokenizer
const topics = loadTopics()
const written = new Map(LEVELS.map((l) => [l, readJson<PathFile>(join(CONTENT, 'path', `${lower(l)}.json`))]))
const notes = new Map(LEVELS.map((l) => [l, readJson<KanjiNotes>(join(CONTENT, 'kanji', lower(l), 'notes.json'))]))
const runs: ReaderRuns = Object.fromEntries(LEVELS.map((l) => [l, guess(written.get(l)!, notes.get(l)!)]))

const levelsFor = (reader: Reader) => LEVELS.map((l) => loadLevel(l, topics, reader)).filter((d): d is LevelData => !!d)
const base = levelsFor('chinese')
const before = new Set(wordAudit(levelsFor('other'), tok).map((f) => `${f.level}\t${baselineKey(f)}`))
const withRuns = (): LevelData[] => base.map((d) => ({ ...d, path: readerPath(applyReaderRuns(written.get(d.level)!, runs[d.level]), 'chinese') }))

for (let round = 1; ; round++) {
  const levels = withRuns()
  const fresh = wordAudit(levels, tok).filter((f) => !before.has(`${f.level}\t${baselineKey(f)}`))
  if (!fresh.length) break
  let split = 0
  for (const f of fresh) {
    // The run whose merged step comes after this question, with a kanji of the word: split it before that lesson.
    const d = levels.find((x) => x.level === f.level)!
    const placed = kanjiLayout(notes.get(f.level)!.kanji, used)
    const lessonOf = (c: string) => placed.find((k) => k.kanji.char === c)?.lesson
    const steps = d.path.stages.flatMap((s) => s.steps)
    const level: Level = f.level
    for (const c of f.word) {
      const lesson = lessonOf(c)
      if (!lesson) continue
      const r = runs[level]!.findIndex((x) => x.includes(lesson) && x.at(-1) !== lesson)
      if (r < 0) continue
      const at = steps.findIndex((s) => s.kind === 'kanji' && (s.to ?? s.lesson) === runs[level]![r].at(-1))
      if (at < f.n - 1) continue
      const old = runs[level]![r]
      const cut = old.indexOf(lesson) + 1
      runs[level]!.splice(r, 1, ...[old.slice(0, cut), old.slice(cut)].filter((x) => x.length > 1))
      split++
      console.log(`round ${round}: ${level} ${f.step} uses ${f.word} (kanji lesson ${lesson}): split ${old.join('+')}`)
      break
    }
  }
  if (!split) {
    for (const f of fresh) console.error(`not settled: ${f.level} ${f.step} ${f.where} ${f.text} (${f.word})`)
    process.exit(1)
  }
}

const file = join(CONTENT, 'path', 'reader.json')
writeFileSync(file, `{\n${LEVELS.map((l) => `  ${JSON.stringify(l)}: ${JSON.stringify(runs[l])}`).join(',\n')}\n}\n`)
for (const l of LEVELS) {
  const p = written.get(l)!
  const n = (x: PathFile) => x.stages.reduce((a, s) => a + s.steps.length, 0)
  console.log(`${l}: ${n(readerPath(p, 'other'))} steps, readers of Chinese ${n(readerPath(applyReaderRuns(p, runs[l]), 'chinese'))}`)
}
