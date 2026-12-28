import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { allSpoken } from '../scripts/lib/spoken.ts'
import { kanaList } from '../src/lib/kanaChart.ts'
import { kanaListenQuestion } from '../src/lib/kanaDrill.ts'
import { parseFurigana } from '../src/lib/furigana.ts'
import { heardNumbers, NUMBER_KINDS, numberQuestion } from '../src/lib/practiceGen.ts'
import { transcript } from '../src/lib/reading.ts'
import { hash53, packTakes, recordingFile, recordingKey, takeFinder } from '../src/lib/recordings.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { heard } from '../src/lib/spoken.ts'
import { clipLines } from '../src/components/listening.tsx'
import type { Speaker } from '../src/data/schema.ts'

const spoken = allSpoken()
const listed = new Set(spoken.map((s) => recordingKey(s.markup, s.speaker)))
const has = (markup: string, speaker: Speaker = 'N') => listed.has(recordingKey(markup, speaker))
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))

describe('the files of the recordings', () => {
  test('a name depends on the speaker, the text and its reading, and never changes', () => {
    // These files are published: another name would leave every recording behind.
    expect(recordingFile('{箸|はし}', 'N')).toBe('b/0tun1lkwalb.mp3')
    expect(recordingFile('{橋|はし}', 'N')).toBe('i/1lbll6oopzi.mp3')
    expect(hash53('')).toBe(hash53(''))
    // The furigana may be cut in other places: it is the same sound.
    expect(recordingFile('お{母|かあ}さん', 'F')).toBe(recordingFile('{お母さん|おかあさん}', 'F'))
    const names = [recordingFile('{今日|きょう}', 'N'), recordingFile('{今日|こんにち}', 'N'), recordingFile('{今日|きょう}', 'M'), recordingFile('{今日|きょう}', 'N', 2)]
    expect(new Set(names).size).toBe(4)
    for (const n of names) expect(n).toMatch(/^(\w)\/\w{10}\1\.mp3$/)
  })

  test('no two texts share a file, and no file is left over', () => {
    const retakes = read('src/data/retakes.json')
    const byFile = new Map(spoken.map((s) => [recordingFile(s.markup, s.speaker, retakes[recordingKey(s.markup, s.speaker)]), recordingKey(s.markup, s.speaker)]))
    expect(byFile.size).toBe(listed.size)
    const files = existsSync('audio') ? readdirSync('audio').flatMap((d) => readdirSync(`audio/${d}`).map((f) => `${d}/${f}`)) : []
    expect(files.filter((f) => f.endsWith('.mp3') && !byFile.has(f))).toEqual([])
  })

  test('a new take and a melody of its own belong to a text we have', () => {
    const retakes = read('src/data/retakes.json') as Record<string, number>
    const melodies = read('content/audio/melodies.json') as Record<string, string>
    expect(Object.keys(retakes).filter((k) => !listed.has(k))).toEqual([])
    expect(Object.keys(melodies).filter((k) => !listed.has(k))).toEqual([])
    expect(Object.values(retakes).filter((n) => !Number.isInteger(n) || n < 2)).toEqual([])
    // The site carries the list in a short form: it says the same for every text.
    const take = takeFinder(packTakes(retakes))
    expect([...listed].filter((k) => take(k) !== (retakes[k] ?? 1))).toEqual([])
    // The words that were said with a rise instead of a fall have a new file, so no phone keeps the old one.
    for (const [w, r] of [['駅', 'えき'], ['秋', 'あき'], ['席', 'せき'], ['元気', 'げんき'], ['天気', 'てんき'], ['電気', 'でんき'], ['荷物', 'にもつ'], ['涙', 'なみだ']]) expect(retakes[`N|${w}|${r}`]).toBeGreaterThan(1)
  })

  test('a corrected reading says what our furigana says', () => {
    const corrections = read('content/audio/corrections.json') as Record<string, string>
    const vowel = (c: string) => 'アイウエオ'.split('').find((_, i) => ['アカサタナハマヤラワガザダバパァャヮ', 'イキシチニヒミリギジヂビピィ', 'ウクスツヌフムユルグズヅブプゥュヴ', 'エケセテネヘメレゲゼデベペェ', 'オコソトノホモヨロヲゴゾドボポォョ'][i].includes(c))
    // One spelling for what sounds the same: ー, オウ and オオ, エイ and エエ; the particles は and へ.
    const plain = (s: string) => {
      let out = ''
      for (const c of [...s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)).replace(/[^ァ-ヴー]/g, '').replace(/ヲ/g, 'オ').replace(/ヅ/g, 'ズ').replace(/ヂ/g, 'ジ').replace(/ハ/g, 'ワ').replace(/ヘ/g, 'エ')]) {
        const v = vowel(out.at(-1) ?? '')
        out += c === 'ー' ? (v ?? c) : (c === 'ウ' && v === 'オ') || (c === 'イ' && v === 'エ') ? v : c
      }
      // (言う is said ユウ.)
      return out.replace(/イウ/g, 'ユウ')
    }
    const wrong = Object.entries(corrections).filter(([markup, said]) => {
      // (Figures, letters and × are not spelled out in the furigana.)
      if (/[0-9０-９×]/.test(markup) || parseFurigana(markup).some((s) => s.rt === undefined && /[A-Za-zＡ-Ｚ]/.test(s.base))) return false
      return plain(said) !== plain(parseFurigana(markup).map((s) => s.rt ?? s.base).join(''))
    })
    expect(wrong).toEqual([])
    expect(Object.keys(corrections).length).toBeGreaterThan(2000)
    // 箸 and 橋, 雨 and 飴: the melody that the chapter about it draws.
    expect([corrections['{箸|はし}'], corrections['{橋|はし}'], corrections['{雨|あめ}'], corrections['{飴|あめ}']]).toEqual(["ハ'シ", "ハシ'", "ア'メ", "アメ'"])
  })
})

describe('what is played has a recording', () => {
  test('the lines of a listening clip are the lines that were recorded', () => {
    for (const level of ['n5', 'n4', 'n3', 'n2', 'n1'])
      for (const it of read(`src/data/listening/${level}.json`).items) {
        const lines = clipLines({ id: it.id, format: it.format, setup: it.setup, question: it.question, script: it.script, spokenOptions: transcript(it).length > it.script.length + 3 } as never, it.options)
        for (const l of lines) expect(has(l.ja, l.speaker), `${it.id} ${l.speaker} ${l.ja}`).toBe(true)
      }
  })

  test('every kana and every number that is asked by ear', () => {
    const rng = mulberry32(7)
    for (const script of ['hiragana', 'katakana'] as const) {
      const all = kanaList(script)
      for (const k of all) expect(has(heard(kanaListenQuestion(k, all, rng))), k.char).toBe(true)
    }
    for (const level of ['N5', 'N4', 'N3', 'N2', 'N1'] as const)
      for (const kind of NUMBER_KINDS) {
        const values = heardNumbers(kind, level)
        expect(new Set(values.map((v) => v.spoken)).size).toBeGreaterThan(110)
        for (let i = 0; i < 60; i++) expect(has(heard(numberQuestion(kind, level, rng)))).toBe(true)
      }
    // Later levels reach 万 and 億 is left out; N5 stays below ten thousand, prices below that too.
    expect(Math.max(...heardNumbers('number', 'N5').map((n) => n.digits[0]))).toBeLessThan(10_000)
    expect(Math.max(...heardNumbers('number', 'N3').map((n) => n.digits[0]))).toBeGreaterThan(10_000_000)
  })
})
