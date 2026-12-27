/**
 * The common grammar of every level (content/grammar/checklist.json): each pattern, and the grammar point or the topic page
 * that teaches it. `npm run validate` fails when one is not taught in its level or below it, so a gap cannot come back unseen.
 *
 * JLPT publishes no list of grammar. These are the patterns that common textbooks and past papers ask at each level; a pattern
 * joins the list together with its lesson.
 */
import { LEVELS, type GrammarFile, type Level, type TopicFile } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'

export type Checklist = Partial<Record<Level, Record<string, string>>>
type Taught = { level: Level; text: string }

const ID = /^n[1-5]-g-\d+$/

/** What a place says about its patterns; the rest of a point (its questions, other points it names) proves nothing. */
export function taughtPlaces(grammar: readonly GrammarFile[], topics: readonly TopicFile[]): Map<string, Taught[]> {
  const out = new Map<string, Taught[]>()
  const add = (id: string, level: Level, text: string) => out.set(id, [...(out.get(id) ?? []), { level, text: stripFurigana(text) }])
  for (const g of grammar) for (const p of g.points) add(p.id, g.level, [p.pattern, p.formation, p.explanation.zhHant, ...p.examples.map((e) => e.ja)].join('\n'))
  for (const t of topics) for (const l of t.levels) add(t.id, l.level, JSON.stringify(l.sections.map((s) => [s.title, s.blocks])))
  return out
}

/** The parts of a pattern as they must stand in the text: 「〜ようにも〜ない」 → ようにも, ない. A name (意向形) stands as it is. */
export const partsOf = (pattern: string): string[] =>
  pattern
    .replace(/（[^）]*）/g, '')
    .split('〜')
    .map((x) => x.trim())
    .filter(Boolean)

/** 「とおり（に）」 is とおり and とおりに; 「（よ）うと思う」 is ようと思う and うと思う. */
const spellings = (text: string): string => `${text}\n${text.replace(/（([ぁ-ん]+)）/g, '$1')}\n${text.replace(/（[ぁ-ん]+）/g, '')}`

export function checklistProblems(list: Checklist, places: ReadonlyMap<string, readonly Taught[]>): string[] {
  const out: string[] = []
  for (const level of LEVELS) {
    const rows = Object.entries(list[level] ?? {})
    if (!rows.length) out.push(`checklist ${level}: is empty`)
    for (const [pattern, id] of rows) {
      const here = (places.get(id) ?? []).filter((p) => LEVELS.indexOf(p.level) <= LEVELS.indexOf(level))
      if (!here.length) {
        out.push(`checklist ${level}: ${pattern} is not taught at ${level} or below (${ID.test(id) ? 'no point' : 'no topic page'} ${id})`)
        continue
      }
      const text = spellings(here.map((p) => p.text).join('\n'))
      const missing = partsOf(pattern).filter((part) => !text.includes(part))
      if (missing.length) out.push(`checklist ${level}: ${id} does not teach ${pattern} (no ${missing.join(', ')} in it)`)
    }
  }
  return out
}
