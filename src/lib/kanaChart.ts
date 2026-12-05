import { toKatakana } from 'wanakana'
import type { KanaGroup } from '../data/schema.ts'

/**
 * The kana charts, built in code: hiragana tables (katakana is derived) plus the
 * katakana-only combinations for loanwords.
 */

export type Script = 'hiragana' | 'katakana'

export interface KanaCell {
  /** Hiragana form (katakana is derived with `inScript`). Extended cells are katakana already. */
  kana: string
  /** Hepburn romaji, the answer for typing and recognition. */
  romaji: string
  /** Other spellings that are accepted when typing (を → o, ぢ → ji). */
  accept?: string[]
  /** Kana with the same sound, so a choice between them cannot be answered by ear (じ／ぢ, ず／づ). */
  sameSound?: string
}

export interface KanaRow {
  /** Consonant of the row (empty for the vowels). */
  label: string
  cells: (KanaCell | null)[]
}

export interface KanaTable {
  group: KanaGroup
  /** Column headings (vowels, or ya / yu / yo). */
  columns: string[]
  rows: KanaRow[]
  /** Only in one script (extended combinations exist in katakana only). */
  only?: Script
  /** Single symbols shown with examples instead of a table (っ, ー). */
  symbol?: boolean
}

const VOWELS = ['a', 'i', 'u', 'e', 'o']

function row(label: string, kana: string, romaji: (string | null)[]): KanaRow {
  const chars = [...kana]
  let k = 0
  return {
    label,
    cells: romaji.map((r) => (r === null ? null : { kana: chars[k++], romaji: r })),
  }
}

/** Rows of a 5-column table where every cell is consonant + vowel. */
function regular(label: string, kana: string, roots: string[] = VOWELS.map((v) => label + v)): KanaRow {
  return row(label, kana, roots)
}

const seion: KanaTable = {
  group: 'seion',
  columns: VOWELS,
  rows: [
    regular('', 'あいうえお', VOWELS),
    regular('k', 'かきくけこ'),
    regular('s', 'さしすせそ', ['sa', 'shi', 'su', 'se', 'so']),
    regular('t', 'たちつてと', ['ta', 'chi', 'tsu', 'te', 'to']),
    regular('n', 'なにぬねの'),
    regular('h', 'はひふへほ', ['ha', 'hi', 'fu', 'he', 'ho']),
    regular('m', 'まみむめも'),
    row('y', 'やゆよ', ['ya', null, 'yu', null, 'yo']),
    regular('r', 'らりるれろ'),
    row('w', 'わを', ['wa', null, null, null, 'wo']),
    row('n', 'ん', ['n', null, null, null, null]),
  ],
}
// を is read o; ん may be typed nn.
seion.rows[9].cells[4]!.accept = ['o']
seion.rows[10].cells[0]!.accept = ['nn']

const dakuon: KanaTable = {
  group: 'dakuon',
  columns: VOWELS,
  rows: [
    regular('g', 'がぎぐげご'),
    regular('z', 'ざじずぜぞ', ['za', 'ji', 'zu', 'ze', 'zo']),
    regular('d', 'だぢづでど', ['da', 'ji', 'zu', 'de', 'do']),
    regular('b', 'ばびぶべぼ'),
  ],
}
dakuon.rows[1].cells[1]!.sameSound = 'ぢ'
dakuon.rows[1].cells[2]!.sameSound = 'づ'
dakuon.rows[2].cells[1]!.sameSound = 'じ'
dakuon.rows[2].cells[1]!.accept = ['di']
dakuon.rows[2].cells[2]!.sameSound = 'ず'
dakuon.rows[2].cells[2]!.accept = ['du']

const handakuon: KanaTable = { group: 'handakuon', columns: VOWELS, rows: [regular('p', 'ぱぴぷぺぽ')] }

const YOON_ROWS: [string, string][] = [
  ['き', 'ky'],
  ['し', 'sh'],
  ['ち', 'ch'],
  ['に', 'ny'],
  ['ひ', 'hy'],
  ['み', 'my'],
  ['り', 'ry'],
  ['ぎ', 'gy'],
  ['じ', 'j'],
  ['び', 'by'],
  ['ぴ', 'py'],
]
const yoon: KanaTable = {
  group: 'yoon',
  columns: ['ya', 'yu', 'yo'],
  rows: YOON_ROWS.map(([base, root]) => ({
    label: root,
    cells: (['ゃ', 'ゅ', 'ょ'] as const).map((small, i) => ({ kana: base + small, romaji: root + ['a', 'u', 'o'][i] })),
  })),
}

