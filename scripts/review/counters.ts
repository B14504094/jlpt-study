// Readings of numbers with counters (助数詞), written independently of the site's content, for readings.ts.
// accepted(n, counter) returns every reading a teacher would accept for the whole expression and for the
// counter alone (used when the number is written in digits outside the furigana group: 3{本|ぼん}).

const UNITS: Record<number, string[]> = {
  1: ['いち'], 2: ['に'], 3: ['さん'], 4: ['よん'], 5: ['ご'], 6: ['ろく'], 7: ['なな', 'しち'], 8: ['はち'], 9: ['きゅう'],
}
const KANJI_DIGIT: Record<string, number> = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }

/** Parses digits or kanji numerals (up to 9999万). Returns NaN for 何 / 数 / 幾 (handled by the caller). */
export function parseNumber(s: string): number {
  const ascii = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  if (/^[0-9]+$/.test(ascii)) return Number(ascii)
  if (!/^[〇一二三四五六七八九十百千万]+$/.test(s)) return NaN
  if (/^[〇一二三四五六七八九]+$/.test(s) && s.length > 1) return Number([...s].map((c) => KANJI_DIGIT[c]).join(''))
  let total = 0
  let section = 0
  let digit = 0
  for (const c of s) {
    if (c in KANJI_DIGIT) digit = KANJI_DIGIT[c]
    else if (c === '十') { section += (digit || 1) * 10; digit = 0 }
    else if (c === '百') { section += (digit || 1) * 100; digit = 0 }
    else if (c === '千') { section += (digit || 1) * 1000; digit = 0 }
    else if (c === '万') { total += (section + digit || 1) * 10000; section = 0; digit = 0 }
  }
  return total + section + digit
}

type Final = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 100 | 1000 | 10000
interface Split {
  /** readings of everything before the last spoken element */
  prefix: string[]
  final: Final
  /** the hundreds / thousands digit when final is 100 / 1000 (it changes the sound: さんびゃく, はっせん) */
  lead?: number
}

function below100(n: number): string[] {
  // readings of 1–99 standing alone
  if (n === 0) return ['']
  const tens = Math.floor(n / 10)
  const ones = n % 10
  const t = tens === 0 ? [''] : tens === 1 ? ['じゅう'] : UNITS[tens].filter((r) => r !== 'しち' || tens === 7).map((r) => r + 'じゅう')
  const o = ones === 0 ? [''] : ones === 4 ? ['よん', 'し'] : ones === 9 ? ['きゅう', 'く'] : UNITS[ones]
  return t.flatMap((a) => o.map((b) => a + b))
}
const HUNDREDS: Record<number, string> = { 1: 'ひゃく', 2: 'にひゃく', 3: 'さんびゃく', 4: 'よんひゃく', 5: 'ごひゃく', 6: 'ろっぴゃく', 7: 'ななひゃく', 8: 'はっぴゃく', 9: 'きゅうひゃく' }
const THOUSANDS: Record<number, string[]> = { 1: ['せん', 'いっせん'], 2: ['にせん'], 3: ['さんぜん'], 4: ['よんせん'], 5: ['ごせん'], 6: ['ろくせん'], 7: ['ななせん'], 8: ['はっせん'], 9: ['きゅうせん'] }

/** Reading(s) of a whole number standing alone (1–99,999,999). */
export function numberReadings(n: number): string[] {
  if (n <= 0 || !Number.isInteger(n)) return []
  const man = Math.floor(n / 10000)
  const rest = n % 10000
  const th = Math.floor(rest / 1000)
  const hu = Math.floor((rest % 1000) / 100)
  const lo = rest % 100
  let out = ['']
  if (man) out = numberReadings(man).map((r) => r + 'まん')
  if (th) out = out.flatMap((p) => THOUSANDS[th].map((r) => p + r))
  if (hu) out = out.map((p) => p + HUNDREDS[hu])
  if (lo) out = out.flatMap((p) => below100(lo).map((r) => p + r))
  return [...new Set(out)]
}

function split(n: number): Split | undefined {
  if (n <= 0 || !Number.isInteger(n) || n >= 100000000) return undefined
  const lo = n % 100
  const ones = n % 10
  if (ones !== 0) return { prefix: numberReadings(n - ones).concat(n - ones === 0 ? [''] : []), final: ones as Final }
  if (lo !== 0) {
    const tens = lo / 10
    const before = n - lo
    const head = before === 0 ? [''] : numberReadings(before)
    const t = tens === 1 ? [''] : UNITS[tens]
    return { prefix: head.flatMap((h) => t.map((x) => h + x)), final: 10 }
  }
  const hu = Math.floor((n % 1000) / 100)
  if (hu !== 0) return { prefix: n - hu * 100 === 0 ? [''] : numberReadings(n - hu * 100), final: 100, lead: hu }
  const th = Math.floor((n % 10000) / 1000)
  if (th !== 0) return { prefix: n - th * 1000 === 0 ? [''] : numberReadings(n - th * 1000), final: 1000, lead: th }
  return { prefix: numberReadings(n / 10000), final: 10000 }
}

