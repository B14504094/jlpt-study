/**
 * "Taught before use" for words: a question, an option or an exercise of a study-path step (a topic drill,
 * a grammar exercise, a reading or listening question, the checkpoint) may only use words and kanji that
 * earlier steps have taught. Furigana alone does not teach a word.
 *
 * A word is taught by
 * - a vocabulary lesson at or before the step (any lesson of a lower level), with its spelling and reading;
 * - a grammar lesson at or before the step: the words of its patterns (あげる／もらう／くれる, 何・だれ…);
 * - a topic page at or before the step: the words it lists (terms, short table cells);
 * - the question itself: a reading passage's glossary, or the `gloss` of a topic question (kana words only,
 *   and those of KANJI_GLOSSES in checks.ts; shown with their meaning).
 * A kanji is taught by a kanji lesson (for readers of Chinese perhaps in a vocabulary lesson), or as part of a taught word's spelling. A word written in kana is
 * taught when its reading is; a known word written with other kanji needs those kanji to be taught.
 *
 * Names (固有名詞), numbers, counters and suffixes (さん, 〜人) are not checked.
 */
import { stepKanji, type KanjiTag } from '../../src/lib/readerPath.ts'
import { join } from 'node:path'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { LEVELS, type Level } from '../../src/data/schema.ts'
import { pathStepKey } from '../../src/lib/path.ts'
import { CONTENT, DATA, existsSync, lower, readJson } from './paths.ts'
import { stepTexts, type FullTokenizer, type LevelData, type Text, type Token } from './taught.ts'

export interface WordFinding {
  level: Level
  /** 1-based position of the step in the level's path. */
  n: number
  step: string
  where: string
  text: string
  word: string
}

const KANJI = /[一-鿿々]/g
const hasKanji = (s: string) => /[一-鿿々]/.test(s)
const kanaOnly = (s: string) => /^[ぁ-ゖァ-ヺー]+$/.test(s)
const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))

/** Words a page or a pattern lists: 〜あげる／もらう・くれる（〜て） → あげる, もらう, くれる. */
export function listedWords(s: string): string[] {
  return stripFurigana(s)
    .split(/[／/・、，,（）()\s＋+「」『』…〜~]/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 1 && /[ぁ-んァ-ン一-鿿]/.test(w))
}

class Known {
  spellings = new Set<string>()
  readings = new Set<string>()
  kanji = new Set<string>()
  addWord(word: string, reading?: string) {
    if (!word) return
    this.spellings.add(word)
    for (const k of word.match(KANJI) ?? []) this.kanji.add(k)
    if (kanaOnly(word)) this.readings.add(toHira(word))
    if (reading) this.readings.add(toHira(reading))
  }
  addKanji(char: string) {
    this.kanji.add(char)
  }
  kanjiKnown(s: string) {
    return (s.match(KANJI) ?? []).every((k) => this.kanji.has(k))
  }
}

/** Is a content word worth checking? Particles, endings, names, numbers and suffixes are not. */
function checked(t: Token): boolean {
  if (!/^(名詞|動詞|形容詞|副詞|連体詞|感動詞|接続詞)$/.test(t.pos)) return false
  if (/^(数|接尾|非自立|固有名詞|特殊)$/.test(t.pos_detail_1)) return false
  if (t.pos === '名詞' && t.pos_detail_1 === '代名詞' && kanaOnly(t.surface_form) && t.surface_form.length <= 1) return false
  if (!/[ぁ-んァ-ン一-鿿々]/.test(t.surface_form)) return false
  return true
}

/** 歌わされる, 待たされる: the tokenizer finds 歌わす and 待たす. */
const A_TO_U: Record<string, string> = { わ: 'う', か: 'く', が: 'ぐ', た: 'つ', な: 'ぬ', ば: 'ぶ', ま: 'む', ら: 'る' }
const E_TO_U: Record<string, string> = { え: 'う', け: 'く', げ: 'ぐ', せ: 'す', て: 'つ', ね: 'ぬ', べ: 'ぶ', め: 'む', れ: 'る' }

/** Texts looking for their place: the first vocabulary or grammar lesson after which all their words are taught. */
export interface Unplaced {
  level: Level
  items: readonly { id: string; texts: readonly Text[] }[]
  /** Place in the path, by id. */
  found: Map<string, number>
  /** The words not taught by the end of the level, by id. */
  missing: Map<string, string[]>
}

/**
 * `at`: also return what is known right after that step (npm run audit:taught -- --known N5 grammar:3). `place`: also
 * find the place of texts that are in no step yet (scripts/drills.ts).
 */
