/**
 * Japanese laid out on manuscript paper (原稿用紙): one square for each character, readings between the rows, and
 * never a line break inside a word. Pure layout; the squares are drawn by components/Squares.tsx.
 */
import { BLANK } from '../data/schema.ts'

/** A piece of a sentence: a run of text, or a group of kanji with its reading. */
export interface Part {
  base: string
  rt?: string
  /** The word the question is about. */
  mark?: boolean
}

export interface Cell {
  ch: string
  /** The reading over this square and the `span - 1` after it. */
  rt?: string
  span?: number
  /** The kanji under that reading. */
  group?: string
  mark?: boolean
  /** A square of the blank, counted from 0. */
  blank?: number
  /** A closing mark that shares the last square of a row. */
  hang?: string
}

/** Rows of a phone: 8 squares of 44 px. A sentence that needs more than two of them is written without squares. */
export const PHONE_COLS = 8
/** Squares of the longest headword (コミュニケーション has 9): a word stays in one row, it never breaks inside. */
export const WORD_COLS = 10
export const SHORT_ROWS = 2

const CLOSING = /^[。、，．」』）】？！…ー〜ゃゅょっぁぃぅぇぉャュョッァィゥェォ]/
const OPENING = /[「『（【]$/
/** Before the second half of a verb of two verbs: 取り|扱う, 話し|合う, 引っ|越す, 思い|出す. */
const HALF = /^[\u4e00-\u9fff々][きぎしちびみりっけげえめれせべね]$/
const HALF_I = /^[\u4e00-\u9fff々]い$/
const SECOND = /^[出込上下合付切返取抜止直戻替換掛続過違越立当落通起入残着払継寄除]/
const KANJI_END = /[\u4e00-\u9fff々]$/
/** Hiragana after a kanji is its ending (冷|めて), unless it is a word that can stand alone (毎朝|ゆっくり). */
const ownWord = (before: string, after: string) => /[\u4e00-\u9fff々]{2}$/.test(before) && after.length > 2 && !/^な(?!か|ぜ|に|ん)/.test(after)
const NUMBER = /[一二三四五六七八九十百千万億数何半0-9０-９]$/
const PAUSE = /[。、？！」』）]$/
const HIRAGANA = /^[ぁ-ゖ]/
const PARTICLES = new Set(['は', 'が', 'を', 'に', 'で', 'と', 'も', 'の', 'へ', 'から', 'まで', 'より', 'や', 'ね', 'よ', 'か', 'には', 'では', 'とは', 'のは', 'って'])
/** Words that lean on the one before them, even after a particle. */
const LEANS = /^(です|でし|でしょ|だ|だっ|だろ|ます|まし|ませ|ない|なら|さん|ちゃん|くん|は|が|を|に|で|と|も|の|へ|から|まで|より|や|ね|よ|か|って|た|て|たい|れ|られ|せ|させ|う|よう|そう|らしい|みたい|じゃ|ば|ので|のに|けど|けれど|し|した|しょう)$/

/** The start of a helper verb or an ending: a phrase that must be cut is cut before the whole of it, never inside. */
const HELPS = /^(くださ|せん|いまし|いませ|ます|ました|ません|んで|いる|いた|います|しま|さい|らい|さっ|した|なり|た|て|ん)/

const HOLE = '\uE000'

/** Words a segmenter takes apart although they have to stay whole: a particle or an ending inside, or a long compound. */
const WHOLE =
  /間に合|気に入|気を付け|世話にな|男の人|女の人|取り替|書き取|聞き取|差し支|突き当|乗り越|話し中|酔っ払|打ち消|噛み切|送り仮名|代わる代わる|つり革|真っ二つ|きまり悪|ねじ回|さ来[年月週]|か月|かみそり|ひらがな|いってまいり|いってらっしゃ|おかまいなく|おいでにな|ご覧にな|ひっくり返|たどり着|話しかけ|日の出|寄りかか|見せびらか|浮かべ|振る舞|立て替|甘やか|騒がし|役に立|再生可能|在宅勤務/g

