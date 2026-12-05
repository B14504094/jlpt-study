import { describe, expect, it } from 'vitest'
import {
  ADJ_FORMS,
  CONJ_FORMS,
  GODAN_ENDINGS,
  VERB_FORMS,
  VERB_FORM_LEVEL,
  conjugate,
  conjugateAll,
  formsFor,
  looksIchidan,
  type ConjGroup,
  type VerbForm,
} from '../src/lib/conjugate.ts'

/** [written, kana] for each verb form, in the order of VERB_FORMS. */
type Row = readonly (readonly [string, string])[]

const w = (word: string, reading: string) => [word, reading] as const

function checkAll(word: string, reading: string, group: ConjGroup, expected: Row) {
  expect(expected).toHaveLength(VERB_FORMS.length)
  VERB_FORMS.forEach((form, i) => {
    const r = conjugate(word, reading, group, form)
    expect(r, `${word} ${form}`).not.toBeNull()
    expect([r!.word, r!.reading], `${word} ${form}`).toEqual([...expected[i]])
  })
}

const word = (dict: string, reading: string, group: ConjGroup, form: Parameters<typeof conjugate>[3]) =>
  conjugate(dict, reading, group, form)?.word
const kana = (dict: string, reading: string, group: ConjGroup, form: Parameters<typeof conjugate>[3]) =>
  conjugate(dict, reading, group, form)?.reading

describe('form lists', () => {
  it('has the fifteen verb forms in teaching order', () => {
    expect(VERB_FORMS).toEqual([
      'masu', 'dict', 'nai', 'nakatta', 'te', 'ta',
      'potential', 'volitional', 'ba', 'tara', 'imperative', 'prohibitive', 'passive', 'causative', 'causativePassive',
    ])
  })

  it('tags the basic forms N5 and the rest N4', () => {
    const n5 = VERB_FORMS.filter((f) => VERB_FORM_LEVEL[f] === 'N5')
    expect(n5).toEqual(['masu', 'dict', 'nai', 'nakatta', 'te', 'ta'])
    expect(VERB_FORMS.filter((f) => VERB_FORM_LEVEL[f] === 'N4')).toHaveLength(9)
  })

  it('gives verbs the verb forms and adjectives the adjective forms', () => {
    for (const g of [1, 2, 3] as const) expect(formsFor(g)).toBe(VERB_FORMS)
    for (const g of ['i', 'na'] as const) expect(formsFor(g)).toBe(ADJ_FORMS)
    expect(new Set(CONJ_FORMS).size).toBe(CONJ_FORMS.length)
    expect(CONJ_FORMS).toHaveLength(VERB_FORMS.length + ADJ_FORMS.length - 1) // て形 is shared
  })
})

