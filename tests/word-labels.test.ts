/** The labels する, 自動詞, 他動詞, な and の: JMdict gives them to words nobody uses like that (content/vocab/labels.json, judged). */
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { labelProblems, labelled, readLabels } from '../scripts/lib/labels.ts'
import { DATA, allJson, readJson } from '../scripts/lib/paths.ts'
import { quizLevel } from '../scripts/lib/pool.ts'
import { LEVELS, type Pos, type VocabItem } from '../src/data/schema.ts'
import { drillable } from '../src/lib/conjDrill.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { NO_NA, posNames } from '../src/lib/posNames.ts'
import { conjugableOf } from '../src/lib/wordClass.ts'

const words = LEVELS.flatMap((l) => quizLevel(l).vocab)
const word = (w: string, reading?: string) => words.find((v) => v.word === w && (!reading || v.reading === reading))!
const labels = readLabels()
/** With the older words (舊詞), which have a page and labels as well. */
const all = [...words, ...LEVELS.flatMap((l) => readJson<VocabItem[]>(join(DATA, 'old', `${l.toLowerCase()}.json`)))]

describe('nouns that are no する verbs', () => {
  it.each(['科学', '定年', '殺人', '共和', '究極', '製鉄', '妥当', '在庫'])('%s has no label, no verb table and no drill', (w) => {
    const v = word(w)
    expect(v.pos.filter((p) => ['vs', 'vi', 'vt'].includes(p))).toEqual([])
    expect(v.verbGroup).toBeUndefined()
    expect(drillable(v, 'verb')).toBeUndefined()
    // Nor is its meaning given as a verb.
    expect(v.meanings.en.filter((m) => m.startsWith('to '))).toEqual([])
  })

  it('the nouns people do use with する keep it', () => {
    for (const w of ['勉強', '結婚', '運動', '練習', '準備', '検索', '骨折', '負担']) {
      expect(word(w).pos, w).toContain('vs')
      expect(conjugableOf(word(w), 'verb'), w).toBeDefined()
    }
  })
})

describe('自動詞 and 他動詞', () => {
  const only = (v: { pos: readonly Pos[] }) => v.pos.filter((p) => p === 'vi' || p === 'vt')
  it.each([
    ['避ける', 'さける', 'vt'],
    ['避ける', 'よける', 'vt'],
    ['向く', 'むく', 'vi'],
    ['待つ', 'まつ', 'vt'],
    ['歌う', 'うたう', 'vt'],
    ['耐える', 'たえる', 'vi'],
  ])('%s（%s） is only %s', (w, reading, label) => expect(only(word(w, reading))).toEqual([label]))

  it('verbs that are both keep both', () => {
    for (const w of ['増す', '吹く', '閉じる', '完成', '開始']) expect(only(word(w)), w).toEqual(['vi', 'vt'])
  })
})

