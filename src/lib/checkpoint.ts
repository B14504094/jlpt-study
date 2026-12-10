/**
 * Checkpoint tests (JLPT-style sections built from one level's content) and
 * the placement test. Pure functions: randomness comes from `rng`.
 */
import { conjCheckpointQuestions } from './conjDrill.ts'
import {
  BLANK,
  type CheckpointData,
  type GrammarPoint,
  type Kanji,
  type Level,
  type Paraphrase,
  type Usage,
  type VocabItem,
  type WordFormation,
} from '../data/schema.ts'
import {
  KANJI_RE,
  hasKanji,
  parseFurigana,
  replaceRange,
  segsReading,
  segsText,
  splitAt,
  wordFurigana,
  type Seg,
} from './furigana.ts'
import {
  arrange,
  grammarFillQuestion,
  grammarOrderQuestion,
  pickDistractors,
  posGroup,
  vocabMeaningQuestion,
  wordTxt,
} from './questions.ts'
import { sample, shuffle, type Rng } from './rng.ts'
import { SECTIONS, ja, type ChoiceQuestion, type McQuestion, type SectionId } from './types.ts'

export const PASS_MARK = 70

/**
 * The checkpoints with a conjugation section: N5→N4 and N4→N3. Conjugation is not a JLPT question type, so it is
 * scored on its own and both parts need the pass mark. Every form is taught by N4; from N3 on the grammar sections
 * already ask for them, and the section is left out.
 */
export const CONJ_CHECKPOINT_LEVELS: readonly Level[] = ['N5', 'N4']
export const hasConjSection = (level: Level): boolean => CONJ_CHECKPOINT_LEVELS.includes(level)

export interface LevelContent {
  level: Level
  vocab: readonly VocabItem[]
  grammar: readonly GrammarPoint[]
  checkpoint: CheckpointData | null
  /** Kanji of this level and the easier ones: their readings give kanji-writing questions per-kanji homophones. */
  kanji?: readonly Kanji[]
}

export type SectionCounts = Record<Exclude<SectionId, 'reading'>, number> & { reading: number }

/** Questions per section; `reading` is the number of passages. 37–40 questions in total (語形成 only at N2). */
export const DEFAULT_COUNTS: SectionCounts = {
  kanjiReading: 6,
  kanjiWriting: 5,
  wordFormation: 2,
  context: 6,
  paraphrase: 4,
  usage: 3,
  grammar: 6,
  conjugation: 4,
  order: 4,
  reading: 1,
}

// ---------- reading distractors ----------

const VOICED: Record<string, string> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
}
const UNVOICED: Record<string, string> = Object.fromEntries(Object.entries(VOICED).map(([a, b]) => [b, a]))
const LONG_O = 'おこそとのほもよろごぞどぼぽょ'
const LONG_U = 'うくすつぬふむゆるぐずぶぷゅ'
const SWAPS: [string, string][] = [['ょ', 'ゅ'], ['ゅ', 'ょ'], ['じ', 'ち'], ['つ', 'す'], ['し', 'ち'], ['え', 'い'], ['ば', 'ま'], ['な', 'ら']]