type Cls = 'h' | 'k' | 's' | 't' | 'p' | 'plain'
interface Counter {
  /** plain reading of the counter */
  r: string
  cls: Cls
  /** reading after 3 / 何 / 千 / 万 when it voices (ぼん, びき, がい, げん, ぞく) */
  voiced?: string
  /** true when the voiced form is the only standard one after 3 */
  voicedOnly?: boolean
  /** number readings that replace the default for 4, 7, 9 */
  four?: string[]
  seven?: string[]
  nine?: string[]
  /** whole-expression exceptions by number */
  special?: Record<number, string[]>
}

const P = (r: string) => 'ぱぴぷぺぽ'['はひふへほ'.indexOf(r[0])] + r.slice(1)

export const COUNTERS: Record<string, Counter> = {
  本: { r: 'ほん', cls: 'h', voiced: 'ぼん', voicedOnly: true },
  匹: { r: 'ひき', cls: 'h', voiced: 'びき', voicedOnly: true },
  杯: { r: 'はい', cls: 'h', voiced: 'ばい', voicedOnly: true },
  分: { r: 'ふん', cls: 'h', voiced: 'ぷん', voicedOnly: true },
  分間: { r: 'ふんかん', cls: 'h', voiced: 'ぷんかん', voicedOnly: true },
  泊: { r: 'はく', cls: 'h', voiced: 'ぱく', voicedOnly: true },
  発: { r: 'はつ', cls: 'h', voiced: 'ぱつ', voicedOnly: true },
  票: { r: 'ひょう', cls: 'h', voiced: 'びょう' },
  歩: { r: 'ほ', cls: 'h', voiced: 'ぽ' },
  品: { r: 'ひん', cls: 'h', voiced: 'ぴん' },
  編: { r: 'へん', cls: 'h', voiced: 'ぺん' },
  遍: { r: 'へん', cls: 'h', voiced: 'べん' },
  回: { r: 'かい', cls: 'k' },
  回目: { r: 'かいめ', cls: 'k' },
  階: { r: 'かい', cls: 'k', voiced: 'がい' },
  階建て: { r: 'かいだて', cls: 'k', voiced: 'がいだて' },
  個: { r: 'こ', cls: 'k' },
  軒: { r: 'けん', cls: 'k', voiced: 'げん', voicedOnly: true },
  件: { r: 'けん', cls: 'k' },
  課: { r: 'か', cls: 'k' },
  か月: { r: 'かげつ', cls: 'k' },
  ヶ月: { r: 'かげつ', cls: 'k' },
  ヵ月: { r: 'かげつ', cls: 'k' },
  か所: { r: 'かしょ', cls: 'k' },
  か国: { r: 'かこく', cls: 'k' },
  曲: { r: 'きょく', cls: 'k' },
  巻: { r: 'かん', cls: 'k' },
  缶: { r: 'かん', cls: 'k' },
  組: { r: 'くみ', cls: 'k' },
  級: { r: 'きゅう', cls: 'k' },
  校: { r: 'こう', cls: 'k' },
  機: { r: 'き', cls: 'k' },
  基: { r: 'き', cls: 'k' },
  口: { r: 'くち', cls: 'k' },
  歳: { r: 'さい', cls: 's', special: { 20: ['はたち', 'にじゅっさい', 'にじっさい'] } },
  才: { r: 'さい', cls: 's', special: { 20: ['はたち', 'にじゅっさい', 'にじっさい'] } },
  冊: { r: 'さつ', cls: 's' },
  週: { r: 'しゅう', cls: 's' },
  週間: { r: 'しゅうかん', cls: 's' },
  世紀: { r: 'せいき', cls: 's' },
  足: { r: 'そく', cls: 's', voiced: 'ぞく', voicedOnly: true },
  席: { r: 'せき', cls: 's' },
  種類: { r: 'しゅるい', cls: 's' },
  色: { r: 'しょく', cls: 's' },
  食: { r: 'しょく', cls: 's' },
  章: { r: 'しょう', cls: 's' },
  勝: { r: 'しょう', cls: 's' },
  社: { r: 'しゃ', cls: 's' },
  皿: { r: 'さら', cls: 's' },
  室: { r: 'しつ', cls: 's' },
  頭: { r: 'とう', cls: 't' },
  等: { r: 'とう', cls: 't' },
  通: { r: 'つう', cls: 't' },
  点: { r: 'てん', cls: 't' },
  着: { r: 'ちゃく', cls: 't' },
  丁目: { r: 'ちょうめ', cls: 't' },
  兆: { r: 'ちょう', cls: 't' },
  滴: { r: 'てき', cls: 't' },
  対: { r: 'たい', cls: 't' },
  体: { r: 'たい', cls: 't' },
  粒: { r: 'つぶ', cls: 't' },
  枚: { r: 'まい', cls: 'plain' },
  台: { r: 'だい', cls: 'plain' },
  番: { r: 'ばん', cls: 'plain', nine: ['きゅう', 'く'] },
  番目: { r: 'ばんめ', cls: 'plain', nine: ['きゅう', 'く'] },
  番線: { r: 'ばんせん', cls: 'plain' },
  度: { r: 'ど', cls: 'plain', nine: ['きゅう', 'く'] },
  倍: { r: 'ばい', cls: 'plain' },
  名: { r: 'めい', cls: 'plain' },
  秒: { r: 'びょう', cls: 'plain' },
  円: { r: 'えん', cls: 'plain', four: ['よ'], seven: ['なな'] },
  人: { r: 'にん', cls: 'plain', four: ['よ'], nine: ['きゅう', 'く'], special: { 1: ['ひとり'], 2: ['ふたり'] } },
  人前: { r: 'にんまえ', cls: 'plain', four: ['よ'], special: { 1: ['いちにんまえ'], 2: ['ににんまえ'] } },
  年: { r: 'ねん', cls: 'plain', four: ['よ'], nine: ['きゅう', 'く'] },
  年間: { r: 'ねんかん', cls: 'plain', four: ['よ'], nine: ['きゅう', 'く'] },
  年生: { r: 'ねんせい', cls: 'plain', four: ['よ'], nine: ['きゅう', 'く'] },
  年前: { r: 'ねんまえ', cls: 'plain', four: ['よ'], nine: ['きゅう', 'く'] },
  年後: { r: 'ねんご', cls: 'plain', four: ['よ'], nine: ['きゅう', 'く'] },
  時: { r: 'じ', cls: 'plain', four: ['よ'], seven: ['しち'], nine: ['く'] },
  時間: { r: 'じかん', cls: 'plain', four: ['よ'], seven: ['しち', 'なな'], nine: ['く'] },
  時半: { r: 'じはん', cls: 'plain', four: ['よ'], seven: ['しち'], nine: ['く'] },
  月: { r: 'がつ', cls: 'plain', four: ['し'], seven: ['しち'], nine: ['く'] },
  号: { r: 'ごう', cls: 'plain' },
  部: { r: 'ぶ', cls: 'plain' },
  行: { r: 'ぎょう', cls: 'plain' },
  割: { r: 'わり', cls: 'plain' },
  語: { r: 'ご', cls: 'plain' },
  字: { r: 'じ', cls: 'plain' },
  問: { r: 'もん', cls: 'plain' },
  位: { r: 'い', cls: 'plain' },
  億: { r: 'おく', cls: 'plain' },
  万: { r: 'まん', cls: 'plain' },
  万円: { r: 'まんえん', cls: 'plain' },
  代: { r: 'だい', cls: 'plain' },
  膳: { r: 'ぜん', cls: 'plain' },
  畳: { r: 'じょう', cls: 'plain' },
  段: { r: 'だん', cls: 'plain' },
  列: { r: 'れつ', cls: 'plain' },
  羽: { r: 'わ', cls: 'plain', special: { 3: ['さんわ', 'さんば'], 6: ['ろくわ', 'ろっぱ'], 10: ['じゅうわ', 'じゅっぱ', 'じっぱ'] } },
}

