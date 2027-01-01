import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { stripFurigana } from '../src/lib/furigana.ts'

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))

function findById<T extends Record<string, unknown>>(obj: unknown, id: string): T | undefined {
  if (!obj || typeof obj !== 'object') return undefined
  if (Array.isArray(obj)) {
    for (const x of obj) {
      const hit = findById<T>(x, id)
      if (hit) return hit
    }
    return undefined
  }
  const rec = obj as Record<string, unknown>
  if (rec.id === id) return rec as T
  for (const v of Object.values(rec)) {
    const hit = findById<T>(v, id)
    if (hit) return hit
  }
  return undefined
}

const KATA_IDS = [
  'n3-s-0396', 'n3-s-0397', 'n3-s-0398', 'n3-s-0399', 'n3-s-0400', 'n3-s-0401', 'n3-s-0402', 'n3-s-0403',
  'n3-s-0404', 'n3-s-0405', 'n3-s-0406', 'n3-s-0407', 'n3-s-0412', 'n3-s-0413', 'n3-s-0414', 'n3-s-0415',
  'n3-s-0416', 'n3-s-0417', 'n3-s-0418', 'n3-s-0419', 'n3-s-0420', 'n3-s-0421', 'n3-s-0422', 'n3-s-0423',
  'n3-s-0424', 'n3-s-0425', 'n3-s-0426', 'n3-s-0427',
]

