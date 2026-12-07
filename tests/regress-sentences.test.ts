// Regression test for m-216: every word, grammar point and checkpoint item shows its own example sentence.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { sharedSentenceProblems } from '../scripts/lib/checks.ts'

const dataDir = fileURLToPath(new URL('../src/data/', import.meta.url))
const read = (kind: string, lv: string) => JSON.parse(readFileSync(join(dataDir, kind, `${lv}.json`), 'utf8'))
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1']

describe('example sentences are not shared between items (m-216)', () => {
  it('sharedSentenceProblems reports a sentence used by two items, ignoring spaces', () => {
    expect(sharedSentenceProblems([{ id: 'a', ja: '雨です。' }, { id: 'b', ja: '雨 です。' }, { id: 'a', ja: '晴れです。' }])).toEqual([
      'the same example sentence is used by a, b: 雨です。',
    ])
    expect(sharedSentenceProblems([{ id: 'a', ja: '雨です。' }, { id: 'a', ja: '雨です。' }])).toEqual([])
  })

  it('no vocabulary, grammar or checkpoint sentence is used by two items', () => {
    const sentences = LEVELS.flatMap((lv) => [
      ...read('vocab', lv).map((v: { id: string; example: { ja: string } }) => ({ id: v.id, ja: v.example.ja })),
      ...read('grammar', lv).points.flatMap((p: { id: string; examples: { ja: string }[] }) => p.examples.map((e) => ({ id: p.id, ja: e.ja }))),
      ...read('checkpoint', lv).paraphrase.map((p: { id: string; ja: string }) => ({ id: p.id, ja: p.ja })),
    ])
    expect(sentences.length).toBeGreaterThan(10_000)
    expect(sharedSentenceProblems(sentences)).toEqual([])
  })
})
