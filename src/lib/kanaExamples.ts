import type { KanaGroup } from '../data/schema.ts'

/** Katakana example words for the katakana chart, for groups whose notes have none (or too few). */
export interface KanaExample {
  ja: string
  en: string
  zhHant: string
}

const WORDS: Record<string, KanaExample> = {
  camera: { ja: 'カメラ', en: 'camera', zhHant: '相機' },
  cake: { ja: 'ケーキ', en: 'cake', zhHant: '蛋糕' },
  bus: { ja: 'バス', en: 'bus', zhHant: '公車' },
  glass: { ja: 'ガラス', en: 'glass (material)', zhHant: '玻璃' },
  pen: { ja: 'ペン', en: 'pen', zhHant: '筆' },
  post: { ja: 'ポスト', en: 'mailbox', zhHant: '郵筒' },
  shirt: { ja: 'シャツ', en: 'shirt', zhHant: '襯衫' },
  juice: { ja: 'ジュース', en: 'juice', zhHant: '果汁' },
  bed: { ja: 'ベッド', en: 'bed', zhHant: '床' },
}

export const KATAKANA_EXTRA: Partial<Record<KanaGroup, KanaExample[]>> = {
  seion: [WORDS.camera, WORDS.cake],
  dakuon: [WORDS.bus, WORDS.glass],
  handakuon: [WORDS.pen, WORDS.post],
  yoon: [WORDS.shirt, WORDS.juice],
  sokuon: [WORDS.bed],
}

const KATAKANA_LETTER = /[ァ-ヶ]/

/** The example words of a group that suit the script being shown: no hiragana-only words under the katakana chart. */
export function examplesFor(group: KanaGroup, examples: readonly KanaExample[], script: 'hiragana' | 'katakana'): KanaExample[] {
  const isKatakana = (e: { ja: string }) => KATAKANA_LETTER.test(e.ja) && !/[ぁ-ゖ]/.test(e.ja)
  if (script === 'hiragana') return examples.filter((e) => !KATAKANA_LETTER.test(e.ja))
  const own = examples.filter(isKatakana)
  const seen = new Set(own.map((e) => e.ja))
  return [...own, ...(KATAKANA_EXTRA[group] ?? []).filter((e) => !seen.has(e.ja))]
}