/** Plausible wrong readings of a kana string: voicing, vowel length, a missing small っ, look-alike kana. */
export function mutateReading(reading: string): string[] {
  const out = new Set<string>()
  const chars = [...reading]
  const put = (arr: string[]) => {
    const s = arr.join('')
    if (s && s !== reading) out.add(s)
  }
  chars.forEach((ch, i) => {
    const swapVoice = VOICED[ch] ?? UNVOICED[ch]
    if (swapVoice) put([...chars.slice(0, i), swapVoice, ...chars.slice(i + 1)])
    const prev = chars[i - 1]
    // long vowel removed / added
    if (ch === 'う' && prev && (LONG_O.includes(prev) || LONG_U.includes(prev))) put([...chars.slice(0, i), ...chars.slice(i + 1)])
    // A long vowel is only added where a reading can really have one: after ゃ / ゅ / ょ, or to a
    // one-kana reading (こ → こう). Elsewhere it would fall inside a kanji's reading (がつ → がつう).
    if (chars[i + 1] !== 'う' && ch !== 'う' && ('ゃゅょ'.includes(ch) || (chars.length === 1 && (LONG_O.includes(ch) || LONG_U.includes(ch))))) {
      put([...chars.slice(0, i + 1), 'う', ...chars.slice(i + 1)])
    }
    if (ch === 'い' && prev && 'えけせてねへめれげぜでべ'.includes(prev)) put([...chars.slice(0, i), ...chars.slice(i + 1)])
    // small っ removed (never added: a stray っ makes an impossible shape such as れきっし)
    if (ch === 'っ') put([...chars.slice(0, i), ...chars.slice(i + 1)])
    if (ch === 'ん' && chars.length > 2) put([...chars.slice(0, i), ...chars.slice(i + 1)])
    for (const [a, b] of SWAPS) if (ch === a) put([...chars.slice(0, i), b, ...chars.slice(i + 1)])
  })
  return [...out]
}

interface Target {
  start: number
  end: number
  before: Seg[]
  mid: Seg[]
  after: Seg[]
}

/**
 * The example's target as a whole furigana group (or kana run): an occurrence that cuts through
 * a ruby group is no match, so 段 is not found inside {階段|かいだん} or {一段|いちだん}.
 */
function findTarget(v: VocabItem): Target | undefined {
  const { ja: text, target } = v.example
  if (!target) return undefined
  const segs = parseFurigana(v.example.furigana)
  const cuts: number[] = [] // offsets inside a ruby group, where the target may not start or end
  let pos = 0
  for (const s of segs) {
    if (s.rt !== undefined && s.base.length > 1) for (let i = pos + 1; i < pos + s.base.length; i++) cuts.push(i)
    pos += s.base.length
  }
  for (let start = text.indexOf(target); start >= 0; start = text.indexOf(target, start + 1)) {
    const end = start + target.length
    if (cuts.includes(start) || cuts.includes(end)) continue
    return { start, end, ...splitAt(segs, start, end) }
  }
  return undefined
}

/**
 * The example says the target again (関西 … 関西弁), or another furigana group has the same kanji as one of
 * the target's: the second occurrence shows the reading or the word that the question asks for.
 */
function repeatsTarget(v: VocabItem, t: Target): boolean {
  const { ja: text, target } = v.example
  if (target && text.split(target).length > 2) return true
  const bases = new Set(t.mid.filter((s) => s.rt !== undefined).map((s) => s.base))
  return [...t.before, ...t.after].some((s) => s.rt !== undefined && bases.has(s.base))
}

const bareOf = (s: string) => s.replace(/〜/g, '')
const KANA_TAIL = /[^㐀-䶿一-鿿豈-﫿々〆]*$/u

/**
 * Every accepted reading of the target as it is written in the sentence: the listed reading and the
 * word's other accepted readings, with the okurigana of the sentence (描く かく → 描いて かいて).
 */
function acceptedTargetReadings(v: VocabItem, surface: string): Set<string> {
  const word = bareOf(v.word)
  // homographs too: in a sentence, 一日 may be read ついたち even where the item is いちにち
  const all = [bareOf(v.reading), ...[...(v.readings ?? []), ...(v.homographs ?? [])].map(bareOf)]
  if (surface === word) return new Set(all)
  const tail = KANA_TAIL.exec(word)?.[0] ?? ''
  const surfaceTail = KANA_TAIL.exec(surface)?.[0] ?? ''
  const out = new Set<string>()
  for (const r of all) {
    out.add(r)
    if (r.endsWith(tail) && surface.startsWith(word.slice(0, word.length - tail.length))) {
      out.add(r.slice(0, r.length - tail.length) + surfaceTail)
    }
  }
  return out
}