describe('Group 1 (五段): every form for every ending', () => {
  const table: [string, string, Row][] = [
    ['買う', 'かう', [
      w('買います', 'かいます'), w('買う', 'かう'), w('買わない', 'かわない'), w('買わなかった', 'かわなかった'),
      w('買って', 'かって'), w('買った', 'かった'), w('買える', 'かえる'), w('買おう', 'かおう'), w('買えば', 'かえば'),
      w('買ったら', 'かったら'), w('買え', 'かえ'), w('買うな', 'かうな'), w('買われる', 'かわれる'), w('買わせる', 'かわせる'),
      w('買わされる', 'かわされる'),
    ]],
    ['書く', 'かく', [
      w('書きます', 'かきます'), w('書く', 'かく'), w('書かない', 'かかない'), w('書かなかった', 'かかなかった'),
      w('書いて', 'かいて'), w('書いた', 'かいた'), w('書ける', 'かける'), w('書こう', 'かこう'), w('書けば', 'かけば'),
      w('書いたら', 'かいたら'), w('書け', 'かけ'), w('書くな', 'かくな'), w('書かれる', 'かかれる'), w('書かせる', 'かかせる'),
      w('書かされる', 'かかされる'),
    ]],
    ['泳ぐ', 'およぐ', [
      w('泳ぎます', 'およぎます'), w('泳ぐ', 'およぐ'), w('泳がない', 'およがない'), w('泳がなかった', 'およがなかった'),
      w('泳いで', 'およいで'), w('泳いだ', 'およいだ'), w('泳げる', 'およげる'), w('泳ごう', 'およごう'), w('泳げば', 'およげば'),
      w('泳いだら', 'およいだら'), w('泳げ', 'およげ'), w('泳ぐな', 'およぐな'), w('泳がれる', 'およがれる'), w('泳がせる', 'およがせる'),
      w('泳がされる', 'およがされる'),
    ]],
    ['話す', 'はなす', [
      w('話します', 'はなします'), w('話す', 'はなす'), w('話さない', 'はなさない'), w('話さなかった', 'はなさなかった'),
      w('話して', 'はなして'), w('話した', 'はなした'), w('話せる', 'はなせる'), w('話そう', 'はなそう'), w('話せば', 'はなせば'),
      w('話したら', 'はなしたら'), w('話せ', 'はなせ'), w('話すな', 'はなすな'), w('話される', 'はなされる'), w('話させる', 'はなさせる'),
      w('話させられる', 'はなさせられる'),
    ]],
    ['待つ', 'まつ', [
      w('待ちます', 'まちます'), w('待つ', 'まつ'), w('待たない', 'またない'), w('待たなかった', 'またなかった'),
      w('待って', 'まって'), w('待った', 'まった'), w('待てる', 'まてる'), w('待とう', 'まとう'), w('待てば', 'まてば'),
      w('待ったら', 'まったら'), w('待て', 'まて'), w('待つな', 'まつな'), w('待たれる', 'またれる'), w('待たせる', 'またせる'),
      w('待たされる', 'またされる'),
    ]],
    ['死ぬ', 'しぬ', [
      w('死にます', 'しにます'), w('死ぬ', 'しぬ'), w('死なない', 'しなない'), w('死ななかった', 'しななかった'),
      w('死んで', 'しんで'), w('死んだ', 'しんだ'), w('死ねる', 'しねる'), w('死のう', 'しのう'), w('死ねば', 'しねば'),
      w('死んだら', 'しんだら'), w('死ね', 'しね'), w('死ぬな', 'しぬな'), w('死なれる', 'しなれる'), w('死なせる', 'しなせる'),
      w('死なされる', 'しなされる'),
    ]],
    ['遊ぶ', 'あそぶ', [
      w('遊びます', 'あそびます'), w('遊ぶ', 'あそぶ'), w('遊ばない', 'あそばない'), w('遊ばなかった', 'あそばなかった'),
      w('遊んで', 'あそんで'), w('遊んだ', 'あそんだ'), w('遊べる', 'あそべる'), w('遊ぼう', 'あそぼう'), w('遊べば', 'あそべば'),
      w('遊んだら', 'あそんだら'), w('遊べ', 'あそべ'), w('遊ぶな', 'あそぶな'), w('遊ばれる', 'あそばれる'), w('遊ばせる', 'あそばせる'),
      w('遊ばされる', 'あそばされる'),
    ]],
    ['読む', 'よむ', [
      w('読みます', 'よみます'), w('読む', 'よむ'), w('読まない', 'よまない'), w('読まなかった', 'よまなかった'),
      w('読んで', 'よんで'), w('読んだ', 'よんだ'), w('読める', 'よめる'), w('読もう', 'よもう'), w('読めば', 'よめば'),
      w('読んだら', 'よんだら'), w('読め', 'よめ'), w('読むな', 'よむな'), w('読まれる', 'よまれる'), w('読ませる', 'よませる'),
      w('読まされる', 'よまされる'),
    ]],
    ['作る', 'つくる', [
      w('作ります', 'つくります'), w('作る', 'つくる'), w('作らない', 'つくらない'), w('作らなかった', 'つくらなかった'),
      w('作って', 'つくって'), w('作った', 'つくった'), w('作れる', 'つくれる'), w('作ろう', 'つくろう'), w('作れば', 'つくれば'),
      w('作ったら', 'つくったら'), w('作れ', 'つくれ'), w('作るな', 'つくるな'), w('作られる', 'つくられる'), w('作らせる', 'つくらせる'),
      w('作らされる', 'つくらされる'),
    ]],
  ]

  it('covers all nine endings', () => {
    expect(table.map(([dict]) => dict.slice(-1)).sort()).toEqual([...GODAN_ENDINGS].sort())
  })

  for (const [dict, reading, expected] of table) {
    it(`${dict} (〜${dict.slice(-1)})`, () => checkAll(dict, reading, 1, expected))
  }

  it('offers the long causative-passive as an alternative, except for 〜す verbs', () => {
    expect(conjugate('書く', 'かく', 1, 'causativePassive')?.alt).toEqual([{ word: '書かせられる', reading: 'かかせられる' }])
    expect(conjugate('待つ', 'まつ', 1, 'causativePassive')?.alt).toEqual([{ word: '待たせられる', reading: 'またせられる' }])
    expect(conjugate('話す', 'はなす', 1, 'causativePassive')?.alt).toEqual([])
  })

  it('works for verbs written in kana and for suffixes', () => {
    expect(word('わかる', 'わかる', 1, 'te')).toBe('わかって')
    expect(word('やる', 'やる', 1, 'nai')).toBe('やらない')
    expect(word('〜がる', 'がる', 1, 'te')).toBe('〜がって')
    expect(kana('〜がる', 'がる', 1, 'te')).toBe('がって')
    expect(word('終る', 'おわる', 1, 'masu')).toBe('終ります')
  })

  it('returns null for a word that cannot be a Group 1 verb', () => {
    expect(conjugate('食べ物', 'たべもの', 1, 'te')).toBeNull()
    expect(conjugate('', '', 1, 'te')).toBeNull()
  })
})

