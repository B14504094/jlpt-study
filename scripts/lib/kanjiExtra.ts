/**
 * What the practice of a kanji lesson can use beside the words under its kanji: every other word with one of them that
 * the learner knows (a kanji's page shows six at most), and the further sentences of all these words (content/extra has
 * them for N5 and N4). The build puts it into the lesson's file (scripts/vite-lesson-data.ts); scripts/repeat-rate.ts and
 * the tests read it from here.
 *
 * Nothing before it is taught: a word or a sentence of the kanji's own level has the lesson from which on it is known; what
 * is known when the kanji is taught has the kanji's own step. Words of easier levels are all known.
 */
import { LEVELS, type ExtraFile, type GrammarPoint, type Kanji, type Level, type PathFile, type VocabItem } from '../../src/data/schema.ts'
import type { KanjiExtra, Later } from '../../src/lib/extra.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { positionIn } from '../../src/lib/practiceGen.ts'

export interface KanjiSource {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly Pick<GrammarPoint, 'id' | 'lesson'>[]
  path: PathFile | null
  extra: ExtraFile
}

/** By the lessons that are waited for: their items, and how many items are taught by the end of each. */
export function laterOf({ vocab, grammar, path }: Pick<KanjiSource, 'vocab' | 'grammar' | 'path'>, steps: Iterable<string>, from: string): Later | undefined {
  const here = positionIn(path, from)
  const at = (kind: string, all: readonly { id: string; lesson: number }[]) => all.map((x) => ({ id: x.id, step: `${kind}:${x.lesson}` }))
  const items = [...at('vocab', vocab), ...at('grammar', grammar)]
  const waits = [...new Set(steps)].filter((s) => positionIn(path, s) > here)
  if (!waits.length) return undefined
  return Object.fromEntries(waits.map((s) => [s, { ids: items.filter((x) => x.step === s).map((x) => x.id), taught: items.filter((x) => positionIn(path, x.step) <= positionIn(path, s)).length }]))
}

/** `levels`: the kanji's level and the easier ones. */
export function kanjiExtra(level: Level, lesson: number, kanji: readonly Kanji[], levels: readonly KanjiSource[]): KanjiExtra {
  const mine = kanji.filter((k) => k.lesson === lesson)
  const own = levels.find((l) => l.level === level)!
  const step = `kanji:${lesson}`
  const here = positionIn(own.path, step)
  /** The lesson it waits for, or this one. */
  const from = (of: Level, s: string) => (of === level && positionIn(own.path, s) > here ? s : step)
  const usable = levels.filter((l) => LEVELS.indexOf(l.level) <= LEVELS.indexOf(level))
  const under = new Set(mine.flatMap((k) => k.compounds))
  const words = new Map<string, string>()
  for (const l of usable)
    for (const v of l.vocab) if (!under.has(v.id) && mine.some((k) => v.word.includes(k.char))) words.set(v.id, from(l.level, `vocab:${v.lesson}`))
  const sentences = usable.flatMap((l) => {
    const by = new Map(l.vocab.filter((v) => under.has(v.id) || words.has(v.id)).map((v) => [v.id, v]))
    return l.extra.sentences.flatMap((s) => {
      const v = by.get(s.item)
      // Only where the word stands as in the example its wrong readings were judged for.
      if (!v?.checked?.kr || stripFurigana(s.right) !== v.example.target) return []
      return [{ id: s.id, item: s.item, step: from(l.level, s.step), ja: s.ja, right: s.right, en: s.en, zhHant: s.zhHant }]
    })
  })
  const later = laterOf(own, [...words.values(), ...sentences.map((s) => s.step)], step)
  return { words: [...words].map(([id, s]) => ({ id, step: s })), sentences, ...(later && { later }) }
}
