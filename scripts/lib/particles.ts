/**
 * Where a word's reading has は / へ / を that is said わ / え / お (the particle, also inside set phrases
 * such as こんにちは, それでは, 気を付ける), found with the tokenizer of the furigana checks (kuromoji, IPADIC).
 * The romaji under a word uses it (konnichiwa, kiotsukeru); kana charts and answer checking do not.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { DATA, listJson } from './paths.ts'
import type { VocabItem } from '../../src/data/schema.ts'

export interface ParticleToken {
  surface_form: string
  pos: string
  reading?: string
  pronunciation?: string
}
export interface Tokenizer {
  tokenize(text: string): ParticleToken[]
}

let cachedTokenizer: Promise<Tokenizer> | undefined

export function loadTokenizer(): Promise<Tokenizer> {
  if (!cachedTokenizer) {
    const require = createRequire(import.meta.url)
    const kuromoji = require('kuromoji')
    const dicPath = join(require.resolve('kuromoji'), '..', '..', 'dict')
    cachedTokenizer = new Promise((resolve, reject) => {
      kuromoji.builder({ dicPath }).build((err: unknown, t: Tokenizer) => (err ? reject(err) : resolve(t)))
    })
  }
  return cachedTokenizer
}

const hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
const field = (v: string | undefined, surface: string) => (v && v !== '*' ? v : surface)
const SAID: Record<string, string> = { は: 'わ', へ: 'え', を: 'お' }

/**
 * Positions in `reading` of a は / へ / を said as a particle. Empty when the tokenizer reads the word
 * differently from `reading` (then its analysis is about another word: 〜派 は is not a particle).
 */
export function particlePositions(tok: Tokenizer, word: string, reading: string): number[] {
  const tokens = tok.tokenize(word)
  if (hira(tokens.map((t) => field(t.reading, t.surface_form)).join('')) !== reading) return []
  const out: number[] = []
  let at = 0
  for (const t of tokens) {
    const read = hira(field(t.reading, t.surface_form))
    const said = hira(field(t.pronunciation, t.surface_form))
    for (let i = 0; i < read.length; i++) {
      const ch = read[i]
      if (!SAID[ch]) continue
      // a particle token (IPADIC gives を the pronunciation ヲ), or a set phrase whose pronunciation has わ / え / お there
      const particle = t.pos === '助詞' && t.surface_form === ch
      if (particle || (said.length === read.length && said[i] === SAID[ch])) out.push(at + i)
    }
    at += read.length
  }
  return out
}

/** Particle positions of every vocabulary item that has any, by id (sorted), as kept in src/data/particles.json. */
export function computeParticles(tok: Tokenizer): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const file of listJson(join(DATA, 'vocab'))) {
    for (const v of JSON.parse(readFileSync(file, 'utf8')) as VocabItem[]) {
      if (!/[はへを]/.test(v.reading)) continue
      const at = particlePositions(tok, v.word, v.reading)
      if (at.length) out[v.id] = at
    }
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}

export const PARTICLES_FILE = join(DATA, 'particles.json')
