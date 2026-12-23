/**
 * The candidate wrong options of every generated question, before anyone has judged them.
 *
 * A word, kanji or grammar point gets a short fixed list of wrong options per question type, chosen so that they
 * are far from the answer: another topic, never a shared meaning, never from the same closed class (これ / それ,
 * family words, days, numbers, colours …). Two judges then strike every option that could be argued for, and only
 * what both leave standing is written to src/data/checked (scripts/judge/apply.ts).
 *
 * The choice is seeded by the item's id, so a rebuild gives the same candidates.
 */
import { existsSync, readFileSync } from 'node:fs'
import { LEVELS, type Localized, type GrammarPoint, type Kanji, type Level, type PathFile, type Tag, type VocabItem } from '../../src/data/schema.ts'
import { acceptedTargetReadings, findTarget, kanjiCounts, repeatsTarget } from '../../src/lib/checkpoint.ts'
import { spellingsFor } from '../../src/lib/checked.ts'
import { homophoneKanji, kanjiReadingTable, nearReadings, rawReadings, rawSpellings, readInExamples } from './raw.ts'
import { taiwanForm } from '../lib/zhWords.ts'
import { toHiragana } from 'wanakana'
import { parseFurigana, replaceRange, segsReading, segsText, splitAt, stripFurigana } from '../../src/lib/furigana.ts'
import { normalizeKana } from '../../src/lib/kana.ts'
import { drillable } from '../../src/lib/conjDrill.ts'
import { kanjiReadings } from '../../src/lib/kanjiDrill.ts'
import { closeMeaning } from '../../src/lib/meaning.ts'
import { filledSentence, lessonCtx, pointSentences, taughtPoints, taughtWords, type CtxLevel, type StepCtx } from '../../src/lib/practiceGen.ts'
import { fineClass, posGroup, sharesGloss, sharesMeaning } from '../../src/lib/questions.ts'
import { mulberry32, shuffle, type Rng } from '../../src/lib/rng.ts'
import { BLANK } from '../../src/data/schema.ts'

export interface JudgeLevel extends CtxLevel {
  path: PathFile | null
  kanji: readonly Kanji[]
}

/** A seed from a string, so that each item's options are stable whatever else changes. */
export function seedOf(text: string): number {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619)
  return h >>> 0
}
export const rngOf = (text: string): Rng => mulberry32(seedOf(text))

// ---------- closed classes ----------

const KOSOADO = /^(これ|それ|あれ|どれ|この|その|あの|どの|ここ|そこ|あそこ|どこ|こちら|そちら|あちら|どちら|こっち|そっち|あっち|どっち|こんな|そんな|あんな|どんな|こう|そう|ああ|どう)/
const CLOSED_TAGS: readonly Tag[] = ['family', 'people', 'time', 'numbers', 'colors', 'weather', 'position', 'question', 'greetings']

/** The closed classes a word is in: two words that share one are interchangeable in most sentences. */
export function closedClasses(v: VocabItem): Set<string> {
  const out = new Set<string>(v.tags.filter((t) => CLOSED_TAGS.includes(t)))
  // A person is a person, whichever tag the word has: 友達, 先生 and お母さん all fit （　）はお元気ですか.
  if (out.has('family') || out.has('people') || /(人|者|員|家|師|さん|手|長|生|客|友達|子|民|王|士|臣|官|婦|児|主任|監督|司会|首相|プロ|アマチュア|エンジニア|ボーイ|メンバー|スター|チーム|グループ|クラス)$/.test(v.word)) out.add('person')
  if (KOSOADO.test(v.reading) || v.pos.includes('pn')) out.add('pronoun')
  if (v.pos.includes('num') || v.pos.includes('ctr')) out.add('numbers')
  if (/(曜日|月|日|年|週|時|分|朝|昼|夜|晩|今|毎)/.test(v.word) && v.tags.includes('time')) out.add('time')
  return out
}

/** Can a made-up reading be said at all? よっ and けっります cannot: no one would pick them. */
export const sayable = (kana: string): boolean => !/[っッ](?![かきくけこさしすせそたちつてとぱぴぷぺぽカキクケコサシスセソタチツテトパピプペポ])|^[んっゃゅょンッャュョー]|[゛゜]|[^きしちにひみりぎじぢびぴキシチニヒミリギジヂビピ][ゃゅょャュョ]|ゃう/.test(kana)

