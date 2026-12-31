/**
 * Furigana for a draft: the writer types plain Japanese, and this adds `{漢字|かんじ}` with the readings of the tokenizer
 * (kuromoji), the counters after a number put right. A reading it gets wrong is written by hand in the draft; every
 * group it makes that no text of the site has yet is listed for the writer to read (`newGroups`).
 */
import type { ParticleToken, Tokenizer } from './particles.ts'

const hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
const KANJI = /[一-龯々〆ヶ]/
export const hasKanji = (s: string) => KANJI.test(s)

/** Read as a whole, whatever the tokenizer makes of it (longest first). */
const WHOLE: Record<string, string> = {
  一週間: 'いっしゅうかん', 二週間: 'にしゅうかん', 三週間: 'さんしゅうかん', 何曜日: 'なんようび', 何時間: 'なんじかん', 何時: 'なんじ', 何人: 'なんにん', 何回: 'なんかい', 何枚: 'なんまい', 何番: 'なんばん',
  何日: 'なんにち', 何月: 'なんがつ', 何年: 'なんねん', 何歳: 'なんさい', 何分: 'なんぷん', 何個: 'なんこ', 何冊: 'なんさつ', 何階: 'なんがい', 何度: 'なんど', 何で: 'なんで', 何と: 'なんと', 何の: 'なんの', 何か: 'なにか', 何も: 'なにも',
  私: 'わたし', 明日: 'あした', 昨日: 'きのう', 今日: 'きょう', 昨夜: 'ゆうべ', 一昨日: 'おととい', 明後日: 'あさって', 今朝: 'けさ', 家: 'いえ', 一日中: 'いちにちじゅう', 一日: 'いちにち', 二人: 'ふたり', 一人: 'ひとり', 三人: 'さんにん', 四人: 'よにん',
  七人: 'しちにん', 九人: 'きゅうにん', 四月: 'しがつ', 七月: 'しちがつ', 九月: 'くがつ', 一月: 'いちがつ', 四時: 'よじ', 七時: 'しちじ', 九時: 'くじ', 三階: 'さんがい', 一階: 'いっかい', 六階: 'ろっかい', 八階: 'はっかい', 十階: 'じゅっかい',
  専門家: 'せんもんか', 建築家: 'けんちくか', 音楽家: 'おんがくか', 政治家: 'せいじか', 小説家: 'しょうせつか', 芸術家: 'げいじゅつか', 写真家: 'しゃしんか', 大喜び: 'おおよろこび', 八百: 'はっぴゃく', 三百: 'さんびゃく', 六百: 'ろっぴゃく', 三千: 'さんぜん', 八千: 'はっせん',
  一つ: 'ひとつ', 二つ: 'ふたつ', 三つ: 'みっつ', 四つ: 'よっつ', 五つ: 'いつつ', 六つ: 'むっつ', 七つ: 'ななつ', 八つ: 'やっつ', 九つ: 'ここのつ', 十日: 'とおか', 二十日: 'はつか', 二十歳: 'はたち',
  一回: 'いっかい', 三回: 'さんかい', 一枚: 'いちまい', 一冊: 'いっさつ', 一本: 'いっぽん', 三本: 'さんぼん', 一杯: 'いっぱい', 三杯: 'さんばい', 一匹: 'いっぴき', 三匹: 'さんびき', 一台: 'いちだい', 一番: 'いちばん', 日本: 'にほん', 日本語: 'にほんご', 日本人: 'にほんじん',
  何本: 'なんぼん', 何杯: 'なんばい', 何匹: 'なんびき', 一度: 'いちど', 二度: 'にど', 三日: 'みっか', 四日: 'よっか', 五日: 'いつか', 六日: 'むいか', 七日: 'なのか', 八日: 'ようか', 九日: 'ここのか', 二日: 'ふつか', 一年: 'いちねん', 四年: 'よねん',
  お腹: 'おなか', 晩ご飯: 'ばんごはん', 朝ご飯: 'あさごはん', 昼ご飯: 'ひるごはん', 大勢: 'おおぜい', 大人: 'おとな', 上手: 'じょうず', 下手: 'へた', 一生懸命: 'いっしょうけんめい', 今年: 'ことし', 去年: 'きょねん', 後で: 'あとで', 向こう: 'むこう', 辛い: 'からい', 開く: 'あく', 開いて: 'あいて', 開いた: 'あいた', 開きます: 'あきます', 開きません: 'あきません', 角: 'かど', 他の: 'ほかの', 他に: 'ほかに', 方が: 'ほうが',
}
/** Not a date or a count, unless the writer says so. */
const FIXED = new Set(['一日', '一番', '二十歳'])
const wholeWords = Object.keys(WHOLE).sort((a, b) => b.length - a.length)