describe('Group 2 (一段): every form', () => {
  it('食べる', () =>
    checkAll('食べる', 'たべる', 2, [
      w('食べます', 'たべます'), w('食べる', 'たべる'), w('食べない', 'たべない'), w('食べなかった', 'たべなかった'),
      w('食べて', 'たべて'), w('食べた', 'たべた'), w('食べられる', 'たべられる'), w('食べよう', 'たべよう'), w('食べれば', 'たべれば'),
      w('食べたら', 'たべたら'), w('食べろ', 'たべろ'), w('食べるな', 'たべるな'), w('食べられる', 'たべられる'), w('食べさせる', 'たべさせる'),
      w('食べさせられる', 'たべさせられる'),
    ]))

  it('見る (one-kana stem)', () =>
    checkAll('見る', 'みる', 2, [
      w('見ます', 'みます'), w('見る', 'みる'), w('見ない', 'みない'), w('見なかった', 'みなかった'),
      w('見て', 'みて'), w('見た', 'みた'), w('見られる', 'みられる'), w('見よう', 'みよう'), w('見れば', 'みれば'),
      w('見たら', 'みたら'), w('見ろ', 'みろ'), w('見るな', 'みるな'), w('見られる', 'みられる'), w('見させる', 'みさせる'),
      w('見させられる', 'みさせられる'),
    ]))

  it('起きる (い-row stem) and いる in kana', () => {
    expect(word('起きる', 'おきる', 2, 'te')).toBe('起きて')
    expect(word('起きる', 'おきる', 2, 'nai')).toBe('起きない')
    expect(word('いる', 'いる', 2, 'masu')).toBe('います')
    expect(word('できる', 'できる', 2, 'ta')).toBe('できた')
  })

  it('gives 〜よ as the written-style imperative', () => {
    expect(conjugate('食べる', 'たべる', 2, 'imperative')?.alt).toEqual([{ word: '食べよ', reading: 'たべよ' }])
  })

  it('returns null for a word that does not end in る', () => {
    expect(conjugate('書く', 'かく', 2, 'te')).toBeNull()
  })
})