/**
 * May a word be a wrong option in a sentence with a blank? A person can do almost anything a sentence says
 * (先生は雨で、どこへも行きませんでした), and これ or そこ can stand for any noun: never offered, whatever the judges say.
 */
export const neverInContext = (v: VocabItem): boolean => [...closedClasses(v)].some((x) => x === 'person' || x === 'pronoun')

const overlaps = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].some((x) => b.has(x))

const clean = (v: VocabItem) => !/[〜~]/.test(v.word)

/** May `c` stand as a wrong option next to `item` at all? */
export function farFrom(item: VocabItem, c: VocabItem): boolean {
  return (
    c.id !== item.id &&
    c.word !== item.word &&
    c.reading !== item.reading &&
    !(item.alt ?? []).includes(c.word) &&
    !(c.alt ?? []).includes(item.word) &&
    !sharesMeaning(item, c) &&
    !overlaps(closedClasses(item), closedClasses(c))
  )
}

const otherTopic = (a: VocabItem, b: VocabItem) => !a.tags.some((t) => b.tags.includes(t))
/** Of the item's level, or the one before it: an easier word gives itself away as wrong. */
const near = (a: { level: Level }, b: { level: Level }) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) <= 1

/** Picks up to `n` words, from the best tier to the last, that do not share a meaning or a spelling with each other. */
function pickWords(tiers: readonly (readonly VocabItem[])[], n: number, rng: Rng): VocabItem[] {
  const out: VocabItem[] = []
  for (const tier of tiers) {
    for (const c of shuffle(tier, rng)) {
      if (out.length >= n) return out
      if (out.some((o) => o.word === c.word || o.reading === c.reading || sharesMeaning(o, c))) continue
      out.push(c)
    }
  }
  return out
}

// ---------- words ----------

/** 意味: 5 words whose meaning is nothing like the item's. */
export function meaningCandidates(item: VocabItem, words: readonly VocabItem[], rng: Rng): VocabItem[] {
  const far = words.filter((c) => farFrom(item, c))
  const same = far.filter((c) => posGroup(c.pos) === posGroup(item.pos))
  return pickWords([same.filter((c) => near(item, c) && otherTopic(item, c)), same.filter((c) => otherTopic(item, c)), far.filter((c) => otherTopic(item, c)), far, words.filter((c) => c.id !== item.id && c.word !== item.word && !sharesMeaning(item, c))], 5, rng)
}

/** 意味 for a function word: everyday nouns, verbs and adjectives, one or two of each. */
export function plainCandidates(item: VocabItem, words: readonly VocabItem[], rng: Rng): VocabItem[] {
  const far = words.filter((c) => clean(c) && farFrom(item, c) && otherTopic(item, c) && closedClasses(c).size === 0 && posGroup(c.pos) !== 'other')
  const of = (g: string) => shuffle(far.filter((c) => posGroup(c.pos) === g), rng)
  const groups = [...new Set(far.map((c) => posGroup(c.pos)))].map(of)
  const mixed = [0, 1, 2, 3, 4].flatMap((i) => groups.flatMap((g) => g.slice(i, i + 1)))
  const out: VocabItem[] = []
  for (const c of mixed) if (out.length < 5 && !out.some((o) => o.word === c.word || sharesMeaning(o, c))) out.push(c)
  return out
}

/** The example sentence of a word with the word left out, when the blank is exactly the word. */
export function contextSentence(v: VocabItem): string | undefined {
  if (!clean(v) || v.example.target !== v.word || posGroup(v.pos) === 'other') return undefined
  const t = findTarget(v)
  if (!t || segsText(t.mid) !== v.word || repeatsTarget(v, t)) return undefined
  if (!acceptedTargetReadings(v, v.word).has(segsReading(t.mid))) return undefined
  return replaceRange(v.example.furigana, t.start, t.end, BLANK)
}

