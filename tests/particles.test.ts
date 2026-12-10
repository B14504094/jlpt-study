import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { computeParticles, loadTokenizer, particlePositions, PARTICLES_FILE, type Tokenizer } from '../scripts/lib/particles.ts'
import { KANA_TABLES } from '../src/lib/kanaChart.ts'
import { buildKanaSession } from '../src/lib/kanaDrill.ts'
import { checkReading, romaji } from '../src/lib/kana.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { buildSearchIndex, search } from '../src/lib/search.ts'
import { n5 } from './helpers.ts'

// BUGS.md B-18 and B-19.

let tok: Tokenizer
beforeAll(async () => {
  tok = await loadTokenizer()
}, 60_000)

describe('particle は / へ / を found by the tokenizer', () => {
  it('finds the particle inside set phrases and phrases', () => {
    expect(particlePositions(tok, 'こんにちは', 'こんにちは')).toEqual([4])
    expect(particlePositions(tok, 'こんばんは', 'こんばんは')).toEqual([4])
    expect(particlePositions(tok, '実は', 'じつは')).toEqual([2])
    expect(particlePositions(tok, 'それでは', 'それでは')).toEqual([3])
    expect(particlePositions(tok, '気を付ける', 'きをつける')).toEqual([1])
    expect(particlePositions(tok, 'それはいけませんね', 'それはいけませんね')).toEqual([2])
    expect(particlePositions(tok, '学校へ行く', 'がっこうへいく')).toEqual([4])
  })

  it('leaves は / へ that are part of a word alone', () => {
    expect(particlePositions(tok, '母', 'はは')).toEqual([])
    expect(particlePositions(tok, '花', 'はな')).toEqual([])
    expect(particlePositions(tok, '部屋', 'へや')).toEqual([])
    expect(particlePositions(tok, '〜派', 'は')).toEqual([])
    expect(particlePositions(tok, '二十日', 'はつか')).toEqual([])
  })

  it('src/data/particles.json is up to date', () => {
    expect(JSON.parse(readFileSync(PARTICLES_FILE, 'utf8'))).toEqual(computeParticles(tok))
  }, 60_000)
})

describe('romaji with particles', () => {
  it('writes a particle as it is said', () => {
    expect(romaji('こんにちは', [4])).toBe('konnichiwa')
    expect(romaji('こんばんは', [4])).toBe('konbanwa')
    expect(romaji('じつは', [2])).toBe('jitsuwa')
    expect(romaji('きをつける', [1])).toBe('kiotsukeru')
    expect(romaji('がっこうへいく', [4])).toBe('gakkoueiku')
    expect(romaji('ほんを', [2])).toBe("hon'o")
  })

  it('without particle positions, or in the kana chart, は is ha', () => {
    expect(romaji('こんにちは')).toBe('konnichiha')
    const cells = KANA_TABLES.flatMap((t) => t.rows.flatMap((r) => r.cells)).filter(Boolean)
    expect(cells.find((c) => c!.kana === 'は')?.romaji).toBe('ha')
    expect(cells.find((c) => c!.kana === 'へ')?.romaji).toBe('he')
    expect(cells.find((c) => c!.kana === 'を')?.romaji).toBe('wo')
  })

  it('answer checking still wants the kana as spelled', () => {
    expect(checkReading('こんにちは', 'こんにちは')).toBe(true)
    expect(checkReading('konnichiha', 'こんにちは')).toBe(true)
    expect(checkReading('こんにちわ', 'こんにちは')).toBe(false)
  })

  it('search finds a word by either romaji', () => {
    const index = buildSearchIndex(n5.vocab, n5.grammar)
    for (const q of ['konnichiwa', 'konnichiha', 'konbanwa']) expect(search(index, q).vocab.map((v) => v.reading?.[0]), q).toContain(q.startsWith('konb') ? 'こんばんは' : 'こんにちは')
  })
})

describe('kana drill choices with no kana (BUGS.md B-19)', () => {
  it('hiragana with only the extended sounds, or typing them, has nothing to practise; katakana does', () => {
    for (const mode of ['read', 'pick', 'listen', 'type'] as const) {
      expect(buildKanaSession({ scripts: ['hiragana'], groups: ['extended'], mode, size: 20 }, mulberry32(1))).toEqual([])
      const katakana = buildKanaSession({ scripts: ['katakana'], groups: ['extended'], mode, size: 20 }, mulberry32(1))
      // extended sounds have no single romaji spelling, so they are never typed
      if (mode === 'type') expect(katakana).toEqual([])
      else expect(katakana.length).toBeGreaterThan(0)
    }
  })
})