/** The reading of a counter after a figure: 10分, 3階. */
const DIGIT_COUNTERS: Record<string, (n: string) => string> = {
  分: (n) => (/[134680]$/.test(n) ? 'ぷん' : 'ふん'),
  階: (n) => (/3$/.test(n) ? 'がい' : 'かい'),
  本: (n) => (/3$/.test(n) ? 'ぼん' : /[1680]$/.test(n) ? 'ぽん' : 'ほん'),
  杯: (n) => (/3$/.test(n) ? 'ばい' : /[1680]$/.test(n) ? 'ぱい' : 'はい'),
  匹: (n) => (/3$/.test(n) ? 'びき' : /[1680]$/.test(n) ? 'ぴき' : 'ひき'),
  時: () => 'じ', 時間: () => 'じかん', 円: () => 'えん', 枚: () => 'まい', 人: () => 'にん', 冊: () => 'さつ', 台: () => 'だい', 回: () => 'かい', 個: () => 'こ', 歳: () => 'さい', 件: () => 'けん', 番: () => 'ばん', 月: () => 'がつ',
  日: (n) => (/^([2-9]|10|14|20|24)$/.test(n) ? 'か' : 'にち'), 年生: () => 'ねんせい', 日間: (n) => (/^([2-9]|10|14|20|24)$/.test(n) ? 'かかん' : 'にちかん'), 年: () => 'ねん', 年間: () => 'ねんかん', 週間: () => 'しゅうかん', か月: () => 'かげつ', 度: () => 'ど', 分間: (n) => (/[134680]$/.test(n) ? 'ぷんかん' : 'ふんかん'), 名: () => 'めい', 点: () => 'てん', 時半: () => 'じはん', 号室: () => 'ごうしつ', 番線: () => 'ばんせん',
}
const counters = Object.keys(DIGIT_COUNTERS).sort((a, b) => b.length - a.length)

// ---------- numbers in kanji: 二十分, 三百円 ----------

const DIGIT = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう']
const NUMERALS = '〇一二三四五六七八九'
/** 二十五 → 25; undefined when it is not a number. */
function valueOf(s: string): number | undefined {
  let total = 0
  let part = 0
  let digit = 0
  for (const c of s) {
    const unit = { 十: 10, 百: 100, 千: 1000 }[c]
    if (c === '万') {
      total += (part + digit || 1) * 10000
      part = digit = 0
    } else if (unit) {
      part += (digit || 1) * unit
      digit = 0
    } else {
      if (digit) return undefined
      digit = NUMERALS.indexOf(c)
    }
  }
  return total + part + digit
}
const small = (n: number): string => {
  const [k, h, t, d] = [Math.floor(n / 1000), Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10]
  const thousand = !k ? '' : k === 1 ? 'せん' : k === 3 ? 'さんぜん' : k === 8 ? 'はっせん' : `${DIGIT[k]}せん`
  const hundred = !h ? '' : h === 1 ? 'ひゃく' : h === 3 ? 'さんびゃく' : h === 6 ? 'ろっぴゃく' : h === 8 ? 'はっぴゃく' : `${DIGIT[h]}ひゃく`
  return thousand + hundred + (!t ? '' : t === 1 ? 'じゅう' : `${DIGIT[t]}じゅう`) + DIGIT[d]
}
const readNumber = (n: number) => (n >= 10000 ? `${small(Math.floor(n / 10000))}まん` : '') + small(n % 10000)
const DAYS = ['', 'ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか']
/** How the end of a number changes before a counter: いち → いっ, じゅう → じゅっ … */
const short = (r: string, ends: string) => (ends.includes('6') ? r.replace(/ろく$/, 'ろっ').replace(/ひゃく$/, 'ひゃっ') : r).replace(/いち$/, 'いっ').replace(/はち$/, 'はっ').replace(/じゅう$/, 'じゅっ')
/** … and before 時, 月, 人, 年, 円. */
const swap = (r: string, from: string, to: string) => (r.endsWith(from) ? r.slice(0, -from.length) + to : r)

