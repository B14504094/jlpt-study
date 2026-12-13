/**
 * Japanese verb and adjective conjugation.
 *
 * `conjugate(word, reading, group, form)` is the single source of truth for
 * every conjugated form shown or asked anywhere in the app (reference page,
 * word pages, drill, checkpoints). It is a pure function with no dependencies.
 */
import { NO_POTENTIAL_BY_READING } from './noPotential.ts'

/** 1 = 五段 (Group 1), 2 = 一段 (Group 2), 3 = する / 来る (Group 3). */
export type VerbGroup = 1 | 2 | 3
export type AdjType = 'i' | 'na'
/** A noun with the copula だ (学生だ, 学生じゃない …). */
export type NounType = 'noun'
export type ConjGroup = VerbGroup | AdjType | NounType

export const VERB_FORMS = [
  'masu',
  'dict',
  'nai',
  'nakatta',
  'te',
  'ta',
  'potential',
  'volitional',
  'ba',
  'tara',
  'imperative',
  'prohibitive',
  'passive',
  'causative',
  'causativePassive',
] as const
export type VerbForm = (typeof VERB_FORMS)[number]

export const ADJ_FORMS = ['present', 'past', 'negative', 'pastNegative', 'te', 'adverb'] as const
export type AdjForm = (typeof ADJ_FORMS)[number]

/** Noun + だ takes the adjective forms except the adverb (there is no 学生に in this sense). */
export const NOUN_FORMS = ['present', 'past', 'negative', 'pastNegative', 'te'] as const satisfies readonly AdjForm[]

export type ConjForm = VerbForm | AdjForm
export const CONJ_FORMS: readonly ConjForm[] = [...new Set<ConjForm>([...VERB_FORMS, ...ADJ_FORMS])]

/** JLPT level at which each verb form is usually taught. Adjective forms are all N5. */
export const VERB_FORM_LEVEL: Record<VerbForm, 'N5' | 'N4'> = {
  masu: 'N5',
  dict: 'N5',
  nai: 'N5',
  nakatta: 'N5',
  te: 'N5',
  ta: 'N5',
  potential: 'N4',
  volitional: 'N4',
  ba: 'N4',
  tara: 'N4',
  imperative: 'N4',
  prohibitive: 'N4',
  passive: 'N4',
  causative: 'N4',
  causativePassive: 'N4',
}

/** Japanese name of each form, as used in textbooks. */
export const FORM_JA: Record<ConjForm, string> = {
  masu: 'ます形',
  dict: '辞書形',
  nai: 'ない形',
  nakatta: 'なかった形',
  te: 'て形',
  ta: 'た形',
  potential: '可能形',
  volitional: '意向形',
  ba: 'ば形',
  tara: 'たら形',
  imperative: '命令形',
  prohibitive: '禁止形',
  passive: '受身形',
  causative: '使役形',
  causativePassive: '使役受身形',
  present: '現在形',
  past: '過去形',
  negative: '否定形',
  pastNegative: '過去否定形',
  adverb: '副詞形',
}

/**
 * Why a form does not follow the regular rule of its group:
 * - `iku`: 行く → 行って / 行った (not 行いて)
 * - `tou`: 問う → 問うて / 問うた (not 問って)
 * - `aru`: ある → ない / なかった
 * - `honorific`: いらっしゃる → いらっしゃいます / いらっしゃい (り becomes い)
 * - `kureru`: くれる → くれ (imperative)
 * - `ii`: いい → よかった, よくない … (conjugates from よい)
 * - `kanjiSuru`: 愛する → 愛さない, 愛せる, 愛そう (from 愛す)
 * - `zuru`: 応ずる → 応じない, 応じます … like 応じる, but 応ずれば
 */
export type ConjException = 'iku' | 'tou' | 'aru' | 'honorific' | 'kureru' | 'ii' | 'kanjiSuru' | 'zuru'

export interface Written {
  /** Written form, with the kanji of the dictionary form. */
  word: string
  /** The same form in kana. */
  reading: string
}

export interface Conjugated extends Written {
  /** Other correct ways to make the same form (書かせられる, 食べよ, 静かではない …). */
  alt: Written[]
  exception?: ConjException
}

export function isVerbGroup(group: ConjGroup): group is VerbGroup {
  return group === 1 || group === 2 || group === 3
}

