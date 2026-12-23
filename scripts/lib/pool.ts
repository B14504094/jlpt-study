/** Everything a quiz can ask, by level and reader: the question counts, and the check that no word is left without questions. */
import { readFileSync } from 'node:fs'
import { LEVELS, TOPICS, type GrammarPoint, type Kanji, type Level, type ListeningFile, type PathFile, type ReadingFile, type TopicFile, type TopicId, type VocabItem } from '../../src/data/schema.ts'
import { QTYPES, availableUnits, conjFormsAt, type QType, type QuizContent, type QuizLevel, type Unit } from '../../src/lib/customQuiz.ts'
import type { KanjiParts } from '../../src/lib/kanjiPractice.ts'
import type { Reader } from '../../src/lib/readerPath.ts'
import { canTypeReading } from '../../src/lib/questions.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import { withCheckedGrammar, withCheckedKanji, withCheckedVocab } from '../../tests/helpers.ts'

const read = <T,>(p: string): T => JSON.parse(readFileSync(new URL(`../../src/data/${p}`, import.meta.url), 'utf8')) as T

export function quizLevel(l: Level): QuizLevel {
  const c = l.toLowerCase()
  return {
    level: l,
    vocab: withCheckedVocab(read<VocabItem[]>(`vocab/${c}.json`), l),
    grammar: withCheckedGrammar(read<{ points: GrammarPoint[] }>(`grammar/${c}.json`).points, l),
    kanji: withCheckedKanji(read<{ kanji: Kanji[] }>(`kanji/${c}.json`).kanji, l),
    reading: read<ReadingFile>(`reading/${c}.json`),
    listening: read<ListeningFile>(`listening/${c}.json`).items,
    path: read<PathFile>(`path/${c}.json`),
  }
}

export function quizContents(): Record<Reader, QuizContent> {
  const levels = LEVELS.map(quizLevel)
  const base = {
    levels: new Map(levels.map((d) => [d.level, d])),
    topics: new Map(TOPICS.map((t) => [t as TopicId, read<TopicFile>(`topics/${t}.json`)])),
    words: new Map(levels.flatMap((d) => d.vocab).map((v) => [v.id, v])),
    parts: read<KanjiParts>('kanjiParts.json'),
  }
  return { chinese: { ...base, reader: 'chinese' }, other: { ...base, reader: 'other' } }
}

/** Every source of a level that the reader sees on the quiz page. */
export function sourcesOf(d: QuizLevel, reader: Reader): string[] {
  const s = new Set<string>()
  for (const x of d.vocab) s.add(`vocab:${d.level}:${x.lesson}`)
  for (const x of d.grammar) s.add(`grammar:${d.level}:${x.lesson}`)
  for (const x of d.kanji) if (reader === 'other' || !x.extra) s.add(`kanji:${d.level}:${x.lesson}`)
  for (const x of d.reading?.passages ?? []) s.add(`reading:${d.level}:${x.format}`)
  if (d.reading?.cloze.length) s.add(`reading:${d.level}:cloze`)
  for (const x of d.listening ?? []) s.add(`listening:${d.level}:${x.format}`)
  for (const t of TOPICS) s.add(`topic:${d.level}:${t}`)
  for (const f of conjFormsAt(d.level)) s.add(`conj:${d.level}:${f}`)
  return [...s]
}

export interface PoolUnit {
  kind: string
  unit: Unit
  /** The types it can really be asked as. */
  types: QType[]
}

export function poolOf(level: Level, content: QuizContent): PoolUnit[] {
  const sources = sourcesOf(content.levels.get(level)!, content.reader ?? 'other')
  const units = availableUnits({ sources, types: [...QTYPES], mode: 'practice' }, content)
  return [...units].flatMap(([source, us]) =>
    us.flatMap((unit) => {
      const types = unit.types.filter((t) => t === 'write' || unit.make(t, mulberry32(1)))
      return types.length ? [{ kind: source.split(':')[0], unit, types }] : []
    }),
  )
}

/** A word keeps at least this many kinds of question for a reader of Chinese. */
export const MIN_TYPES = 3

/** Words, kanji and grammar points with too few kinds of question left for a reader of Chinese (or none, for anyone). */
export function coverageProblems(contents = quizContents()): string[] {
  const out: string[] = []
  for (const reader of ['chinese', 'other'] as const) {
    const content = contents[reader]
    for (const level of LEVELS) {
      const d = content.levels.get(level)!
      const types = new Map(poolOf(level, content).map((x) => [x.unit.key, x.types]))
      const need = (id: string, name: string, min: number) => {
        const have = types.get(id) ?? []
        if (have.length < min) out.push(`${id} ${name}: ${have.length} kind(s) of question for ${reader === 'chinese' ? 'readers of Chinese' : 'other readers'} (${have.join(', ') || 'none'}), at least ${min} needed`)
      }
      for (const v of d.vocab) {
        // (A whole level asks "type the reading" of only one of two words spelled alike; a lesson asks it of either.)
        const own = types.get(v.id)
        if (own && canTypeReading(v) && !own.includes('typedReading')) types.set(v.id, [...own, 'typedReading'])
        need(v.id, v.word, reader === 'chinese' ? MIN_TYPES : 1)
      }
      for (const p of d.grammar) need(p.id, p.pattern, 1)
      for (const k of d.kanji) if (reader === 'other' || !k.extra) need(k.id, k.char, 1)
    }
  }
  return out
}