/** 文脈規定: 8 words of the same word class that should make no sense in the sentence. */
export function contextCandidates(item: VocabItem, words: readonly VocabItem[], rng: Rng): VocabItem[] {
  const cls = fineClass(item.pos)
  const far = words.filter((c) => clean(c) && farFrom(item, c) && !neverInContext(c) && !item.example.ja.includes(c.word))
  // A noun that takes する (自立する) goes with nouns that do, a verb with an object with verbs that take one.
  const kind = (v: VocabItem) => `${v.verbGroup === 3}${v.pos.includes('vt')}`
  const same = far.filter((c) => fineClass(c.pos) === cls)
  const twin = same.filter((c) => kind(c) === kind(item) && near(item, c))
  const group = far.filter((c) => posGroup(c.pos) === posGroup(item.pos))
  // A closed class (これ, 月曜日 …) has no far word of its own kind: take plain nouns of other topics.
  const nouns = far.filter((c) => fineClass(c.pos) === 'noun' && closedClasses(c).size === 0)
  return pickWords([twin.filter((c) => otherTopic(item, c)), twin, same.filter((c) => otherTopic(item, c)), same, group.filter((c) => otherTopic(item, c)), nouns], 8, rng)
}

const NO_SYNONYM: readonly string[] = ['pn', 'conj', 'num', 'ctr', 'prt', 'aux', 'int', 'exp']

/** 言い換え: a word with the same main meaning in both languages, and 6 that share nothing with it. */
export function synonymCandidates(item: VocabItem, words: readonly VocabItem[], rng: Rng): { answer: VocabItem; wrong: VocabItem[] } | undefined {
  const askable = (v: VocabItem) => clean(v) && !v.pos.some((p) => NO_SYNONYM.includes(p)) && !v.tags.includes('numbers')
  if (!askable(item)) return undefined
  const same = words.filter((v) => v.id !== item.id && v.word !== item.word && v.reading !== item.reading && askable(v) && posGroup(v.pos) === posGroup(item.pos))
  const syns = same.filter((v) => closeMeaning(item, v))
  if (!syns.length) return undefined
  const answer = shuffle(syns, rng)[0]
  const far = same.filter((v) => farFrom(item, v) && farFrom(answer, v))
  const wrong = pickWords([far.filter((v) => near(item, v) && otherTopic(item, v) && otherTopic(answer, v)), far.filter((v) => otherTopic(item, v) && otherTopic(answer, v)), far], 6, rng)
  return wrong.length >= 3 ? { answer, wrong } : undefined
}

/** Categories a word is either in or not in, with nothing to argue about. */
export const ODD_TAGS: readonly Tag[] = ['family', 'body', 'food', 'clothing', 'transport', 'weather', 'animals', 'colors', 'numbers', 'time']

/** 不同類: the item and two more of a category, and three words outside it (one is asked as the odd one). */
export function oddCandidates(item: VocabItem, words: readonly VocabItem[], rng: Rng, outside: (v: VocabItem) => boolean = () => true): { tag: Tag; members: VocabItem[]; odd: VocabItem[] } | undefined {
  if (!clean(item) || posGroup(item.pos) !== 'noun') return undefined
  const tag = item.tags.find((t) => ODD_TAGS.includes(t))
  if (!tag) return undefined
  const nouns = words.filter((v) => clean(v) && posGroup(v.pos) === 'noun' && v.word !== item.word && v.reading !== item.reading)
  const members = pickWords([nouns.filter((v) => v.tags.includes(tag) && !sharesMeaning(v, item))], 4, rng)
  const far = nouns.filter((v) => outside(v) && farFrom(item, v) && otherTopic(item, v) && members.every((m) => otherTopic(m, v)) && !v.tags.some((t) => ODD_TAGS.includes(t)))
  const odd = pickWords([far], 3, rng)
  return members.length >= 2 && odd.length ? { tag, members, odd } : undefined
}

/** How the example sentence reads the word. */
export function targetReading(v: VocabItem): string | undefined {
  const t = findTarget(v)
  return t && segsReading(t.mid)
}

/** 漢字読み: the wrong readings the generator makes (6 of them instead of 3). */
export function readingCandidates(item: VocabItem, words: readonly VocabItem[]): string[] {
  const seen = new Set<string>()
  for (let i = 0; i < 6 && seen.size < 5; i++) {
    const more = rawReadings(item, words, rngOf(`kr${i}${item.id}`))
    if (!more) return []
    for (const x of more) seen.add(x)
  }
  return [...seen].slice(0, 5)
}

/** 表記: wrong spellings with another kanji in place of one of the word's. */
export function writingCandidates(item: VocabItem, pool: { kanji: string[]; homophones: ReadonlyMap<string, string[]> }, kanji: readonly Kanji[]): string[] {
  const seen = new Set<string>()
  for (let i = 0; i < 6 && seen.size < 5; i++) {
    const more = rawSpellings(item, pool.kanji, pool.homophones, rngOf(`kw${i}${item.id}`), kanji)
    if (!more) return []
    for (const x of more) seen.add(x)
  }
  return [...seen].slice(0, 5)
}
export const writingPoolOf = (words: readonly VocabItem[]) => ({ kanji: [...kanjiCounts(words).keys()], homophones: homophoneKanji(words) })

