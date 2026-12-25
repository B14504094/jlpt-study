import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFurigana, stripFurigana } from '../src/lib/furigana.ts'
import { bestCols, isShort, lineBreaks, PHONE_COLS, phrases, rowsOf, WORD_COLS, type Cell } from '../src/lib/squares.ts'
import { taiwanForm } from '../src/lib/taiwanForms.ts'

const row = (r: Cell[]) => r.map((c) => (c.blank === undefined ? c.ch : '□') + (c.hang ?? '')).join('')
const laid = (text: string, cols: number, blank = 0) => rowsOf(phrases(parseFurigana(text), blank), cols).map(row)
const cut = (text: string) => [...text].map((c, i) => (lineBreaks(text).has(i) ? '|' : '') + c).join('')

/** Every example sentence of the course and every word it teaches. */
function course() {
  const sentences = new Set<string>()
  const words = new Set<string>()
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk)
    if (!x || typeof x !== 'object') return
    const o = x as Record<string, unknown>
    if (typeof o.word === 'string') words.add(o.word.replaceAll('〜', ''))
    if (typeof o.furigana === 'string') sentences.add(o.furigana)
    Object.values(o).forEach(walk)
  }
  for (const dir of ['content/vocab', 'content/grammar'])
    for (const f of readdirSync(dir, { recursive: true, encoding: 'utf-8' })) if (f.endsWith('.json')) walk(JSON.parse(readFileSync(join(dir, f), 'utf-8')))
  return { sentences: [...sentences], words: [...words] }
}
const { sentences, words } = course()
/** What stays the same when a word is conjugated: 召し上が of 召し上がる. */
const stems = words.filter((w) => /[一-鿿]/.test(w) && w.length > 2).map((w) => (/[ぁ-ん]$/.test(w) ? w.slice(0, -1) : w))

describe('squares', () => {
  it('breaks between phrases, with a closing mark in the last square rather than at the start of a row', () => {
    expect(laid('{教室|きょうしつ}に{学生|がくせい}がいます。', 8)).toEqual(['教室に', '学生がいます。'])
    expect(laid('{朝|あさ}はいつもパンを{食|た}べます。', 8)).toEqual(['朝はいつもパンを', '食べます。'])
    expect(laid('{父|ちち}は{料理|りょうり}が{上手|じょうず}です。', 5)).toEqual(['父は料理が', '上手です。'])
    expect(laid('{上手|じょうず}です。', 4)).toEqual(['上手です。'])
  })

  it('keeps the characters under one reading, and the blank, together', () => {
    for (const text of sentences.slice(0, 1500)) {
      for (const r of rowsOf(phrases(parseFurigana(text)), PHONE_COLS)) {
        const last = r.findLastIndex((c) => c.rt !== undefined)
        if (last >= 0 && r[last].span! <= PHONE_COLS) expect(last + r[last].span!, text).toBeLessThanOrEqual(r.length)
      }
    }
    expect(laid('{花子|はなこ}さんの（　）は{先生|せんせい}です。', 6, 4).some((r) => r.includes('□□□□'))).toBe(true)
  })

  it('writes every character once, in order, and never more than a row holds', () => {
    for (const text of sentences) {
      const rows = rowsOf(phrases(parseFurigana(text)), PHONE_COLS)
      expect(rows.map(row).join('')).toBe(stripFurigana(text).replace('（　）', '□'))
      for (const r of rows) expect(r.length, text).toBeLessThanOrEqual(PHONE_COLS)
    }
  })

  it('needs no fewer columns than fit and is short only within two rows of a phone', () => {
    const units = (t: string, blank = 0) => phrases(parseFurigana(t), blank)
    expect(bestCols(units('この{本|ほん}'), 8, 1)).toBe(3)
    expect(isShort(units('{私|わたし}（　）{学生|がくせい}です。', 1))).toBe(true)
    expect(isShort(units('この{計画|けいかく}が{成功|せいこう}したのは、{皆|みな}さんのおかげです。'))).toBe(false)
  })
})

