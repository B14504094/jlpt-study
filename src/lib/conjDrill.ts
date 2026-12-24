/**
 * Conjugation questions: the drill, and the conjugation questions used by
 * reviews, mistake practice and checkpoints. Every form comes from
 * `conjugate()`; every explanation from the conjugation reference content.
 * Pure functions: all randomness comes from the `rng` argument.
 */
import { conjReference } from '../data/conjugation.ts'
import type { ConjReference, Level, Localized, VocabItem } from '../data/schema.ts'
import {
  ADJ_FORMS,
  CONJ_FORMS,
  GODAN_ENDINGS,
  VERB_FORMS,
  VERB_FORM_LEVEL,
  conjugate,
  isAdjForm,
  isUsedForm,
  isVerbForm,
  isVerbGroup,
  looksIchidan,
  type AdjForm,
  type ConjForm,
  type ConjGroup,
  type Conjugated,
  type VerbForm,
  type Written,
} from './conjugate.ts'
import { freshen, type Memory } from './asked.ts'
import { wordFurigana } from './furigana.ts'
import { mulberry32, shuffle, type Rng } from './rng.ts'
import { ja, loc, type McQuestion, type Question, type TypeQuestion } from './types.ts'
import { conjugableOf, type Conjugable } from './wordClass.ts'

// ---------- ids ----------

/** "Which group is this verb?" is tracked like a form, under this key. */
export const GROUP_KEY = 'group'
export type ConjTarget = ConjForm | typeof GROUP_KEY

/** Progress id of one word in one form: `n5-v-0123#te` (or `#group`). */
export function conjId(vocabId: string, target: ConjTarget): string {
  return `${vocabId}#${target}`
}

export function parseConjId(id: string): { vocabId: string; target: ConjTarget } | undefined {
  const at = id.indexOf('#')
  if (at <= 0) return undefined
  const target = id.slice(at + 1)
  if (target !== GROUP_KEY && !(CONJ_FORMS as readonly string[]).includes(target)) return undefined
  return { vocabId: id.slice(0, at), target: target as ConjTarget }
}

/** The vocabulary id behind a progress id (`n5-v-0123#te` → `n5-v-0123`). */
export function baseItemId(id: string): string {
  const at = id.indexOf('#')
  return at < 0 ? id : id.slice(0, at)
}

// ---------- what can be asked ----------

/** Verbs that conjugate in two classes (湿気る: Group 1 and Group 2): a one-answer drill cannot be right for them. */
const DUAL_CLASS: ReadonlySet<string> = new Set(['湿気る'])

/**
 * Entries the dictionary marks with する or な that are not used as a verb or an adjective of their own (原因する, 冒険な):
 * the judges would not accept them, so nothing is asked about how they conjugate.
 */
const NOT_INFLECTED: ReadonlySet<string> = new Set(
  (
    '申し訳 原因 科学 結果 予算 免許 便り 一言 障害 装置 損害 注 私用 着替え かっこ 遠足 送別 娯楽 概論 専制 定年 在庫 殺人 教訓 特産 ' +
    '自主 交互 騒動 一目 独創 究極 立方 一別 共和 封建 覆面 違いない 楽しみ クラシック 冒険 疑問 異 密 アウト 不足 ご苦労様 人柄 ' +
    'イコール ぺこぺこ 安静 謙遜 倹約 未練 粉々 台無し ネガ 閉口 むら'
  ).split(' '),
)

/**
 * Words whose group is not one clear answer: kana that is also a verb of the other group (いる: 居る / 要る), verbs used in
 * two ways (得る, 愛する), the honorific verbs (いらっしゃいます) and 同じ.
 */
const GROUP_UNSURE: ReadonlySet<string> = new Set(['いる', 'ふける', 'あせる', '得る', '愛する', 'いらっしゃる', 'なさる', 'くださる', 'おっしゃる', '同じ'])

/** Can "which group (or type) is this word?" be asked? 〜ずる verbs (応ずる) are サ変 verbs in their own way. */
export const groupAskable = (c: Conjugable): boolean => !c.reading.endsWith('ずる') && !GROUP_UNSURE.has(c.word)

/** Verbs whose ます-form is also the ます-form of another verb, so the dictionary form cannot be asked from it. */
const AMBIGUOUS_MASU: ReadonlySet<string> = new Set(['足る', '足りる', '降る', '降りる', '下る', '下りる'])