/** How many words of the level contain each kanji. */
export function kanjiCounts(vocab: readonly VocabItem[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const v of vocab) {
    for (const k of new Set([...v.word].filter((c) => KANJI_RE.test(c)))) counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return counts
}

/** Words suited to kanji questions: every kanji is shared with at least one other word of the level. */
export function kanjiCandidates(vocab: readonly VocabItem[]): VocabItem[] {
  const counts = kanjiCounts(vocab)
  const ok = (v: VocabItem, min: number) =>
    hasKanji(v.word) &&
    [...v.word].filter((c) => KANJI_RE.test(c)).every((k) => (counts.get(k) ?? 0) >= min) &&
    (findTarget(v)?.mid.some((s) => s.rt !== undefined) ?? false)
  const strict = vocab.filter((v) => ok(v, 2))
  return strict.length >= 20 ? strict : vocab.filter((v) => ok(v, 1))
}

export function kanjiReadingQuestion(v: VocabItem, pool: readonly VocabItem[], rng: Rng): McQuestion | undefined {
  const t = findTarget(v)
  if (!t || repeatsTarget(v, t)) return undefined
  const rubyIndexes = t.mid.map((s, i) => (s.rt !== undefined ? i : -1)).filter((i) => i >= 0)
  if (rubyIndexes.length === 0) return undefined
  const correct = segsReading(t.mid)
  // Words read differently in the sentence (rendaku: 百円玉 だま, listed たま) would key a reading
  // the learner was taught as wrong, and offer the listed one as a mistake: skip them.
  const accepted = acceptedTargetReadings(v, segsText(t.mid))
  if (!accepted.has(correct)) return undefined
  const wrong = new Set<string>()
  for (const i of shuffle(rubyIndexes, rng)) {
    for (const m of shuffle(mutateReading(t.mid[i].rt!), rng)) {
      const candidate = segsReading(t.mid.map((s, j) => (j === i ? { ...s, rt: m } : s)))
      if (!accepted.has(candidate)) wrong.add(candidate)
      if (wrong.size >= 6) break
    }
  }
  // A short reading has few variants: fall back to the same kanji read another way elsewhere in
  // the level (入 → い in 入れる), then to readings of other kanji of the same length.
  if (wrong.size < 3) {
    const i = rubyIndexes[0]
    const seg = t.mid[i]
    const same = new Set<string>()
    const similar = new Set<string>()
    for (const o of pool) {
      if (o.id === v.id || bareOf(o.word) === bareOf(v.word)) continue // another item of the same word: its reading is also right
      for (const s of parseFurigana(o.example.furigana)) {
        if (s.rt === undefined || s.rt === seg.rt) continue
        if (s.base === seg.base) same.add(s.rt)
        else if ([...s.base].length === [...seg.base].length && [...s.rt].length === [...seg.rt!].length) similar.add(s.rt)
      }
    }
    for (const r of [...shuffle([...same], rng), ...shuffle([...similar], rng)]) {
      if (wrong.size >= 3) break
      const candidate = segsReading(t.mid.map((s, j) => (j === i ? { ...s, rt: r } : s)))
      if (!accepted.has(candidate)) wrong.add(candidate)
    }
  }
  if (wrong.size < 3) return undefined
  const arranged = arrange(correct, sample([...wrong], 3, rng), rng)
  return {
    kind: 'mc',
    qid: `kr-${v.id}`,
    variant: 'kanjiRead',
    section: 'kanjiReading',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'nofuri' }),
    options: arranged.options.map((o) => ja(o)),
    answer: arranged.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

// ---------- readings of single kanji ----------

const VOICE_OF: Record<string, string> = { ...VOICED, ち: 'ぢ', つ: 'づ' }

/** A reading and the forms it takes inside a word: voiced first kana (かい → がい), small っ for つ / く / ち / き. */
function readingForms(r: string): string[] {
  const out = new Set<string>([r])
  const first = VOICE_OF[r[0]]
  if (first) out.add(first + r.slice(1))
  if (r.length >= 2 && 'つくちき'.includes(r[r.length - 1])) {
    const s = r.slice(0, -1) + 'っ'
    out.add(s)
    if (first) out.add(first + s.slice(1))
  }
  return [...out]
}

const kata2hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))

