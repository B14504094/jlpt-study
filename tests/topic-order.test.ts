/** A topic page comes after the grammar lessons of the patterns it names, and pages do not pile up (scripts/lib/topicOrder.ts, npm run validate). */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAX_TOPICS_IN_A_ROW, TOPIC_BEFORE_GRAMMAR, patternForms, titleForms, topicOrderProblems, topicRuns } from '../scripts/lib/topicOrder.ts'
import { LEVELS, PathFileSchema, type GrammarFile, type Level, type PathFile, type TopicFile, type TopicIndex } from '../src/data/schema.ts'
import { pathStepKey } from '../src/lib/path.ts'
import { readerPath } from '../src/lib/readerPath.ts'

const read = <T,>(p: string): T => JSON.parse(readFileSync(new URL(`../src/data/${p}.json`, import.meta.url), 'utf8')) as T
const topics = read<TopicIndex>('topics').map((t) => read<TopicFile>(`topics/${t.id}`))
const grammar = new Map(LEVELS.map((l) => [l as string, read<GrammarFile>(`grammar/${l.toLowerCase()}`)]))
const pathOf = (l: Level) => PathFileSchema.parse(read(`path/${l.toLowerCase()}`))
/** The path with a step moved right after another one (or to the front). */
function moved(path: PathFile, key: string, after?: string): PathFile {
  const steps = path.stages.flatMap((s) => s.steps)
  const step = steps.find((s) => pathStepKey(s) === key)!
  const rest = steps.filter((s) => s !== step)
  rest.splice(after ? rest.findIndex((s) => pathStepKey(s) === after) + 1 : 0, 0, step)
  return { ...path, stages: [{ ...path.stages[0], steps: rest }] }
}