export function wordAudit(levels: readonly LevelData[], tokenizer: FullTokenizer, at?: { level: Level; step: string; out: string[] }, place?: Unplaced): WordFinding[] {
  const tokens = new Map<string, Token[]>()
  const tok = {
    tokenize(s: string): Token[] {
      let t = tokens.get(s)
      if (!t) tokens.set(s, (t = tokenizer.tokenize(s)))
      return t
    },
  }
  const readingCache = new Map<string, string>()
  const readingOf = (w: string) => {
    let r = readingCache.get(w)
    if (r === undefined) {
      r = toHira(tok.tokenize(w).map((t) => (t as Token & { reading?: string }).reading ?? t.surface_form).join(''))
      readingCache.set(w, r)
    }
    return r
  }
  const known = new Known()
  // A place or a person's name (日本 in 日本語) is not vocabulary.
  const isName = (w: string) => {
    const t = tok.tokenize(w)
    return t.length === 1 && t[0].pos_detail_1 === '固有名詞'
  }
  // A pattern or a listed expression teaches its words: 〜と思う → 思う, あげる／もらう → あげる, もらう.
  const teach = (s: string) => {
    // Its kana reading too: a table of 三百 (さんびゃく) teaches さんびゃく.
    const reading = s.replace(/\{[^|}]*\|([^}]*)\}/g, '$1')
    for (const w of new Set([...listedWords(s), ...listedWords(reading)])) {
      known.addWord(w)
      for (const t of tok.tokenize(w)) if (checked(t) && t.basic_form !== '*') known.addWord(t.basic_form)
    }
  }
  const findings: WordFinding[] = []
  for (const d of [...levels].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))) {
    const kanjiFile = join(DATA, 'kanji', `${lower(d.level)}.json`)
    const kanji = existsSync(kanjiFile) ? readJson<{ kanji: { lesson: number; char: string; tags: KanjiTag[] }[] }>(kanjiFile).kanji : []
    const steps = d.path.stages.flatMap((s) => s.steps)
    steps.forEach((step, i) => {
      // What this step teaches counts for its own questions.
      if (step.kind === 'vocab') for (const v of d.vocab.filter((x) => x.lesson === step.lesson)) [v.word, ...(v.alt ?? [])].forEach((w) => known.addWord(w, v.reading))
      if (step.kind === 'vocab') for (const k of d.folded?.[step.lesson] ?? []) known.addKanji(k.char)
      if (step.kind === 'kanji') for (const k of stepKanji(step, kanji)) known.addKanji(k.char)
      if (step.kind === 'grammar') for (const p of d.grammar.points.filter((x) => x.lesson === step.lesson)) teach(p.pattern)
      if (step.kind === 'topic') {
        const page = d.topics.get(step.topic)?.levels.find((l) => l.level === d.level)
        for (const s of page?.sections ?? [])
          for (const b of s.blocks) {
            if (b.type === 'terms') b.items.forEach((it) => teach(it.ja))
            if (b.type === 'pairs') b.items.forEach((it) => [it.a, it.b].forEach((w) => teach(w.ja)))
            if (b.type === 'table') b.rows.forEach((r) => r.forEach((c) => typeof c === 'string' && stripFurigana(c).length <= 8 && teach(c)))
          }
      }
      /** The words of a text that no step so far has taught. */
      const missing = (t: Text): { text: string; miss: Set<string> } => {
        const text = stripFurigana(t.markup).replace(/（\s*）|（　）|＿+/g, '。')
        const local = new Set((t.wordPhrases ?? t.phrases ?? []).flatMap(listedWords))
        const miss = new Set<string>()
        const ts = tok.tokenize(text)
        let pos = 0
        for (const k of ts) {
          const from = pos
          pos += k.surface_form.length
          if (!checked(k)) continue
          const base = k.basic_form === '*' ? k.surface_form : k.basic_form
          // An adverb is taught with its に (すぐに → すぐ).
          const ok = (w: string) => known.spellings.has(w) || local.has(w) || known.spellings.has(w + 'する') || (k.pos === '副詞' && known.spellings.has(w + 'に'))
          if (ok(base) || ok(k.surface_form)) continue
          // The potential of a taught verb (話せる → 話す), and お / ご before a taught word (お寺).
          if (k.pos === '動詞' && E_TO_U[base.at(-2) ?? ''] && base.endsWith('る') && ok(base.slice(0, -2) + E_TO_U[base.at(-2)!])) continue
          if (k.pos === '動詞' && A_TO_U[base.at(-2) ?? ''] && base.endsWith('す') && ok(base.slice(0, -2) + A_TO_U[base.at(-2)!])) continue
          if (/^[おご御]/.test(base) && ok(base.slice(1))) continue
          // 人々 (repeated 人), 多く (the adverb of 多い)
          if (/^.々$/.test(base) && ok(base[0])) continue
          if (base.endsWith('く') && ok(base.slice(0, -1) + 'い')) continue
          // A compound of taught words and affixes: 日本 + 〜語, 毎〜 + 朝.
          const parts = (s: string) =>
            [...s].some((_, n) => {
              const a = s.slice(0, n)
              const b = s.slice(n)
              return n > 0 && (ok(a) || known.spellings.has(a + '〜') || isName(a)) && (ok(b) || known.spellings.has('〜' + b))
            })
          if (parts(base) || parts(k.surface_form)) continue
          // Written in kana: its reading is enough.
          if (kanaOnly(k.surface_form) && (known.readings.has(toHira(base)) || known.readings.has(toHira(k.surface_form)))) continue
          // Written with kanji that are taught, for a word whose reading is taught (分かる for わかる).
          if (hasKanji(k.surface_form) && known.kanjiKnown(k.surface_form) && known.readings.has(readingOf(base))) continue
          // Part of a taught compound or a glossed phrase (図書館 → 図書 + 館).
          let inside = false
          for (let a = Math.max(0, from - 6); a <= from && !inside; a++)
            for (let b = pos; b <= Math.min(text.length, pos + 6) && !inside; b++) {
              const w = text.slice(a, b)
              if (w.length >= 2 && (known.spellings.has(w) || local.has(w))) inside = true
            }
          if (inside) continue
          // One kana: a misread ending, not a word.
          if (kanaOnly(base) && base.length === 1) continue
          miss.add(base)
        }
        return { text, miss }
      }
      if (place?.level === d.level && (step.kind === 'vocab' || step.kind === 'grammar'))
        for (const x of place.items) {
          if (place.found.has(x.id)) continue
          const words = x.texts.flatMap((t) => [...missing(t).miss])
          if (words.length) place.missing.set(x.id, [...new Set(words)])
          else {
            place.found.set(x.id, i)
            place.missing.delete(x.id)
          }
        }
      if (!place) {
        for (const t of stepTexts(step, d)) {
          if (!t.tested) continue
          const { text, miss } = missing(t)
          if (miss.size) findings.push({ level: d.level, n: i + 1, step: pathStepKey(step), where: t.where, text, word: [...miss].join('、') })
        }
      }
      if (at && at.level === d.level && at.step === pathStepKey(step)) at.out.push(...[...known.spellings].sort())
    })
    if (place && d.level === place.level) break
    // A lower level is taught in full before the next one.
    for (const v of d.vocab) [v.word, ...(v.alt ?? [])].forEach((w) => known.addWord(w, v.reading))
    for (const k of kanji) known.addKanji(k.char)
  }
  return findings
}