const DAYS: Record<number, string[]> = {
  1: ['ついたち', 'いちにち'], 2: ['ふつか'], 3: ['みっか'], 4: ['よっか'], 5: ['いつか'], 6: ['むいか'], 7: ['なのか'], 8: ['ようか'],
  9: ['ここのか'], 10: ['とおか'], 14: ['じゅうよっか'], 20: ['はつか'], 24: ['にじゅうよっか'],
  17: ['じゅうしちにち', 'じゅうななにち'], 19: ['じゅうくにち', 'じゅうきゅうにち'], 27: ['にじゅうしちにち', 'にじゅうななにち'], 29: ['にじゅうくにち', 'にじゅうきゅうにち'],
}
const TSU: Record<number, string> = { 1: 'ひとつ', 2: 'ふたつ', 3: 'みっつ', 4: 'よっつ', 5: 'いつつ', 6: 'むっつ', 7: 'ななつ', 8: 'やっつ', 9: 'ここのつ' }

export interface Accepted {
  /** readings of number + counter */
  full: string[]
  /** readings of the counter alone, for this number */
  counter: string[]
  /** readings of the number alone, before this counter */
  number: string[]
}

function sokuonFinal(final: Final, lead: number | undefined, cls: Cls, c: Counter): { num: string[]; ctr: string[] } {
  const plainNum = (): string[] => {
    switch (final) {
      case 4: return c.four ?? ['よん']
      case 7: return c.seven ?? ['なな', 'しち']
      case 9: return c.nine ?? ['きゅう']
      case 10: return ['じゅう']
      case 100: return [HUNDREDS[lead ?? 1]]
      case 1000: return THOUSANDS[lead ?? 1]
      case 10000: return ['まん']
      default: return UNITS[final]
    }
  }
  const voiced = c.voiced ? (c.voicedOnly ? [c.voiced] : [c.voiced, c.r]) : [c.r]
  if (cls === 'plain') return { num: plainNum(), ctr: [c.r] }
  const hard = cls === 'h' ? P(c.r) : c.r
  if (final === 1) return { num: ['いっ'], ctr: [hard] }
  if (final === 6 && (cls === 'h' || cls === 'k' || cls === 'p')) return { num: ['ろっ'], ctr: [hard] }
  if (final === 8) return { num: ['はっ', 'はち'], ctr: cls === 'h' ? [hard, c.r] : [c.r] }
  if (final === 10) return { num: ['じゅっ', 'じっ'], ctr: [hard] }
  if (final === 100 && (cls === 'h' || cls === 'k' || cls === 'p')) return { num: [HUNDREDS[lead ?? 1].replace(/く$/, 'っ')], ctr: [hard] }
  if (final === 3 || final === 1000 || final === 10000) {
    // ん-final numbers voice h / k / s counters that have a voiced form; 分 and 泊 take ぷ / ぱ
    return { num: plainNum(), ctr: voiced }
  }
  if (final === 4 && cls === 'h' && (c.r === 'ふん' || c.r === 'ふんかん' || c.r === 'はく')) return { num: ['よん'], ctr: [P(c.r), c.r] }
  return { num: plainNum(), ctr: [c.r] }
}