/**
 * The dictionary form to drill for an entry, or undefined when the entry is
 * not suitable: suffixes (〜がる), auxiliaries (ない) and words that are mainly
 * adverbs or nouns (たくさん, 大人) are left out.
 */
export function drillable(v: VocabItem, as: 'verb' | 'adj' | 'any' = 'any'): Conjugable | undefined {
  if (v.word.includes('〜') || DUAL_CLASS.has(v.word) || NOT_INFLECTED.has(v.word)) return undefined
  if (v.verbGroup !== undefined && as !== 'adj') {
    // An adverb that can also take する (ちゃんと, あちこち) is not a verb to conjugate: ちゃんとしろ.
    if (v.verbGroup === 3 && v.pos.includes('adv')) return undefined
    return conjugableOf(v, 'verb')
  }
  if (v.adjType !== undefined && as !== 'verb') {
    const skip = v.adjType === 'i' ? ['aux', 'suf', 'pref'] : ['adv', 'adj-no', 'aux', 'suf', 'pref']
    if (v.pos.some((p) => skip.includes(p))) return undefined
    return conjugableOf(v, 'adj')
  }
  return undefined
}

/** The form to ask for, or undefined when it does not exist or there is nothing to change. */
export function drillAnswer(c: Conjugable, form: ConjForm): Conjugated | undefined {
  // 信じます is the ます-form of 信じる as well as of 信ずる, 足ります of 足りる as well as of 足る: two right answers.
  if (form === 'dict' && (c.reading.endsWith('ずる') || AMBIGUOUS_MASU.has(c.word))) return undefined
  const r = conjugate(c.word, c.reading, c.group, form)
  if (!r || !isUsedForm(c.word, form, c.reading)) return undefined
  // An い-adjective's present form is the word itself.
  if (form !== 'dict' && r.word === c.word) return undefined
  return r
}

/** What the learner is shown: the dictionary form, or the ます-form when the dictionary form is the answer. */
export function drillPrompt(c: Conjugable, form: ConjForm): Written {
  if (form === 'dict') {
    const masu = conjugate(c.word, c.reading, c.group, 'masu')
    if (masu) return { word: masu.word, reading: masu.reading }
  }
  return { word: c.word, reading: c.reading }
}

function conjugableFor(v: VocabItem, target: ConjTarget): Conjugable | undefined {
  if (target === GROUP_KEY) return drillable(v, 'verb')
  if (isVerbForm(target) && !isAdjForm(target)) return drillable(v, 'verb')
  if (isAdjForm(target) && !isVerbForm(target)) return drillable(v, 'adj')
  return drillable(v, 'any')
}

/** Can a conjugation question be made for this progress id? */
export function isConjItem(id: string, vocab: ReadonlyMap<string, VocabItem>): boolean {
  const parsed = parseConjId(id)
  const v = parsed && vocab.get(parsed.vocabId)
  if (!parsed || !v) return false
  const c = conjugableFor(v, parsed.target)
  if (!c) return false
  return parsed.target === GROUP_KEY ? isVerbGroup(c.group) : drillAnswer(c, parsed.target) !== undefined
}

/** The word, the form asked and the answer behind a progress id, for lists of mistakes and weak points. */
export function describeConjItem(
  id: string,
  vocab: ReadonlyMap<string, VocabItem>,
): { item: VocabItem; target: ConjTarget; word: Conjugable; prompt: Written; answer?: Conjugated } | undefined {
  const parsed = parseConjId(id)
  const item = parsed && vocab.get(parsed.vocabId)
  if (!parsed || !item) return undefined
  const word = conjugableFor(item, parsed.target)
  if (!word) return undefined
  if (parsed.target === GROUP_KEY) return isVerbGroup(word.group) ? { item, target: GROUP_KEY, word, prompt: word } : undefined
  const answer = drillAnswer(word, parsed.target)
  return answer ? { item, target: parsed.target, word, prompt: drillPrompt(word, parsed.target), answer } : undefined
}

// ---------- explanations ----------

const furi = (w: Written) => wordFurigana(w.word, w.reading)

