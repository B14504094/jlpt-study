import { kanjiLessonsNeeded, levelsNeeded, topicsNeeded, type QuizConfig, type QuizContent, type QuizLevel } from '../lib/customQuiz.ts'
import type { Level, StrokeFile, TopicFile, TopicId, VocabItem } from './schema.ts'
import { loadKanjiParts, loadKanjiStrokes, loadLevel, loadTopic, loadVocabItems, useLoad, type Loadable } from './index.ts'

/**
 * Everything a custom quiz needs: the levels of its sources (and the easier levels for conjugation),
 * the topics, and the words under its kanji that come from other levels. Every file is in the
 * offline cache, so this works without a connection once the app has been installed or visited.
 */
export async function loadQuizContent(config: Pick<QuizConfig, 'sources' | 'lists'>): Promise<QuizContent> {
  const levelList = levelsNeeded(config)
  const [datas, topicFiles] = await Promise.all([Promise.all(levelList.map(loadLevel)), Promise.all(topicsNeeded(config).map(loadTopic))])
  const levels = new Map<Level, QuizLevel>(datas.map((d) => [d.level, d]))
  const words = new Map<string, VocabItem>()
  for (const d of datas) for (const v of d.vocab) words.set(v.id, v)
  // A kanji's words may be from an easier level that is not loaded.
  const missing = [...new Set(datas.flatMap((d) => d.kanji.flatMap((k) => k.compounds)))].filter((id) => !words.has(id))
  for (const v of await loadVocabItems(missing)) words.set(v.id, v)
  const topics = new Map<TopicId, TopicFile>()
  for (const f of topicFiles) if (f) topics.set(f.id, f)
  // Building and tracing kanji: the parts, and the strokes of the kanji lessons asked about. Without them (a
  // file that failed to load) those two types are not offered; everything else still works.
  const lessons = kanjiLessonsNeeded(config, levels)
  if (!lessons.length) return { levels, topics, words }
  const [parts, ...strokeFiles] = await Promise.all([
    loadKanjiParts().catch(() => undefined),
    ...lessons.map((x) => loadKanjiStrokes(x.level, x.lesson).catch(() => ({}) as StrokeFile)),
  ])
  return { levels, topics, words, parts, strokes: Object.assign({}, ...strokeFiles) as StrokeFile }
}

/** The content for a selection; reloads only when the levels or topics it needs change. */
export function useQuizContent(config: Pick<QuizConfig, 'sources' | 'lists'> | undefined): Loadable<QuizContent> {
  // Kanji sources and listed kanji too: their strokes are loaded with the content.
  const kanji = config ? [...config.sources.filter((s) => s.startsWith('kanji:')), ...Object.values(config.lists ?? {}).flat().filter((id) => /^n[1-5]-k-/.test(id))].sort() : []
  const key = config ? `${levelsNeeded(config).join(',')}|${topicsNeeded(config).sort().join(',')}|${kanji.join(',')}` : undefined
  return useLoad(key, () => loadQuizContent(config!))
}