export function isVerbForm(form: ConjForm): form is VerbForm {
  return (VERB_FORMS as readonly string[]).includes(form)
}

export function isAdjForm(form: ConjForm): form is AdjForm {
  return (ADJ_FORMS as readonly string[]).includes(form)
}

/** The forms that exist for a group, in teaching order. */
export function formsFor(group: ConjGroup): readonly ConjForm[] {
  return isVerbGroup(group) ? VERB_FORMS : group === 'noun' ? NOUN_FORMS : ADJ_FORMS
}

// ---------- helpers ----------

/** Replace the last `n` characters of both spellings with `suffix`. */
function cut(p: Written, n: number, suffix: string): Written {
  return { word: p.word.slice(0, p.word.length - n) + suffix, reading: p.reading.slice(0, p.reading.length - n) + suffix }
}

function add(p: Written, suffix: string): Written {
  return { word: p.word + suffix, reading: p.reading + suffix }
}

function done(main: Written, alt: Written[] = [], exception?: ConjException): Conjugated {
  return exception ? { ...main, alt, exception } : { ...main, alt }
}

// ---------- Group 1 (五段) ----------

interface Row {
  a: string
  i: string
  e: string
  o: string
  te: string
  ta: string
}

/** Final kana of a Group 1 verb → the kana it changes to in each stem, and its て / た forms. */
const GODAN: Record<string, Row> = {
  う: { a: 'わ', i: 'い', e: 'え', o: 'お', te: 'って', ta: 'った' },
  く: { a: 'か', i: 'き', e: 'け', o: 'こ', te: 'いて', ta: 'いた' },
  ぐ: { a: 'が', i: 'ぎ', e: 'げ', o: 'ご', te: 'いで', ta: 'いだ' },
  す: { a: 'さ', i: 'し', e: 'せ', o: 'そ', te: 'して', ta: 'した' },
  つ: { a: 'た', i: 'ち', e: 'て', o: 'と', te: 'って', ta: 'った' },
  ぬ: { a: 'な', i: 'に', e: 'ね', o: 'の', te: 'んで', ta: 'んだ' },
  ぶ: { a: 'ば', i: 'び', e: 'べ', o: 'ぼ', te: 'んで', ta: 'んだ' },
  む: { a: 'ま', i: 'み', e: 'め', o: 'も', te: 'んで', ta: 'んだ' },
  る: { a: 'ら', i: 'り', e: 'れ', o: 'ろ', te: 'って', ta: 'った' },
}

/** The endings a Group 1 verb can have. */
export const GODAN_ENDINGS: readonly string[] = Object.keys(GODAN)

const HONORIFIC_RE = /(いらっしゃ|くださ|なさ|おっしゃ|ござ)る$/
const TOU_RE = /[問請乞]う$/
const ARU_RE = /^(ある|有る|在る)$/
const IKU_WORD_RE = /[行逝往]く$/

function godan(p: Written, form: VerbForm): Conjugated | null {
  const end = p.word.slice(-1)
  const row = GODAN[end]
  if (!row || !p.reading.endsWith(end)) return null
  const stem = (suffix: string) => cut(p, 1, suffix)
  const aru = ARU_RE.test(p.word)
  const honorific = HONORIFIC_RE.test(p.reading)
  const tou = TOU_RE.test(p.word)
  const iku = end === 'く' && (IKU_WORD_RE.test(p.word) || p.reading.endsWith('いく'))

  /** て / た / たら share one stem; `tail` is て, た or たら with the right voicing. */
  const teLike = (tail: 'te' | 'ta', extra = ''): Conjugated => {
    if (iku) {
      const kana = tail === 'te' ? 'って' : 'った'
      // 行く read ゆく still becomes いって.
      const reading = p.reading.endsWith('ゆく') ? p.reading.slice(0, -2) + 'い' + kana : p.reading.slice(0, -1) + kana
      return done({ word: p.word.slice(0, -1) + kana + extra, reading: reading + extra }, [], 'iku')
    }
    if (tou) return done(add(p, (tail === 'te' ? 'て' : 'た') + extra), [], 'tou')
    return done(stem(row[tail] + extra))
  }

  switch (form) {
    case 'dict':
      return done(p)
    case 'masu':
      return honorific ? done(stem('います'), [], 'honorific') : done(stem(row.i + 'ます'))
    case 'nai':
      return aru ? done({ word: 'ない', reading: 'ない' }, [], 'aru') : done(stem(row.a + 'ない'))
    case 'nakatta':
      return aru ? done({ word: 'なかった', reading: 'なかった' }, [], 'aru') : done(stem(row.a + 'なかった'))
    case 'te':
      return teLike('te')
    case 'ta':
      return teLike('ta')
    case 'tara':
      return teLike('ta', 'ら')
    case 'potential':
      return aru ? null : done(stem(row.e + 'る'))
    case 'volitional':
      return done(stem(row.o + 'う'))
    case 'ba':
      return done(stem(row.e + 'ば'))
    case 'imperative':
      if (honorific) return p.reading.endsWith('ござる') ? null : done(stem('い'), [], 'honorific')
      return done(stem(row.e))
    case 'prohibitive':
      return done(add(p, 'な'))
    case 'passive':
      return aru ? null : done(stem(row.a + 'れる'))
    case 'causative':
      return aru ? null : done(stem(row.a + 'せる'))
    case 'causativePassive':
      if (aru) return null
      // 〜す verbs only have the long form (話させられる); the others are usually shortened (書かされる).
      if (end === 'す') return done(stem('させられる'))
      return done(stem(row.a + 'される'), [stem(row.a + 'せられる')])
  }
}