let segmenter: Intl.Segmenter | null | undefined
/** Word starts of a text. Without Intl.Segmenter: where hiragana turns into kanji or katakana. */
function wordStarts(text: string): number[] {
  segmenter ??= typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('ja', { granularity: 'word' }) : null
  if (segmenter) return [...segmenter.segment(text)].map((s) => s.index)
  return [...text].flatMap((c, i, all) => (i === 0 || (HIRAGANA.test(all[i - 1]) && !HIRAGANA.test(c)) ? [i] : []))
}

/** Where a line may break: `phrase` between phrases (子供が｜います), `word` between words (only when a phrase is too long). */
export function breaks(text: string): { phrase: Set<number>; word: Set<number> } {
  const starts = [...new Set([...wordStarts(text), ...[...text].flatMap((c, i) => (c === HOLE ? [i, i + 1] : [])), text.length])].sort((a, b) => a - b)
  const phrase = new Set<number>()
  const word = new Set<number>()
  for (let k = 1; k < starts.length - 1; k++) {
    const at = starts[k]
    const before = text.slice(starts[k - 1], at)
    const after = text.slice(at, starts[k + 1])
    if (CLOSING.test(after) || OPENING.test(before) || (NUMBER.test(before) && !HIRAGANA.test(after))) continue
    // The segmenter may cut 飛び出す into 飛|び|出す, so the two characters before decide, unless they end in a particle.
    const tail = PARTICLES.has(before) ? before : text.slice(Math.max(0, at - 2), at)
    if (/^[おご]$/.test(before) || (tail !== '少し' && HALF.test(tail) && !HIRAGANA.test(after)) || (HALF_I.test(tail) && SECOND.test(after))) continue
    if (/^[\u4e00-\u9fff々]$/.test(before) && !HIRAGANA.test(after)) continue
    if (/^[ぁ-ゖ]$/.test(before) && !PARTICLES.has(before) && HIRAGANA.test(after)) continue
    if (KANJI_END.test(before) && HIRAGANA.test(after) && !LEANS.test(after) && !ownWord(before, after)) continue
    word.add(at)
    if (PAUSE.test(before) || before === '　') phrase.add(at)
    else if (before === HOLE) continue
    else if (after === HOLE || !HIRAGANA.test(after)) {
      // Before a kanji or katakana word: after hiragana only, so 日本語学校 and お茶 stay whole.
      if (HIRAGANA.test(before[before.length - 1])) phrase.add(at)
    } else if (PARTICLES.has(before) && !LEANS.test(after)) phrase.add(at)
  }
  for (const m of text.matchAll(WHOLE)) {
    for (let i = m.index + 1; i < m.index + m[0].length; i++) {
      phrase.delete(i)
      word.delete(i)
    }
  }
  return { phrase, word }
}

/**
 * Where a phrase has a joint of its own, for a narrow column: 書いて|ください, ご協力|いただけますか, 上手じゃ|ない,
 * 暗く|なりました, チャンスかも|しれません, 〜てしまう、|〜てしまった. The second group starts the new line.
 */
const JOINTS = [
  /([てで])(?=くださ|くれ|くん|いただ|もら|あげ|さしあげ|しま[いうっわ]|い[るたまなれ]|いらっしゃ|いう|おり|おき|あり|ある|ほし|み[たるま])/g,
  /(て)(?=きた|きま)/g,
  /([\u4e00-\u9fffきぎしちびみりいえけげせてべめれ])(?=ください|くださる|くださ[いっ]|いただ[いきけ])/g,
  /(では|じゃ)(?=な[いか]|ありま)/g,
  /([くに])(?=なりま|なった|なられ)/g,
  /(く)(?=ない|なか|ありま)/g,
  /([うるいくすつぬむぐんし])(?=でしょう|でした|だろう)/g,
  /([るたい])(?=とおり|ところ|つもり|はず)/g,
  /(ば|たら)(?=いい|する)/g,
  /(を)(?=[^、。？！」』）])/g,
  /([\u4e00-\u9fff])(?=いたし|いかが)/g,
  /(昨日|今日|明日|毎日|来月|先月|去年|来年|今年)(?=[ご\u4e00-\u9fff])(?![中末])/g,
  /(とても|めっちゃ|ちょっと|おはよう|ありがとう)(?=[おござ\u4e00-\u9fff])/g,
  /(申し訳)(?=ありま|ござい)/g,
  /(っと|ことに)(?=しま|した)/g,
  /(かも)(?=しれ)/g,
  /(ければ|なくては)(?=なり|なら|いけ)/g,
  /(という)(?=こと|もの|わけ)/g,
]
/** After these a narrow column always has a place, never before a slash or a dot: 安い／|安くない, 安全保障・|社会保障. */
const MARKS = [/[、。？！／](?=[^」』）、。？！／])/g, /[^・／]{2}・(?=[^・／]{2})/g]