/** The rule for one word in one form, with the word itself as the worked example. */
export function ruleFor(c: Conjugable, form: ConjForm, ref: ConjReference = conjReference): Localized | undefined {
  const answer = conjugate(c.word, c.reading, c.group, form)
  if (!answer) return undefined
  let label: Localized
  let rule: Localized
  if (isVerbGroup(c.group)) {
    const f = ref.forms.find((x) => x.form === form)
    if (!f) return undefined
    rule = f.rules[`g${c.group}`]
    label = ref.groups[c.group - 1].short
  } else {
    const f = ref.adjectives.forms.find((x) => x.form === form)
    if (!f) return undefined
    // Noun + だ follows the な-adjective rules.
    const type = c.group === 'noun' ? 'na' : c.group
    rule = f.rules[type]
    label = ref.adjectives.types[type].name
  }
  const worked = `${furi(drillPrompt(c, form))} → ${furi(answer)}`
  const note = answer.exception ? ref.exceptions[answer.exception] : undefined
  return {
    en: `${label.en}: ${rule.en} ${worked}.${note ? ` ${note.en}` : ''}`,
    zhHant: `${label.zhHant}：${rule.zhHant}「${worked}」。${note ? note.zhHant : ''}`,
  }
}

/** Why a verb belongs to its group. */
export function groupReason(c: Conjugable, ref: ConjReference = conjReference): Localized {
  // 〜ずる verbs (サ変) conjugate like their 〜じる twins; the group rules do not explain them.
  if ((c.group === 3 || c.group === 2) && c.reading.endsWith('ずる') && c.word.endsWith('ずる')) return ref.exceptions.zuru
  if (c.group === 3) return ref.identify.group3
  if (c.group === 2) return ref.identify.ieRu
  if (!c.reading.endsWith('る')) return ref.identify.notRu
  return looksIchidan(c.reading) ? ref.lookalikes.intro : ref.identify.otherRu
}

// ---------- wrong answers ----------

/** The form a word would have if it followed the plain rule of `group` for the given final kana. */
function byRule(c: Written, form: ConjForm, group: ConjGroup, ending: string): Written | undefined {
  const stub = `＿${ending}`
  const r = conjugate(stub, stub, group, form)
  if (!r) return undefined
  return { word: c.word.slice(0, -1) + r.word.slice(1), reading: c.reading.slice(0, -1) + r.reading.slice(1) }
}

/** `base` + the ending a regular word of `group` takes in this form (高い → 高い + かった). */
function withEnding(base: Written, form: ConjForm, group: ConjGroup, ending: string): Written | undefined {
  const stub = `＿${ending}`
  const r = conjugate(stub, stub, group, form)
  return r ? { word: base.word + r.word.slice(1), reading: base.reading + r.reading.slice(1) } : undefined
}

/**
 * A "mistake" that people do say or write, so a learner could defend it: never offered as a wrong choice.
 * 食べらせる and 食べらされる, くれろ, なさります and なされ, 問って, and きれい without だ.
 */
function isSaid(c: Conjugable, form: ConjForm, w: Written): boolean {
  if (c.group === 2 && (form === 'causative' || form === 'causativePassive')) return /ら(せる|される)$/.test(w.reading)
  if (c.group === 2 && form === 'imperative') return c.reading.endsWith('くれる') && w.reading.endsWith('くれろ')
  if (c.group === 1 && /(いらっしゃ|なさ|くださ|おっしゃ|ござ)る$/.test(c.reading)) return (form === 'masu' && w.reading.endsWith('ります')) || (form === 'imperative' && w.reading.endsWith('れ'))
  if (c.group === 1 && /[問請]う$/.test(c.word)) return /っ(て|た|たら)$/.test(w.reading)
  return (c.group === 'na' || c.group === 'noun') && form === 'present' && w.word === c.word
}