// ---------- Group 2 (一段) ----------

const KURERU_RE = /^(.*[てで])?(くれる|呉れる)$/

/**
 * 〜ずる verbs (応ずる, 信ずる) conjugate like their 〜じる twins (応じる), except the forms
 * built on the dictionary form itself: 応ずれば, 応ずるな, and the written imperative 応ぜよ.
 */
function zuru(p: Written, form: VerbForm): Conjugated | null {
  const ji = cut(p, 2, 'じる')
  const stem = (suffix: string) => cut(p, 2, suffix)
  switch (form) {
    case 'dict':
      return done(p)
    case 'ba':
      return done(stem('ずれば'), [stem('じれば')], 'zuru')
    case 'prohibitive':
      return done(add(p, 'な'), [], 'zuru')
    case 'imperative':
      return done(stem('じろ'), [stem('ぜよ')], 'zuru')
    default: {
      const r = ichidan(ji, form)
      return r && done(r, r.alt, 'zuru')
    }
  }
}

function ichidan(p: Written, form: VerbForm): Conjugated | null {
  if (!p.word.endsWith('る') || !p.reading.endsWith('る')) return null
  if (p.reading.endsWith('ずる') && p.word.endsWith('ずる')) return zuru(p, form)
  const stem = (suffix: string) => cut(p, 1, suffix)
  switch (form) {
    case 'dict':
      return done(p)
    case 'masu':
      return done(stem('ます'))
    case 'nai':
      return done(stem('ない'))
    case 'nakatta':
      return done(stem('なかった'))
    case 'te':
      return done(stem('て'))
    case 'ta':
      return done(stem('た'))
    case 'tara':
      return done(stem('たら'))
    case 'potential':
      return done(stem('られる'))
    case 'volitional':
      return done(stem('よう'))
    case 'ba':
      return done(stem('れば'))
    case 'imperative':
      return KURERU_RE.test(p.word) ? done(stem(''), [], 'kureru') : done(stem('ろ'), [stem('よ')])
    case 'prohibitive':
      return done(add(p, 'な'))
    case 'passive':
      return done(stem('られる'))
    case 'causative':
      return done(stem('させる'))
    case 'causativePassive':
      return done(stem('させられる'))
  }
}

// ---------- Group 3 (する, 来る) ----------

const SURU: Record<VerbForm, string> = {
  masu: 'します',
  dict: 'する',
  nai: 'しない',
  nakatta: 'しなかった',
  te: 'して',
  ta: 'した',
  potential: 'できる',
  volitional: 'しよう',
  ba: 'すれば',
  tara: 'したら',
  imperative: 'しろ',
  prohibitive: 'するな',
  passive: 'される',
  causative: 'させる',
  causativePassive: 'させられる',
}

/** 来る: [reading of 来, what follows it]. The kanji stays 来 while its reading changes: き / こ / く. */
const KURU: Record<VerbForm, readonly [string, string]> = {
  masu: ['き', 'ます'],
  dict: ['く', 'る'],
  nai: ['こ', 'ない'],
  nakatta: ['こ', 'なかった'],
  te: ['き', 'て'],
  ta: ['き', 'た'],
  potential: ['こ', 'られる'],
  volitional: ['こ', 'よう'],
  ba: ['く', 'れば'],
  tara: ['き', 'たら'],
  imperative: ['こ', 'い'],
  prohibitive: ['く', 'るな'],
  passive: ['こ', 'られる'],
  causative: ['こ', 'させる'],
  causativePassive: ['こ', 'させられる'],
}

