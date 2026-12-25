/** What one lesson's practice is made of. */
import { NO_EXTRA, type KanjiExtra, type LessonExtra } from '../lib/extra.ts'
import type { FoldedKanji } from '../lib/foldedKanji.ts'
import type { KanjiParts } from '../lib/kanjiPractice.ts'
import { lessonOptionItems } from '../lib/optionScope.ts'
import { kanjiLessons, type Reader } from '../lib/readerPath.ts'
import { loadFoldedKanji, loadKanjiParts, loadKanjiStrokes, loadLevel, withItems, type LevelData } from './index.ts'
import { loadExtras, loadKanjiExtra, loadKanjiWords, loadOptions } from './options.ts'
import type { Drill, Level, StrokeFile, VocabItem } from './schema.ts'

export interface PracticeStep {
  kind: 'vocab' | 'grammar' | 'kanji'
  lesson: number
  /** The last lesson of a kanji step of readers of Chinese. */
  to?: number
}

export interface PracticeContent {
  data: LevelData
  /** For a kanji lesson: the words under its kanji, and further ones with them. */
  words: ReadonlyMap<string, VocabItem>
  kanjiExtra?: KanjiExtra
  strokes?: StrokeFile
  parts?: KanjiParts
  /** The kanji a reader of Chinese meets in this vocabulary lesson. */
  folded: readonly FoldedKanji[]
  /** The written questions of the lesson. */
  drills: readonly Drill[]
  /** More sentences for its items, and a short talk. */
  extra: LessonExtra
}

/** The lesson's own files with its judged options (each file has several lessons), never the whole level. */
export async function loadPractice(level: Level, { kind, lesson, to }: PracticeStep, reader: Reader | undefined): Promise<PracticeContent> {
  if (kind === 'kanji') {
    const lessons = kanjiLessons({ lesson, to })
    const data = await loadLevel(level, { kanji: lessons, path: true })
    const [words, kanjiExtra, strokes, parts] = await Promise.all([
      loadKanjiWords(data.kanji),
      loadKanjiExtra(level, lessons),
      // Tracing and building the kanji: without the files (offline before they were saved) those kinds stay out.
      Promise.all(lessons.map((l) => loadKanjiStrokes(level, l))).then((files) => Object.assign({}, ...files) as StrokeFile, () => undefined),
      loadKanjiParts().catch(() => undefined),
      loadOptions(lessons.flatMap((l) => lessonOptionItems(data, kind, l))),
    ])
    return { data, words, kanjiExtra, strokes, parts, folded: [], drills: [], extra: NO_EXTRA }
  }
  const [data, extras, folded] = await Promise.all([
    loadLevel(level, kind === 'vocab' ? { vocab: [lesson], path: true } : { grammar: [lesson], path: true }),
    loadExtras(level, `${kind}:${lesson}`),
    kind === 'vocab' && reader === 'chinese' ? loadFoldedKanji(level, lesson) : [],
  ])
  await loadOptions(lessonOptionItems(data, kind, lesson))
  // With what its questions use of other lessons: the items of the written ones, the verbs that sentences are rewritten with.
  const more = [...extras.words, ...extras.verbs.filter((v) => v.level === level)]
  return { data: withItems(data, more, extras.points), words: data.vocabById, folded, drills: extras.drills, extra: extras.extra }
}