describe('な and の before a noun', () => {
  const beforeNoun = (v: { pos: readonly Pos[] }) => v.pos.filter((p) => p === 'adj-na' || p === 'adj-no')

  it.each(['本当', '永遠', 'たくさん', '普通', '最高', '共通', '突然', '黄色', '秘密', '無数'])('%s takes の: no な, no table, no drill', (w) => {
    const v = word(w)
    expect(beforeNoun(v)).toEqual(['adj-no'])
    expect(posNames(v.pos)).toContain('pos.adj-no')
    expect(v.adjType).toBeUndefined()
    expect(conjugableOf(v, 'adj')?.group).not.toBe('na')
    expect(drillable(v, 'adj')).toBeUndefined()
  })

  it.each(['冒険', '人柄', '寝坊', '謙遜', '倹約', '台無し', '最〜', 'ご苦労様'])('%s does not describe a noun: neither label', (w) => {
    expect(beforeNoun(word(w))).toEqual([])
    expect(word(w).adjType).toBeUndefined()
    expect(drillable(word(w), 'adj')).toBeUndefined()
  })

  it.each(['別', '特別', '自然', '急', '無事', '平等'])('%s takes な, and の as well', (w) => {
    const v = word(w)
    expect(beforeNoun(v)).toEqual(['adj-na', 'adj-no'])
    expect(posNames(v.pos)).toEqual(expect.arrayContaining(['pos.adj-na', 'pos.adj-no.too']))
    expect(posNames(v.pos)).not.toContain('pos.adj-no')
    expect(v.adjType).toBe('na')
    // (特別 is an adverb too: those are not drilled.)
    if (!v.pos.includes('adv')) expect(drillable(v, 'adj')?.group).toBe('na')
  })

  it.each(['ばか', 'おしゃべり', '確か', '幸い', 'わずか', '中立', '高度', 'ソフト'])('%s is a な-adjective, which the dictionary entry did not say', (w) => {
    expect(word(w).pos).toContain('adj-na')
    expect(word(w).adjType).toBe('na')
  })

  it('plain な-adjectives and 同じ are as they were', () => {
    for (const w of ['静か', '有名', '便利', '元気', '同じ']) expect(beforeNoun(word(w)), w).toEqual(['adj-na'])
    // The card of 同じ says so beside the label, with an example that has no な.
    expect(Object.keys(NO_NA)).toEqual(['同じ'])
    expect(stripFurigana(NO_NA['同じ'])).toBe('同じ日')
    // 同じ keeps its own explanation on the page of the forms: 同じ本, without な.
    const forms = JSON.stringify(readJson(join(DATA, 'conjugation.json')))
    expect(forms).toContain('「{同|おな}じ」直接接名詞（「{同|おな}じ{本|ほん}」），不加「な」')
    expect(forms).toContain('{同|おな}じ joins a noun directly ({同|おな}じ{本|ほん})')
  })

  it('no text or question of the course puts な after a word that takes only の, or no noun at all', () => {
    const lost = new Set([...labels.no, ...labels.neither].map((k) => k.split('|')[0]).filter((w) => w.length > 1 && !w.includes('〜')))
    // (A wrong choice may: 最善な人. な of なのに, なので, なんです, なら, なければ … follows any noun; 率直な is another word than 直.)
    const rx = new RegExp(`(?<![一-鿿ァ-ヶー])(${[...lost].sort((a, b) => b.length - a.length).join('|')})な(?=[一-鿿ァ-ヶ]|こと|もの|とこ|ひと)`, 'g')
    const found: string[] = []
    const read = (v: unknown, at: string) => {
      if (typeof v === 'string') for (const m of stripFurigana(v).matchAll(rx)) found.push(`${at}: ${m[0]}`)
      if (Array.isArray(v)) v.forEach((x) => read(x, at))
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'wrong') read(x, k === 'id' ? at : ((v as { id?: string }).id ?? at))
    }
    for (const file of allJson(DATA)) if (!file.includes('strokes')) read(readJson(file), file)
    expect(found).toEqual([])
    expect('本当な話をした'.match(rx)).toEqual(['本当な'])
  })
})

describe('labels.json', () => {
  it('fits every word of the course, and the check notices one that does not', () => {
    expect(labelProblems(all, labels)).toEqual([])
    const wrong = all.map((v) => (v.word === '科学' ? { ...v, pos: ['n', 'vs', 'vt'] as Pos[] } : v))
    expect(labelProblems(wrong, labels)).toEqual([expect.stringContaining('科学|かがく')])
    // A word with な or の that no judge has read, and a decided one with another label.
    const na = all.map((v) => (v.word === '原因' || v.word === '本当' ? { ...v, pos: ['n', 'adj-na'] as Pos[] } : v))
    expect(labelProblems(na, labels)).toEqual(expect.arrayContaining([expect.stringMatching(/本当\|ほんとう is n, adj-na, but no says otherwise/), expect.stringMatching(/原因\|げんいん is marked adj-na, but labels.json does not say so/)]))
    expect(labelProblems(all, { ...labels, vi: [...labels.vi, '無い語|ないご'] })).toEqual([expect.stringContaining('not a word of the course')])
  })

  it('an import cannot bring a label back', () => {
    const raw = (w: string, reading: string, pos: Pos[]) => labelled({ word: w, reading, pos }, labels)
    expect(raw('科学', 'かがく', ['n', 'vs', 'vt'])).toEqual(['n'])
    expect(raw('妥当', 'だとう', ['n', 'vs', 'vi', 'adj-na'])).toEqual(['n', 'adj-na'])
    expect(raw('向く', 'むく', ['v5', 'vi', 'vt'])).toEqual(['v5', 'vi'])
    expect(raw('避ける', 'さける', ['v1', 'vi', 'vt'])).toEqual(['v1', 'vt'])
    expect(raw('勉強', 'べんきょう', ['n', 'vs', 'vt'])).toEqual(['n', 'vs', 'vt'])
    expect(raw('永遠', 'えいえん', ['n', 'adj-na'])).toEqual(['n', 'adj-no'])
    expect(raw('冒険', 'ぼうけん', ['n', 'vs', 'vi', 'adj-na'])).toEqual(['n', 'vs', 'vi'])
    expect(raw('ばか', 'ばか', ['n'])).toEqual(['n', 'adj-na'])
  })
})