describe('Group 3: する and 来る', () => {
  it('する', () =>
    checkAll('する', 'する', 3, [
      w('します', 'します'), w('する', 'する'), w('しない', 'しない'), w('しなかった', 'しなかった'),
      w('して', 'して'), w('した', 'した'), w('できる', 'できる'), w('しよう', 'しよう'), w('すれば', 'すれば'),
      w('したら', 'したら'), w('しろ', 'しろ'), w('するな', 'するな'), w('される', 'される'), w('させる', 'させる'),
      w('させられる', 'させられる'),
    ]))

  it('来る keeps its kanji while the reading changes (き / こ / く)', () =>
    checkAll('来る', 'くる', 3, [
      w('来ます', 'きます'), w('来る', 'くる'), w('来ない', 'こない'), w('来なかった', 'こなかった'),
      w('来て', 'きて'), w('来た', 'きた'), w('来られる', 'こられる'), w('来よう', 'こよう'), w('来れば', 'くれば'),
      w('来たら', 'きたら'), w('来い', 'こい'), w('来るな', 'くるな'), w('来られる', 'こられる'), w('来させる', 'こさせる'),
      w('来させられる', 'こさせられる'),
    ]))

  it('〜する compounds', () =>
    checkAll('勉強する', 'べんきょうする', 3, [
      w('勉強します', 'べんきょうします'), w('勉強する', 'べんきょうする'), w('勉強しない', 'べんきょうしない'),
      w('勉強しなかった', 'べんきょうしなかった'), w('勉強して', 'べんきょうして'), w('勉強した', 'べんきょうした'),
      w('勉強できる', 'べんきょうできる'), w('勉強しよう', 'べんきょうしよう'), w('勉強すれば', 'べんきょうすれば'),
      w('勉強したら', 'べんきょうしたら'), w('勉強しろ', 'べんきょうしろ'), w('勉強するな', 'べんきょうするな'),
      w('勉強される', 'べんきょうされる'), w('勉強させる', 'べんきょうさせる'), w('勉強させられる', 'べんきょうさせられる'),
    ]))

  it('treats a noun that takes する like its する verb', () => {
    for (const form of VERB_FORMS) {
      expect(conjugate('勉強', 'べんきょう', 3, form)).toEqual(conjugate('勉強する', 'べんきょうする', 3, form))
    }
    expect(word('散歩', 'さんぽ', 3, 'dict')).toBe('散歩する')
    expect(word('コピーする', 'コピーする', 3, 'te')).toBe('コピーして')
    expect(kana('テスト', 'テスト', 3, 'masu')).toBe('テストします')
  })

  it('〜来る / 〜くる compounds', () => {
    expect(conjugate('持って来る', 'もってくる', 3, 'nai')).toMatchObject({ word: '持って来ない', reading: 'もってこない' })
    expect(conjugate('持ってくる', 'もってくる', 3, 'masu')).toMatchObject({ word: '持ってきます', reading: 'もってきます' })
    expect(conjugate('くる', 'くる', 3, 'imperative')).toMatchObject({ word: 'こい', reading: 'こい' })
  })

  it('gives せよ as the written-style imperative of する', () => {
    expect(conjugate('する', 'する', 3, 'imperative')?.alt).toEqual([{ word: 'せよ', reading: 'せよ' }])
  })

  it('愛する takes some forms from 愛す; one-kanji する verbs have no できる potential', () => {
    expect(conjugate('愛する', 'あいする', 3, 'nai')).toMatchObject({ word: '愛さない', reading: 'あいさない', exception: 'kanjiSuru' })
    expect(word('愛する', 'あいする', 3, 'potential')).toBe('愛せる')
    expect(conjugate('愛する', 'あいする', 3, 'volitional')).toMatchObject({ word: '愛そう', alt: [{ word: '愛しよう', reading: 'あいしよう' }] })
    expect(word('愛する', 'あいする', 3, 'masu')).toBe('愛します')
    expect(conjugate('愛する', 'あいする', 3, 'masu')?.exception).toBeUndefined()
    expect(conjugate('達する', 'たっする', 3, 'potential')).toBeNull()
    expect(word('達する', 'たっする', 3, 'nai')).toBe('達しない')
    expect(word('勉強する', 'べんきょうする', 3, 'potential')).toBe('勉強できる')
  })

  it('〜ずる verbs conjugate like 〜じる, but keep ず on the dictionary-form stem', () =>
    checkAll('応ずる', 'おうずる', 2, [
      w('応じます', 'おうじます'),
      w('応ずる', 'おうずる'),
      w('応じない', 'おうじない'),
      w('応じなかった', 'おうじなかった'),
      w('応じて', 'おうじて'),
      w('応じた', 'おうじた'),
      w('応じられる', 'おうじられる'),
      w('応じよう', 'おうじよう'),
      w('応ずれば', 'おうずれば'),
      w('応じたら', 'おうじたら'),
      w('応じろ', 'おうじろ'),
      w('応ずるな', 'おうずるな'),
      w('応じられる', 'おうじられる'),
      w('応じさせる', 'おうじさせる'),
      w('応じさせられる', 'おうじさせられる'),
    ]))

  it('marks the 〜ずる forms and offers the 〜じる and written alternatives', () => {
    expect(conjugate('信ずる', 'しんずる', 2, 'nai')).toMatchObject({ word: '信じない', exception: 'zuru' })
    expect(conjugate('信ずる', 'しんずる', 2, 'ba')?.alt).toEqual([{ word: '信じれば', reading: 'しんじれば' }])
    expect(conjugate('重んずる', 'おもんずる', 2, 'imperative')?.alt).toEqual([{ word: '重んぜよ', reading: 'おもんぜよ' }])
    expect(conjugate('信ずる', 'しんずる', 2, 'dict')?.exception).toBeUndefined()
    // 〜ずる in a Group 1 verb is regular.
    expect(word('引きずる', 'ひきずる', 1, 'nai')).toBe('引きずらない')
  })
})