/** Mistakes learners actually make: the wrong group's rule, the wrong sound change, a doubled ending. */
export function wrongForms(c: Conjugable, form: ConjForm, answer: Conjugated): Written[] {
  const out: (Written | null | undefined)[] = []
  const last = c.word.slice(-1)
  if (c.group === 1) {
    if (answer.exception) out.push(byRule(c, form, 1, last))
    // treated as Group 2: 書ない, 書て
    // (not for a verb written in kana only: the other group's form can be a real verb, いる / 要る)
    const kanji = /\p{Script=Han}/u.test(c.word)
    // (not for the potential of a verb in る: 乗られる is also a possible potential, so 乗りられる stays out too)
    if (kanji && !(form === 'potential' && last === 'る')) out.push(byRule(c, form, 2, 'る'))
    // Group 2 endings on the ます-stem: 書きない, 書きて
    const masu = conjugate(c.word, c.reading, 1, 'masu')
    if (masu) out.push(withEnding({ word: masu.word.slice(0, -2), reading: masu.reading.slice(0, -2) }, form, 2, 'る'))
    // another ending's sound change: 書って, 書んで
    if (form === 'te' || form === 'ta' || form === 'tara') {
      for (const e of GODAN_ENDINGS) if (e !== last) out.push(byRule(c, form, 1, e))
    } else {
      // the wrong row of the kana chart: 書こない
      const volitional = conjugate(c.word, c.reading, 1, 'volitional')
      if (volitional && form !== 'volitional') {
        out.push(withEnding({ word: volitional.word.slice(0, -1), reading: volitional.reading.slice(0, -1) }, form, 2, 'る'))
      }
    }
  } else if (c.group === 2) {
    if (answer.exception) out.push(byRule(c, form, 2, 'る'))
    // treated as Group 1: 食べります, 食べって (食べれる is common in speech, so it is not offered as wrong)
    if (form !== 'potential' && /\p{Script=Han}/u.test(c.word)) out.push(conjugate(c.word, c.reading, 1, form))
    // ending added to the dictionary form: 食べるます, 食べるない
    if (form !== 'prohibitive') out.push(withEnding(c, form, 2, 'る'))
    if (form === 'te' || form === 'ta' || form === 'tara') out.push(byRule(c, form, 1, 'む'))
  } else if (c.group === 3) {
    out.push(conjugate(c.word, c.reading, 1, form), conjugate(c.word, c.reading, 2, form))
    if (c.reading.endsWith('くる')) {
      // 来る: the other readings of 来 — きない / くない for こない
      const at = c.reading.length - 2
      for (const k of ['き', 'く', 'こ']) {
        if (answer.reading[at] !== k) {
          out.push({ word: answer.word, reading: answer.reading.slice(0, at) + k + answer.reading.slice(at + 1) })
        }
      }
    } else if (form !== 'prohibitive') {
      // する kept whole: 勉強するます
      out.push(withEnding(c, form, 2, 'る'))
    }
  } else if (c.group === 'i') {
    if (answer.exception) out.push(byRule(c, form, 'i', 'い'))
    // な-adjective endings: 高いだった, 高いじゃない
    out.push(conjugate(c.word, c.reading, 'na', form))
    // い kept: 高いかった, 高いくない
    out.push(withEnding(c, form, 'i', 'い'))
  } else {
    // い-adjective endings: きれかった, きれくない / 静かかった, 静かくない
    out.push(c.word.endsWith('い') ? conjugate(c.word, c.reading, 'i', form) : withEnding(c, form, 'i', 'い'))
    // な kept: 静かなだった, 静かなで
    out.push(conjugate(`${c.word}な`, `${c.reading}な`, 'na', form))
    if (form === 'negative' || form === 'pastNegative') out.push(withEnding(c, form, 'i', 'い'))
  }
  return out.filter((w): w is Written => !!w && !isSaid(c, form, w))
}

/** 来る is written the same in every form, so its choices are shown in kana. */
export function inKana(c: Conjugable): boolean {
  return c.group === 3 && c.reading.endsWith('くる')
}

/** `allowed`: the forms the learner has been taught; other real forms of the word are offered only from these. */
function distractors(c: Conjugable, form: ConjForm, answer: Conjugated, rng: Rng, allowed?: ReadonlySet<ConjForm>): Written[] {
  const kana = inKana(c)
  const show = (w: Written): Written => (kana ? { word: w.reading, reading: w.reading } : w)
  const taken = [answer, ...answer.alt].map(show)
  const fresh = (w: Written) => !taken.some((t) => t.word === w.word || t.reading === w.reading)
  const chosen: Written[] = []
  const take = (candidates: Written[], n: number) => {
    for (const raw of candidates) {
      if (chosen.length >= n) break
      const w = show(raw)
      if (fresh(w)) {
        chosen.push(w)
        taken.push(w)
      }
    }
  }
  const forms: readonly ConjForm[] = isVerbGroup(c.group) ? VERB_FORMS : ADJ_FORMS
  // A question on a basic (N5) verb form is not answered by spotting forms that are taught later.
  const basic = isVerbGroup(c.group) && isVerbForm(form) && VERB_FORM_LEVEL[form] === 'N5'
  const sameStage = (f: ConjForm) => !basic || (isVerbForm(f) && VERB_FORM_LEVEL[f] === 'N5')
  // 未然形 + れる (行かれる) is an older potential of Group 1 verbs: the passive is not a wrong choice there.
  const notPassive = (f: ConjForm) => !(form === 'potential' && c.group === 1 && f === 'passive')
  const others = shuffle(forms.filter((f) => f !== form && sameStage(f) && notPassive(f) && (!allowed || allowed.has(f))), rng)
    .map((f) => conjugate(c.word, c.reading, c.group, f))
    .filter((w): w is Conjugated => !!w)
  const wrong = wrongForms(c, form, answer)
  // The "regularised" exception (行いて) always appears; then one more mistake, then a real but different form.
  if (answer.exception) take(wrong.slice(0, 1), 1)
  take(shuffle(wrong, rng), 2)
  take(others, 3)
  take(shuffle(wrong, rng), 3)
  return chosen
}