describe('topic pages and the grammar in their titles', () => {
  it('the forms of a pattern, and those a title quotes', () => {
    expect(patternForms('〜について／〜に{関|かん}して')).toEqual(['について', 'に関して'])
    expect(patternForms('〜（よ）うとする')).toEqual(['ようとする', 'うとする'])
    expect(patternForms('〜から（理由）')).toEqual(['から'])
    expect(titleForms('「〜{目|め}」和「〜ずつ」：第一、各')).toEqual(['目', 'ずつ'])
    expect(titleForms('學習與發問')).toEqual([])
  })

  it('both readers of every level meet the lesson first', () => {
    for (const l of LEVELS) for (const r of ['chinese', 'other'] as const) expect(topicOrderProblems(readerPath(pathOf(l), r), topics, grammar), `${l} ${r}`).toEqual([])
  })

  it('finds the places where the pages used to stand', () => {
    const wrong = (l: Level, topic: string, after: string) => topicOrderProblems(moved(pathOf(l), `topic:${topic}`, after), topics, grammar).filter((p) => p.includes(`topic:${topic} `))
    expect(wrong('N3', 'particles', 'vocab:6')).toEqual(expect.arrayContaining([expect.stringMatching(/「について」 \(grammar:7/)]))
    expect(wrong('N4', 'particles', 'vocab:2').length).toBeGreaterThan(1)
    expect(wrong('N4', 'particles-linking', 'grammar:4')).toEqual(expect.arrayContaining([expect.stringMatching(/「ばかり」/)]))
    expect(wrong('N4', 'counters', 'grammar:5')).toEqual(expect.arrayContaining([expect.stringMatching(/「おきに」/)]))
    expect(wrong('N4', 'transitivity', 'vocab:9')).toEqual([expect.stringMatching(/「てある」/)])
    expect(wrong('N3', 'giving-receiving', 'grammar:7')).toEqual([expect.stringMatching(/「させてもらう」/)])
  })

  it('an exception says why, and goes when it is not needed any more', () => {
    for (const forms of Object.values(TOPIC_BEFORE_GRAMMAR)) for (const why of Object.values(forms)) expect(why.length).toBeGreaterThan(20)
    const early = moved(pathOf('N4'), 'topic:transitivity')
    const why = { 'N4 transitivity': { てある: 'a reason' } }
    expect(topicOrderProblems(early, topics, grammar, why).filter((p) => p.includes('transitivity'))).toEqual([])
    expect(topicOrderProblems(pathOf('N4'), topics, grammar, why)).toEqual([expect.stringMatching(/N4 transitivity 「てある」 is not needed any more/)])
  })

  it(`at most ${MAX_TOPICS_IN_A_ROW} topic pages follow each other`, () => {
    const page = (topic: string) => ({ kind: 'topic', topic }) as never
    const lesson = { kind: 'vocab', lesson: 1 } as const
    expect(topicRuns([page('a'), page('b'), page('c'), lesson, page('d')])).toEqual([])
    expect(topicRuns([lesson, page('a'), page('b'), page('c'), page('d')])).toEqual([expect.stringMatching(/^4 topic pages in a row \(a, b, c, d\)/)])
  })
})

describe('the stages of N5 and N4', () => {
  it('the last N5 lessons are three stages of 8 to 12 steps, for both readers', () => {
    for (const r of ['chinese', 'other'] as const) {
      const stages = readerPath(pathOf('N5'), r).stages
      expect(stages.slice(7, 10).map((s) => s.id)).toEqual(['change', 'habits', 'wrap-up'])
      for (const s of stages.slice(7, 10)) {
        expect(s.steps.length, `${r} ${s.id}`).toBeGreaterThanOrEqual(8)
        expect(s.steps.length, `${r} ${s.id}`).toBeLessThanOrEqual(12)
      }
    }
  })

  it('N4: words and a review stand between the passive and the causative', () => {
    for (const r of ['chinese', 'other'] as const) {
      const keys = readerPath(pathOf('N4'), r).stages.flatMap((s) => s.steps).map(pathStepKey)
      const between = keys.slice(keys.indexOf('grammar:8') + 1, keys.indexOf('conjugation:causative'))
      expect(keys.indexOf('grammar:8')).toBe(keys.indexOf('conjugation:passive') + 1)
      expect(between.filter((k) => k.startsWith('vocab:'))).toHaveLength(2)
      expect(between.some((k) => k.startsWith('review:'))).toBe(true)
    }
    const lesson = (n: number) => grammar.get('N4')!.points.filter((p) => p.lesson === n).map((p) => p.id)
    expect(lesson(8)).toEqual(['n4-g-050', 'n4-g-051', 'n4-g-052'])
    expect(lesson(9)).toEqual(['n4-g-053', 'n4-g-054', 'n4-g-042'])
    expect(lesson(17)).toEqual(expect.arrayContaining(['n4-g-055', 'n4-g-056']))
  })

  it('N5: 疑問詞 and 何か／何も are taught next to the pages about question words', () => {
    const keys = pathOf('N5').stages.flatMap((s) => s.steps).map(pathStepKey)
    const lessonOf = (id: string) => `grammar:${grammar.get('N5')!.points.find((p) => p.id === id)!.lesson}`
    expect(keys[keys.indexOf(lessonOf('n5-g-076')) + 1]).toBe('topic:question-words')
    expect(keys[keys.indexOf(lessonOf('n5-g-077')) + 1]).toBe('topic:question-how')
  })
})

describe('notes that name a lesson by its number', () => {
  it('the point they send the reader to is in that lesson', () => {
    const plain = (s: string) => s.replace(/\{([^|}]*)\|[^}]*\}/g, '$1')
    /** 「〜さえ〜ば」 is also written さえ〜ば; what stands in brackets only explains the pattern. */
    const forms = (pattern: string) =>
      plain(pattern)
        .replace(/（[^）]*）/g, '')
        .split('／')
        .map((x) => x.replace(/^〜/, ''))
        .filter(Boolean)
    const wrong: string[] = []
    let seen = 0
    for (const [level, file] of grammar)
      for (const p of file.points)
        for (const text of [p.notes.en, p.notes.zhHant].map(plain))
          for (const m of text.matchAll(/第 ?(\d+) ?課|lesson (\d+)/gi)) {
            seen++
            const lesson = Number(m[1] ?? m[2])
            const near = text.slice(Math.max(0, m.index - 70), m.index + 45)
            if (!file.points.some((q) => q.lesson === lesson && forms(q.pattern).some((x) => near.includes(x.length > 2 ? x.slice(0, -1) : x)))) wrong.push(`${level} ${p.id}: ${near}`)
          }
    expect(wrong).toEqual([])
    expect(seen).toBeGreaterThan(90)
  })
})