describe('て / た sound changes (Group 1)', () => {
  const cases: [string, string, string, string][] = [
    ['会う', 'あう', '会って', '会った'],
    ['持つ', 'もつ', '持って', '持った'],
    ['乗る', 'のる', '乗って', '乗った'],
    ['飲む', 'のむ', '飲んで', '飲んだ'],
    ['呼ぶ', 'よぶ', '呼んで', '呼んだ'],
    ['死ぬ', 'しぬ', '死んで', '死んだ'],
    ['聞く', 'きく', '聞いて', '聞いた'],
    ['脱ぐ', 'ぬぐ', '脱いで', '脱いだ'],
    ['貸す', 'かす', '貸して', '貸した'],
  ]
  for (const [dict, reading, te, ta] of cases) {
    it(`${dict} → ${te} / ${ta}`, () => {
      expect(word(dict, reading, 1, 'te')).toBe(te)
      expect(word(dict, reading, 1, 'ta')).toBe(ta)
      expect(word(dict, reading, 1, 'tara')).toBe(`${ta}ら`)
    })
  }
})

describe('exceptions', () => {
  it('行く → 行って / 行った (not 行いて)', () => {
    expect(conjugate('行く', 'いく', 1, 'te')).toEqual({ word: '行って', reading: 'いって', alt: [], exception: 'iku' })
    expect(conjugate('行く', 'いく', 1, 'ta')).toEqual({ word: '行った', reading: 'いった', alt: [], exception: 'iku' })
    expect(conjugate('行く', 'いく', 1, 'tara')).toMatchObject({ word: '行ったら', reading: 'いったら', exception: 'iku' })
    expect(conjugate('いく', 'いく', 1, 'te')).toMatchObject({ word: 'いって', reading: 'いって' })
    expect(conjugate('持って行く', 'もっていく', 1, 'te')).toMatchObject({ word: '持って行って', reading: 'もっていって' })
    expect(conjugate('行く', 'ゆく', 1, 'te')).toMatchObject({ word: '行って', reading: 'いって' })
  })

  it('行く is regular everywhere else', () => {
    expect(conjugate('行く', 'いく', 1, 'masu')).toEqual({ word: '行きます', reading: 'いきます', alt: [] })
    expect(word('行く', 'いく', 1, 'nai')).toBe('行かない')
    expect(word('行く', 'いく', 1, 'potential')).toBe('行ける')
    expect(word('行く', 'いく', 1, 'volitional')).toBe('行こう')
  })

  it('other 〜く verbs keep いて', () => {
    for (const [dict, reading, te] of [['歩く', 'あるく', '歩いて'], ['引く', 'ひく', '引いて'], ['置く', 'おく', '置いて'], ['着く', 'つく', '着いて']]) {
      expect(conjugate(dict, reading, 1, 'te')).toEqual({ word: te, reading: reading.slice(0, -1) + 'いて', alt: [] })
    }
  })

  it('問う → 問うて / 問うた (not 問って)', () => {
    expect(conjugate('問う', 'とう', 1, 'te')).toEqual({ word: '問うて', reading: 'とうて', alt: [], exception: 'tou' })
    expect(conjugate('問う', 'とう', 1, 'ta')).toEqual({ word: '問うた', reading: 'とうた', alt: [], exception: 'tou' })
    expect(conjugate('問う', 'とう', 1, 'tara')).toMatchObject({ word: '問うたら', reading: 'とうたら' })
    expect(conjugate('請う', 'こう', 1, 'te')).toMatchObject({ word: '請うて', exception: 'tou' })
    expect(word('問う', 'とう', 1, 'masu')).toBe('問います')
    expect(word('問う', 'とう', 1, 'nai')).toBe('問わない')
    // ordinary 〜う verbs are untouched
    expect(conjugate('買う', 'かう', 1, 'te')?.exception).toBeUndefined()
  })

  it('ある → ない / なかった', () => {
    expect(conjugate('ある', 'ある', 1, 'nai')).toEqual({ word: 'ない', reading: 'ない', alt: [], exception: 'aru' })
    expect(conjugate('ある', 'ある', 1, 'nakatta')).toEqual({ word: 'なかった', reading: 'なかった', alt: [], exception: 'aru' })
    expect(word('ある', 'ある', 1, 'masu')).toBe('あります')
    expect(word('ある', 'ある', 1, 'te')).toBe('あって')
    expect(word('ある', 'ある', 1, 'ta')).toBe('あった')
    expect(word('ある', 'ある', 1, 'ba')).toBe('あれば')
  })

  it('ある has no potential, passive or causative', () => {
    for (const form of ['potential', 'passive', 'causative', 'causativePassive'] as VerbForm[]) {
      expect(conjugate('ある', 'ある', 1, form)).toBeNull()
    }
    expect(conjugateAll('ある', 'ある', 1).map((x) => x.form)).not.toContain('potential')
  })

  it('honorific verbs: り becomes い before ます', () => {
    const cases: [string, string, string, string][] = [
      ['いらっしゃる', 'いらっしゃる', 'いらっしゃいます', 'いらっしゃい'],
      ['くださる', 'くださる', 'くださいます', 'ください'],
      ['下さる', 'くださる', '下さいます', '下さい'],
      ['なさる', 'なさる', 'なさいます', 'なさい'],
      ['おっしゃる', 'おっしゃる', 'おっしゃいます', 'おっしゃい'],
    ]
    for (const [dict, reading, masu, imperative] of cases) {
      expect(conjugate(dict, reading, 1, 'masu')).toMatchObject({ word: masu, exception: 'honorific' })
      expect(conjugate(dict, reading, 1, 'imperative')).toMatchObject({ word: imperative, exception: 'honorific' })
    }
    expect(conjugate('ござる', 'ござる', 1, 'masu')).toMatchObject({ word: 'ございます', exception: 'honorific' })
    expect(conjugate('ござる', 'ござる', 1, 'imperative')).toBeNull()
  })

  it('honorific verbs are regular in the other forms', () => {
    expect(conjugate('いらっしゃる', 'いらっしゃる', 1, 'te')).toEqual({ word: 'いらっしゃって', reading: 'いらっしゃって', alt: [] })
    expect(word('くださる', 'くださる', 1, 'nai')).toBe('くださらない')
    expect(word('なさる', 'なさる', 1, 'ta')).toBe('なさった')
    expect(word('おっしゃる', 'おっしゃる', 1, 'ba')).toBe('おっしゃれば')
  })

  it('くれる → くれ in the imperative', () => {
    expect(conjugate('くれる', 'くれる', 2, 'imperative')).toEqual({ word: 'くれ', reading: 'くれ', alt: [], exception: 'kureru' })
    expect(word('暮れる', 'くれる', 2, 'imperative')).toBe('暮れろ')
    expect(word('くれる', 'くれる', 2, 'te')).toBe('くれて')
  })
})

