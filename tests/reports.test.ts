/** "Report this question": what is saved about each kind of question, and the list kept on the device. */
import { beforeEach, describe, expect, it } from 'vitest'
import { grammarFillQuestion } from '../src/lib/questions.ts'
import { MAX_NOTE, MAX_REPORTS, chosenText, reportable, reportableSpeed, reportsFile, useReports } from '../src/lib/reports.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { loc, type Question } from '../src/lib/types.ts'
import { n5 } from './helpers.ts'

const p = n5.grammar[0]
const q = grammarFillQuestion(p, p.fill[0], mulberry32(1))

describe('a report', () => {
  it('names the question by its lasting id, and holds the options and the answer as text', () => {
    const r = reportable(q)
    expect(r.id).toBe(`fill:${p.id}:0`)
    expect(r.items).toEqual([p.id])
    expect(r.options).toHaveLength(4)
    expect(r.options).toContain(r.answer)
    expect(JSON.stringify(r)).not.toMatch(/[{|][ぁ-ゖ]+\}/)
    // Another run of the same question has the same id, whatever the order of its options.
    const again = reportable(grammarFillQuestion(p, p.fill[0], mulberry32(9)))
    expect(again.id).toBe(r.id)
    expect([...again.options].sort()).toEqual([...r.options].sort())
  })

  it('says what the learner chose or typed, in words', () => {
    expect(chosenText(q, 2)).toBe(reportable(q).options[2])
    expect(chosenText(q, null)).toBeNull()
    expect(chosenText(q, '')).toBeNull()
    const typed: Question = { kind: 'type', qid: 't', itemIds: ['x'], word: '行く', reading: 'いく' }
    expect(chosenText(typed, 'いきます')).toBe('いきます')
    const build: Question = { kind: 'build', qid: 'b', itemIds: ['x'], start: '', end: '。', tiles: ['{本|ほん}を', '{読|よ}む'], orders: [[0, 1]], translation: { en: 'read', zhHant: '讀' } }
    expect(chosenText(build, '1,0')).toBe('読む｜本を')
    expect(reportable(build).answer).toBe('本を｜読む')
    const spot: Question = { kind: 'spot', qid: 's', itemIds: ['x'], parts: ['{本|ほん}に', '{読|よ}む。'], answer: 0, fix: '{本|ほん}を', translation: { en: 'read', zhHant: '讀' }, mistake: 'particle' }
    expect(chosenText(spot, 1)).toBe('読む。')
    expect(reportable(spot).answer).toBe('本に → 本を')
  })

  it('covers the speed round too', () => {
    const a = loc({ en: 'water', zhHant: '水' })
    const b = loc({ en: 'fire', zhHant: '火' })
    expect(reportableSpeed({ itemId: 'v1', prompt: { t: 'ja', furi: '{水|みず}' }, asks: 'meaning', options: [b, a], answer: 1 })).toMatchObject({ id: 'speed:v1', question: '水', options: ['火 / fire', '水 / water'], answer: '水 / water' })
    expect(reportableSpeed({ itemId: 'v1', prompt: { t: 'ja', furi: '{水|みず}' }, asks: 'meaning', claim: b, answer: 1 })).toMatchObject({ options: ['火 / fire'], answer: 'no' })
  })
})

describe('the list of reports', () => {
  beforeEach(() => useReports.setState({ reports: [] }))

  it('keeps the id, options, chosen answer, note, time and version', () => {
    useReports.getState().add(reportable(q), 'は', '  これも正しい  ', new Date('2026-12-13T00:00:00Z'))
    const [r] = useReports.getState().reports
    expect(r).toMatchObject({ id: `fill:${p.id}:0`, chosen: 'は', note: 'これも正しい', at: '2026-12-13T00:00:00.000Z' })
    expect(r.build).toBeTruthy()
    useReports.getState().add(reportable(q), null, '   ')
    expect(useReports.getState().reports[1]).not.toHaveProperty('note')
    expect(useReports.getState().reports[1].chosen).toBeNull()
  })

  it('cuts a long note and drops the oldest reports past the limit', () => {
    for (let i = 0; i < MAX_REPORTS + 3; i++) useReports.getState().add({ ...reportable(q), id: `x:${i}` }, null, 'a'.repeat(MAX_NOTE + 50))
    const { reports } = useReports.getState()
    expect(reports).toHaveLength(MAX_REPORTS)
    expect(reports[0].id).toBe('x:3')
    expect(reports[0].note).toHaveLength(MAX_NOTE)
  })

  it('ignores anything in storage that is not a report', () => {
    useReports.getState().add(reportable(q), null, '')
    const good = useReports.getState().reports[0]
    const merge = useReports.persist.getOptions().merge!
    expect(merge({ reports: [good, 3, null, { id: 1 }] }, useReports.getState()).reports).toEqual([good])
    expect(merge({ reports: 'x' }, useReports.getState()).reports).toEqual([])
    expect(merge(undefined, useReports.getState()).reports).toEqual([])
  })

  it('exports every report in one file', () => {
    useReports.getState().add(reportable(q), null, '')
    const file = JSON.parse(JSON.stringify(reportsFile(useReports.getState().reports, new Date('2026-12-13T00:00:00Z'))))
    expect(file).toMatchObject({ app: 'jlpt-study', kind: 'question-reports', version: 1, exportedAt: '2026-12-13T00:00:00.000Z' })
    expect(file.reports).toHaveLength(1)
    expect(file.reports[0].options).toHaveLength(4)
  })
})
