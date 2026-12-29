/** The labels する, 自動詞 and 他動詞: JMdict gives them to words nobody uses like that (content/vocab/labels.json, judged). */
import { describe, expect, it } from 'vitest'
import { labelProblems, labelled, readLabels } from '../scripts/lib/labels.ts'
import { quizLevel } from '../scripts/lib/pool.ts'
import { LEVELS, type Pos } from '../src/data/schema.ts'
import { drillable } from '../src/lib/conjDrill.ts'
import { conjugableOf } from '../src/lib/wordClass.ts'

const words = LEVELS.flatMap((l) => quizLevel(l).vocab)
const word = (w: string, reading?: string) => words.find((v) => v.word === w && (!reading || v.reading === reading))!
const labels = readLabels()

describe('nouns that are no する verbs', () => {
  it.each(['科学', '定年', '殺人', '共和', '究極', '製鉄', '妥当', '在庫'])('%s has no label, no verb table and no drill', (w) => {
    const v = word(w)
    expect(v.pos.filter((p) => ['vs', 'vi', 'vt'].includes(p))).toEqual([])
    expect(v.verbGroup).toBeUndefined()
    expect(drillable(v, 'verb')).toBeUndefined()
    // Nor is its meaning given as a verb.
    expect(v.meanings.en.filter((m) => m.startsWith('to '))).toEqual([])
  })

  it('the nouns people do use with する keep it', () => {
    for (const w of ['勉強', '結婚', '運動', '練習', '準備', '検索', '骨折', '負担']) {
      expect(word(w).pos, w).toContain('vs')
      expect(conjugableOf(word(w), 'verb'), w).toBeDefined()
    }
  })
})

describe('自動詞 and 他動詞', () => {
  const only = (v: { pos: readonly Pos[] }) => v.pos.filter((p) => p === 'vi' || p === 'vt')
  it.each([
    ['避ける', 'さける', 'vt'],
    ['避ける', 'よける', 'vt'],
    ['向く', 'むく', 'vi'],
    ['待つ', 'まつ', 'vt'],
    ['歌う', 'うたう', 'vt'],
    ['耐える', 'たえる', 'vi'],
  ])('%s（%s） is only %s', (w, reading, label) => expect(only(word(w, reading))).toEqual([label]))

  it('verbs that are both keep both', () => {
    for (const w of ['増す', '吹く', '閉じる', '完成', '開始']) expect(only(word(w)), w).toEqual(['vi', 'vt'])
  })
})

describe('labels.json', () => {
  it('fits every word of the course, and the check notices one that does not', () => {
    expect(labelProblems(words, labels)).toEqual([])
    const wrong = words.map((v) => (v.word === '科学' ? { ...v, pos: ['n', 'vs', 'vt'] as Pos[] } : v))
    expect(labelProblems(wrong, labels)).toEqual([expect.stringContaining('科学|かがく')])
    expect(labelProblems(words, { ...labels, vi: [...labels.vi, '無い語|ないご'] })).toEqual([expect.stringContaining('not a word of the course')])
  })

  it('an import cannot bring a label back', () => {
    const raw = (w: string, reading: string, pos: Pos[]) => labelled({ word: w, reading, pos }, labels)
    expect(raw('科学', 'かがく', ['n', 'vs', 'vt'])).toEqual(['n'])
    expect(raw('妥当', 'だとう', ['n', 'vs', 'vi', 'adj-na'])).toEqual(['n', 'adj-na'])
    expect(raw('向く', 'むく', ['v5', 'vi', 'vt'])).toEqual(['v5', 'vi'])
    expect(raw('避ける', 'さける', ['v1', 'vi', 'vt'])).toEqual(['v1', 'vt'])
    expect(raw('勉強', 'べんきょう', ['n', 'vs', 'vt'])).toEqual(['n', 'vs', 'vt'])
  })
})