describe('Group 1 verbs that look like Group 2', () => {
  const lookalikes: [string, string, string, string, string][] = [
    ['帰る', 'かえる', '帰ります', '帰って', '帰らない'],
    ['入る', 'はいる', '入ります', '入って', '入らない'],
    ['走る', 'はしる', '走ります', '走って', '走らない'],
    ['知る', 'しる', '知ります', '知って', '知らない'],
    ['切る', 'きる', '切ります', '切って', '切らない'],
    ['要る', 'いる', '要ります', '要って', '要らない'],
    ['減る', 'へる', '減ります', '減って', '減らない'],
    ['喋る', 'しゃべる', '喋ります', '喋って', '喋らない'],
    ['滑る', 'すべる', '滑ります', '滑って', '滑らない'],
    ['限る', 'かぎる', '限ります', '限って', '限らない'],
    ['握る', 'にぎる', '握ります', '握って', '握らない'],
    ['蹴る', 'ける', '蹴ります', '蹴って', '蹴らない'],
    ['焦る', 'あせる', '焦ります', '焦って', '焦らない'],
  ]
  for (const [dict, reading, masu, te, nai] of lookalikes) {
    it(`${dict} conjugates as Group 1`, () => {
      expect(looksIchidan(reading)).toBe(true)
      expect(word(dict, reading, 1, 'masu')).toBe(masu)
      expect(word(dict, reading, 1, 'te')).toBe(te)
      expect(word(dict, reading, 1, 'nai')).toBe(nai)
      expect(word(dict, reading, 1, 'potential')).toBe(dict.slice(0, -1) + 'れる')
    })
  }

  it('the same sound in the two groups gives different forms', () => {
    expect(word('切る', 'きる', 1, 'masu')).toBe('切ります')
    expect(word('着る', 'きる', 2, 'masu')).toBe('着ます')
    expect(word('帰る', 'かえる', 1, 'te')).toBe('帰って')
    expect(word('変える', 'かえる', 2, 'te')).toBe('変えて')
    expect(word('要る', 'いる', 1, 'nai')).toBe('要らない')
    expect(word('いる', 'いる', 2, 'nai')).toBe('いない')
  })

  it('looksIchidan only fires on い-row / え-row + る', () => {
    for (const r of ['たべる', 'みる', 'おきる', 'ねる', 'かえる', 'はしる']) expect(looksIchidan(r)).toBe(true)
    for (const r of ['つくる', 'のる', 'わかる', 'とる', 'かく', 'する', 'る']) expect(looksIchidan(r)).toBe(false)
  })
})