function readCount(n: number, counter: string): string {
  const r = readNumber(n)
  const c = DIGIT_COUNTERS[counter](String(n))
  switch (counter) {
    case '日間':
      return n === 1 ? 'いちにちかん' : `${readCount(n, '日')}かん`
    case '日':
      return DAYS[n] ?? (n === 14 ? 'じゅうよっか' : n === 20 ? 'はつか' : n === 24 ? 'にじゅうよっか' : `${swap(swap(r, 'なな', 'しち'), 'きゅう', 'く')}にち`)
    case '人':
      return n === 1 ? 'ひとり' : n === 2 ? 'ふたり' : `${swap(swap(r, 'よん', 'よ'), 'なな', 'しち')}にん`
    case '時':
    case '時半':
    case '時間':
      return swap(swap(swap(r, 'よん', 'よ'), 'なな', 'しち'), 'きゅう', 'く') + c
    case '月':
      return swap(swap(swap(r, 'よん', 'し'), 'なな', 'しち'), 'きゅう', 'く') + c
    case '年':
    case '年間':
    case '年生':
    case '円':
      return swap(r, 'よん', 'よ') + c
    case '分':
    case '分間':
    case '本':
    case '杯':
    case '匹':
    case '階':
    case '回':
    case '個':
    case '件':
    case 'か月':
      return short(r, '16') + c
    case '冊':
    case '歳':
    case '週間':
    case '点':
      return short(r, '1') + c
    default:
      return r + c
  }
}

/** One word with its reading: the kana around and between its kanji stay outside the groups. */
export function group(word: string, reading: string): string {
  if (!hasKanji(word)) return word
  const parts = word.match(/[一-龯々〆ヶ0-9０-９]+|[^一-龯々〆ヶ0-9０-９]+/g)!
  const re = new RegExp(`^${parts.map((p) => (hasKanji(p) ? '(.+?)' : hira(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`)
  const m = re.exec(hira(reading))
  if (!m) return `{${word}|${hira(reading)}}`
  let i = 1
  return parts.map((p) => (hasKanji(p) ? `{${p}|${m[i++]}}` : p)).join('')
}

/** What the tokenizer reads wrong again and again, by the words around it (方 a person, 間 a time, 後 afterwards …). */
const AROUND: [RegExp, string][] = [
  [/(?<=[たるくうつぬむぶすいのな])方(?=は|に|には|と|も|の|を|から|、)/g, '{方|かた}'],
  [/(?<=長い|[るたの])(?<!いつの)間(?!に合|違)(?=[はにもの、席ず]|$)/g, '{間|あいだ}'],
  [/(?<=[のた])後(?=[でものは、に]|$)/g, '{後|あと}'],
  [/(?<=一番)上/g, '{上|うえ}'],
  [/(?<=一番)下/g, '{下|した}'],
  [/洗濯物/g, '{洗濯|せんたく}{物|もの}'],
  [/辛(?=すぎ|く|さ|そう|か)/g, '{辛|から}'],
  [/(?<!を)行(?=っ(?:て|た))/g, '{行|い}'],
  [/(?<=(?:おなか|お腹)[がはも]?)空(?=[いか])/g, '{空|す}'],
  [/今(?=[ァ-ヶ])/g, '{今|いま}'],
  [/来(?=られ|させ|よう)/g, '{来|こ}'],
  [/何(?=て(?:[？。、]|言|書))/g, '{何|なん}'],
  [/三軒/g, '{三軒|さんげん}'],
  // Doors, windows and shops あく; what a person opens up ひらく.
  [/(?<!(?:本|会|会議|ページ|口|パーティー|ノート|教科書|辞書|試合)[をがは]?)開(?=[かきくけこい])/g, '{開|あ}'],
  [/(?<![一-龯])車(?![一-龯])/g, '{車|くるま}'],
  [/何(?=です|だ(?!か)|でしょ|だろ|？|$)/g, '{何|なん}'],
  [/木の葉/g, '{木|き}の{葉|は}'],
  [/(?<=〜)語/g, '{語|ご}'],
  [/(?<=（　）)人(?=[はがをに])/g, '{人|ひと}'],
  [/熱(?=[いくか]|そう)/g, '{熱|あつ}'],
  [/(?<=[道通]り?を)行(?=っ(?:て|た))/g, '{行|い}'],
]