/** kanji → every form of its on / kun readings in kana (okurigana dropped: た.かい → た, たか). */
export function kanjiReadingTable(kanji: readonly Kanji[]): Map<string, Set<string>> {
  const table = new Map<string, Set<string>>()
  for (const k of kanji) {
    const set = table.get(k.char) ?? new Set<string>()
    for (const o of k.on) for (const f of readingForms(kata2hira(o).replace(/-/g, ''))) set.add(f)
    for (const u of k.kun) {
      const [stem] = kata2hira(u).replace(/-/g, '').split('.')
      if (stem) for (const f of readingForms(stem)) set.add(f)
    }
    table.set(k.char, set)
  }
  return table
}

/**
 * Split the reading of a kanji run into the part of each kanji ({宿題|しゅくだい} → しゅく, だい), using
 * the readings of the kanji table; a kanji that is not in the table takes what is left over.
 * Undefined when no split fits.
 */
export function splitReading(base: string, rt: string, table: ReadonlyMap<string, ReadonlySet<string>>): string[] | undefined {
  const chars = [...base]
  const go = (i: number, at: number): string[] | undefined => {
    if (i === chars.length) return at === rt.length ? [] : undefined
    const known = table.get(chars[i])
    const rest = chars.length - i - 1
    if (known) {
      for (const form of [...known].sort((a, b) => b.length - a.length)) {
        if (rt.startsWith(form, at) && rt.length - at - form.length >= rest) {
          const tail = go(i + 1, at + form.length)
          if (tail) return [form, ...tail]
        }
      }
      return undefined
    }
    for (let len = 1; len <= 4 && at + len + rest <= rt.length; len++) {
      const tail = go(i + 1, at + len)
      if (tail) return [rt.slice(at, at + len), ...tail]
    }
    return undefined
  }
  return go(0, 0)
}

/** kana reading → kanji of the table that have it. */
function kanjiByReading(table: ReadonlyMap<string, ReadonlySet<string>>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const [char, forms] of table) for (const f of forms) out.set(f, [...(out.get(f) ?? []), char])
  return out
}

const tableCache = new WeakMap<readonly Kanji[], { table: Map<string, Set<string>>; byReading: Map<string, string[]> }>()
function tablesOf(kanji: readonly Kanji[]) {
  let t = tableCache.get(kanji)
  if (!t) {
    const table = kanjiReadingTable(kanji)
    tableCache.set(kanji, (t = { table, byReading: kanjiByReading(table) }))
  }
  return t
}

/** Different words that sound the same and that the sentence plainly separates (pairs written both ways). */
const HOMOPHONE_ALLOW = new Set(
  [['橋', '箸'], ['神', '紙'], ['神', '髪'], ['紙', '髪'], ['雨', '飴'], ['花', '鼻'], ['歯', '葉'], ['木', '気'], ['日', '火'], ['目', '芽']].flatMap(
    ([a, b]) => [`${a}|${b}`, `${b}|${a}`],
  ),
)

