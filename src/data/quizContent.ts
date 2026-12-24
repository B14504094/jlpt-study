import { fullLevelsNeeded, kanjiLessonsNeeded, levelsNeeded, parseSource, quizContentKey, topicsNeeded, type QuizConfig, type QuizContent, type QuizLevel } from '../lib/customQuiz.ts'
import { useMemo } from 'react'
import { useSettings } from '../store/settings.ts'
import { loadDrills, loadOptions } from './options.ts'
import { quizOptionItems } from '../lib/optionScope.ts'
import type { Drill, Level, StrokeFile, TopicFile, TopicId, VocabItem } from './schema.ts'
import { loadConjVocab, loadKanjiParts, loadKanjiStrokes, loadLevel, loadTopic, loadVocabItems, useLoad, type Loadable } from './index.ts'

/**
 * Everything a custom quiz needs but the judged options: the levels of its sources, the verbs and adjectives of the easier levels for
 * conjugation, the topics, and, when kanji are asked about, the words under them that come from other levels.
 * Nothing else: one N1 lesson used to load 6.5 MB. The files of N5 and of every opened level are in the offline cache, so this works without a
 * connection once the app has been installed or visited.
 */
export async function loadQuizContent(config: Pick<QuizConfig, 'sources' | 'lists'>): Promise<QuizContent> {
  const full = fullLevelsNeeded(config)
  const easier = levelsNeeded(config).filter((l) => !full.includes(l))
  const [datas, easierLists, topicFiles] = await Promise.all([
    Promise.all(full.map(loadLevel)),
    Promise.all(easier.map(loadConjVocab)),
    Promise.all(topicsNeeded(config).map(loadTopic)),
  ])
  const levels = new Map<Level, QuizLevel>(datas.map((d) => [d.level, d]))
  const easierVocab = new Map<Level, readonly VocabItem[]>(easier.map((l, i) => [l, easierLists[i]]))
  const words = new Map<string, VocabItem>()
  for (const list of [...easierLists, ...datas.map((d) => d.vocab)]) for (const v of list) words.set(v.id, v)
  const topics = new Map<TopicId, TopicFile>()
  for (const f of topicFiles) if (f) topics.set(f.id, f)
  const lessons = kanjiLessonsNeeded(config, levels)
  if (!lessons.length) return { levels, topics, words, easierVocab }
  // A kanji's words may be from an easier level that is not loaded.
  const missing = [...new Set(datas.flatMap((d) => d.kanji.flatMap((k) => k.compounds)))].filter((id) => !words.has(id))
  for (const v of await loadVocabItems(missing)) words.set(v.id, v)
  // Building and tracing kanji: the parts, and the strokes of the kanji lessons asked about. Without them (a
  // file that failed to load) those two types are not offered; everything else still works.
  const [parts, ...strokeFiles] = await Promise.all([
    loadKanjiParts().catch(() => undefined),
    ...lessons.map((x) => loadKanjiStrokes(x.level, x.lesson).catch(() => ({}) as StrokeFile)),
  ])
  return { levels, topics, words, easierVocab, parts, strokes: Object.assign({}, ...strokeFiles) as StrokeFile }
}

/** The content of the last selection: adding a lesson of the same level keeps it and only loads the lesson's options. */
let last: { key: string; content: Promise<QuizContent> } | undefined

async function contentWithOptions(config: Pick<QuizConfig, 'sources' | 'lists'>): Promise<QuizContent> {
  const key = quizContentKey(config)
  if (last?.key !== key) {
    const content = loadQuizContent(config)
    last = { key, content }
    content.catch(() => {
      if (last?.content === content) last = undefined
    })
  }
  const content = await last!.content
  const lessons = config.sources.flatMap((key) => {
    const s = parseSource(key)
    return s && (s.kind === 'vocab' || s.kind === 'grammar') ? [{ key, level: s.level, step: `${s.kind}:${s.id}` }] : []
  })
  const [drills] = await Promise.all([
    Promise.all(lessons.map(async (x) => [x.key, await loadDrills(x.level, x.step)] as const)),
    loadOptions(quizOptionItems(config, content)),
  ])
  return { ...content, drills: new Map<string, readonly Drill[]>(drills) }
}

/**
 * The content for a selection, with the options of the lessons and items in it. The levels are reloaded only when
 * others are needed: which levels are needed whole, and which only for their verbs and adjectives (a source added at
 * an easier level loads that level whole).
 */
export function useQuizContent(config: Pick<QuizConfig, 'sources' | 'lists'> | undefined): Loadable<QuizContent> {
  const state = useLoad(config && `${quizContentKey(config)}|${[...config.sources].sort().join()}|${JSON.stringify(config.lists ?? {})}`, () => contentWithOptions(config!))
  // The learner's profile decides which kanji questions are asked (lib/readerPath.ts).
  const reader = useSettings((s) => s.reader)
  return useMemo(() => (state.status === 'ready' ? { status: 'ready', data: { ...state.data, reader } } : state), [state, reader])
}