describe('い-adjectives', () => {
  it('every form', () => {
    expect(conjugateAll('高い', 'たかい', 'i').map((x) => [x.form, x.result.word, x.result.reading])).toEqual([
      ['present', '高い', 'たかい'],
      ['past', '高かった', 'たかかった'],
      ['negative', '高くない', 'たかくない'],
      ['pastNegative', '高くなかった', 'たかくなかった'],
      ['te', '高くて', 'たかくて'],
      ['adverb', '高く', 'たかく'],
    ])
  })

  it('いい conjugates from よい', () => {
    expect(conjugate('いい', 'いい', 'i', 'present')).toEqual({ word: 'いい', reading: 'いい', alt: [{ word: 'よい', reading: 'よい' }] })
    expect(conjugate('いい', 'いい', 'i', 'past')).toEqual({ word: 'よかった', reading: 'よかった', alt: [], exception: 'ii' })
    expect(word('いい', 'いい', 'i', 'negative')).toBe('よくない')
    expect(word('いい', 'いい', 'i', 'pastNegative')).toBe('よくなかった')
    expect(word('いい', 'いい', 'i', 'te')).toBe('よくて')
    expect(word('いい', 'いい', 'i', 'adverb')).toBe('よく')
  })

  it('いい compounds and 良い follow the same pattern', () => {
    expect(word('かっこいい', 'かっこいい', 'i', 'past')).toBe('かっこよかった')
    expect(conjugate('気持ちいい', 'きもちいい', 'i', 'negative')).toMatchObject({ word: '気持ちよくない', reading: 'きもちよくない' })
    expect(conjugate('良い', 'いい', 'i', 'past')).toMatchObject({ word: '良かった', reading: 'よかった', exception: 'ii' })
    expect(conjugate('良い', 'よい', 'i', 'past')).toEqual({ word: '良かった', reading: 'よかった', alt: [] })
  })

  it('かわいい and other 〜しい / 〜ない adjectives are regular', () => {
    expect(conjugate('かわいい', 'かわいい', 'i', 'past')).toEqual({ word: 'かわいかった', reading: 'かわいかった', alt: [] })
    expect(word('可愛い', 'かわいい', 'i', 'negative')).toBe('可愛くない')
    expect(word('大きい', 'おおきい', 'i', 'past')).toBe('大きかった')
    expect(word('おいしい', 'おいしい', 'i', 'te')).toBe('おいしくて')
    expect(word('つまらない', 'つまらない', 'i', 'past')).toBe('つまらなかった')
    expect(word('ない', 'ない', 'i', 'past')).toBe('なかった')
  })

  it('returns null for a word that does not end in い', () => {
    expect(conjugate('静か', 'しずか', 'i', 'past')).toBeNull()
  })
})