const sokuon: KanaTable = { group: 'sokuon', columns: [''], rows: [{ label: '', cells: [{ kana: 'っ', romaji: '' }] }], symbol: true }
const choon: KanaTable = { group: 'choon', columns: [''], rows: [{ label: '', cells: [{ kana: 'ー', romaji: '' }] }], symbol: true, only: 'katakana' }

/** Katakana-only combinations for sounds in loanwords (two characters each). */
const EXTENDED_KANA: Record<string, string> = {
  fa: 'ファ', fi: 'フィ', fe: 'フェ', fo: 'フォ',
  va: 'ヴァ', vi: 'ヴィ', vu: 'ヴ', ve: 'ヴェ', vo: 'ヴォ',
  wi: 'ウィ', we: 'ウェ', wo: 'ウォ',
  tsa: 'ツァ', tse: 'ツェ', tso: 'ツォ',
  ti: 'ティ', tu: 'トゥ', di: 'ディ', du: 'ドゥ', dyu: 'デュ',
  she: 'シェ', je: 'ジェ', che: 'チェ',
}
const EXTENDED_ROWS: [string, (string | null)[]][] = [
  ['f', ['fa', 'fi', null, 'fe', 'fo']],
  ['v', ['va', 'vi', 'vu', 've', 'vo']],
  ['w', [null, 'wi', null, 'we', 'wo']],
  ['ts', ['tsa', null, null, 'tse', 'tso']],
  ['t', [null, 'ti', 'tu', null, null]],
  ['d', [null, 'di', 'du', null, null]],
  ['dy', [null, null, 'dyu', null, null]],
  ['sh', [null, null, null, 'she', null]],
  ['j', [null, null, null, 'je', null]],
  ['ch', [null, null, null, 'che', null]],
]
const extended: KanaTable = {
  group: 'extended',
  columns: VOWELS,
  only: 'katakana',
  rows: EXTENDED_ROWS.map(([label, keys]) => ({
    label,
    cells: keys.map((k) => (k ? { kana: EXTENDED_KANA[k], romaji: k } : null)),
  })),
}

export const KANA_TABLES: readonly KanaTable[] = [seion, dakuon, handakuon, yoon, sokuon, choon, extended]

/** The cell's kana in the given script. */
export function inScript(cell: KanaCell, script: Script): string {
  if (script === 'hiragana' || /[゠-ヿ]/.test(cell.kana)) return cell.kana
  return toKatakana(cell.kana)
}

export interface KanaEntry extends KanaCell {
  group: KanaGroup
  script: Script
  /** The kana as shown in this script. */
  char: string
}

/** Every kana that has a sound of its own, in chart order, for one script. */
export function kanaList(script: Script, groups: readonly KanaGroup[] = KANA_TABLES.map((t) => t.group)): KanaEntry[] {
  return KANA_TABLES.filter((t) => groups.includes(t.group) && !t.symbol && (!t.only || t.only === script)).flatMap((t) =>
    t.rows.flatMap((r) =>
      r.cells.flatMap((c) => (c ? [{ ...c, group: t.group, script, char: inScript(c, script) }] : [])),
    ),
  )
}

/** Number of kana in both charts (including っ and ー). */
export function kanaCount(): number {
  return KANA_TABLES.reduce((n, t) => {
    const cells = t.rows.reduce((m, r) => m + r.cells.filter(Boolean).length, 0)
    return n + cells * (t.only ? 1 : 2)
  }, 0)
}

/** Kana that are easily confused, used as distractors. */
export const LOOK_ALIKE: readonly string[][] = [
  ['さ', 'ち', 'き'],
  ['ぬ', 'め', 'あ', 'お'],
  ['る', 'ろ'],
  ['わ', 'れ', 'ね'],
  ['は', 'ほ', 'け'],
  ['い', 'り', 'こ'],
  ['シ', 'ツ', 'ソ', 'ン'],
  ['ク', 'ケ', 'タ', 'ワ', 'ウ'],
  ['コ', 'ユ', 'ロ'],
  ['チ', 'テ', 'ナ'],
  ['ス', 'ヌ', 'フ', 'ラ'],
  ['ノ', 'メ', 'ヌ'],
]
