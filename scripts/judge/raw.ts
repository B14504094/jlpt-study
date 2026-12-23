/**
 * Wrong readings and wrong spellings made up by rule: candidates for the judges (candidates.ts), never shown by the
 * app before two judges have passed them.
 */
import type { Kanji, VocabItem } from '../../src/data/schema.ts'
import { acceptedTargetReadings, bareOf, findTarget, repeatsTarget } from '../../src/lib/checkpoint.ts'
import { KANJI_RE, parseFurigana, segsReading, segsText, wordFurigana } from '../../src/lib/furigana.ts'
import { sample, shuffle, type Rng } from '../../src/lib/rng.ts'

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

/** Three wrong readings of a word in its example sentence, before anyone has judged them. */
export function rawReadings(v: VocabItem, pool: readonly VocabItem[], rng: Rng): string[] | undefined {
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
  return sample([...wrong], 3, rng)
}

// ---------- readings of single kanji ----------

const ROWS = ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'らりるれろ', 'がぎぐげご', 'ざじずぜぞ', 'だぢづでど', 'ばびぶべぼ', 'やゆよ', 'ゃゅょ']
/** Endings of on readings that learners mix up (ふく / ふう / ふつ). */
const ENDINGS: Record<string, string> = { く: 'うつき', う: 'くんつ', つ: 'くちん', ち: 'つき', き: 'くい', い: 'きん', ん: 'うい' }

/**
 * Wrong readings that look right, by kind of mistake: another voicing (ふく → ぶく), another ending or length (ふう),
 * another vowel (ほく). `okuri`: the kana after the kanji, the same in every option (か.く → け.く).
 */
export function nearReadings(stem: string, okuri = ''): string[][] {
  const chars = [...stem]
  const swap = (i: number, c: string) => [...chars.slice(0, i), c, ...chars.slice(i + 1)].join('')
  const voiced = [VOICED[chars[0]] ?? UNVOICED[chars[0]]].filter(Boolean).map((c) => swap(0, c))
  const last = chars.length - 1
  const ends = last > 0 ? [...(ENDINGS[chars[last]] ?? '')].map((c) => swap(last, c)) : okuri ? [] : [...'うくん'].map((c) => stem + c)
  const vowels = chars.flatMap((ch, i) => {
    const row = i <= 1 ? ROWS.find((r) => r.includes(ch)) : undefined
    return row && (i === 0 || 'ゃゅょ'.includes(ch) || !!okuri) ? [...row].filter((c) => c !== ch).map((c) => swap(i, c)) : []
  })
  return [voiced, ends, vowels, mutateReading(stem)].map((xs) => [...new Set(xs)].filter((x) => x !== stem).map((x) => x + okuri))
}

/** How each kanji is read in the examples, where it stands alone under its reading ({雨|あめ}). */
export function readInExamples(vocab: readonly VocabItem[], table: ReadonlyMap<string, ReadonlySet<string>>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  const add = (c: string, r: string) => out.set(c, (out.get(c) ?? new Set()).add(r))
  for (const v of vocab)
    for (const markup of [v.example.furigana, wordFurigana(v.word, v.reading)])
      for (const s of parseFurigana(markup)) {
        if (s.rt === undefined) continue
        const parts = [...s.base].length === 1 ? [s.rt] : splitReading(s.base, s.rt, table)
        parts?.forEach((p, i) => add([...s.base][i], p))
      }
  return out
}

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

/** Three wrong spellings of a word in its example sentence, before anyone has judged them. */
export function rawSpellings(
  v: VocabItem,
  kanjiPool: readonly string[],
  sameReading: ReadonlyMap<string, string[]>,
  rng: Rng,
  kanji?: readonly Kanji[],
): string[] | undefined {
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
  while (wrong.size < 3 && guard++ < 300) {
    const pos = positions[Math.floor(rng() * positions.length)]
    const chars = [...surface]
    const homophones = homophonesOfReading(readingAt.get(pos) ?? '').filter((k) => k !== chars[pos])
    // With three or more kanji of the same reading, never a random kanji (unless they run out).
    const useHomophones = homophones.length >= 3 ? guard <= 150 : homophones.length > 0 && rng() < 0.7
    const source = useHomophones ? homophones : kanjiPool
    const replacement = source[Math.floor(rng() * source.length)]
    if (replacement === chars[pos]) continue
    chars[pos] = replacement
    if (isOtherSpelling(chars, pos)) continue
    wrong.add(chars.join(''))
  }
  if (wrong.size < 3) return undefined
  return [...wrong]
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