const KANJI_OR_KATA = /[一-鿿々ァ-ヺー]/

/** Typed cloze of a word: the shortest sentence the learner has met that contains it, and the sentence with a blank. */
export function wordCloze(v: VocabItem, ctx: StepCtx): { sentence: string; full: string; key: string; translation: Localized } | undefined {
  const g = posGroup(v.pos)
  if ((g !== 'noun' && g !== 'adv') || [...v.word].length < 2 || !KANJI_OR_KATA.test(v.word) || !clean(v)) return undefined
  const found: { key: string; sentence: string; full: string; translation: Localized }[] = []
  for (const s of taughtPoints(ctx).flatMap(pointSentences)) {
    const plain = stripFurigana(s.markup)
    const at = plain.indexOf(v.word)
    if (at < 0 || plain.indexOf(v.word, at + 1) >= 0) continue
    const [before, after] = [plain[at - 1], plain[at + v.word.length]]
    if ((before && KANJI_OR_KATA.test(before)) || (after && KANJI_OR_KATA.test(after))) continue
    const { mid } = splitAt(parseFurigana(s.markup), at, at + v.word.length)
    if (normalizeKana(mid.map((x) => x.rt ?? x.base).join('')) !== normalizeKana(v.reading)) continue
    found.push({ key: s.key, sentence: replaceRange(s.markup, at, at + v.word.length, BLANK), full: s.markup, translation: s.translation })
  }
  return found.sort((a, b) => a.full.length - b.full.length || (a.key < b.key ? -1 : 1))[0]
}

// ---------- grammar ----------

/** 文型の意味: 5 patterns whose meaning is nothing like the point's. */
export function patternCandidates(p: GrammarPoint, taught: readonly GrammarPoint[], rng: Rng): GrammarPoint[] {
  const linked = (o: GrammarPoint) => p.similar.includes(o.id) || o.similar.includes(p.id)
  const far = taught.filter((o) => o.id !== p.id && !linked(o) && !sharesGloss(p, o) && o.lesson !== p.lesson)
  const out: GrammarPoint[] = []
  for (const tier of [far, taught.filter((o) => o.id !== p.id && !linked(o) && !sharesGloss(p, o))])
    for (const o of shuffle(tier, rng)) if (out.length < 5 && !out.includes(o) && !out.some((x) => sharesGloss(x, o))) out.push(o)
  return out
}

// ---------- kanji ----------

const shareKanji = (a: Kanji, b: Kanji) => a.meanings.en.some((m) => b.meanings.en.includes(m)) || a.meanings.zhHant.some((m) => b.meanings.zhHant.includes(m))

export function kanjiMeaningCandidates(k: Kanji, pool: readonly Kanji[], rng: Rng): Kanji[] {
  const out: Kanji[] = []
  const mixed = shuffle(pool, rng)
  for (const o of [...mixed.filter((x) => near(k, x)), ...mixed]) {
    if (out.length >= 5) break
    if (o.char === k.char || shareKanji(k, o) || out.some((x) => shareKanji(x, o))) continue
    out.push(o)
  }
  return out
}

/** What tells a plausible wrong reading from a right one: every reading of the kanji, listed or met in a word. */
export interface ReadingFacts {
  /** How the kanji of the course are read in words. */
  met: ReadonlyMap<string, ReadonlySet<string>>
  /** The on readings, and all readings, that kanji of the course have: a wrong reading is one of these, or the right one with another voicing. */
  on: ReadonlySet<string>
  any: ReadonlySet<string>
}
export function readingFacts(words: readonly VocabItem[], kanji: readonly Kanji[]): ReadingFacts {
  return { met: readInExamples(words, kanjiReadingTable(kanji)), on: new Set(kanji.flatMap((k) => k.on.map((r) => toHiragana(r)))), any: new Set(kanji.flatMap(kanjiReadings)) }
}

/**
 * 音讀・訓讀 of one kanji: its first reading, and 6 that a learner could believe (福: ふく against ぶく, ふう, ほく), one
 * of each kind of mistake in turn, never a reading it has anywhere.
 */
