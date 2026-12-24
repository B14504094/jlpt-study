import { describe, expect, it } from 'vitest'
import { itemsByLevel } from '../src/lib/dataScope.ts'

// Mistakes and Review load the lessons and topics of their items, not every level (14.9 MB, seconds on a phone).
const scope = (ids: string[]) => {
  const { items, listening, topics } = itemsByLevel(ids)
  return { items: Object.fromEntries([...items].map(([l, x]) => [l, [...x]])), listening: [...listening], topics }
}

describe('the items and topics behind progress ids', () => {
  it('no ids need nothing', () => {
    expect(scope([])).toEqual({ items: {}, listening: [], topics: [] })
    expect(scope(['num:time', 'nonsense'])).toEqual({ items: {}, listening: [], topics: [] })
  })

  it('words, grammar and kanji by level, easiest first; a conjugation needs its word; listening its level', () => {
    expect(scope(['n2-v-0100#te', 'n4-v-0012', 'n4-g-003', 'n3-ls-004', 'n3-k-010'])).toEqual({
      items: { N4: ['n4-v-0012', 'n4-g-003'], N3: ['n3-k-010'], N2: ['n2-v-0100'] },
      listening: ['N3'],
      topics: [],
    })
    expect([...itemsByLevel(['n1-v-0001', 'n5-v-0001']).items.keys()]).toEqual(['N5', 'N1'])
  })

  it('a topic question needs its topic, hyphenated names too, and no level', () => {
    const s = scope(['n5-q-particles-01', 'n4-q-sentence-basics-12'])
    expect(s.items).toEqual({})
    expect([...s.topics].sort()).toEqual(['particles', 'sentence-basics'])
    expect(scope(['n5-q-no-such-topic-01']).topics).toEqual([])
  })
})
