import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LEVELS, type GrammarPoint, type TopicFile } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'

// The Chinese notes start from Chinese: a reader in Taiwan or Hong Kong is not told what English speakers get wrong.
const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../src/data/${path}`, import.meta.url), 'utf8')) as T
const points = LEVELS.flatMap((l) => read<{ points: GrammarPoint[] }>(`grammar/${l.toLowerCase()}.json`).points)
/** The text without what it quotes: 『英文很好』 and 「英語」 are examples, not explanations. */
const own = (text: string) => stripFurigana(text).replace(/「[^」]*」|『[^』]*』|（[^（）]*）/g, '')

describe('the Chinese notes of the grammar points', () => {
  it('do not explain through English', () => {
    expect(points.length).toBeGreaterThan(380)
    const wrong = points.filter((p) => /英文|英語|英美/.test(own(p.explanation.zhHant) + own(p.notes.zhHant))).map((p) => p.id)
    expect(wrong).toEqual([])
    // (Nor with English words in between: as long as …, prior to ….)
    expect(points.filter((p) => /[A-Za-z]{4,}/.test(own(p.notes.zhHant))).map((p) => p.id)).toEqual([])
  })

  it('name the Chinese word that stands for two patterns', () => {
    const note = (id: string) => points.find((p) => p.id === id)!.notes.zhHant
    for (const [id, word] of [['n4-g-019', '去北海道的話'], ['n4-g-066', '雖然'], ['n3-g-061', '才'], ['n3-g-102', '根據'], ['n2-g-106', '差點沒'], ['n2-g-126', '在'], ['n1-g-073', '不顧']]) expect(note(id), id).toContain(`『${word}`)
  })
})

describe('the Chinese sounds next to the on readings', () => {
  it('has the Cantonese reading, in Jyutping, in the tables of the endings -k and -t', () => {
    const section = read<TopicFile>('topics/onyomi.json').levels[0].sections.find((s) => s.id === 'onyomi-entering')!
    const tables = section.blocks.filter((b) => b.type === 'table')
    expect(tables).toHaveLength(2)
    const cantonese = Object.fromEntries(
      tables.flatMap((t) => {
        const at = t.head.findIndex((h) => h.zhHant === '粵語')
        expect(at).toBe(2)
        return t.rows.map((r) => [stripFurigana(r[0] as string), (r[at] as { zhHant: string }).zhHant])
      }),
    )
    // Checked in Wiktionary and in the Chinese University of Hong Kong's dictionary of readings.
    expect(cantonese).toEqual({ 学: 'hok6', 国: 'gwok3', 六: 'luk6', 木: 'muk6', 日: 'jat6', 一: 'jat1', 八: 'baat3', 出: 'ceot1' })
    // An old -k is く or き today, an old -t is ち or つ.
    for (const t of tables) for (const r of t.rows) expect(/k\d$/.test((r[2] as { zhHant: string }).zhHant)).toBe(/[くき]$/.test(r[3] as string))
  })
})
