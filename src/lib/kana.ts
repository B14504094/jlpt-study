import { toHiragana, toRomaji } from 'wanakana'

/**
 * Normalise a typed answer or a reading for comparison:
 * romaji and katakana become hiragana; spaces, wave dashes and punctuation are dropped.
 */
export function normalizeKana(input: string): string {
  const cleaned = input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    // Phone keyboards turn ' into ’: it is still the n separator (kin’en → きんえん).
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/[\s　〜~・。、.,!?！？​-‍⁠﻿]/g, '')
  // The apostrophe stays until after conversion: it separates ん from a vowel (kin'en → きんえん).
  // A Japanese IME wants a doubled n for a final ん (honn → ほん): at the end of the answer nn means one ん.
  return toHiragana(cleaned.replace(/nn$/, 'n'), { convertLongVowelMark: false }).replace(/'/g, '')
}

const VOWEL_OF: [string, string][] = [
  ['あかさたなはまやらわがざだばぱぁゃゎ', 'あ'],
  ['いきしちにひみりぎじぢびぴぃ', 'い'],
  ['うくすつぬふむゆるぐずづぶぷぅゅ', 'う'],
  ['えけせてねへめれげぜでべぺぇ', 'え'],
  ['おこそとのほもよろをごぞどぼぽぉょ', 'お'],
]

/**
 * What each character may be spelled as, with a long-vowel mark written out as the vowel it stands for:
 * ローマ → ろ[おう]ま, セール → せ[えい]る. Kept per position (not as a list of whole spellings, which doubles
 * with every mark and froze the page on a long typed answer).
 */
function longVowelSpellings(s: string): string[][] {
  const chars = [...s]
  return chars.map((ch, i) => {
    if (ch !== 'ー' && ch !== '-' && ch !== '－') return [ch]
    const prev = chars[i - 1] ?? ''
    const vowel = VOWEL_OF.find(([set]) => set.includes(prev))?.[1]
    if (!vowel) return [ch]
    return vowel === 'え' ? ['え', 'い'] : vowel === 'お' ? ['お', 'う'] : [vowel]
  })
}

/** Can the two texts be spelled the same once long-vowel marks are written out? */
function sameWithLongVowels(a: string, b: string): boolean {
  const x = longVowelSpellings(a)
  const y = longVowelSpellings(b)
  return x.length === y.length && x.every((opts, i) => opts.some((o) => y[i].includes(o)))
}

/**
 * Is the typed text a correct reading?
 * Accepts hiragana, katakana or romaji (converted with wanakana), and also the
 * word itself typed with a Japanese keyboard. The site's own romaji of the reading is accepted too
 * (katazukeru for かたづける, netchuu for ねっちゅう, kinyoubi for きんようび), as is a long vowel
 * typed out (roomaji for ローマじ).
 */
export function checkReading(input: string, reading: string, alsoAccept: string[] = []): boolean {
  // Romaji takes at most 4 letters a kana: anything far longer is wrong, and converting it would stall the page.
  if (input.length > 4 * Math.max(reading.length, ...alsoAccept.map((a) => a.length)) + 40) return false
  const typed = normalizeKana(input)
  if (!typed) return false
  const want = normalizeKana(reading)
  if (typed === want) return true
  if (alsoAccept.some((a) => normalizeKana(a) === typed)) return true
  // The learner may have copied the romaji shown on the site: it spells づ and ぢ as zu / ji.
  const shown = romaji(reading)
  if (typed === normalizeKana(shown)) return true
  // Romaji typed without the ' after ん (kinen for kin'en) is accepted only as romaji: its kana (きねん) is another word (記念).
  if (/^[\x20-\x7e]+$/.test(input.trim()) && typed === normalizeKana(shown.replace(/'/g, ''))) return true
  return sameWithLongVowels(typed, want)
}

/** Small-kana sounds of loanwords that wanakana splits in two (ファン → fuan, パーティー → paateii). */
const LOAN_SOUNDS: Record<string, string> = {
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', ふゅ: 'fyu',
  てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du', てゅ: 'tyu', でゅ: 'dyu',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', ゔ: 'vu',
}
const LOAN_RE = /(っ?)(ふ[ぁぃぇぉゅ]|て[ぃゅ]|で[ぃゅ]|[とど]ぅ|う[ぃぇぉ]|ゔ[ぁぃぇぉ]?)(ー*)/g

const PARTICLE_ROMAJI: Record<string, string> = { は: 'wa', へ: 'e', を: 'o' }

/**
 * Hepburn romaji of a reading, as shown on the site. `particles` are the positions in `reading` of a
 * は / へ / を said as a particle (src/data/particles.json): こんにちは → konnichiwa, 気を付ける → kiotsukeru.
 * Without them every kana is written as it is spelled, as answer checking and the kana charts need (は → ha).
 */
export function romaji(reading: string, particles: readonly number[] = []): string {
  let out = ''
  let last = 0
  for (const at of particles) {
    const said = PARTICLE_ROMAJI[reading[at]]
    if (!said || at < last) continue
    const before = spelledRomaji(reading.slice(last, at))
    // ほんを → hon'o, not hono
    out += before + (/n$/.test(before) && /^[aeiou]/.test(said) ? "'" : '') + said
    last = at + 1
  }
  return out + spelledRomaji(reading.slice(last))
}

function spelledRomaji(reading: string): string {
  const text = reading.replace(/〜/g, '')
  // Katakana → hiragana is one character for one, so positions in `hira` are positions in `text`.
  const hira = toHiragana(text, { passRomaji: true, convertLongVowelMark: false })
  if (hira.length !== text.length) return toRomaji(text)
  let out = ''
  let last = 0
  for (const m of hira.matchAll(LOAN_RE)) {
    const [whole, tsu, sound, marks] = m
    out += toRomaji(text.slice(last, m.index))
    const latin = LOAN_SOUNDS[sound]
    out += (tsu ? latin[0] : '') + latin + latin.slice(-1).repeat(marks.length)
    last = m.index + whole.length
  }
  return out + toRomaji(text.slice(last))
}
