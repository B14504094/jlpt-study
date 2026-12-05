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
    .replace(/[\s　〜~・。、.,!?！？’]/g, '')
  // The apostrophe stays until after conversion: it separates ん from a vowel (kin'en → きんえん).
  return toHiragana(cleaned, { convertLongVowelMark: false }).replace(/'/g, '')
}

/**
 * Is the typed text a correct reading?
 * Accepts hiragana, katakana or romaji (converted with wanakana), and also the
 * word itself typed with a Japanese keyboard.
 */
export function checkReading(input: string, reading: string, alsoAccept: string[] = []): boolean {
  const typed = normalizeKana(input)
  if (!typed) return false
  if (typed === normalizeKana(reading)) return true
  return alsoAccept.some((a) => normalizeKana(a) === typed)
}

export function romaji(reading: string): string {
  return toRomaji(reading.replace(/〜/g, ''))
}
