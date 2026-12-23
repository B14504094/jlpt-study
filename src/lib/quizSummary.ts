/** What a selection of quiz sources is called in one short line: "N5 ‧ 單字 1–5 ‧ 文法 2" (the builder's live summary). */
import { LEVELS, type Level } from '../data/schema.ts'
import { SOURCE_KINDS, canonicalSources, isPersonal, parseSource, type Personal, type SourceKind } from './customQuiz.ts'

/** Whole numbers as ranges: 1, 2, 3, 5 → "1–3、5". */
export function ranges(numbers: readonly number[], comma = '、'): string {
  const out: string[] = []
  const all = [...new Set(numbers)].sort((a, b) => a - b)
  for (let i = 0; i < all.length; ) {
    let j = i
    while (all[j + 1] === all[j] + 1) j++
    out.push(j === i ? `${all[i]}` : j === i + 1 ? `${all[i]}${comma}${all[j]}` : `${all[i]}–${all[j]}`)
    i = j + 1
  }
  return out.join(comma)
}

export interface SummaryWords {
  /** 單字 */
  kind: (kind: SourceKind) => string
  /** A source with a name of its own (a topic, a form, a named lesson); undefined for a numbered lesson. */
  name: (key: string) => string | undefined
  personal: (key: Personal) => string
  /** 單字 12 課, 主題 5 個 */
  some: (kind: SourceKind, n: number) => string
  /** N5 全部 */
  whole: (level: Level) => string
  /** 48 個範圍 */
  sources: (n: number) => string
  /** Between the parts, and between names or numbers. */
  sep: string
  comma: string
}

/** How wide a text is, in halves of a Chinese character. */
const width = (s: string) => [...s].reduce((n, c) => n + (c > '\u2e80' ? 2 : 1), 0)
/** Two rows beside the button on a narrow phone. */
const ROOM = 50
/** What one kind may take before it is counted instead. */
const PART = 20

/**
 * The most exact line that fits: the lessons themselves, else how many there are of each kind, else how many sources.
 * `every`: all sources of a level, so that a whole level is called that.
 */
export function sourceSummary(sources: readonly string[], every: (level: Level) => readonly string[], words: SummaryWords): string {
  const chosen = new Set(sources)
  const personal = canonicalSources(sources).filter(isPersonal).map(words.personal)
  const refs = canonicalSources(sources).flatMap((key) => {
    const s = parseSource(key)
    return s ? [{ ...s, key }] : []
  })
  const line = (kindPart: (kind: SourceKind, items: typeof refs) => string) =>
    [
      ...LEVELS.flatMap((level) => {
        const here = refs.filter((s) => s.level === level)
        if (!here.length) return []
        const all = every(level)
        if (all.length > 0 && all.every((k) => chosen.has(k))) return [words.whole(level)]
        return [level, ...SOURCE_KINDS.flatMap((kind) => (here.some((s) => s.kind === kind) ? [kindPart(kind, here.filter((s) => s.kind === kind))] : []))]
      }),
      ...personal,
    ].join(words.sep)

  const exact = line((kind, items) => {
    const names = items.flatMap((s) => words.name(s.key) ?? [])
    const numbers = items.filter((s) => words.name(s.key) === undefined).map((s) => Number(s.id))
    const list = [...names, ...(numbers.length ? [ranges(numbers, words.comma)] : [])].join(words.comma)
    // Two names say more than "2 topics"; a list of many does not.
    return names.length <= 2 && width(list) <= PART ? `${words.kind(kind)} ${list}` : words.some(kind, items.length)
  })
  if (width(exact) <= ROOM) return exact
  const counted = line((kind, items) => words.some(kind, items.length))
  if (width(counted) <= ROOM) return counted
  const levels = LEVELS.filter((l) => refs.some((s) => s.level === l))
  return [levels.join(words.comma), words.sources(refs.length), ...personal].join(words.sep)
}
