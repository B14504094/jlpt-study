import { describe, expect, test } from 'vitest'
import { allSpoken } from '../scripts/lib/spoken.ts'
import { parseFurigana, readingOf } from '../src/lib/furigana.ts'
import { heard, readTwoWays, spokenText } from '../src/lib/spoken.ts'
import { cast, rankVoices, voiceGender, voiceLabel, type Voice } from '../src/lib/voices.ts'

const v = (name: string, localService = true, lang = 'ja-JP'): Voice => ({ name, lang, voiceURI: name, localService })
const HARUKA = v('Microsoft Haruka - Japanese (Japan)')
const ICHIRO = v('Microsoft Ichiro - Japanese (Japan)')
const NANAMI = v('Microsoft Nanami Online (Natural) - Japanese (Japan)', false)
const KEITA = v('Microsoft Keita Online (Natural) - Japanese (Japan)', false)
const GOOGLE = v('Google 日本語', false)
const names = (l: readonly Voice[]) => l.map(voiceLabel)

describe('which voice speaks', () => {
  test('natural and online voices come first, old ones of the device last, other languages never', () => {
    expect(names(rankVoices([HARUKA, v('Google US English', false, 'en-US'), GOOGLE, ICHIRO, NANAMI]))).toEqual(['Nanami Online (Natural)', 'Google 日本語', 'Haruka', 'Ichiro'])
    expect(names(rankVoices([v('Eddy (日本語（日本）)'), v('Kyoko'), v('Kyoko (Enhanced)'), v('O-ren (Premium)')]))).toEqual(['O-ren (Premium)', 'Kyoko (Enhanced)', 'Kyoko', 'Eddy (日本語（日本）)'])
    expect(rankVoices([v('Kyoko', true, 'ja_JP')])).toHaveLength(1)
  })

  test('without a network, or after it failed, an online voice gives way to one of the device', () => {
    expect(names(rankVoices([NANAMI, HARUKA], { online: false }))).toEqual(['Haruka'])
    expect(names(rankVoices([NANAMI, HARUKA], { failed: new Set([NANAMI.voiceURI]) }))).toEqual(['Haruka'])
  })

  test('a man speaks for the man and a woman for the woman when the device has both', () => {
    const c = cast(rankVoices([HARUKA, ICHIRO, NANAMI, KEITA]))!
    expect([c.F.voice, c.M.voice, c.F.pitch, c.M.pitch]).toEqual([NANAMI, KEITA, 1, 1])
    // Two men or two women in one conversation do not sound the same either.
    expect([c.F2.voice, c.M2.voice]).toEqual([HARUKA, ICHIRO])
    const two = cast(rankVoices([NANAMI, ICHIRO]))!
    expect([two.F.voice, two.M.voice]).toEqual([NANAMI, ICHIRO])
    expect([voiceGender(GOOGLE), voiceGender(v('Otoya')), voiceGender(v('Japanese Japan'))]).toEqual(['F', 'M', undefined])
  })

  test('with one voice the pitch changes only a little, and everybody has their own', () => {
    for (const list of [[HARUKA], [v('Japanese Japan')], [NANAMI, ICHIRO]]) {
      const parts = Object.values(cast(list)!)
      for (const p of parts) expect(p.pitch).toBeGreaterThanOrEqual(0.85)
      for (const p of parts) expect(p.pitch).toBeLessThanOrEqual(1.15)
    }
    expect(new Set(Object.values(cast([HARUKA])!).map((p) => p.pitch)).size).toBe(5)
    expect(cast([])).toBeUndefined()
  })
})

describe('what the voice is sent', () => {
  test('a word with two readings goes in kana, the others keep their kanji', () => {
    expect(spokenText('{今日|きょう}は{図書館|としょかん}へ{行|い}って、{勉強|べんきょう}しました。')).toBe('きょうは図書館へいって、勉強しました。')
    expect(spokenText('{一日|ついたち}に{人気|にんき}の{辛|から}い{料理|りょうり}を{食|た}べました。')).toBe('ついたちににんきのからい料理を食べました。')
    expect(spokenText('この{方|かた}は{何|なん}でも{上手|じょうず}ですね。')).toBe('このかたはなんでもじょうずですね。')
    expect(spokenText('{SNS|エスエヌエス}で{三本|さんぼん}の{動画|どうが}を{見|み}た。')).toBe('エスエヌエスでさんぼんの動画を見た。')
  })

  test('a word on its own goes in kana, without the marks that are only written', () => {
    expect(spokenText('{橋|はし}')).toBe('はし')
    expect(spokenText('〜{号室|ごうしつ}')).toBe('ごうしつ')
    expect(spokenText('{勉強|べんきょう}（する）')).toBe('べんきょうする')
  })

  test('a heard question says its word with furigana; one saved before says its kana', () => {
    expect(heard({ audio: 'はし', say: '{橋|はし}' })).toBe('{橋|はし}')
    expect(heard({ audio: '本', word: '{本|ほん}' })).toBe('{本|ほん}')
    expect(heard({ audio: 'はし' })).toBe('はし')
  })

  test('every word of the spoken sentences that is read in two ways there is in the list', () => {
    const readings = new Map<string, Set<string>>()
    const sentences = allSpoken().filter((s) => s.kind !== 'word')
    expect(sentences.length).toBeGreaterThan(14_000)
    for (const s of sentences) {
      const segs = parseFurigana(s.markup)
      segs.forEach((seg, i) => {
        if (seg.rt === undefined) return
        const next = segs[i + 1]?.rt === undefined ? (segs[i + 1]?.base[0] ?? '') : ''
        const key = `${seg.base} ${/[ぁ-ん]/.test(next) ? next : ''}`
        if (!readings.has(key)) readings.set(key, new Set())
        readings.get(key)!.add(readingOf(`{${seg.base}|${seg.rt}}`))
      })
    }
    const missing = [...readings].filter(([k, r]) => r.size > 1 && !readTwoWays(k.split(' ')[0])).map(([k, r]) => `${k}: ${[...r].join('/')}`)
    expect(missing).toEqual([])
  })
})
