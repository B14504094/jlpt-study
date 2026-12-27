import { parseFurigana } from './furigana.ts'

/**
 * What is sent to a voice so that it reads what our furigana says.
 *
 * A voice guesses the reading of kanji, and guesses wrong where a word can be read in more than one way: 今日 (きょう,
 * こんにち), 行って (いって, おこなって), 辛い (からい, つらい), 方 (かた, ほう), 〜中 (ちゅう, じゅう). Those words go as kana. The
 * others stay in kanji, because a voice finds the melody and the pauses of a sentence by them.
 *
 * The lists hold the words of our own sentences that have two readings there, or that an open dictionary (UniDic) reads
 * otherwise than our furigana. tests/speech.test.ts fails when a new sentence brings one that is missing.
 */
const CHARS =
  '触熱上下中丸主交人今仏他付代位作供値傘優兄先光入公内冠出分初前割力勝勤厳口古名君味品器国地坊埋堪場塵声外夜大女好姉威子宗実家寺対小就山島巻市帰年床店度建引張強弾形待後得心快怒悪憂我所手払抱担掛接描損擦支放敗数斜方時暮曲書最' +
  '月朝木末札来杯林枚柄棟様次歌止正歩歳殿母気汚油沿注海深混済港滑滴火灯煙父版物狩獣玉球生町画異畳病的盛直真瞬碑私種空竿筆管箱節米粋紙細給網綿緩縁羹羽者背脅腹臭船色艶花若苦荒葉著蒸薬蛙行街表袋被要親角言訳証詰話赤足車軒辛込' +
  '通連遍道遣避郷都酒醜重金鉢鐘長門開間降階離雨露青音頃頭額類風飯館高魚鳥'
const WORDS = new Set(
  (
    '上品 上手 上方 下品 下手 不足 世界中 世論 中和 中腹 人事 人手不足 人気 人気者 仮名 会社 保健所 個人事業主 停留所 傍若無人 元通 先々月 先々週 再来月 出生 出生率 分別 分割払 ' +
    '初対面 初日 利益 割引 十八番 台湾人 名代 和菓子 嘲笑 城下町 変化 外国人 大事 大人 大勢 大家 大掃除 太鼓判 好事 宇宙人 家中 富士山 寒気 寝不足 小人 小麦粉 山小屋 山道 工場 ' +
    '工夫 市場 平野 店屋 座布団 弘法 役不足 御社 心中 悪口 意地悪 意気込 愛想 手数 拍子 搭乗口 改札口 方々 既読 早急 昨夜 昼飯 時計 最中 有名人 末期 本当 梅雨 検問所 正義 毎年 ' +
    '毎月 気味 気質 水蒸気 水道 水道管 水鳥 洗濯物 炊事場 無沙汰 熱帯夜 生温 生物 申込書 町中 番号札 白髪 皮算用 目下 真水 研究所 礼拝 社会人 社内中 箇条書 紅葉 細工 老若男女 ' +
    '背筋 腕時計 航空会社 色紙 英文 茶畑 見物 言付 言語道断 評定 身体 軽々 通行止 運動靴 避難所 部屋 重複 電気釜 非常口 風車 馬肥 高原 鶏肉'
  ).split(' '),
)
/** Numbers with counters and dates change their sound (三本, 四月, 二十日), and Latin letters are read by their furigana. */
const COUNTED = /[一二三四五六七八九十百千何日0-9０-９A-Za-zＡ-Ｚ]/

export const readTwoWays = (base: string): boolean => COUNTED.test(base) || (base.length === 1 ? CHARS.includes(base) : WORDS.has(base))

/** Marks that are written, not said. */
const UNSAID = /[〜～（）()　\s]/g

/** The text for the voice of the device. A word on its own is sent in kana: nothing around it helps the voice to read it. */
export function spokenText(markup: string): string {
  const segs = parseFurigana(markup)
  const alone = !/[。、？！?!]/.test(markup) && segs.reduce((n, s) => n + s.base.length, 0) <= 10
  return segs
    .map((s) => (s.rt !== undefined && (alone || readTwoWays(s.base)) ? s.rt : s.base))
    .join('')
    .replace(UNSAID, '')
}

/** What a heard question says, with furigana where it has kanji. */
export const heard = (q: { audio?: string; say?: string; said?: string; word?: string }): string => q.say ?? q.said ?? q.word ?? q.audio ?? ''
