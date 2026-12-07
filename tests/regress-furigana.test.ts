// Regression tests: checkpoint explanations quote Japanese with furigana on every kanji above the
// item's level (N5 to N1), and the validator flags a bare kanji that a learner has not been taught.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkpointProblems } from '../scripts/lib/checks.ts'
import { kanjiAboveLevel } from '../scripts/lib/kanjiLevels.ts'
import type { Level } from '../src/data/schema.ts'

const dataDir = fileURLToPath(new URL('../src/data/', import.meta.url))
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
const RUBY = /\{([^{}|]+)\|([^{}|]+)\}/g
const KANJI = /[㐀-䶿一-鿿々]/
// Grammar terms written in kanji inside 「」 (e.g. 「形名詞」) are Chinese prose, not quoted Japanese.
const TERM = /[形名詞]/g

type Explain = { en: string; zhHant: string }
const checkpoint = (lv: string) => JSON.parse(readFileSync(join(dataDir, 'checkpoint', `${lv}.json`), 'utf8'))

function explanations(value: unknown, out: Explain[] = []): Explain[] {
  if (Array.isArray(value)) for (const v of value) explanations(v, out)
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'explain' && v && typeof v === 'object' && 'en' in v) out.push(v as Explain)
      else explanations(v, out)
    }
  }
  return out
}

/** The Japanese an explanation quotes, with furigana groups removed: all of en, the 「」 parts of zhHant. */
function quotedJapanese(e: Explain): string[] {
  const en = e.en.replace(RUBY, '')
  const zh = (e.zhHant.replace(RUBY, '').match(/「[^」]*」/g) ?? []).join('').replace(TERM, '')
  return [en, zh]
}

describe('checkpoint explanations have furigana', () => {
  for (const lv of LEVELS) {
    it(`${lv.toUpperCase()}: no kanji above the level without furigana`, () => {
      const data = checkpoint(lv)
      const level = data.level as Level
      const bad = explanations(data).flatMap((e) => quotedJapanese(e).flatMap((t) => kanjiAboveLevel(t, level)))
      expect(bad).toEqual([])
    })

    it(`${lv.toUpperCase()}: every quoted kanji has furigana`, () => {
      const all = explanations(checkpoint(lv))
      expect(all.length).toBeGreaterThan(20)
      const bare = all.filter((e) => quotedJapanese(e).some((t) => KANJI.test(t)))
      expect(bare.map((e) => e.en.slice(0, 60))).toEqual([])
    })
  }
})

describe('the validator checks kanji against the item level', () => {
  it('kanjiAboveLevel finds kanji taught later, and judges 々 with the kanji before it', () => {
    expect(kanjiAboveLevel('日本人', 'N5')).toEqual([])
    expect(kanjiAboveLevel('携える', 'N5')).toEqual(['携'])
    expect(kanjiAboveLevel('人々', 'N5')).toEqual([])
  })

  it('flags an N5 explanation that quotes a kanji above N5 without furigana', () => {
    const data = checkpoint('n5')
    const item = data.paraphrase[0]
    const known = new Set<string>()
    const quiet = checkpointProblems(data, known).filter((p) => p.includes('without furigana'))
    expect(quiet).toEqual([])
    item.explain.en += ' Compare 携える.'
    const flagged = checkpointProblems(data, known).filter((p) => p.includes('without furigana'))
    expect(flagged.some((p) => p === `${item.id}.explain.en: kanji above N5 without furigana in quoted Japanese: 携`)).toBe(true)
  })
})