export function ownReadingCandidates(k: Kanji, facts: ReadingFacts, rng: Rng): { answer: string; wrong: string[] } | undefined {
  const own = kanjiReadings(k).filter(Boolean)
  if (!own.length) return undefined
  // The first on or kun reading is the one taught first.
  const answer = own[0]
  const [stem, okuri] = k.on.length ? [answer, ''] : k.kun[0].replace(/-/g, '').split('.')
  const has = new Set([...own, ...k.kun.map((r) => r.replace(/-/g, '').split('.')[0]), ...(facts.met.get(k.char) ?? [])])
  const ok = (r: string) => !has.has(r) && !(okuri && has.has(r.slice(0, r.length - okuri.length))) && sayable(r) && !/[ぢづ]/.test(r[0])
  const [voiced, ...rest] = nearReadings(stem, okuri ?? '').map((xs) => shuffle(xs.filter(ok), rng))
  const wrong = new Set<string>()
  const take = (kinds: readonly (readonly string[])[]) => {
    for (let i = 0; wrong.size < 6 && i < 12; i++) for (const xs of kinds) if (xs[i] && wrong.size < 6) wrong.add(xs[i])
  }
  const real = k.on.length ? facts.on : facts.any
  take([voiced, ...rest.map((xs) => xs.filter((r) => real.has(r)))])
  // A rare shape (さがす) has few neighbours that are real: made-up ones, as far as they can be said.
  if (wrong.size < 4) take(rest.map((xs) => xs.filter((r) => !real.has(r) && !/[ゃゅょ]/.test(r))))
  return wrong.size >= 3 ? { answer, wrong: [...wrong] } : undefined
}

// ---------- spelling, for readers of Chinese ----------

/** The kanji of a text that Taiwan writes otherwise, written as in Taiwan (all of them, or only the ones at `only`). */
const inTaiwan = (text: string, kanji: ReadonlyMap<string, Kanji>, only?: number) =>
  [...text].map((c, i) => (only === undefined || only === i) && kanji.get(c)?.tags.includes('formDiffers') ? taiwanForm(c, kanji.get(c)) : c).join('')

const stemOf = (word: string) => word.replace(/[ぁ-ん]+$/, '')

/** Another word that sounds the same, as it would stand in the sentence of `v` (暑く → 熱く). */
function inPlaceOf(v: VocabItem, h: VocabItem, surface: string): string | undefined {
  if (surface === v.word) return h.word
  const [a, b] = [stemOf(v.word), stemOf(h.word)]
  const sameTail = v.word.slice(a.length) === h.word.slice(b.length) && v.verbGroup === h.verbGroup && v.adjType === h.adjType
  return sameTail && surface.startsWith(a) ? b + surface.slice(a.length) : undefined
}

/**
 * 表記 for a reader of Chinese, who can copy any kanji: only asked when Japan writes the word otherwise, with the
 * Taiwan form among the options (気 / 氣), or when real words that sound the same compete (暑い / 熱い / 厚い). Those
 * come first; judged wrong spellings (`kw`) fill up. Nothing when neither is the case.
 */
export function readerSpellings(v: VocabItem, words: readonly VocabItem[], kanji: ReadonlyMap<string, Kanji>, kw: readonly string[]): { must: string[]; half?: string } | undefined {
  const t = findTarget(v)
  if (!t || repeatsTarget(v, t) || !clean(v)) return undefined
  const surface = segsText(t.mid)
  if (!/\p{Script=Han}/u.test(surface)) return undefined
  const full = inTaiwan(surface, kanji)
  const must = full === surface ? [] : [full]
  const own = new Set([v.word, ...(v.alt ?? []), ...(v.spellings ?? [])])
  const same = words
    .filter((h) => h.reading === v.reading && /\p{Script=Han}/u.test(h.word) && clean(h) && !own.has(h.word) && !(h.alt ?? []).includes(v.word) && !(h.spellings ?? []).includes(v.word) && posGroup(h.pos) === posGroup(v.pos))
    .sort((a, b) => Math.abs(LEVELS.indexOf(a.level) - LEVELS.indexOf(v.level)) - Math.abs(LEVELS.indexOf(b.level) - LEVELS.indexOf(v.level)) || (a.id < b.id ? -1 : 1))
    .flatMap((h) => inPlaceOf(v, h, surface) ?? [])
  must.push(...[...new Set(same)].filter((x) => x !== surface && !must.includes(x)).slice(0, 3))
  if (!must.length) return undefined
  // One of two kanji in the Taiwan form (醫学) is a mistake of its own.
  const half = full === surface ? undefined : [...surface].map((_, i) => inTaiwan(surface, kanji, i)).find((x) => x !== surface && x !== full)
  const kz = { must, ...(half && { half }) }
  return spellingsFor({ kz, kw: [...kw] }).length >= 3 ? kz : undefined
}