/** Not places at all: inside もらう, もって, やる, はく and いけない (the segmenter takes the first kana for a particle), and inside 行かない. */
const NOT_THERE = [/[てでを]も(?=ら|っ)/g, /をや(?=る|っ)/g, /をは(?=[いき])/g, /はい(?=け)/g, /[かさたばまらわ](?=な[いかく])/g, /.(?=[／・])/g]
/** The longest phrase that stays whole in a narrow column. */
const NARROW_PHRASE = 6

/** The longest phrase that is never cut in running text; a longer one may also break between its words. */
const LONG_PHRASE = 9
const placesOf = new Map<string, ReadonlySet<number>>()

/** Where a line of running text may break (positions in `text`, which may hold a blank); `narrow`: at the joints of a phrase too. */
export function lineBreaks(text: string, narrow = false): ReadonlySet<number> {
  const key = narrow ? `${text}|` : text
  let out = placesOf.get(key)
  if (out) return out
  if (narrow) {
    const ends = (patterns: RegExp[]) => patterns.flatMap((p) => [...text.matchAll(p)].map((m) => m.index + m[0].length))
    const places = new Set([...lineBreaks(text), ...ends(MARKS)])
    for (const at of ends(NOT_THERE)) places.delete(at)
    const edges = [0, ...[...places].sort((a, b) => a - b), text.length]
    for (const at of ends(JOINTS)) {
      const k = edges.findIndex((e) => e > at)
      if (k > 0 && edges[k] - edges[k - 1] > NARROW_PHRASE) places.add(at)
    }
    out = places
    placesOf.set(key, out)
    return out
  }
  const hole = text.indexOf(BLANK)
  const flat = hole < 0 ? text : text.replace(BLANK, HOLE)
  const { phrase, word } = breaks(flat)
  for (const w of [...word]) if (HELPS.test(flat.slice(w)) || LEANS.test(flat.slice(w, w + 1)) || LEANS.test(flat.slice(w, w + 2))) word.delete(w)
  const at = (i: number) => (hole >= 0 && i > hole ? i + BLANK.length - 1 : i)
  const places = new Set([...phrase].map(at))
  const edges = [0, ...[...places].sort((a, b) => a - b), text.length]
  for (const w of [...word].map(at)) {
    const k = edges.findIndex((e) => e > w)
    if (k > 0 && edges[k] - edges[k - 1] > LONG_PHRASE) places.add(w)
  }
  out = places
  if (placesOf.size > 4000) placesOf.clear()
  placesOf.set(text, out)
  return out
}

/** The sentence as pieces that stay on one line, and where a piece that is longer than a line may be cut. */
export function phrases(parts: readonly Part[], blankLen = 0): Cell[][] {
  const cells: Cell[] = []
  const at: number[] = [] // the position in `text` of each cell
  let text = ''
  for (const p of parts) {
    if (p.rt !== undefined) {
      const chars = [...p.base]
      chars.forEach((ch, i) => {
        at.push(text.length)
        cells.push({ ch, ...(i === 0 && { rt: p.rt, span: chars.length, group: p.base }), ...(p.mark && { mark: true }) })
        text += ch
      })
      continue
    }
    p.base.split(BLANK).forEach((run, k) => {
      if (k > 0) {
        for (let i = 0; i < Math.max(1, blankLen); i++) {
          at.push(text.length)
          cells.push({ ch: '', blank: i })
        }
        text += HOLE
      }
      for (const ch of run) {
        at.push(text.length)
        cells.push({ ch, ...(p.mark && { mark: true }) })
        text += ch
      }
    })
  }
  const { phrase } = breaks(text)
  const out: Cell[][] = []
  cells.forEach((c, i) => {
    // Never inside a blank or a group with one reading.
    const inside = i > 0 && (at[i] === at[i - 1] || (c.rt === undefined && covered(cells, i)))
    if (i === 0 || (phrase.has(at[i]) && !inside)) out.push([])
    out[out.length - 1].push(c)
  })
  return out
}