/** Forms of 愛する built from the older 愛す: [main, other correct forms…]. */
const AISU: Partial<Record<VerbForm, readonly string[]>> = {
  nai: ['さない'],
  nakatta: ['さなかった'],
  potential: ['せる'],
  volitional: ['そう', 'しよう'],
  imperative: ['せ', 'せよ'],
}

/** One kanji + する verbs whose standard passive is 〜せられる. */
const SERARERU: ReadonlySet<string> = new Set(['罰する', '達する', '察する', '熱する', '脱する', '接する', '制する', '称する', '害する', '有する', '要する', '題する'])
/** One kanji + する verbs whose usual negative is 〜さない. */
const SANAI: ReadonlySet<string> = new Set(['適する', '属する', '即する', '反する', '害する', '有する', '要する', '称する', '制する'])

function irregular(p: Written, form: VerbForm): Conjugated | null {
  // 〜ずる verbs (信ずる) are サ変 verbs: they conjugate like their 〜じる twins, not as 信ずる + する.
  if (p.word.endsWith('ずる') && p.reading.endsWith('ずる')) return zuru(p, form)
  if (p.reading.endsWith('くる') && (p.word.endsWith('来る') || p.word.endsWith('くる'))) {
    const [ku, tail] = KURU[form]
    const head = p.word.slice(0, -2)
    return done({
      word: head + (p.word.endsWith('来る') ? '来' : ku) + tail,
      reading: p.reading.slice(0, -2) + ku + tail,
    })
  }
  // する itself, a する compound (勉強する), or a noun that takes する (勉強).
  const compound = p.word.endsWith('する') && p.reading.endsWith('する')
  const base: Written = compound ? cut(p, 2, '') : p
  // One kanji + する (愛する, 達する): no できる potential, and 愛する takes some forms from 愛す.
  if (compound && /^\p{Script=Han}$/u.test(base.word)) {
    const aisu = p.reading === 'あいする' ? AISU[form] : undefined
    if (aisu) return done(add(base, aisu[0]), aisu.slice(1).map((s) => add(base, s)), 'kanjiSuru')
    // 罰せられる is the standard passive of these verbs, 罰される the newer one.
    if (form === 'passive' && SERARERU.has(p.word)) return done(add(base, 'される'), [add(base, 'せられる')], 'kanjiSuru')
    // 適さない is the usual negative today.
    if ((form === 'nai' || form === 'nakatta') && SANAI.has(p.word)) {
      return done(add(base, SURU[form]), [add(base, form === 'nai' ? 'さない' : 'さなかった')], 'kanjiSuru')
    }
    if (form === 'potential') return null
  }
  const main = add(base, SURU[form])
  return done(main, form === 'imperative' ? [add(base, 'せよ')] : [])
}

// ---------- adjectives ----------

function iAdjective(p: Written, form: AdjForm): Conjugated | null {
  if (!p.word.endsWith('い') || !p.reading.endsWith('い')) return null
  // いい (and かっこいい, 気持ちいい …) conjugates from よい. かわいい is regular.
  const yoi = p.reading.endsWith('いい') && !p.reading.endsWith('かわいい')
  const stem: Written = yoi
    ? { word: p.word.endsWith('いい') ? p.word.slice(0, -2) + 'よ' : p.word.slice(0, -1), reading: p.reading.slice(0, -2) + 'よ' }
    : cut(p, 1, '')
  const make = (suffix: string) => done(add(stem, suffix), [], yoi ? 'ii' : undefined)
  switch (form) {
    case 'present':
      return done(p, yoi ? [add(stem, 'い')] : [])
    case 'past':
      return make('かった')
    case 'negative':
      return make('くない')
    case 'pastNegative':
      return make('くなかった')
    case 'te':
      return make('くて')
    case 'adverb':
      return make('く')
  }
}

