/**
 * Draft 語形成 (word formation) items for a level.
 *
 *   npm run data:wordform -- n2 [--count 40]
 *
 * For every affix in content/word-formation/affixes.json and every kanji word of the
 * level and the easier levels (the stem), it looks for a common JMdict word made of the
 * two (無 + 責任 → 無責任). Wrong options are affixes that make no JMdict word with that
 * stem, taken from the same group first. Stems from the level itself come first, and no
 * affix or stem is used more than twice.
 *
 * The drafts go to content/word-formation/<level>-todo.json. A writer adds the sentence,
 * its translation and an explanation, drops `note`, and puts the finished items in the
 * `wordFormation` list of content/checkpoint/<level>.json (`npm run data:check -- checkpoint`
 * checks them again against JMdict).
 */
import { join } from 'node:path'
import { LEVELS, type Level } from '../src/data/schema.ts'
import type { BaseWord } from './import-vocab.ts'
import { jmdictByKanji, jmdictFile, readingsFor, type JmEntry } from './lib/jmdict.ts'
import { CONTENT, existsSync, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'

export type Position = 'prefix' | 'suffix'

interface Affix {
  affix: string
  readings: string[]
  group: string
  /** Combines with almost any noun (新〜, 〜中): never a wrong option. */
  open?: boolean
  /** Combines with any する noun (未提出, 再検討): not a wrong option for those stems. */
  openWithVs?: boolean
}

export interface AffixFile {
  /** Words missing from JMdict that must not be offered as wrong combinations. */
  realWords: string[]
  /** Words never drafted. */
  skipWords: string[]
  prefixes: Affix[]
  suffixes: Affix[]
}

export interface WordFormationDraft {
  id: string
  word: string
  reading: string
  affix: string
  affixReading: string
  position: Position
  /** Vocabulary id of the stem. */
  stem: string
  options: string[]
  answer: number
  sentence: string
  translation: { en: string; zhHant: string }
  explain: { en: string; zhHant: string }
  /** For the writer only; not part of the finished item. */
  note: { meaning: string; stem: string; level: Level }
}

const STEM = /^\p{Script=Han}{2,}$/u
const STEM_POS = new Set(['n', 'adj-na', 'adj-no', 'vs'])
const PER_AFFIX = 2
const PER_STEM = 1

/** A small stable hash, so the same input always gives the same drafts. */
function hash(s: string): number {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619)
  return h >>> 0
}

const join2 = (pos: Position, affix: string, stem: string) => (pos === 'prefix' ? affix + stem : stem + affix)

/** The JMdict word made of the affix and the stem, if it is common and reads as the two parts. */
export function formed(byKanji: Map<string, JmEntry[]>, pos: Position, a: Affix, stem: Pick<BaseWord, 'word' | 'reading'>) {
  const word = join2(pos, a.affix, stem.word)
  for (const e of byKanji.get(word) ?? []) {
    if (!e.kanji.some((k) => k.text === word && k.common)) continue
    const kana = readingsFor(e, word)
    for (const r of a.readings) {
      const reading = join2(pos, r, stem.reading)
      if (kana.includes(reading)) return { word, reading, affixReading: r, meaning: e.sense[0]?.gloss.map((g) => g.text).slice(0, 3).join('; ') ?? '' }
    }
  }
  return undefined
}

/**
 * Three affixes that make no word with the stem: the same group first, then any.
 * `isWord` says whether a combination is a word (JMdict, or a listed real word).
 */
export function wrongAffixes(isWord: (w: string) => boolean, pool: readonly Affix[], pos: Position, a: Affix, stem: string, stemIsVs: boolean): string[] | undefined {
  const ok = (b: Affix) => b.affix !== a.affix && !b.open && !(b.openWithVs && stemIsVs) && !isWord(join2(pos, b.affix, stem))
  const byHash = (list: Affix[]) => list.sort((x, y) => hash(stem + x.affix) - hash(stem + y.affix))
  const same = byHash(pool.filter((b) => b.group === a.group && ok(b)))
  const other = byHash(pool.filter((b) => b.group !== a.group && ok(b)))
  const picked = [...same, ...other].slice(0, 3).map((b) => b.affix)
  return picked.length === 3 ? picked : undefined
}

