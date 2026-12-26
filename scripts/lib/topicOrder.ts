/**
 * Topic pages after the grammar they use: a page may not stand on a level's study path before the grammar lesson of a
 * pattern in one of its section titles (「について」「〜てある」). Pages that may come first are listed in
 * TOPIC_BEFORE_GRAMMAR, each with its reason. A pattern with the same form whose lesson is on a higher level (N5 「まで」,
 * N2 〜まで（極端）) is another meaning and is not looked at. And a page of explanations is followed by something else
 * before long: never more than MAX_TOPICS_IN_A_ROW topic pages in a row.
 */
import type { GrammarFile, Level, PathFile, PathStep, TopicFile } from '../../src/data/schema.ts'
import { LEVELS } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { pathStepKey } from '../../src/lib/path.ts'

export const MAX_TOPICS_IN_A_ROW = 3

/** Patterns a page may name in a title before their grammar lesson: `<level> <topic>` → pattern → why. */
export const TOPIC_BEFORE_GRAMMAR: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'N5 pronunciation': { か: 'the sound か next to が, not the particle', が: 'the sound が next to か, not the particle' },
  'N5 sentence-basics': { ます: 'the first page of all shows that a sentence ends in です or ます; how to make the ます-form comes with its drill and lesson 3' },
  'N5 particles-place': { から: 'から here is "from" (〜から〜まで, lesson 4), not the "because" of lesson 11' },
}

/** 〜について／〜に関して → について, に関して; 〜て以来 stays whole; 〜（よ）うとする → うとする, ようとする. */
export function patternForms(pattern: string): string[] {
  const out = new Set<string>()
  for (const part of stripFurigana(pattern).replace(/（[^（）]*[^（）ぁ-んァ-ヶー一-鿿〜～・／][^（）]*）$/u, '').split(/[／/・]/)) {
    const whole = part.trim()
    // An optional part in brackets: with it and without it. A label (原因), (伝聞) is only left out.
    for (const v of [whole.replace(/（([ぁ-んー]+)）/g, '$1'), whole.replace(/（[^（）]*）/g, '')]) {
      const form = v.replace(/（[^（）]*）/g, '').replace(/^[〜～\s]+|[〜～\s]+$/g, '')
      if (form) out.add(form)
    }
  }
  return [...out]
}

/** The Japanese a section title quotes: 「について」「によると」 → について, によると. */
export function titleForms(title: string): string[] {
  return [...stripFurigana(title).matchAll(/「([^「」]*)」/g)].flatMap((m) => m[1].split(/[／/、]/)).map((s) => s.replace(/^[〜～\s]+|[〜～\s。？！]+$/g, '')).filter(Boolean)
}

export interface TopicPattern {
  topic: string
  section: string
  title: string
  /** The form in the title. */
  form: string
  point: { id: string; level: Level; lesson: number; pattern: string }
}

/** The grammar points named in the section titles of a level's topic pages. */
export function topicPatterns(level: Level, topics: Iterable<TopicFile>, grammar: ReadonlyMap<string, GrammarFile>): TopicPattern[] {
  const byForm = new Map<string, TopicPattern['point'][]>()
  for (const l of LEVELS)
    for (const p of grammar.get(l)?.points ?? [])
      for (const f of patternForms(p.pattern)) byForm.set(f, [...(byForm.get(f) ?? []), { id: p.id, level: l, lesson: p.lesson, pattern: p.pattern }])
  const out: TopicPattern[] = []
  for (const t of topics)
    for (const s of t.levels.find((l) => l.level === level)?.sections ?? [])
      for (const form of new Set(titleForms(s.title.zhHant)))
        for (const point of byForm.get(form) ?? []) out.push({ topic: t.id, section: s.id, title: stripFurigana(s.title.zhHant), form, point })
  return out
}

export function topicOrderProblems(
  path: PathFile,
  topics: Iterable<TopicFile>,
  grammar: ReadonlyMap<string, GrammarFile>,
  exceptions: typeof TOPIC_BEFORE_GRAMMAR = TOPIC_BEFORE_GRAMMAR,
): string[] {
  const steps = path.stages.flatMap((s) => s.steps)
  const at = new Map(steps.map((s, i) => [pathStepKey(s), i]))
  const out: string[] = []
  const used = new Set<string>()
  const seen = new Map<string, TopicPattern[]>()
  for (const p of topicPatterns(path.level, topics, grammar)) if (p.point.level === path.level) seen.set(`${p.topic} ${p.form}`, [...(seen.get(`${p.topic} ${p.form}`) ?? []), p])
  for (const ps of seen.values()) {
    const { topic, form, title } = ps[0]
    const here = at.get(`topic:${topic}`)
    if (here === undefined) continue
    // A form with more than one lesson is known from the first of them.
    const early = ps.every(({ point }) => (at.get(`grammar:${point.lesson}`) ?? Infinity) > here)
    if (!early) continue
    const key = `${path.level} ${topic}`
    if (exceptions[key]?.[form]) {
      used.add(`${key} ${form}`)
      continue
    }
    const { point } = ps[0]
    out.push(`step topic:${topic} (§「${title}」) comes before the lesson of 「${form}」 (grammar:${point.lesson}, ${stripFurigana(point.pattern)}); move the page after it, or say why not in TOPIC_BEFORE_GRAMMAR (scripts/lib/topicOrder.ts)`)
  }
  for (const [key, forms] of Object.entries(exceptions))
    if (key.startsWith(`${path.level} `)) for (const form of Object.keys(forms)) if (!used.has(`${key} ${form}`)) out.push(`TOPIC_BEFORE_GRAMMAR: ${key} 「${form}」 is not needed any more; remove it`)
  out.push(...topicRuns(steps))
  return out
}

/** Runs of topic pages that are too long. */
export function topicRuns(steps: readonly PathStep[]): string[] {
  const out: string[] = []
  let run: string[] = []
  const end = () => {
    if (run.length > MAX_TOPICS_IN_A_ROW) out.push(`${run.length} topic pages in a row (${run.join(', ')}); at most ${MAX_TOPICS_IN_A_ROW}: put a lesson, a drill or a review between them`)
    run = []
  }
  for (const s of steps) if (s.kind === 'topic') run.push(s.topic)
  else end()
  end()
  return out
}