describe('Group 5B: r1/disagree.txt fixes (46 + 1 N4 cross-level scan)', () => {
  test('n1-d-0060 hint matches entrance-exam sentence instead of asking how marks are decided', () => {
    const d = findById<{ ask: { en: string; zhHant: string } }>(read('src/data/drills/n1.json'), 'n1-d-0060')!
    expect(d.ask.en).not.toMatch(/marks are decided/i)
    expect(d.ask.zhHant).not.toContain('成績是怎麼決定')
  })

  test('n1-g-007 and n3-g-041 ★ order sentences put adverbials cleanly in Japanese word order', () => {
    const g1 = findById<{ order: { prefix: string; pieces: string[]; suffix: string }[] }>(read('src/data/grammar/n1.json'), 'n1-g-007')!
    const o1 = g1.order[0]
    expect(o1.prefix).not.toContain('何時間でも')
    expect(`${o1.prefix}${o1.pieces.join('')}${o1.suffix}`).toBe(
      '{彼|かれ}はゲームを{始|はじ}めたが{最後|さいご}{何時間|なんじかん}でも{画面|がめん}から{離|はな}れない。',
    )

    const g3 = findById<{ order: { prefix: string; pieces: string[]; suffix: string }[] }>(read('src/data/grammar/n3.json'), 'n3-g-041')!
    const o3 = g3.order[0]
    expect(o3.prefix).not.toContain('成績が、')
    expect(`${o3.prefix}${o3.pieces.join('')}${o3.suffix}`).toBe(
      '{弟|おとうと}はよく{勉強|べんきょう}するわりには{成績|せいせき}が{上|あ}がりません。',
    )
  })

  test('n3-s-0279 has no double particle after blank, and n2-s-0406 / n2-s-0407 have no 《》 clue', () => {
    const s3 = findById<{ ja: string; right: string; wrong: string[] }>(read('src/data/extra/n3.json'), 'n3-s-0279')!
    expect(s3.ja).not.toContain('（　）に')
    expect(stripFurigana(s3.right).endsWith('に')).toBe(true)

    for (const id of ['n2-s-0406', 'n2-s-0407']) {
      const s2 = findById<{ ja: string; right: string; wrong: string[] }>(read('src/data/extra/n2.json'), id)!
      expect(s2.ja).not.toMatch(/[《》]/)
      expect(stripFurigana(s2.ja)).not.toContain('やら')
      expect(s2.right).toContain('やら')
      expect(s2.wrong.every((w) => !w.includes('《') && w.length >= 4)).toBe(true)
    }
  })

  test('potential of 入る reads {入|はい}れ (not {入|い}れ) in n3-xl-001, n3-xl-008, n3-rd-107, n3-ls-104, and n4-xl-035', () => {
    const checks: [string, string, number, number][] = [
      ['src/data/mock/n3.json', 'n3-xl-001', 1, 0],
      ['src/data/mock/n3.json', 'n3-xl-008', 1, 0],
      ['src/data/more/n3.json', 'n3-rd-107', 3, 1], // 1 legitimate transitive 荷物を入れる棚
      ['src/data/more/n3.json', 'n3-ls-104', 2, 0],
      ['src/data/mock/n4.json', 'n4-xl-035', 1, 0],
    ]
    for (const [file, id, expectedHaIre, expectedIRu] of checks) {
      const item = findById(read(file), id)!
      const text = JSON.stringify(item)
      expect(text.match(/\{入\|い\}れ/g)?.length ?? 0, `${file} ${id}`).toBe(expectedIRu)
      expect(text.match(/\{入\|はい\}れ/g)?.length ?? 0, `${file} ${id}`).toBeGreaterThanOrEqual(expectedHaIre)
    }
  })

  test('n2-xl-006 uses stage director {演出家|えんしゅつか} instead of film {監督|かんとく}', () => {
    const item = findById<{ script: { ja: string }[]; options: string[] }>(read('src/data/mock/n2.json'), 'n2-xl-006')!
    const all = JSON.stringify({ script: item.script, options: item.options })
    expect(all).not.toContain('監督')
    expect(all).toContain('{演出家|えんしゅつか}')
  })

  test('topic quiz items n1-q-loanwords-03, n1-q-loanwords-14, and n2-q-yojijukugo-02 do not leak answers without Japanese', () => {
    const q03 = findById<{ ask: { en: string; zhHant: string }; explain: { en: string; zhHant: string } }>(
      read('src/data/topics/loanwords.json'),
      'n1-q-loanwords-03',
    )!
    expect(q03.ask.en).not.toMatch(/sigh/i)
    expect(q03.ask.zhHant).not.toContain('嘆')
    expect(q03.explain.en).not.toMatch(/sigh/i)
    expect(q03.explain.zhHant).not.toContain('嘆')

    const q14 = findById<{ options: { en: string; zhHant: string }[] }>(
      read('src/data/topics/loanwords.json'),
      'n1-q-loanwords-14',
    )!
    for (const opt of q14.options) {
      expect(opt.en).not.toMatch(/\b(never|always)\b/i)
      expect(opt.zhHant).not.toMatch(/從來|一定/)
    }

    const qy = findById<{ options: { en: string; zhHant: string }[] }>(
      read('src/data/topics/yojijukugo.json'),
      'n2-q-yojijukugo-02',
    )!
    for (const opt of qy.options) {
      expect(opt.en).not.toMatch(/\b(all of them|never|only)\b/i)
      expect(opt.zhHant).not.toMatch(/全部|從來|只用/)
    }
  })

  test('n2-d-0325, 0326, 0342, 0348 life-hear asks do not give away the answer in the prompt', () => {
    const drills = read('src/data/drills/n2.json')
    const d325 = findById<{ ask: { en: string; zhHant: string } }>(drills, 'n2-d-0325')!
    expect(d325.ask.en).not.toMatch(/express|small station/i)
    expect(d325.ask.zhHant).not.toMatch(/快車|小站/)

    const d326 = findById<{ ask: { en: string; zhHant: string } }>(drills, 'n2-d-0326')!
    expect(d326.ask.en).not.toMatch(/behind you/i)
    expect(d326.ask.zhHant).not.toContain('後座')

    const d342 = findById<{ ask: { en: string; zhHant: string } }>(drills, 'n2-d-0342')!
    expect(d342.ask.en).not.toMatch(/by the sea/i)
    expect(d342.ask.zhHant).not.toContain('海邊')

    const d348 = findById<{ ask: { en: string; zhHant: string } }>(drills, 'n2-d-0348')!
    expect(d348.ask.en).not.toMatch(/hang up/i)
    expect(d348.ask.zhHant).not.toContain('掛掉')
  })

  test('all 28 N3 katakana extra sentences include katakana distractors rather than a lone katakana right option', () => {
    const extra3 = read('src/data/extra/n3.json')
    const isKatakana = (s: string) => /^[ァ-ヶー・]+$/.test(stripFurigana(s))
    for (const id of KATA_IDS) {
      const s = findById<{ right: string; wrong: string[] }>(extra3, id)!
      expect(isKatakana(s.right), id).toBe(true)
      expect(s.wrong.filter(isKatakana).length, `${id} wrong=${JSON.stringify(s.wrong)}`).toBeGreaterThanOrEqual(2)
    }
  })
})