describe('line breaks in running text', () => {
  it('fall between phrases, never before an ending, a particle or a counter', () => {
    expect(cut('寝坊したせいで、いつものバスに間に合いませんでした。')).toBe('寝坊したせいで、|いつもの|バスに|間に合いませんでした。')
    expect(cut('朝、電車が止まったため、会議に三十分遅れてしまいました。')).toBe('朝、|電車が|止まったため、|会議に|三十分|遅れてしまいました。')
    expect(cut('先生、何を召し上がりますか。')).toBe('先生、|何を|召し上がりますか。')
  })

  it('count the blank as the characters it stands for', () => {
    expect(cut('どれ（　）田中さんの辞書ですか。')).toBe('どれ|（　）田中さんの|辞書ですか。')
  })

  it('stay out of the words of the course in its own sentences', () => {
    const bad = new Set<string>()
    for (const s of sentences) {
      const text = stripFurigana(s)
      const places = lineBreaks(text)
      if (places.size === 0) continue
      for (const w of stems) {
        const at = text.indexOf(w)
        for (let i = at + 1; at >= 0 && i < at + w.length; i++) if (places.has(i)) bad.add(`${w}: ${text.slice(0, i)}|${text.slice(i)}`)
      }
    }
    // 142 without the rules in lib/squares.ts. A few are allowed: each browser and Node version has its own dictionary.
    expect(bad.size, [...bad].join('\n')).toBeLessThanOrEqual(5)
  })
})

describe('a narrow column', () => {
  const cutNarrow = (text: string) => [...text].map((c, i) => (lineBreaks(text, true).has(i) ? '|' : '') + c).join('')
  it('breaks a long phrase at its joints, and after a slash or a dot, never before one', () => {
    expect(cutNarrow('ここに書いてください。')).toBe('ここに|書いて|ください。')
    expect(cutNarrow('行きます／行きません')).toBe('行きます／|行きません')
    expect(cutNarrow('安い／安くない')).toBe('安い／|安くない')
    expect(cutNarrow('安全保障・社会保障')).toBe('安全保障・|社会保障')
    expect(cutNarrow('品質を保証する・保証書')).toBe('品質を|保証する・|保証書')
  })
  it('never cuts もらう, やる, 行かない or できません', () => {
    for (const text of ['友だちに手伝ってもらう。', '宿題をやる。', '今日は学校に行かない。', '漢字を読むことができません。', '早く帰らなくてはいけない。']) expect(cutNarrow(text)).not.toMatch(/も\|ら|や\|る|か\|な|で\|き|い\|け/)
  })
  it('allows every break of a wide line but the wrong ones', () => {
    expect(cutNarrow('兄は医者です。')).toBe(cut('兄は医者です。'))
  })
})

describe('Taiwan forms', () => {
  it('are those of the kanji of the course', () => {
    const wrong: string[] = []
    let n = 0
    for (const level of ['n5', 'n4', 'n3', 'n2', 'n1'])
      for (const k of (JSON.parse(readFileSync(`src/data/kanji/${level}.json`, 'utf-8')) as { kanji: { char: string; tw?: string }[] }).kanji) {
        if (k.tw) n += 1
        if (taiwanForm(k.char) !== (k.tw ?? k.char)) wrong.push(`${k.char} → ${taiwanForm(k.char)}, not ${k.tw ?? k.char}`)
      }
    expect(wrong).toEqual([])
    expect(n).toBeGreaterThan(300)
    expect(taiwanForm('覚えました')).toBe('覺えました')
  })
})

describe('a headword', () => {
  it('is in one row: it never breaks inside', () => {
    const broken = words.filter((w) => {
      const units = phrases(parseFurigana(w))
      return rowsOf(units, bestCols(units, WORD_COLS, 1)).length > 1
    })
    expect(broken).toEqual([])
  })
})
