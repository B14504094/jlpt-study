import { describe, expect, it } from 'vitest'
import { scopeOfIds } from '../src/lib/dataScope.ts'

// Mistakes and Review load the levels and topics of their items, not every level (14.9 MB, seconds on a phone).
describe('the levels and topics behind progress ids', () => {
  it('no ids need nothing', () => {
    expect(scopeOfIds([])).toEqual({ levels: [], topics: [] })
    expect(scopeOfIds(['num:time', 'nonsense'])).toEqual({ levels: [], topics: [] })
  })

  it('words, grammar, conjugations and listening need their own level', () => {
    expect(scopeOfIds(['n4-v-0012', 'n4-g-003', 'n2-v-0100#te', 'n3-ls-004'])).toEqual({ levels: ['N4', 'N3', 'N2'], topics: [] })
  })

  it('a kanji needs its level and the easier ones (its words may be from them)', () => {
    expect(scopeOfIds(['n3-k-010']).levels).toEqual(['N5', 'N4', 'N3'])
    expect(scopeOfIds(['n5-k-001']).levels).toEqual(['N5'])
  })

  it('a topic question needs its topic, hyphenated names too', () => {
    const s = scopeOfIds(['n5-q-particles-01', 'n4-q-sentence-basics-12'])
    expect(s.levels).toEqual(['N5', 'N4'])
    expect([...s.topics].sort()).toEqual(['particles', 'sentence-basics'])
    expect(scopeOfIds(['n5-q-no-such-topic-01']).topics).toEqual([])
  })
})
