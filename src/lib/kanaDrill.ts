/** Kana drills: recognition, picking, listening, typing, and the quick test that skips the kana module. */
import type { KanaGroup, StrokeFile } from '../data/schema.ts'
import { LOOK_ALIKE, kanaList, type KanaEntry, type Script } from './kanaChart.ts'
import { arrange } from './questions.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { ja, loc, type McQuestion, type Question, type TypeQuestion, type WriteQuestion } from './types.ts'

export type KanaMode = 'read' | 'pick' | 'listen' | 'type' | 'write'
export const KANA_MODES: readonly KanaMode[] = ['read', 'pick', 'listen', 'type', 'write']

/** Groups whose kana can be typed one by one (extended combinations have no single romaji spelling). */
const TYPEABLE: readonly KanaGroup[] = ['seion', 'dakuon', 'handakuon', 'yoon']

/** What the kana sounds like: を and お, じ and ぢ, ず and づ sound the same. */
export function soundOf(e: Pick<KanaEntry, 'char' | 'romaji'>): string {
  return e.char === 'を' || e.char === 'ヲ' ? 'o' : e.romaji
}

function lookAlikes(char: string): string[] {
  return LOOK_ALIKE.filter((g) => g.includes(char)).flatMap((g) => g.filter((c) => c !== char))
}

/** Three wrong kana: look-alikes first, never one that sounds the same. */
function wrongKana(e: KanaEntry, pool: readonly KanaEntry[], rng: Rng): KanaEntry[] {
  const ok = (o: KanaEntry) => o.char !== e.char && soundOf(o) !== soundOf(e)
  const similar = pool.filter((o) => ok(o) && lookAlikes(e.char).includes(o.char))
  const sameGroup = pool.filter((o) => ok(o) && o.group === e.group && !similar.includes(o))
  const rest = pool.filter((o) => ok(o) && !similar.includes(o) && !sameGroup.includes(o))
  const out: KanaEntry[] = []
  for (const o of [...shuffle(similar, rng), ...shuffle(sameGroup, rng), ...shuffle(rest, rng)]) {
    if (out.length >= 3) break
    if (!out.some((x) => soundOf(x) === soundOf(o))) out.push(o)
  }
  return out
}

const romajiTxt = (r: string) => loc({ en: r, zhHant: r })
const qid = (mode: string, e: KanaEntry) => `kana-${mode}-${e.script}-${e.char}`

/** あ → a */
export function kanaReadQuestion(e: KanaEntry, pool: readonly KanaEntry[], rng: Rng): McQuestion {
  const a = arrange(e.romaji, wrongKana(e, pool, rng).map((o) => o.romaji), rng)
  return { kind: 'mc', qid: qid('read', e), variant: 'kanaRead', itemIds: [], prompt: ja(e.char), options: a.options.map(romajiTxt), answer: a.answer }
}

/** a → あ */
export function kanaPickQuestion(e: KanaEntry, pool: readonly KanaEntry[], rng: Rng): McQuestion {
  const a = arrange(e.char, wrongKana(e, pool, rng).map((o) => o.char), rng)
  return { kind: 'mc', qid: qid('pick', e), variant: 'kanaPick', itemIds: [], prompt: romajiTxt(e.romaji), options: a.options.map((c) => ja(c)), answer: a.answer }
}

/** (heard) → あ */
export function kanaListenQuestion(e: KanaEntry, pool: readonly KanaEntry[], rng: Rng): McQuestion {
  const a = arrange(e.char, wrongKana(e, pool, rng).map((o) => o.char), rng)
  return { kind: 'mc', qid: qid('listen', e), variant: 'kanaListen', itemIds: [], audio: e.char, options: a.options.map((c) => ja(c)), answer: a.answer }
}

/** あ → type "a" */
export function kanaTypeQuestion(e: KanaEntry): TypeQuestion {
  return { kind: 'type', qid: qid('type', e), itemIds: [], word: e.char, reading: e.char, accept: [e.romaji, ...(e.accept ?? [])], input: 'romaji' }
}

/** Trace a kana stroke by stroke (KanjiVG strokes; the kana drill does not track items). */
export function kanaWriteQuestion(e: KanaEntry, strokes: StrokeFile): WriteQuestion | undefined {
  const paths = strokes[e.char]
  if (!paths?.length) return undefined
  return { kind: 'write', qid: qid('write', e), itemIds: [], char: e.char, strokes: [...paths], readings: [e.romaji] }
}

export interface KanaDrillOptions {
  scripts: readonly Script[]
  groups: readonly KanaGroup[]
  mode: KanaMode
  size: number
  /** Stroke paths of the kana (writing needs them; without, writing has no questions). */
  strokes?: StrokeFile
}

export function buildKanaSession(opts: KanaDrillOptions, rng: Rng): Question[] {
  const pool = opts.scripts.flatMap((s) => kanaList(s, opts.groups))
  const candidates =
    opts.mode === 'type'
      ? pool.filter((e) => TYPEABLE.includes(e.group))
      : opts.mode === 'write'
        ? // One character to trace (きゃ is two kana: trace き and ゃ on their own).
          pool.filter((e) => [...e.char].length === 1 && !!opts.strokes?.[e.char])
        : pool
  if (opts.mode === 'write') return sample(candidates, opts.size, rng).map((e) => kanaWriteQuestion(e, opts.strokes!)!)
  return sample(candidates, opts.size, rng).map((e) => {
    // Distractors come from the same script.
    const same = pool.filter((o) => o.script === e.script)
    switch (opts.mode) {
      case 'read':
        return kanaReadQuestion(e, same, rng)
      case 'pick':
        return kanaPickQuestion(e, same, rng)
      case 'listen':
        return kanaListenQuestion(e, same, rng)
      default:
        return kanaTypeQuestion(e)
    }
  })
}

/** Questions in the quick test, and the share that must be right to skip the module. */
export const SKIP_TEST_SIZE = 20
export const SKIP_PASS = 0.9

/** Both scripts, every group, reading and picking mixed. */
export function buildKanaSkipTest(rng: Rng): McQuestion[] {
  const out: McQuestion[] = []
  for (const script of ['hiragana', 'katakana'] as const) {
    const pool = kanaList(script)
    const basic = pool.filter((e) => e.group === 'seion')
    const other = pool.filter((e) => e.group !== 'seion')
    const picked = [...sample(basic, 6, rng), ...sample(other, 4, rng)]
    picked.forEach((e, i) => out.push(i % 2 === 0 ? kanaReadQuestion(e, pool, rng) : kanaPickQuestion(e, pool, rng)))
  }
  return shuffle(out, rng)
}