/** The days of the week in short: （水）, 火・木. */
const WEEKDAYS: Record<string, string> = { 月: 'げつ', 火: 'か', 水: 'すい', 木: 'もく', 金: 'きん', 土: 'ど', 日: 'にち' }
const days = (text: string) =>
  text.replace(/(?<=（)[月火水木金土日](?=）)|(?<![一-鿿{|])[月火水木金土日](?:・[月火水木金土日])+(?![一-鿿])/g, (m) => m.replace(/[^・]/g, (d) => `{${d}|${WEEKDAYS[d]}}`))

export function furi(text: string, tok: Tokenizer): string {
  // What the writer has marked stays.
  return AROUND.reduce((s, [re, to]) => s.split(/(\{[^{}]*\})/).map((p, i) => (i % 2 ? p : p.replace(re, to))).join(''), days(text))
    .split(/(\{[^{}]*\})/)
    .map((part, i) => (i % 2 ? part : plain(part, tok)))
    .join('')
}

function plain(text: string, tok: Tokenizer): string {
  let out = ''
  const tokens = tok.tokenize(text) as (ParticleToken & { basic_form?: string })[]
  // Where each token begins, so that whole words are only taken at the start of one.
  const starts = new Map<number, number>()
  let at = 0
  tokens.forEach((t, i) => {
    starts.set(at, i)
    at += t.surface_form.length
  })
  for (let p = 0; p < text.length; ) {
    const number = /[0-9０-９]$/.test(text.slice(0, p)) ? /[0-9０-９,]+$/.exec(text.slice(0, p))![0] : undefined
    const counter = number && counters.find((c) => text.startsWith(c, p))
    if (counter) {
      out += group(counter, DIGIT_COUNTERS[counter](number))
      p += counter.length
      continue
    }
    const count = starts.has(p) ? /^[〇一二三四五六七八九十百千万]+/.exec(text.slice(p)) : null
    const after = count && counters.find((c) => text.startsWith(c, p + count[0].length))
    const n = after ? valueOf(count[0]) : undefined
    if (after && n && !FIXED.has(count[0] + after)) {
      out += group(count[0] + after, readCount(n, after))
      p += count[0].length + after.length
      continue
    }
    const whole = starts.has(p) ? wholeWords.find((w) => text.startsWith(w, p) && (starts.has(p + w.length) || p + w.length === text.length)) : undefined
    if (whole) {
      out += group(whole, WHOLE[whole])
      p += whole.length
      continue
    }
    const i = starts.get(p)
    if (i === undefined) {
      out += text[p++]
      continue
    }
    const t = tokens[i]
    const falls = t.surface_form === '降り' && /[雨雪][^。]{0,6}$/.test(text.slice(0, p))
    // (The tokenizer reads 弾く as はじく.)
    out += falls ? '{降|ふ}り' : group(t.surface_form, t.reading && t.reading !== '*' ? t.reading : t.surface_form).replace('{弾|はじ}', '{弾|ひ}')
    p += t.surface_form.length
  }
  return out
}

/** Furigana inside an explanation: in Chinese only what stands in 「」, in English every run of Japanese. */
export const furiZh = (s: string, tok: Tokenizer) => s.replace(/「([^」]*)」/g, (_, x: string) => `「${furi(x, tok)}」`)
export const furiEn = (s: string, tok: Tokenizer) => s.replace(/[ぁ-ヿ一-龯々〜0-9{}|]*[ぁ-ヿ一-龯々][ぁ-ヿ一-龯々〜、0-9{}|]*/g, (x) => furi(x, tok))