/**
 * The kind of word a conjugation question is about, as the judges saw it: words of one kind take the same endings,
 * so they have the same right answers and the same wrong ones (書く and 聞く, 食べる and 見る …).
 */
export function conjClass(c: Conjugable, form: ConjForm): string {
  const exception = conjugate(c.word, c.reading, c.group, form)?.exception
  const kanji = /\p{Script=Han}/u.test(c.word) ? 'kanji' : 'kana'
  if (c.group === 1) return `1${c.word.slice(-1)}-${kanji}${exception ? `-${exception}` : ''}`
  if (c.group === 2) return `2-${kanji}${exception ? `-${exception}` : ''}`
  if (c.group === 3) return `3-${inKana(c) ? 'kuru' : c.reading.endsWith('ずる') ? 'zuru' : 'suru'}${exception ? `-${exception}` : ''}`
  return `${c.group}${c.group === 'na' && c.word.endsWith('い') ? '-i' : ''}${exception ? `-${exception}` : ''}`
}

/** A conjugation question in the judged list: conjugation is made by rule, so it is judged per kind of word and form. */
export const conjKey = (c: Conjugable, form: ConjForm, ending?: string) => `conj:${conjClass(c, form)}:${form}${ending ? `-${ending}` : ''}`

/** Every wrong choice a question on this word and form can have: learner mistakes, then real but different forms. */
export function conjWrongs(c: Conjugable, form: ConjForm): Written[] {
  const answer = drillAnswer(c, form)
  if (!answer) return []
  const seen = new Set<string>()
  for (let i = 0; i < 40; i++) for (const w of distractors(c, form, answer, mulberry32(i))) seen.add(JSON.stringify({ word: w.word, reading: w.reading }))
  return [...seen].map((x) => JSON.parse(x) as Written)
}

// ---------- questions ----------

let counter = 0
export const qid = (prefix: string) => `${prefix}-${++counter}`

/** Type the form in kana (romaji is converted as it is typed). */
export function conjTypeQuestion(v: VocabItem, c: Conjugable, form: ConjForm): TypeQuestion | undefined {
  const answer = drillAnswer(c, form)
  if (!answer) return undefined
  return {
    kind: 'type',
    qid: qid('conj-type'),
    key: conjKey(c, form),
    itemIds: [conjId(v.id, form)],
    word: furi(drillPrompt(c, form)),
    reading: answer.reading,
    accept: [
      answer.word,
      ...answer.alt.flatMap((a) => [a.reading, a.word]),
      // The same form written in the entry's own other spelling (分かって for わかる, 綺麗じゃない for きれい).
      ...(v.alt ?? []).flatMap((spelling) => {
        const r = conjugate(spelling, c.reading, c.group, form)
        return r ? [r.word, ...r.alt.map((x) => x.word)] : []
      }),
    ],
    form,
    answer: [answer, ...answer.alt].map(furi).join('／'),
    explain: ruleFor(c, form),
  }
}

/** The meaning, shown under the prompt: kana-only verbs (いる / 要る) are told apart by it. */
export function meaningHint(v: VocabItem): Localized {
  return { en: v.meanings.en.join('; '), zhHant: v.meanings.zhHant.join('；') }
}

/** Choose the form among four; the wrong choices are typical learner mistakes and other forms of the same word. */
export function conjMcQuestion(v: VocabItem, c: Conjugable, form: ConjForm, rng: Rng, allowed?: ReadonlySet<ConjForm>): McQuestion | undefined {
  const answer = drillAnswer(c, form)
  if (!answer) return undefined
  const wrong = distractors(c, form, answer, rng, allowed)
  if (wrong.length < 3) return undefined
  const right: Written = inKana(c) ? { word: answer.reading, reading: answer.reading } : answer
  const options = shuffle([right, ...wrong.slice(0, 3)], rng)
  return {
    kind: 'mc',
    qid: qid('conj'),
    key: conjKey(c, form),
    variant: 'conj',
    itemIds: [conjId(v.id, form)],
    form,
    prompt: ja(furi(drillPrompt(c, form))),
    hint: meaningHint(v),
    options: options.map((o) => ja(furi(o))),
    answer: options.indexOf(right),
    explain: ruleFor(c, form),
  }
}