function main() {
  const level = parseLevel(process.argv[2])
  const at = process.argv.indexOf('--count')
  const count = at > 0 ? Number(process.argv[at + 1]) : 40
  const file = jmdictFile()
  if (!file) {
    console.error('Missing raw/jmdict. See content/README.md ("Getting the sources").')
    process.exit(1)
  }
  console.log('Reading JMdict ...')
  const byKanji = jmdictByKanji(file)
  const affixes = readJson<AffixFile>(join(CONTENT, 'word-formation', 'affixes.json'))
  const realWords = new Set(affixes.realWords)
  const skip = new Set(affixes.skipWords)
  const isWord = (w: string) => byKanji.has(w) || realWords.has(w)

  // Stems: kanji nouns and な-adjectives of this level, then of the easier levels.
  const levels = LEVELS.slice(0, LEVELS.indexOf(level) + 1).reverse()
  const stems: { w: BaseWord; level: Level; rank: number }[] = []
  levels.forEach((lv, rank) => {
    const base = join(CONTENT, 'vocab', lower(lv), 'base.json')
    if (!existsSync(base)) return
    for (const w of readJson<BaseWord[]>(base)) if (STEM.test(w.word) && w.pos.some((p) => STEM_POS.has(p))) stems.push({ w, level: lv, rank })
  })

  type Candidate = Omit<WordFormationDraft, 'id' | 'options' | 'answer' | 'sentence' | 'translation' | 'explain'> & { wrong: string[]; rank: number }
  const candidates: Candidate[] = []
  for (const pos of ['prefix', 'suffix'] as const) {
    const pool = pos === 'prefix' ? affixes.prefixes : affixes.suffixes
    for (const a of pool) {
      for (const { w, level: lv, rank } of stems) {
        const f = formed(byKanji, pos, a, w)
        if (!f || skip.has(f.word)) continue
        const wrong = wrongAffixes(isWord, pool, pos, a, w.word, w.pos.includes('vs'))
        if (!wrong) continue
        candidates.push({
          word: f.word,
          reading: f.reading,
          affix: a.affix,
          affixReading: f.affixReading,
          position: pos,
          stem: w.id,
          wrong,
          rank,
          note: { meaning: f.meaning, stem: `${w.word} (${w.reading}): ${w.en.slice(0, 2).join('; ')}`, level: lv },
        })
      }
    }
  }
  candidates.sort((x, y) => x.rank - y.rank || hash(x.word) - hash(y.word))

  // Half prefixes, half suffixes; each affix and stem at most PER_AFFIX / PER_STEM times.
  const usedAffix = new Map<string, number>()
  const usedStem = new Map<string, number>()
  const usedWord = new Set<string>()
  const picked: Candidate[] = []
  for (const pos of ['prefix', 'suffix'] as const) {
    const want = pos === 'prefix' ? Math.ceil(count / 2) : count - picked.length
    let n = 0
    for (const c of candidates) {
      if (n >= want) break
      if (c.position !== pos || usedWord.has(c.word)) continue
      const ka = `${pos}:${c.affix}`
      if ((usedAffix.get(ka) ?? 0) >= PER_AFFIX || (usedStem.get(c.stem) ?? 0) >= PER_STEM) continue
      usedAffix.set(ka, (usedAffix.get(ka) ?? 0) + 1)
      usedStem.set(c.stem, (usedStem.get(c.stem) ?? 0) + 1)
      usedWord.add(c.word)
      picked.push(c)
      n++
    }
  }

  const drafts: WordFormationDraft[] = picked.map((c, i) => {
    const answer = hash(c.word) % 4
    const options = [...c.wrong]
    options.splice(answer, 0, c.affix)
    const { wrong: _wrong, rank: _rank, ...rest } = c
    return {
      id: `${lower(level)}-wf-${String(i + 1).padStart(3, '0')}`,
      word: rest.word,
      reading: rest.reading,
      affix: rest.affix,
      affixReading: rest.affixReading,
      position: rest.position,
      stem: rest.stem,
      options,
      answer,
      sentence: '',
      translation: { en: '', zhHant: '' },
      explain: { en: '', zhHant: '' },
      note: rest.note,
    }
  })
  const out = join(CONTENT, 'word-formation', `${lower(level)}-todo.json`)
  writeJson(out, drafts)
  console.log(`${candidates.length} candidates, ${drafts.length} drafts → ${out}`)
  for (const d of drafts) console.log(`  ${d.id} ${d.position === 'prefix' ? d.affix + '＋' : '＋' + d.affix} ${d.word} (${d.reading})  [${d.options.join(' ')}]  ${d.note.level}`)
}

if (process.argv[1]?.endsWith('make-word-formation.ts')) main()
