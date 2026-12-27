import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { checklistProblems, partsOf, taughtPlaces, type Checklist } from '../scripts/lib/checklist.ts'
import { LEVELS, type GrammarFile, type TopicFile } from '../src/data/schema.ts'

const read = <T,>(p: string) => JSON.parse(readFileSync(p, 'utf8')) as T
const list = read<Checklist>('content/grammar/checklist.json')
const grammar = LEVELS.map((l) => read<GrammarFile>(`src/data/grammar/${l.toLowerCase()}.json`))
const topics = readdirSync('src/data/topics').map((f) => read<TopicFile>(`src/data/topics/${f}`))
const places = taughtPlaces(grammar, topics)

describe('the checklist of common grammar', () => {
  test('every pattern is taught in its level or below', () => {
    expect(LEVELS.map((l) => Object.keys(list[l] ?? {}).length).every((n) => n > 90)).toBe(true)
    expect(checklistProblems(list, places)).toEqual([])
  })

  test('the points that were asked for are on it', () => {
    const wanted = { N5: ['〜たほうがいい', '〜ないほうがいい', 'どうやって'], N3: ['〜ごとに', '〜てごらん', '〜に見える'], N2: ['〜末に', '〜のもとで', '〜だけましだ', '〜てまで'], N1: ['〜ようにも〜ない', '〜はいざ知らず'] }
    for (const [level, patterns] of Object.entries(wanted)) expect(Object.keys(list[level as 'N5']!)).toEqual(expect.arrayContaining(patterns))
  })

  test('a pattern that is not taught, is taught too late, or is not in the point it names is told', () => {
    const only = (l: Checklist) => checklistProblems({ ...list, ...l }, places)
    expect(only({ N5: { '〜てみせる': 'n5-g-999' } })).toEqual(['checklist N5: 〜てみせる is not taught at N5 or below (no point n5-g-999)'])
    expect(only({ N3: { '〜だけましだ': 'n2-g-140' } })).toEqual(['checklist N3: 〜だけましだ is not taught at N3 or below (no point n2-g-140)'])
    expect(only({ N2: { '〜てみせる': 'n2-g-140' } })).toEqual(['checklist N2: n2-g-140 does not teach 〜てみせる (no てみせる in it)'])
    expect(only({ N1: {} })).toEqual(['checklist N1: is empty'])
  })

  test('the parts of a pattern', () => {
    expect(partsOf('〜ようにも〜ない')).toEqual(['ようにも', 'ない'])
    expect(partsOf('〜に（時間）')).toEqual(['に'])
    expect(partsOf('意向形')).toEqual(['意向形'])
  })
})