/** "Which group is this verb?" — three fixed choices. */
export function conjGroupQuestion(v: VocabItem, c: Conjugable, ref: ConjReference = conjReference): McQuestion | undefined {
  if (!isVerbGroup(c.group)) return undefined
  if (!groupAskable(c)) return undefined
  return {
    kind: 'mc',
    qid: qid('conj-group'),
    key: `group:${c.group}:${c.word}`,
    variant: 'conjGroup',
    itemIds: [conjId(v.id, GROUP_KEY)],
    prompt: ja(furi(c)),
    hint: meaningHint(v),
    options: ref.groups.map((g) => loc(g.name)),
    answer: c.group - 1,
    explain: groupReason(c, ref),
  }
}

/** A question for a progress id (reviews and mistake practice). */
export function conjQuestionForId(id: string, vocab: ReadonlyMap<string, VocabItem>, rng: Rng): Question | undefined {
  const parsed = parseConjId(id)
  const v = parsed && vocab.get(parsed.vocabId)
  if (!parsed || !v) return undefined
  const c = conjugableFor(v, parsed.target)
  if (!c) return undefined
  if (parsed.target === GROUP_KEY) return conjGroupQuestion(v, c)
  return rng() < 0.6
    ? (conjTypeQuestion(v, c, parsed.target) ?? conjMcQuestion(v, c, parsed.target, rng))
    : (conjMcQuestion(v, c, parsed.target, rng) ?? conjTypeQuestion(v, c, parsed.target))
}

/** The form (or `group`) a question trains, for the accuracy-by-form statistics. */
export function conjKeyOf(q: Question): ConjTarget | undefined {
  if (q.kind === 'type') return q.form
  if (q.kind === 'mc') return q.variant === 'conjGroup' ? GROUP_KEY : q.variant === 'conj' ? q.form : undefined
  return undefined
}

// ---------- a few verbs for each form ----------

/** Words of one kind in a form's questions: する and 来る are one verb each, whatever stands before them. */
const PER_KIND = 3

/** What one word shows about a form: its ending (う, つ, る …), する, 来る, or how it is an exception. */
export function conjKind(c: Conjugable, target: ConjTarget): string {
  if (target === GROUP_KEY) {
    if (c.group === 3) return inKana(c) ? '3-kuru' : '3-suru'
    // 帰る, 切る: they look like Group 2, so they are the exceptions to know.
    return c.group === 1 ? `1${c.word.slice(-1)}${looksIchidan(c.reading) ? '-like2' : ''}` : '2'
  }
  return conjClass(c, target).replace(/-(kanji|kana)/, '')
}

/**
 * The words that stand for all the others in one form: する, 来る, up to three of each exception, and about three of
 * each ending. The first level in `levels` comes first (the level's own verbs), then the nearest easier one. The same
 * words for the same `salt`, and others in another form.
 */
export function representatives<T extends { v: VocabItem; c: Conjugable }>(entries: readonly T[], target: ConjTarget, salt: string, levels: readonly Level[]): T[] {
  const byKind = new Map<string, T[]>()
  for (const e of entries) {
    if (target === GROUP_KEY ? !groupAskable(e.c) : !drillAnswer(e.c, target)) continue
    const kind = conjKind(e.c, target)
    byKind.set(kind, [...(byKind.get(kind) ?? []), e])
  }
  const rank = (e: T) => {
    const i = levels.indexOf(e.v.level)
    return i < 0 ? levels.length : i
  }
  const chosen = new Set<T>()
  for (const [kind, list] of byKind) {
    const one = kind === '3-suru' || kind === '3-kuru'
    const itself = (e: T) => Number(one && !/^(する|来る|くる)$/.test(e.c.word))
    const at = new Map(list.map((e) => [e, seedText(`${salt}|${target}|${e.v.id}`)]))
    const words = new Set<string>()
    for (const e of [...list].sort((a, b) => itself(a) - itself(b) || rank(a) - rank(b) || at.get(a)! - at.get(b)! || (a.v.id < b.v.id ? -1 : 1))) {
      if (words.size >= (one ? 1 : PER_KIND)) break
      if (words.has(e.c.word)) continue
      words.add(e.c.word)
      chosen.add(e)
    }
  }
  return entries.filter((e) => chosen.has(e))
}