describe('な-adjectives', () => {
  it('every form', () => {
    expect(conjugateAll('静か', 'しずか', 'na').map((x) => [x.form, x.result.word, x.result.reading])).toEqual([
      ['present', '静かだ', 'しずかだ'],
      ['past', '静かだった', 'しずかだった'],
      ['negative', '静かじゃない', 'しずかじゃない'],
      ['pastNegative', '静かじゃなかった', 'しずかじゃなかった'],
      ['te', '静かで', 'しずかで'],
      ['adverb', '静かに', 'しずかに'],
    ])
  })

  it('accepts ではない for the negative', () => {
    expect(conjugate('元気', 'げんき', 'na', 'negative')?.alt).toEqual([{ word: '元気ではない', reading: 'げんきではない' }])
    expect(conjugate('元気', 'げんき', 'na', 'pastNegative')?.alt).toEqual([{ word: '元気ではなかった', reading: 'げんきではなかった' }])
  })

  it('な-adjectives that end in い stay な-adjectives', () => {
    expect(word('きれい', 'きれい', 'na', 'past')).toBe('きれいだった')
    expect(word('嫌い', 'きらい', 'na', 'negative')).toBe('嫌いじゃない')
    expect(word('有名', 'ゆうめい', 'na', 'adverb')).toBe('有名に')
  })
})

describe('noun + だ', () => {
  it('every form', () => {
    expect(conjugateAll('学生', 'がくせい', 'noun').map((x) => [x.form, x.result.word, x.result.reading])).toEqual([
      ['present', '学生だ', 'がくせいだ'],
      ['past', '学生だった', 'がくせいだった'],
      ['negative', '学生じゃない', 'がくせいじゃない'],
      ['pastNegative', '学生じゃなかった', 'がくせいじゃなかった'],
      ['te', '学生で', 'がくせいで'],
    ])
  })

  it('accepts ではない and has no adverb form', () => {
    expect(conjugate('雨', 'あめ', 'noun', 'negative')?.alt).toEqual([{ word: '雨ではない', reading: 'あめではない' }])
    expect(conjugate('雨', 'あめ', 'noun', 'adverb')).toBeNull()
    expect(conjugate('雨', 'あめ', 'noun', 'masu')).toBeNull()
    expect(formsFor('noun')).toEqual(['present', 'past', 'negative', 'pastNegative', 'te'])
  })
})

describe('forms that do not apply', () => {
  it('verbs have no adjective-only forms and adjectives no verb forms', () => {
    expect(conjugate('書く', 'かく', 1, 'adverb')).toBeNull()
    expect(conjugate('食べる', 'たべる', 2, 'present')).toBeNull()
    expect(conjugate('する', 'する', 3, 'pastNegative')).toBeNull()
    expect(conjugate('高い', 'たかい', 'i', 'masu')).toBeNull()
    expect(conjugate('静か', 'しずか', 'na', 'potential')).toBeNull()
  })

  it('conjugateAll lists every form once', () => {
    expect(conjugateAll('書く', 'かく', 1).map((x) => x.form)).toEqual([...VERB_FORMS])
    expect(conjugateAll('食べる', 'たべる', 2)).toHaveLength(15)
    expect(conjugateAll('来る', 'くる', 3)).toHaveLength(15)
    expect(conjugateAll('高い', 'たかい', 'i').map((x) => x.form)).toEqual([...ADJ_FORMS])
  })
})
