/**
 * Which word is たべました a form of? For the search: the forms are made from the words, never guessed from the end of
 * what was typed, so nothing is found that is not a form (しました is する, not しむ).
 */
import { FORM_JA, conjugate, conjugateAll, type AdjType, type ConjForm, type VerbGroup } from './conjugate.ts'
import { ENDING_JA, type PoliteEnding } from './types.ts'

export type FoundName = `conj.form.${ConjForm}` | `conj.ending.${PoliteEnding | 'mashou'}` | 'search.form.teiru' | 'search.form.tai' | 'search.form.na'
/** The form that was typed, of the dictionary form `word`. */
export interface FoundForm {
  /** What was typed: as it is written, or in kana (also from romaji). */
  typed: string
  word: string
  /**
   * Its Japanese name (て形) and what it is called in the learner's language (a key of the texts). 食べられる is two forms:
   * 可能形 and 受身形. None for 勉強する, which is 勉強 as a verb.
   */
  as: { ja: string; name: FoundName }[]
}
export interface Inflected {
  word: string
  reading: string
  verbGroup?: VerbGroup
  adjType?: AdjType
}

type Made = [written: string, kana: string, ja: string, name: FoundName]

const named = (form: ConjForm): [string, FoundName] => [FORM_JA[form], `conj.form.${form}`]

/** Every form a learner may type, the plain ones first. */
function formsOf(w: Inflected): Made[] {
  const group = w.verbGroup ?? w.adjType
  if (group === undefined) return []
  const out: Made[] = []
  for (const { form, result } of conjugateAll(w.word, w.reading, group))
    for (const x of [result, ...result.alt]) out.push([x.word, x.reading, ...named(form)])
  const more = (from: ConjForm, cut: number, end: string, ja: string, name: FoundName) => {
    const r = conjugate(w.word, w.reading, group, from)
    if (r) out.push([r.word.slice(0, r.word.length - cut) + end, r.reading.slice(0, r.reading.length - cut) + end, ja, name])
  }
  if (w.verbGroup) {
    for (const e of ['masen', 'mashita', 'masendeshita'] as const) more('masu', 2, ENDING_JA[e], FORM_JA.masu, `conj.ending.${e}`)
    more('masu', 2, 'ましょう', FORM_JA.masu, 'conj.ending.mashou')
    for (const end of ['いる', 'います', 'いた', 'いました', 'いない', 'いません', 'る', 'た']) more('te', 0, end, '〜ている', 'search.form.teiru')
    for (const end of ['たい', 'たいです', 'たくない', 'たかった', 'たくなかった']) more('masu', 2, end, '〜たい', 'search.form.tai')
  } else if (w.adjType === 'i') {
    for (const f of ['present', 'past', 'negative', 'pastNegative'] as const) more(f, 0, 'です', ...named(f))
    more('negative', 2, 'ありません', ...named('negative'))
    more('negative', 2, 'ありませんでした', ...named('pastNegative'))
  } else {
    const add = (end: string, form: ConjForm) => out.push([w.word + end, w.reading + end, ...named(form)])
    add('です', 'present')
    out.push([`${w.word}な`, `${w.reading}な`, '〜な', 'search.form.na'])
    add('でした', 'past')
    for (const not of ['じゃ', 'では']) {
      add(`${not}ないです`, 'negative')
      add(`${not}ありません`, 'negative')
      add(`${not}ありませんでした`, 'pastNegative')
    }
  }
  return out
}

/** The part of the word that all its forms begin with, or undefined for 来る, する, ある (ない) and いい, which keep nothing. */
function stem(word: string, w: Inflected): string | undefined {
  if (/^(来る|くる|する|ある|いい|よい|良い|好い)$/.test(word)) return undefined
  if (w.verbGroup === 3) return word.replace(/([すず]る|[来く]る)$/, '')
  if (w.adjType === 'na') return word
  return word.replace(/いい$/, 'い').slice(0, -1)
}

/** `written` as typed, `kana` when it can be read as kana (also from romaji). */
export function findForm(w: Inflected, written: string, kana: string): FoundForm | undefined {
  const [a, b] = [stem(w.word, w), stem(w.reading, w)]
  if (!(a === undefined || b === undefined || written.startsWith(a) || (kana && kana.startsWith(b)))) return undefined
  const as = new Map<string, FoundForm['as'][number]>()
  let typed = kana
  let found = false
  for (const [x, y, ja, name] of formsOf(w)) {
    if (x === w.word || (x !== written && (!kana || y !== kana))) continue
    if (x === written) typed = x
    found = true
    if (name !== 'conj.form.dict') as.set(name, { ja, name })
  }
  if (!found) return undefined
  const dict = w.verbGroup ? conjugate(w.word, w.reading, w.verbGroup, 'dict')?.word : undefined
  return { typed, word: dict ?? w.word, as: [...as.values()] }
}