/** A number from some text, the same on every device. */
function seedText(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return mulberry32(h >>> 0)()
}

// ---------- the drill ----------

export type DrillKind = 'type' | 'mc' | 'group'
export const DRILL_KINDS: readonly DrillKind[] = ['type', 'mc', 'group']

export interface DrillConfig {
  verbForms: readonly VerbForm[]
  adjForms: readonly AdjForm[]
  kinds: readonly DrillKind[]
  /** Number of questions (5–30). */
  size?: number
  /** Every verb and adjective, instead of a few of each kind (`representatives`). */
  allVerbs?: boolean
}

export interface DrillEntry {
  v: VocabItem
  c: Conjugable
}

/** Adjective forms offered in the drill (the present form is the dictionary form, so there is nothing to practise). */
export const DRILL_ADJ_FORMS: readonly AdjForm[] = ADJ_FORMS.filter((f) => f !== 'present')

export const N5_VERB_FORMS: readonly VerbForm[] = VERB_FORMS.filter((f) => VERB_FORM_LEVEL[f] === 'N5')

export function drillPool(vocab: readonly VocabItem[]): { verbs: DrillEntry[]; adjs: DrillEntry[] } {
  const verbs: DrillEntry[] = []
  const adjs: DrillEntry[] = []
  for (const v of vocab) {
    const c = drillable(v)
    if (!c) continue
    if (isVerbGroup(c.group)) verbs.push({ v, c })
    else adjs.push({ v, c })
  }
  return { verbs, adjs }
}

function choose<T>(items: readonly T[], rng: Rng): T | undefined {
  return items.length ? items[Math.floor(rng() * items.length)] : undefined
}

/** A verb, with the three groups in a steady mix and する / 来る themselves coming up often. */
function chooseVerb(verbs: readonly DrillEntry[], rng: Rng, weights: readonly [number, number, number]): DrillEntry | undefined {
  const byGroup = [1, 2, 3].map((g) => verbs.filter((e) => e.c.group === g))
  const total = byGroup.reduce((n, list, i) => n + (list.length ? weights[i] : 0), 0)
  if (total === 0) return undefined
  let r = rng() * total
  for (let i = 0; i < 3; i++) {
    if (!byGroup[i].length) continue
    r -= weights[i]
    if (r < 0) {
      if (i === 2) {
        const core = byGroup[2].filter((e) => e.v.word === 'する' || e.c.reading.endsWith('くる'))
        if (core.length && rng() < 0.5) return choose(core, rng)
      }
      return choose(byGroup[i], rng)
    }
  }
  return choose(verbs, rng)
}

/**
 * Build a drill: the chosen forms come round in turn, each on a different
 * word; "which group" questions are mixed in when that type is chosen.
 */