/** Is cell i under the reading of an earlier cell? */
function covered(cells: readonly Cell[], i: number): boolean {
  for (let k = i - 1; k >= 0 && k > i - 8; k--) if (cells[k].rt !== undefined) return k + (cells[k].span ?? 1) > i
  return false
}

/** Cut a phrase that is longer than a line: at the blank's edges or between words, else anywhere outside a reading. */
function cut(unit: Cell[], cols: number): Cell[][] {
  const out: Cell[][] = []
  let rest = unit
  while (rest.length > cols) {
    const text = rest.map((c) => (c.blank === undefined ? c.ch : HOLE)).join('')
    const { word } = breaks(text)
    let at = 0
    for (let i = cols; i > 0 && !at; i--) {
      const edge = (rest[i].blank === undefined) !== (rest[i - 1].blank === undefined) && !CLOSING.test(rest[i].ch)
      if (edge && !covered(rest, i)) at = i
    }
    for (let i = cols; i > 1 && !at; i--) if (word.has(i) && !LEANS.test(rest[i].ch + (rest[i + 1]?.ch ?? '')) && !HELPS.test(text.slice(i)) && !covered(rest, i)) at = i
    for (let i = cols; i > 0 && !at; i--) if (word.has(i) && !covered(rest, i)) at = i
    for (let i = cols; i > 0 && !at; i--) if (!covered(rest, i) && !CLOSING.test(rest[i].ch)) at = i
    out.push(rest.slice(0, at || cols))
    rest = rest.slice(at || cols)
  }
  out.push(rest)
  return out
}

/** Rows of at most `cols` squares. A closing mark that would start a row, or need one more square, hangs in the last. */
export function rowsOf(units: readonly Cell[][], cols: number): Cell[][] {
  const rows: Cell[][] = [[]]
  for (const unit of units.flatMap((u) => (u.length > cols + 1 || (u.length > cols && !/^[。、？！」]$/.test(u.at(-1)!.ch)) ? cut(u, cols) : [u]))) {
    let row = rows[rows.length - 1]
    const last = unit.at(-1)!
    const hangs = unit.length > 1 && /^[。、？！」]$/.test(last.ch) && !unit.at(-2)!.hang
    if (row.length + unit.length <= cols) row.push(...unit)
    else if (hangs && row.length + unit.length - 1 <= cols) row.push(...unit.slice(0, -2), { ...unit.at(-2)!, hang: last.ch })
    else {
      row = []
      rows.push(row)
      if (unit.length <= cols) row.push(...unit)
      else row.push(...unit.slice(0, -2), { ...unit.at(-2)!, hang: last.ch })
    }
  }
  return rows.filter((r) => r.length > 0)
}

/** Short enough for squares: at most two rows on a phone. */
export const isShort = (units: readonly Cell[][]) => rowsOf(units, PHONE_COLS).length <= SHORT_ROWS

/**
 * The columns that show the sentence best with at most `max` in a row: one row when it fits, else as few rows as with
 * `max`, as even as they can be without making a closing mark share a square.
 */
export function bestCols(units: readonly Cell[][], max: number, min = 5): number {
  const total = units.reduce((n, u) => n + u.length, 0)
  if (total <= max) return Math.max(total, min)
  const at = (cols: number) => {
    const rows = rowsOf(units, cols)
    return { rows: rows.length, hanging: rows.flat().filter((c) => c.hang).length }
  }
  const most = at(max)
  let best = max
  for (let cols = max - 1; cols >= min; cols--) {
    const x = at(cols)
    if (x.rows > most.rows) break
    if (x.hanging <= most.hanging) best = cols
  }
  return best
}