export function kanjiWritingQuestion(
  v: VocabItem,
  kanjiPool: readonly string[],
  sameReading: ReadonlyMap<string, string[]>,
  rng: Rng,
  kanji?: readonly Kanji[],
  /** A kanji the question is about (kanji drill): at least two wrong options replace it. */
  drilled?: string,
): McQuestion | undefined {
  const t = findTarget(v)
  if (!t || repeatsTarget(v, t)) return undefined
  const surface = segsText(t.mid)
  const positions = [...surface].map((c, i) => (KANJI_RE.test(c) ? i : -1)).filter((i) => i >= 0)
  if (positions.length === 0 || kanjiPool.length < 8) return undefined
  // Reading of each kanji, so homophone kanji can be offered first: a single-kanji ruby group has it
  // directly, a compound ({宿題|しゅくだい}) is split per kanji with the readings of the kanji table.
  const readingAt = new Map<number, string>()
  const tables = kanji && kanji.length ? tablesOf(kanji) : undefined
  let offset = 0
  for (const s of t.mid) {
    const len = [...s.base].length
    if (s.rt !== undefined && len === 1) readingAt.set(offset, s.rt)
    else if (s.rt !== undefined && tables) {
      const parts = splitReading(s.base, s.rt, tables.table)
      if (parts) parts.forEach((p, j) => readingAt.set(offset + j, p))
    }
    offset += len
  }
  const homophonesOfReading = (r: string): string[] => [...new Set([...(sameReading.get(r) ?? []), ...(tables?.byReading.get(r) ?? [])])]
  const drilledPositions = drilled ? positions.filter((p) => [...surface][p] === drilled) : []
  // Other spellings of the same word are no mistakes: the item's alt and the spellings of other
  // vocabulary items with the same reading (測る 計る 量る, 初め 始め, 町 街).
  const word = bareOf(v.word)
  const wordKanji = [...word].map((c, i) => (KANJI_RE.test(c) ? i : -1)).filter((i) => i >= 0)
  const sameWord = new Set([...(v.alt ?? []), ...(v.spellings ?? [])].map(bareOf))
  const isOtherSpelling = (chars: string[], pos: number): boolean => {
    if (sameWord.has(chars.join(''))) return true
    const k = positions.indexOf(pos)
    if (wordKanji.length !== positions.length || k < 0) return false
    const dict = [...word]
    dict[wordKanji[k]] = chars[pos]
    const candidate = dict.join('')
    return sameWord.has(candidate) && !HOMOPHONE_ALLOW.has(`${word}|${candidate}`)
  }
  const wrong = new Set<string>()
  let guard = 0
  let onDrilled = 0
  while (wrong.size < 3 && guard++ < 300) {
    // The drilled kanji itself is replaced in at least two of the three wrong options.
    const forced = drilledPositions.length > 0 && onDrilled < 2
    const pos = forced ? drilledPositions[Math.floor(rng() * drilledPositions.length)] : positions[Math.floor(rng() * positions.length)]
    const chars = [...surface]
    const homophones = homophonesOfReading(readingAt.get(pos) ?? '').filter((k) => k !== chars[pos])
    // With three or more kanji of the same reading, never a random kanji (unless they run out).
    const useHomophones = homophones.length >= 3 ? guard <= 150 : homophones.length > 0 && rng() < 0.7
    const source = useHomophones ? homophones : kanjiPool
    const replacement = source[Math.floor(rng() * source.length)]
    if (replacement === chars[pos]) continue
    chars[pos] = replacement
    if (isOtherSpelling(chars, pos)) continue
    const before = wrong.size
    wrong.add(chars.join(''))
    if (forced && wrong.size > before) onDrilled++
  }
  if (wrong.size < 3) return undefined
  const arranged = arrange(surface, [...wrong], rng)
  return {
    kind: 'mc',
    qid: `kw-${v.id}`,
    variant: 'kanjiWrite',
    section: 'kanjiWriting',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'kana' }),
    options: arranged.options.map((o) => ja(o)),
    answer: arranged.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/** kana reading → kanji that are read that way on their own somewhere in the level's examples. */
export function homophoneKanji(vocab: readonly VocabItem[]): Map<string, string[]> {
  const map = new Map<string, Set<string>>()
  for (const v of vocab) {
    for (const s of parseFurigana(v.example.furigana)) {
      if (s.rt === undefined || [...s.base].length !== 1) continue
      const set = map.get(s.rt) ?? new Set<string>()
      set.add(s.base)
      map.set(s.rt, set)
    }
  }
  return new Map([...map].map(([k, v]) => [k, [...v]]))
}