function naAdjective(p: Written, form: AdjForm): Conjugated | null {
  switch (form) {
    case 'present':
      return done(add(p, 'だ'))
    case 'past':
      return done(add(p, 'だった'))
    case 'negative':
      return done(add(p, 'じゃない'), [add(p, 'ではない')])
    case 'pastNegative':
      return done(add(p, 'じゃなかった'), [add(p, 'ではなかった')])
    case 'te':
      return done(add(p, 'で'))
    case 'adverb':
      return done(add(p, 'に'))
  }
}

// ---------- public API ----------

const PASSIVE_CAUSATIVE = ['passive', 'causative', 'causativePassive'] as const

/**
 * Forms that are not used for some verbs: they already express ability
 * (できる), something that happens by itself (見える, 聞こえる), giving
 * (くれる) or are honorific already (いらっしゃる …). `conjugate` still builds
 * the form by rule; tables and drills leave it out.
 */
export const UNUSED_FORMS: Readonly<Record<string, readonly VerbForm[]>> = {
  ある: ['imperative'],
  できる: ['potential', 'imperative', 'prohibitive', ...PASSIVE_CAUSATIVE],
  出来る: ['potential', 'imperative', 'prohibitive', ...PASSIVE_CAUSATIVE],
  わかる: ['potential', 'passive'],
  分かる: ['potential', 'passive'],
  要る: ['potential', 'volitional', 'imperative', 'prohibitive', ...PASSIVE_CAUSATIVE],
  見える: ['potential', 'imperative', 'prohibitive', ...PASSIVE_CAUSATIVE],
  聞こえる: ['potential', 'imperative', 'prohibitive', ...PASSIVE_CAUSATIVE],
  くれる: ['potential', ...PASSIVE_CAUSATIVE],
  いらっしゃる: [...PASSIVE_CAUSATIVE],
  くださる: [...PASSIVE_CAUSATIVE],
  なさる: [...PASSIVE_CAUSATIVE],
  おっしゃる: [...PASSIVE_CAUSATIVE],
}

/**
 * Conjugate a verb or an adjective.
 *
 * @param word    dictionary form as written (書く, 食べる, 勉強する, 高い, 静か).
 *                A Group 3 noun without する (勉強) is conjugated as 勉強する.
 * @param reading the same word in kana
 * @param group   1 / 2 / 3 for verbs, 'i' / 'na' for adjectives, 'noun' for noun + だ
 * @param form    the form to make
 * @returns the form, or `null` when it does not exist for this word (a verb
 *          form asked of an adjective, the potential of ある, …)
 */
export function conjugate(word: string, reading: string, group: ConjGroup, form: ConjForm): Conjugated | null {
  if (!word || !reading) return null
  const p: Written = { word, reading }
  if (isVerbGroup(group)) {
    if (!isVerbForm(form)) return null
    if (group === 1) return godan(p, form)
    if (group === 2) return ichidan(p, form)
    return irregular(p, form)
  }
  if (!isAdjForm(form)) return null
  if (group === 'noun') return form === 'adverb' ? null : naAdjective(p, form)
  return group === 'i' ? iAdjective(p, form) : naAdjective(p, form)
}

/**
 * Is this form of the word actually used? (False for the passive of できる, the potential of 分かる …)
 * Pass the reading too: the potential of 降る (ふる) is not used, and 開く (あく) has none while
 * 開く (ひらく) has 開ける.
 */
export function isUsedForm(word: string, form: ConjForm, reading?: string): boolean {
  if (!isVerbForm(form)) return true
  if (UNUSED_FORMS[word]?.includes(form)) return false
  return !(form === 'potential' && reading !== undefined && NO_POTENTIAL_BY_READING.has(`${word}|${reading}`))
}

/** Every form of a word, in teaching order. Forms that do not exist are left out. */
export function conjugateAll(word: string, reading: string, group: ConjGroup): { form: ConjForm; result: Conjugated }[] {
  const out: { form: ConjForm; result: Conjugated }[] = []
  for (const form of formsFor(group)) {
    const result = conjugate(word, reading, group, form)
    if (result) out.push({ form, result })
  }
  return out
}

const I_E_ROW = 'いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ'

/**
 * Does a verb end in an い-row or え-row kana + る? Group 2 verbs always do;
 * a Group 1 verb that does (帰る, 入る, 走る …) is easy to mistake for Group 2.
 */
export function looksIchidan(reading: string): boolean {
  return reading.length >= 2 && reading.endsWith('る') && I_E_ROW.includes(reading[reading.length - 2])
}