/** Accepted readings for `n` (a number, or NaN for 何) followed by the counter, or undefined when the counter is not in the table. */
export function accepted(n: number, counter: string): Accepted | undefined {
  if (counter === '日' || counter === '日間' || counter === '日目') {
    const tail = counter === '日' ? '' : counter === '日間' ? 'かん' : 'め'
    if (Number.isNaN(n)) return { full: ['なんにち' + tail], counter: ['にち' + tail], number: ['なん'] }
    const special = DAYS[n]
    const regular = numberReadings(n).map((r) => r + 'にち')
    const full = (special ?? regular).map((r) => r + tail)
    return { full, counter: ['にち' + tail, 'か' + tail, 'たち'], number: numberReadings(n) }
  }
  if (counter === 'つ') {
    if (Number.isNaN(n)) return { full: ['いくつ'], counter: ['つ'], number: [] }
    return TSU[n] ? { full: [TSU[n]], counter: ['つ'], number: [TSU[n].slice(0, -1)] } : undefined
  }
  const c = COUNTERS[counter]
  if (!c) return undefined
  if (Number.isNaN(n)) {
    const ctr = c.voiced ? (c.voicedOnly ? [c.voiced] : [c.voiced, c.r]) : [c.r]
    return { full: ctr.map((x) => 'なん' + x), counter: ctr, number: ['なん'] }
  }
  if (c.special?.[n]) return { full: c.special[n], counter: [c.r], number: numberReadings(n) }
  const s = split(n)
  if (!s) return undefined
  const { num, ctr } = sokuonFinal(s.final, s.lead, c.cls, c)
  const number = s.prefix.flatMap((p) => num.map((x) => p + x))
  const full = number.flatMap((x) => ctr.map((y) => x + y))
  // はち + plain h counter (はちほん) pairs only with the plain counter, はっ with the hard one
  const filtered = c.cls === 'h' && s.final === 8 ? full.filter((r) => /はっ[ぱぴぷぺぽ]|はち[はひふへほ]/.test(r)) : full
  return { full: [...new Set(filtered)], counter: [...new Set(ctr)], number: [...new Set(number)] }
}