export function contextQuestion(v: VocabItem, pool: readonly VocabItem[], rng: Rng): McQuestion | undefined {
  const bare = v.word.replace(/〜/g, '')
  if (v.example.target !== bare) return undefined
  const group = posGroup(v.pos)
  if (group === 'other' || v.word.includes('〜')) return undefined
  const t = findTarget(v)
  // The blank must cover exactly the word: not a larger furigana group such as {三万円|さんまんえん} for 万.
  if (!t || segsText(t.mid) !== v.example.target || repeatsTarget(v, t)) return undefined
  // The sentence must read the word as listed (not 百円玉 だま for 玉 たま), or the option shows the wrong reading.
  if (!acceptedTargetReadings(v, v.example.target).has(segsReading(t.mid))) return undefined
  const distractors = pickDistractors(v, pool, 3, rng, { differentTopic: true, sameClass: true })
  if (distractors.length < 3) return undefined
  const arranged = arrange(v, distractors, rng)
  return {
    kind: 'mc',
    qid: `cx-${v.id}`,
    variant: 'context',
    section: 'context',
    itemIds: [v.id],
    prompt: ja(replaceRange(v.example.furigana, t.start, t.end, BLANK)),
    options: arranged.options.map((o) => wordTxt(o)),
    answer: arranged.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

function shuffledOptions(options: readonly string[], answer: number, rng: Rng): { options: string[]; answer: number } {
  const idx = shuffle(options.map((_, i) => i), rng)
  return { options: idx.map((i) => options[i]), answer: idx.indexOf(answer) }
}

export function paraphraseQuestion(p: Paraphrase, rng: Rng): McQuestion {
  const o = shuffledOptions(p.options, p.answer, rng)
  return {
    kind: 'mc',
    qid: p.id,
    variant: 'paraphrase',
    section: 'paraphrase',
    itemIds: p.refs,
    prompt: ja(p.furigana),
    options: o.options.map((x) => ja(x)),
    answer: o.answer,
    explain: p.explain,
  }
}

/** 用法: the word is shown on its own; the learner picks the sentence that uses it correctly. */
export function usageQuestion(u: Usage, word: VocabItem | undefined, rng: Rng): McQuestion {
  const o = shuffledOptions(u.options, u.answer, rng)
  return {
    kind: 'mc',
    qid: u.id,
    variant: 'usage',
    section: 'usage',
    itemIds: [u.word],
    prompt: ja(word ? wordFurigana(word.word, word.reading) : u.word),
    options: o.options.map((x) => ja(x)),
    answer: o.answer,
    translation: u.translation,
    explain: u.explain,
  }
}

/**
 * The sentence of a 語形成 item with the affix left out: {無責任|むせきにん} becomes （　）{責任|せきにん}.
 */
export function wordFormationPrompt(w: WordFormation): string {
  const prefix = w.position === 'prefix'
  const stem = prefix ? w.word.slice(w.affix.length) : w.word.slice(0, w.word.length - w.affix.length)
  const stemReading = prefix ? w.reading.slice(w.affixReading.length) : w.reading.slice(0, w.reading.length - w.affixReading.length)
  const stemMarkup = wordFurigana(stem, stemReading)
  return w.sentence.replace(`{${w.word}|${w.reading}}`, prefix ? BLANK + stemMarkup : stemMarkup + BLANK)
}

/** 語形成: the learner picks the prefix or suffix that completes the word in the sentence. */
export function wordFormationQuestion(w: WordFormation, rng: Rng): McQuestion {
  const o = shuffledOptions(w.options, w.answer, rng)
  return {
    kind: 'mc',
    qid: w.id,
    variant: 'wordFormation',
    section: 'wordFormation',
    itemIds: [w.stem],
    prompt: ja(wordFormationPrompt(w)),
    options: o.options.map((x) => ja(x)),
    answer: o.answer,
    translation: w.translation,
    explain: w.explain,
  }
}

/** Build one checkpoint test from a level's content. */
export function buildCheckpoint(content: LevelContent, rng: Rng, counts: SectionCounts = DEFAULT_COUNTS): ChoiceQuestion[] {
  const { vocab, grammar, checkpoint } = content
  const out: ChoiceQuestion[] = []
  const used = new Set<string>()
  const take = <T extends ChoiceQuestion>(
    candidates: readonly VocabItem[],
    n: number,
    make: (v: VocabItem) => T | undefined,
  ) => {
    let made = 0
    for (const v of shuffle(candidates, rng)) {
      if (made >= n) break
      if (used.has(v.id)) continue
      const q = make(v)
      if (!q) continue
      used.add(v.id)
      out.push(q)
      made++
    }
  }

  const kanjiWords = kanjiCandidates(vocab)
  take(kanjiWords, counts.kanjiReading, (v) => kanjiReadingQuestion(v, vocab, rng))

  const kanjiPool = [...kanjiCounts(vocab).keys()]
  const homophones = homophoneKanji(vocab)
  take(kanjiWords, counts.kanjiWriting, (v) => kanjiWritingQuestion(v, kanjiPool, homophones, rng, content.kanji))

  for (const w of sample(checkpoint?.wordFormation ?? [], counts.wordFormation, rng)) out.push(wordFormationQuestion(w, rng))

  take(vocab, counts.context, (v) => contextQuestion(v, vocab, rng))

  for (const p of sample(checkpoint?.paraphrase ?? [], counts.paraphrase, rng)) out.push(paraphraseQuestion(p, rng))

  const byId = new Map(vocab.map((v) => [v.id, v]))
  // A word asked in one question is not asked again in another (its reading or meaning would be given away).
  for (const u of sample((checkpoint?.usage ?? []).filter((x) => !used.has(x.word)), counts.usage, rng)) {
    used.add(u.word)
    out.push(usageQuestion(u, byId.get(u.word), rng))
  }

  const fills = shuffle(grammar.flatMap((p) => p.fill.map((f) => ({ p, f }))), rng)
  const seenPoints = new Set<string>()
  for (const { p, f } of fills) {
    if (seenPoints.size >= counts.grammar) break
    if (seenPoints.has(p.id)) continue
    seenPoints.add(p.id)
    out.push({ ...grammarFillQuestion(p, f, rng), section: 'grammar' })
  }

  // Conjugation (not a JLPT question type), at N5 and N4 only: the basic forms at N5, every form at N4.
  if (hasConjSection(content.level)) out.push(...conjCheckpointQuestions(vocab, content.level, counts.conjugation, rng, used))

  const orders = shuffle(grammar.flatMap((p) => p.order.map((o) => ({ p, o }))), rng)
  const orderPoints = new Set<string>()
  for (const { p, o } of orders) {
    if (orderPoints.size >= counts.order) break
    if (orderPoints.has(p.id) || seenPoints.has(p.id)) continue
    orderPoints.add(p.id)
    out.push({ ...grammarOrderQuestion(p, o, rng), section: 'order' })
  }

  for (const passage of sample(checkpoint?.passages ?? [], counts.reading, rng)) {
    passage.questions.forEach((q, i) => {
      const o = shuffledOptions(q.options, q.answer, rng)
      out.push({
        kind: 'mc',
        qid: `${passage.id}-${i}`,
        variant: 'reading',
        section: 'reading',
        itemIds: passage.refs,
        prompt: ja(q.q),
        options: o.options.map((x) => ja(x)),
        answer: o.answer,
        explain: q.explain,
        passage: { id: passage.id, title: passage.title, paragraphs: passage.paragraphs, translation: passage.translation },
      })
    })
  }
  return out
}

export interface SectionScore {
  id: SectionId
  correct: number
  total: number
}

export interface PartScore {
  correct: number
  total: number
  /** 0–100, rounded down. */
  percent: number
}

export interface CheckpointResult {
  /** The JLPT sections (everything but conjugation). */
  total: number
  correct: number
  /** 0–100, rounded down: the JLPT sections' score, kept as the checkpoint's best. */
  percent: number
  /** The pass mark in the JLPT sections, and in the conjugation section when there is one. */
  passed: boolean
  /** The JLPT sections, in exam order. */
  sections: SectionScore[]
  /** The conjugation section (N5 and N4), scored on its own; none at the other levels. */
  conjugation?: PartScore
  /** Vocabulary / grammar ids (and `<word>#<form>` conjugation ids) behind the wrong or unanswered questions. */
  weakIds: string[]
}

export function scoreCheckpoint(
  questions: readonly ChoiceQuestion[],
  answers: readonly (number | null | undefined)[],
  passMark = PASS_MARK,
): CheckpointResult {
  const sections = new Map<SectionId, SectionScore>()
  const weak = new Set<string>()
  questions.forEach((q, i) => {
    const id = q.section ?? 'grammar'
    const s = sections.get(id) ?? { id, correct: 0, total: 0 }
    s.total++
    if (answers[i] === q.answer) s.correct++
    else for (const item of q.itemIds) weak.add(item)
    sections.set(id, s)
  })
  const part = (list: readonly SectionScore[]): PartScore => {
    const correct = list.reduce((n, s) => n + s.correct, 0)
    const total = list.reduce((n, s) => n + s.total, 0)
    return { correct, total, percent: total === 0 ? 0 : Math.floor((100 * correct) / total) }
  }
  const jlptSections = SECTIONS.filter((id) => id !== 'conjugation' && sections.has(id)).map((id) => sections.get(id)!)
  // Every question but conjugation counts, whatever its section.
  const jlpt = part([...sections.values()].filter((s) => s.id !== 'conjugation'))
  const conj = sections.get('conjugation')
  const conjugation = conj ? part([conj]) : undefined
  return {
    ...jlpt,
    passed: jlpt.total > 0 && jlpt.percent >= passMark && (!conjugation || conjugation.percent >= passMark),
    sections: jlptSections,
    ...(conjugation ? { conjugation } : {}),
    weakIds: [...weak],
  }
}

// ---------- placement ----------

export const PLACEMENT_PER_LEVEL = 10

/** A short mixed quiz per level, easiest level first. */
export function buildPlacement(levels: readonly LevelContent[], rng: Rng, perLevel = PLACEMENT_PER_LEVEL): ChoiceQuestion[] {
  const out: ChoiceQuestion[] = []
  for (const content of levels) {
    if (content.vocab.length < 8 || content.grammar.length === 0) continue
    const nGrammar = Math.round(perLevel * 0.4)
    const nKanji = Math.round(perLevel * 0.2)
    const nVocab = perLevel - nGrammar - nKanji
    const qs: ChoiceQuestion[] = []
    const used = new Set<string>()
    for (const v of shuffle(kanjiCandidates(content.vocab), rng)) {
      if (qs.length >= nKanji) break
      const q = kanjiReadingQuestion(v, content.vocab, rng)
      if (q) {
        qs.push(q)
        used.add(v.id)
      }
    }
    for (const v of shuffle(content.vocab, rng)) {
      if (qs.length >= nKanji + nVocab) break
      if (!used.has(v.id)) qs.push(vocabMeaningQuestion(v, content.vocab, 'ja2m', rng))
    }
    for (const p of sample(content.grammar, nGrammar, rng)) {
      qs.push(grammarFillQuestion(p, p.fill[Math.floor(rng() * p.fill.length)], rng))
    }
    out.push(...qs.map((q) => ({ ...q, level: content.level, section: undefined })))
  }
  return out
}

export interface PlacementResult {
  levels: { level: Level; correct: number; total: number; percent: number; passed: boolean }[]
  /** The level to start studying: the easiest level that was not passed (or the hardest tested level). */
  recommended: Level | undefined
  /** True when every tested level was passed. */
  clearedAll: boolean
}

export function scorePlacement(
  questions: readonly ChoiceQuestion[],
  answers: readonly (number | null | undefined)[],
  passMark = PASS_MARK,
): PlacementResult {
  const byLevel = new Map<Level, { correct: number; total: number }>()
  questions.forEach((q, i) => {
    if (!q.level) return
    const s = byLevel.get(q.level) ?? { correct: 0, total: 0 }
    s.total++
    if (answers[i] === q.answer) s.correct++
    byLevel.set(q.level, s)
  })
  const levels = [...byLevel].map(([level, s]) => {
    const percent = Math.floor((100 * s.correct) / s.total)
    return { level, ...s, percent, passed: percent >= passMark }
  })
  const firstFail = levels.find((l) => !l.passed)
  return {
    levels,
    recommended: firstFail?.level ?? levels[levels.length - 1]?.level,
    clearedAll: levels.length > 0 && !firstFail,
  }
}
