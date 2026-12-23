import { describe, expect, it } from 'vitest'
import { ranges, sourceSummary, type SummaryWords } from '../src/lib/quizSummary.ts'

const KIND: Record<string, string> = { vocab: '單字', grammar: '文法', kanji: '漢字', topic: '主題', conj: '變化', reading: '閱讀', listening: '聽力' }
const NAMES: Record<string, string> = { 'topic:N5:particles': '助詞', 'topic:N5:numbers': '數字', 'conj:N5:te': 'て形' }
const words: SummaryWords = {
  kind: (k) => KIND[k],
  name: (key) => NAMES[key],
  personal: (key) => (key === 'mistakes' ? '錯題' : '待複習'),
  some: (k, n) => (k === 'vocab' || k === 'grammar' || k === 'kanji' ? `${KIND[k]} ${n} 課` : `${KIND[k]} ${n} 項`),
  whole: (level) => `${level} 全部`,
  sources: (n) => `${n} 個範圍`,
  sep: ' ‧ ',
  comma: '、',
}
const lessons = (kind: string, level: string, ids: number[]) => ids.map((n) => `${kind}:${level}:${n}`)
const line = (sources: string[], all: string[] = []) => sourceSummary(sources, (l) => (l === 'N5' ? all : []), words)

describe('the line beside Start', () => {
  it('writes lesson numbers as ranges, whatever order they were ticked in', () => {
    expect(ranges([5, 1, 2, 3, 4])).toBe('1–5')
    expect(ranges([1, 2, 5, 7, 8, 9])).toBe('1、2、5、7–9')
    expect(ranges([3])).toBe('3')
    expect(ranges([])).toBe('')
  })
  it('names the level, the kinds and the lessons', () => {
    expect(line(lessons('vocab', 'N5', [1, 2, 3, 4, 5]))).toBe('N5 ‧ 單字 1–5')
    expect(line([...lessons('grammar', 'N5', [2]), ...lessons('vocab', 'N5', [1, 2, 3])])).toBe('N5 ‧ 單字 1–3 ‧ 文法 2')
    expect(line(['topic:N5:particles', 'conj:N5:te'])).toContain('主題 助詞')
  })
  it('a source that is in no list is not counted; nothing chosen gives an empty line', () => {
    expect(line([])).toBe('')
    expect(line(['nonsense', 'vocab:N5:1'])).toBe('N5 ‧ 單字 1')
  })
  it('a whole level is called that', () => {
    const all = [...lessons('vocab', 'N5', [1, 2]), ...lessons('grammar', 'N5', [1])]
    expect(line(all, all)).toBe('N5 全部')
    expect(line(all.slice(1), all)).toBe('N5 ‧ 單字 2 ‧ 文法 1')
  })
  it('the lists of the learner come last', () => {
    expect(line(['mistakes', 'vocab:N5:1'])).toBe('N5 ‧ 單字 1 ‧ 錯題')
    expect(line(['mistakes'])).toBe('錯題')
  })
  it('stays short: it counts lessons, then sources, rather than running on', () => {
    const scattered = lessons('vocab', 'N5', [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21])
    expect(line(scattered)).toBe('N5 ‧ 單字 11 課')
    const many = ['N5', 'N4', 'N3', 'N2'].flatMap((l) => ['vocab', 'grammar', 'kanji'].flatMap((k) => lessons(k, l, [1, 3, 5])))
    expect(line(many)).toBe('N5、N4、N3、N2 ‧ 36 個範圍')
    const width = (s: string) => [...s].reduce((n, c) => n + (c > '\u2e80' ? 2 : 1), 0)
    for (const x of [scattered, many, [...scattered, 'topic:N5:particles', 'topic:N5:numbers', 'conj:N5:te']]) expect(width(line(x)), line(x)).toBeLessThanOrEqual(48)
  })
})