// ---------------------------------------------------------------------------------------------
// Words used before they are taught: N5 has none; the other levels may only shrink their list.
// ---------------------------------------------------------------------------------------------

/**
 * content/taught-words-baseline.json: questions of N4–N1 that still used a word before it was taught when the
 * check was added, as "where｜question" per level. A question on the list is not reported until it is
 * rewritten; a new question with a word not taught yet fails at once, and so does N5 (it has no list).
 */
export type WordBaseline = Partial<Record<Level, string[]>>
export const WORD_BASELINE_FILE = join(CONTENT, 'taught-words-baseline.json')
export const baselineKey = (f: WordFinding) => `${f.where}｜${f.text}`

export function wordProblems(findings: readonly WordFinding[], baseline: WordBaseline): string[] {
  const out: string[] = []
  const used = new Set<string>()
  for (const f of findings) {
    const key = baselineKey(f)
    if (f.level !== 'N5' && baseline[f.level]?.includes(key)) {
      used.add(`${f.level}\t${key}`)
      continue
    }
    out.push(`taught before use: ${f.level} step ${f.n} (${f.step}) ${f.where}: 「${f.text}」 uses ${f.word}, not taught by an earlier step: use words taught before this step (npm run audit:taught -- --known ${f.level} ${f.step})`)
  }
  for (const level of LEVELS)
    for (const key of baseline[level] ?? [])
      if (!used.has(`${level}\t${key}`)) out.push(`content/taught-words-baseline.json: ${level} 「${key}」 no longer uses a word before it is taught; remove it (npm run audit:taught -- --shrink)`)
  return out
}

/** The baseline without the questions that are fixed. */
export function shrinkBaseline(findings: readonly WordFinding[], baseline: WordBaseline): WordBaseline {
  const found = new Set(findings.map((f) => `${f.level}\t${baselineKey(f)}`))
  const out: WordBaseline = {}
  for (const level of LEVELS) {
    const kept = (baseline[level] ?? []).filter((k) => found.has(`${level}\t${k}`))
    if (kept.length) out[level] = kept
  }
  return out
}

export function formatBaseline(b: WordBaseline): string {
  const levels = LEVELS.filter((l) => b[l]?.length)
  const body = levels.map((l) => `  "${l}": [${NL}${b[l]!.map((k) => `    ${JSON.stringify(k)}`).join(`,${NL}`)}${NL}  ]`)
  return `{${NL}${body.join(`,${NL}`)}${NL}}${NL}`
}
const NL = String.fromCharCode(10)
