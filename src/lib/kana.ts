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
    .replace(/[\s　〜~・。、.,!?！？]/g, '')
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

/** A long-vowel mark written out as the vowel it stands for: ローマ → ろおま (also ろうま, せえる → せいる). */
function longVowelForms(s: string): string[] {
  const chars = [...s]
  let forms = ['']
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    if (ch !== 'ー' && ch !== '-' && ch !== '－') {
      forms = forms.map((f) => f + ch)
      continue
    }
    const prev = chars[i - 1] ?? ''
    const vowel = VOWEL_OF.find(([set]) => set.includes(prev))?.[1]
    if (!vowel) forms = forms.map((f) => f + ch)
    else {
      const more = vowel === 'え' ? ['え', 'い'] : vowel === 'お' ? ['お', 'う'] : [vowel]
      forms = forms.flatMap((f) => more.map((m) => f + m))
    }
  }
  return forms
}

/**
 * Is the typed text a correct reading?
 * Accepts hiragana, katakana or romaji (converted with wanakana), and also the
 * word itself typed with a Japanese keyboard. The site's own romaji of the reading is accepted too
 * (katazukeru for かたづける, netchuu for ねっちゅう, kinyoubi for きんようび), as is a long vowel
 * typed out (roomaji for ローマじ).
 */
export function checkReading(input: string, reading: string, alsoAccept: string[] = []): boolean {
  const typed = normalizeKana(input)
  if (!typed) return false
  const want = normalizeKana(reading)
  if (typed === want) return true
  if (alsoAccept.some((a) => normalizeKana(a) === typed)) return true
  // The learner may have copied the romaji shown on the site: it spells づ and ぢ as zu / ji and ん before a vowel without '.
  const shown = toRomaji(reading.replace(/〜/g, ''))
  if (typed === normalizeKana(shown) || typed === normalizeKana(shown.replace(/'/g, ''))) return true
  const typedForms = longVowelForms(typed)
  return longVowelForms(want).some((f) => typedForms.includes(f))
}

export function romaji(reading: string): string {
  return toRomaji(reading.replace(/〜/g, ''))
}