/** A word with the kanji left out, and 6 kanji that make no word in its place and are not read like it. */
export function kanjiFillCandidates(k: Kanji, words: ReadonlyMap<string, VocabItem>, pool: readonly Kanji[], known: ReadonlySet<string>, rng: Rng): { word: VocabItem; wrong: string[] } | undefined {
  const readings = new Set(kanjiReadings(k))
  for (const id of k.compounds) {
    const v = words.get(id)
    if (!v || [...v.word].length < 2 || !clean(v) || v.word.split(k.char).length !== 2) continue
    const wrong = shuffle(
      pool.filter((o) => o.char !== k.char && !v.word.includes(o.char) && !known.has(v.word.replace(k.char, o.char)) && !kanjiReadings(o).some((r) => readings.has(r))),
      rng,
    )
      .slice(0, 6)
      .map((o) => o.char)
    if (wrong.length >= 3) return { word: v, wrong }
  }
  return undefined
}

const COMMON_PARTS = ['亻', '氵', '扌', '木', '口', '日', '月', '言', '女', '子', '土', '糸', '艹', '心', '火', '金', '目', '田', '力', '大', '小', '寸', '又', '貝', '門', '車', '馬', '食', '石', '耳']
/** Parts that look like each other: one is never a wrong tile for a kanji with the other. */
const LOOKS = ['口囗', '日曰目白', '土士', '人入亻八', '木朩禾', '月⺼肉', '礻衤示', '夂攵夊', '大犬太天', '丨亅｜', '卜ト⺊', '小⺌⺍', '己巳已', '刀力刂', '心忄㣺', '水氵氺', '手扌', '火灬', '食飠', '言訁', '糸糹', '王玉', '十一二三']
const twins = (c: string) => LOOKS.filter((g) => g.includes(c)).flatMap((g) => [...g])

/** Every component of a kanji in KanjiVG, however deep (raw/kanjivg, as for `npm run data:parts`). */
export function componentsOf(char: string): Set<string> {
  const file = `raw/kanjivg/kanji/${char.codePointAt(0)!.toString(16).padStart(5, '0')}.svg`
  const svg = existsSync(file) ? readFileSync(file, 'utf8') : ''
  return new Set([...svg.matchAll(/kvg:(?:element|original)="([^"]+)"/g)].map((m) => m[1]))
}

export function partCandidates(char: string, own: Record<string, string[]>, taught: readonly string[], rng: Rng): string[] {
  const inside = componentsOf(char)
  for (const c of [...inside, ...(own[char] ?? [])]) for (const x of [c, ...(own[c] ?? []), ...componentsOf(c), ...twins(c)]) inside.add(x)
  const out: string[] = []
  for (const p of [...shuffle([...new Set(taught.filter((c) => c !== char).flatMap((c) => own[c] ?? []))], rng), ...shuffle(COMMON_PARTS, rng)]) {
    if (out.length >= 7) break
    // A tile that itself contains a part of the kanji is as arguable as one inside it.
    if (p === char || out.includes(p) || inside.has(p) || [...componentsOf(p)].some((x) => (own[char] ?? []).includes(x)) || out.some((o) => twins(o).includes(p))) continue
    out.push(p)
  }
  return out
}

// ---------- steps ----------

/** The verbs among some words, for rewriting sentences. */
export const verbsOf = (words: readonly VocabItem[]) => words.flatMap((v) => {
  const c = drillable(v, 'verb')
  return c ? [{ v, c }] : []
})

export const easierOf = (files: ReadonlyMap<Level, JudgeLevel>, l: Level) => LEVELS.slice(0, LEVELS.indexOf(l)).map((x) => files.get(x)!)
export const ctxFor = (files: ReadonlyMap<Level, JudgeLevel>, l: Level, kind: string, lesson: number) => lessonCtx(files.get(l)!, kind, lesson, easierOf(files, l))
export { filledSentence, taughtPoints, taughtWords }