export function buildConjSession(vocab: readonly VocabItem[], cfg: DrillConfig, rng: Rng): Question[] {
  const size = Math.min(30, Math.max(5, cfg.size ?? 12))
  const { verbs, adjs } = drillPool(vocab)
  const formKinds = cfg.kinds.filter((k): k is 'type' | 'mc' => k !== 'group')
  const slots: { form: ConjForm; adj: boolean }[] = [
    ...(verbs.length ? cfg.verbForms.map((form) => ({ form, adj: false })) : []),
    ...(adjs.length ? cfg.adjForms.map((form) => ({ form, adj: true })) : []),
  ]
  const canForm = formKinds.length > 0 && slots.length > 0
  const canGroup = cfg.kinds.includes('group') && verbs.length > 0
  if (!canForm && !canGroup) return []
  // A few words of each kind for each form (する and 来る once), other ones in every drill.
  const salt = String(rng())
  const pools = new Map<string, DrillEntry[]>()
  const poolFor = (target: ConjTarget, all: readonly DrillEntry[]): readonly DrillEntry[] => {
    if (cfg.allVerbs) return all
    const key = `${target}|${all === adjs}`
    let some = pools.get(key)
    // The words of every chosen level are as welcome.
    if (!some) pools.set(key, (some = representatives(all, target, salt, [])))
    return some
  }
  const groupShare = canForm ? 1 / (formKinds.length + 1) : 1
  const groupVerbs = poolFor(GROUP_KEY, verbs)
  const lookalikes = groupVerbs.filter((e) => e.c.group === 1 && looksIchidan(e.c.reading))

  const out: Question[] = []
  const used = new Set<string>()
  let queue: { form: ConjForm; adj: boolean }[] = []
  for (let guard = 0; out.length < size && guard < size * 30; guard++) {
    let q: Question | undefined
    if (canGroup && rng() < groupShare) {
      const e = lookalikes.length && rng() < 0.35 ? choose(lookalikes, rng) : chooseVerb(groupVerbs, rng, [0.45, 0.4, 0.15])
      if (!e || used.has(conjId(e.v.id, GROUP_KEY))) continue
      q = conjGroupQuestion(e.v, e.c)
    } else if (canForm) {
      if (queue.length === 0) queue = shuffle(slots, rng)
      const slot = queue.pop()!
      const pool = poolFor(slot.form, slot.adj ? adjs : verbs)
      // Irregular forms (行って, よかった) are few, so they are given a better chance of coming up.
      const special = pool.filter((e) => drillAnswer(e.c, slot.form)?.exception)
      const e =
        special.length && rng() < 0.15 ? choose(special, rng) : slot.adj ? choose(pool, rng) : chooseVerb(pool, rng, [0.5, 0.3, 0.2])
      if (!e || used.has(conjId(e.v.id, slot.form))) continue
      const kind = formKinds[Math.floor(rng() * formKinds.length)]
      q =
        kind === 'type'
          ? (conjTypeQuestion(e.v, e.c, slot.form) ?? (formKinds.includes('mc') ? conjMcQuestion(e.v, e.c, slot.form, rng) : undefined))
          : (conjMcQuestion(e.v, e.c, slot.form, rng) ?? (formKinds.includes('type') ? conjTypeQuestion(e.v, e.c, slot.form) : undefined))
    }
    if (q) {
      used.add(q.itemIds[0])
      out.push(q)
    }
  }
  return out
}

/** The same drill with verbs the learner was not asked for in that form before, where there are any. */
export function freshConjSession(vocab: readonly VocabItem[], cfg: DrillConfig, rng: Rng, memory: Memory): Question[] {
  return freshen(() => buildConjSession(vocab, cfg, rng), memory, conjShape, (a, b) => a.itemIds[0] === b.itemIds[0])
}

/** What may take the place of a conjugation question: one of the same kind about the same form. */
export const conjShape = (q: Question): string => `${q.kind}|${q.kind === 'mc' ? q.variant : ''}|${'form' in q ? q.form : ''}|${'ending' in q ? q.ending : ''}`

// ---------- checkpoints ----------

/**
 * Verb forms tested at the end of a level: the basic forms for N5, every form from N4 on. The study path's
 * drill step (?level=) drills the same forms, so it sits after the lessons that teach them (N4: grammar 8).
 */
export function checkpointVerbForms(level: Level): readonly VerbForm[] {
  return level === 'N5' ? N5_VERB_FORMS : VERB_FORMS
}

const CHECKPOINT_ADJ_FORMS: readonly AdjForm[] = ['past', 'negative', 'pastNegative', 'te', 'adverb']

/** `n` multiple-choice conjugation questions for a checkpoint: verbs in different forms, and one adjective. */
export function conjCheckpointQuestions(
  vocab: readonly VocabItem[],
  level: Level,
  n: number,
  rng: Rng,
  /** Words the test already asks about in another question. */
  avoid: ReadonlySet<string> = new Set(),
): McQuestion[] {
  const { verbs, adjs } = drillPool(vocab)
  const out: McQuestion[] = []
  const used = new Set<string>(avoid)
  const add = (pool: readonly DrillEntry[], forms: readonly ConjForm[], count: number) => {
    let queue: ConjForm[] = []
    for (let guard = 0; count > 0 && guard < 200 && pool.length > 0; guard++) {
      if (queue.length === 0) queue = shuffle(forms, rng)
      const form = queue.pop()!
      const e = isVerbForm(form) && pool === verbs ? chooseVerb(verbs, rng, [0.5, 0.3, 0.2]) : choose(pool, rng)
      if (!e || used.has(e.v.id)) continue
      const q = conjMcQuestion(e.v, e.c, form, rng)
      if (!q) continue
      used.add(e.v.id)
      out.push({ ...q, qid: `cj-${e.v.id}-${form}`, section: 'conjugation' })
      count--
    }
  }
  const adjCount = adjs.length > 0 && n >= 3 ? 1 : 0
  add(verbs, checkpointVerbForms(level), n - adjCount)
  add(adjs, CHECKPOINT_ADJ_FORMS, n - out.length)
  return shuffle(out, rng)
}
