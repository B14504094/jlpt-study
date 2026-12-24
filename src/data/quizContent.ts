import { useMemo } from 'react'
import { fullLevelsNeeded, kanjiLessonsNeeded, levelsNeeded, parseSource, topicsNeeded, type QuizConfig, type QuizContent, type QuizLevel } from '../lib/customQuiz.ts'
import { itemsByLevel } from '../lib/dataScope.ts'
import { quizOptionItems } from '../lib/optionScope.ts'
import { useSettings } from '../store/settings.ts'
import { loadConjVocab, loadKanjiParts, loadKanjiStrokes, loadLevel, loadTopic, useLoad, withItems, type LevelScope, type Loadable } from './index.ts'
import { lessonsOfItems } from './items.ts'
import { loadExtras, loadKanjiWords, loadOptions } from './options.ts'
import { LEVELS, type Level, type StrokeFile, type TopicFile, type TopicId, type VocabItem } from './schema.ts'

type Config = Pick<QuizConfig, 'sources' | 'lists'>

/** What a quiz needs of each level: the lessons of its sources and listed items, not the whole level. */
async function scopesOf(config: Config): Promise<Map<Level, LevelScope & Record<'vocab' | 'grammar' | 'kanji', Set<number>>>> {
  const listed = itemsByLevel(Object.values(config.lists ?? {}).flat())
  const lessons = await lessonsOfItems(listed.items)
  const scopes = new Map(
    fullLevelsNeeded(config).map((l) => {
      const at = lessons.get(l)
      return [l, { vocab: new Set(at?.vocab), grammar: new Set(at?.grammar), kanji: new Set(at?.kanji), listening: listed.listening.has(l), reading: false, verbs: false, path: true }]
    }),
  )
  for (const key of config.sources) {
    const s = parseSource(key)
    const scope = s && scopes.get(s.level)
    if (!scope) continue
    if (s.kind === 'vocab' || s.kind === 'grammar' || s.kind === 'kanji') scope[s.kind].add(Number(s.id))
    else if (s.kind === 'reading' || s.kind === 'listening') scope[s.kind] = true
    // A conjugation is asked of the words of its level and the easier ones.
    else if (s.kind === 'conj') for (const [l, x] of scopes) if (LEVELS.indexOf(l) <= LEVELS.indexOf(s.level)) x.verbs = true
  }
  return scopes
}

/**
 * Everything a custom quiz is made of, with the judged options: the lessons of its sources, the verbs and adjectives for
 * conjugation, the topics, and, when kanji are asked about, what those questions use of the words under them. Nothing
 * else: one N1 lesson used to load 289 files. The files of N5 and of every opened level are in the offline cache, so this
 * works without a connection once the app has been installed or visited.
 */
export async function loadQuizContent(config: Config): Promise<QuizContent> {
  const scopes = await scopesOf(config)
  const easier = levelsNeeded(config).filter((l) => !scopes.has(l))
  const steps = [...scopes].flatMap(([level, x]) => [...[...x.vocab].map((n) => ({ level, step: `vocab:${n}` })), ...[...x.grammar].map((n) => ({ level, step: `grammar:${n}` }))])
  const [datas, easierLists, topicFiles, extras] = await Promise.all([
    Promise.all([...scopes].map(([l, x]) => loadLevel(l, x))),
    Promise.all(easier.map(loadConjVocab)),
    Promise.all(topicsNeeded(config).map(loadTopic)),
    Promise.all(steps.map((x) => loadExtras(x.level, x.step))),
  ])
  // The verbs that sentences are rewritten with: they are taught in other lessons.
  const verbs = extras.flatMap((x) => x.verbs)
  const levels = new Map<Level, QuizLevel>(datas.map((d) => [d.level, withItems(d, verbs.filter((v) => v.level === d.level), [])]))
  const words = new Map<string, VocabItem>()
  for (const list of [extras.flatMap((x) => x.words), ...easierLists, ...[...levels.values()].map((d) => d.vocab)]) for (const v of list) words.set(v.id, v)
  const topics = new Map<TopicId, TopicFile>()
  for (const f of topicFiles) if (f) topics.set(f.id, f)
  const content: QuizContent = {
    levels,
    topics,
    words,
    points: extras.flatMap((x) => x.points),
    easierVocab: new Map(easier.map((l, i) => [l, easierLists[i]])),
    drills: new Map(steps.map(({ level, step }, i) => [`${step.split(':')[0]}:${level}:${step.split(':')[1]}`, extras[i].drills])),
  }
  const kanji = datas.flatMap((d) => d.kanji)
  const lessons = kanjiLessonsNeeded(config, levels)
  // Building and tracing kanji: the parts, and the strokes of the kanji lessons asked about. Without them (a file that
  // failed to load) those two types are not offered; everything else still works.
  const [under, parts, strokes] = await Promise.all([
    kanji.length ? loadKanjiWords(kanji) : undefined,
    lessons.length ? loadKanjiParts().catch(() => undefined) : undefined,
    Promise.all(lessons.map((x) => loadKanjiStrokes(x.level, x.lesson).catch(() => ({}) as StrokeFile))),
    loadOptions(quizOptionItems(config, content)),
  ])
  return { ...content, under, parts, strokes: lessons.length ? (Object.assign({}, ...strokes) as StrokeFile) : undefined }
}

/** The content for a selection, for this learner. */
export function useQuizContent(config: Config | undefined): Loadable<QuizContent> {
  const state = useLoad(config && `${[...config.sources].sort().join()}|${JSON.stringify(config.lists ?? {})}`, () => loadQuizContent(config!))
  // The learner's profile decides which kanji questions are asked (lib/readerPath.ts).
  const reader = useSettings((s) => s.reader)
  return useMemo(() => (state.status === 'ready' ? { status: 'ready', data: { ...state.data, reader } } : state), [state, reader])
}
