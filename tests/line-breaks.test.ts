// Every Japanese text of the course: a line never breaks inside a word, in running text, in tables and in squares.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadTokenizer, type Tokenizer } from '../scripts/lib/particles.ts'
import { BLANK } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { afterTilde, bestCols, isShort, lineBreaks, PHONE_COLS, phrases, rowsOf } from '../src/lib/squares.ts'

const KANA = /[ぁ-ゖァ-ヺ]/
const JA_RUN = /((?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー])(?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー・／＋（）　])*)/

/** The Japanese of a value: a whole field, or the runs inside an explanation (as components/Loc.tsx finds them). */
function collect(x: unknown, key: string, add: (s: string) => void): void {
  if (Array.isArray(x)) for (const y of x) collect(y, key, add)
  else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) collect(y, k, add)
  else if (typeof x === 'string') {
    if (key === 'en') x.split(JA_RUN).forEach((p, i) => i % 2 && add(p))
    else if (key === 'zhHant' || key === 'tw') for (const m of x.matchAll(/「([^」]*)」/g)) add(m[1])
    else x.split('\n').forEach(add)
  }
}
function allTexts(): string[] {
  const out = new Set<string>()
  for (const f of readdirSync('src/data', { recursive: true, encoding: 'utf-8' })) {
    if (!f.endsWith('.json') || /strokes|manifest/.test(f)) continue
    collect(JSON.parse(readFileSync(join('src/data', f), 'utf-8')), '', (s) => {
      const text = stripFurigana(s)
      // Without the patterns that find a grammar point in a text: they are never shown.
      if (KANA.test(text) && text.length > 1 && !/[\\[\]?*|{}]/.test(text) && !/\)[^）]*\(|\([^)]*$/.test(text)) out.add(text)
    })
  }
  return [...out]
}

const texts = allTexts()
const at = (text: string, places: Iterable<number>) => {
  const set = new Set(places)
  return [...text].map((c, i) => (i > 0 && set.has(i) ? `|${c}` : c)).join('')
}
const cut = (text: string, narrow = false) => at(text, lineBreaks(text, narrow))

/** Breaks that are always wrong, whatever a dictionary says. */
const NEVER =
  /も\|ら[いうえおっわ]|や\|(?:る|り(?:ます|たい|たが)|ろう)|は?い\|け(?:な|ま)|[まで]\|す(?:か|ね|よ|が|。|$)|に\|く[いくか]|っ?た\|(?:ら(?:$|[^いしっ])|り)|[くた]な?\|い(?:$|です|。)|分か\||わか\|[らりるれ]|[ぁ-ゖ一-鿿]\|ん/

/**
 * Places that are right though the dictionary has one word there (お目に|かかる), or that it reads wrongly (何年か|たったら).
 * A new text that fails: add its word to INSIDE or WHOLE in lib/squares.ts, or the place here when it is a good one.
 */
const GOOD = new Set(
  `
  。何年か|たった っと前を|通して もう目を|通して まずいと|いいと にお目に|かかっ 度お目に|かかり 色なり|形なり きれいで|しまし 教室で|しまし 足をけが|しまし お宅の|けんち 弟の|けんで
  もあろう|者が もあろう|者が… もあろう|者が、 はやむを|得なか 「だめで|もとも 、だめで|もとも ば（から|したら うまでも|なく うまでも|なく、 んはどの|人です
  もうとは|めがお っしょに|ひるご ょにひる|ごはん 品をいつ|お届け は気味が|悪く見 について|いける 。農家は|種をま みどり|銀行の 、みどり|銀行の
  天ぷらは|さくさ が、味は|さほど 酒を一切|口にし づまりが|ひどい クシャル|ハラス ポレート|ガバナ インフラ|ストラ
    わずには|いられ ずには|いられ さずには|いられ けずには|いられ せずには|いられ ）ずには|いられ ：〜ちゃ|いられ
`
    .trim()
    .split(/\s+/),
)

describe('the examples', () => {
  const good: [text: string, want: string][] = [
    ['友達に漢字を教えてもらいました。', '友達に|漢字を|教えて|もらいました。'],
    ['隣の家の犬を洗ってもらいませんでした。', '隣の|家の|犬を|洗って|もらいませんでした。'],
    ['返事はもらえない。', '返事は|もらえない。'],
    ['最後までやります。', '最後まで|やります。'],
    ['だれもやりたがらない仕事だ。', 'だれも|やりたがらない|仕事だ。'],
    ['ここでたばこを吸ってはいけない。', 'ここで|たばこを|吸ってはいけない。'],
    ['公園で犬を放してはいけません。', '公園で|犬を|放してはいけません。'],
    ['どうして来られないんですか。', 'どうして|来られないんですか。'],
    ['ペンがないんですか。', 'ペンがないんですか。'],
    ['説明はわかりにくかったです。', '説明は|わかりにくかったです。'],
    ['何が正しいのか見極めにくくなっている。', '何が|正しいのか|見極めにくくなって|いる。'],
    ['寂しいといったらありゃしない。', '寂しいといったら|ありゃしない。'],
    ['買い物をしたりします。', '買い物を|したりします。'],
    ['家で洗濯したりしました。', '家で|洗濯したりしました。'],
    ['コピーしてありますか。', 'コピーして|ありますか。'],
    ['りんごが六つありますね。', 'りんごが|六つありますね。'],
    ['想像にかたくない。', '想像に|かたくない。'],
    ['人のじゃまにはならない。', '人のじゃまにはならない。'],
    ['中をのぞき込んだ。', '中を|のぞき込んだ。'],
    ['居間にかざってある。', '居間にかざって|ある。'],
    ['この本はあまりおもしろくない。', 'この|本は|あまり|おもしろくない。'],
    ['平日は10:30に開く。', '平日は|10:30に|開く。'],
    ['でんき', 'でんき'],
    ['もらいました', 'もらいました'],
    // The good places stay.
    ['旅行にはいつもカメラを持っていく。', '旅行には|いつも|カメラを|持って|いく。'],
    ['朝はいき、夜は帰る。', '朝は|いき、|夜は|帰る。'],
    ['あとでもう一度行く。', 'あとで|もう一度行く。'],
    ['駅までもっと歩く。', '駅まで|もっと|歩く。'],
    ['子どもがいるので、カレーは甘くした。', '子どもが|いるので、|カレーは|甘くした。'],
    ['部屋の電気がついている。', '部屋の|電気が|ついている。'],
    ['それはもう不要なものになっている。', 'それは|もう|不要なものに|なって|いる。'],
  ]
  it.each(good)('%s', (text, want) => {
    expect(cut(text)).toBe(want)
  })
  it('書いて|ください and 教えて|もらいました in a narrow column', () => {
    expect(cut('ここに書いてください。', true)).toBe('ここに|書いて|ください。')
    expect(cut('友達に教えてもらいました。', true)).toBe('友達に|教えて|もらいました。')
    expect(cut('時計が動かなくなってとてもかわいくて。', true)).not.toMatch(/\|。/)
  })
  it('a long phrase breaks at a joint', () => {
    expect(cut('話さなければならなくなるだろう。')).toBe('話さなければ|ならなくなる|だろう。')
    expect(cut('カンニングをしてはいけません。')).toBe('カンニングを|しては|いけません。')
  })
  it('ずには|いられない, not ずに|はいられない', () => {
    expect(cut('その映画を見ると、泣かずにはいられない。')).toBe('その|映画を|見ると、|泣かずには|いられない。')
  })
  it('a rule, a list of words and a note in brackets', () => {
    expect(cut('〜とおり（に）／〜どおり（に）')).toBe('〜とおり|（に）／|〜どおり|（に）')
    expect(cut('普通形（辞書形／ない形）')).toBe('普通形（辞書形／|ない形）')
    expect(cut('V辞書形（想像する・考える・聞く・思う）')).toMatch(/・\|考える・\|聞く・\|思う）$/)
    expect(cut('明日早く起きなくちゃいけないから。')).toBe('明日早く|起きなくちゃ|いけないから。')
  })
  it('a long phrase in a table breaks where its parts meet', () => {
    expect(cut('完成までに三年しかかからなかった。', true)).toBe('完成までに|三年しか|かからなかった。')
    expect(cut('ご注文は以上でよろしかったでしょうか。', true)).toBe('ご注文は|以上で|よろしかった|でしょうか。')
    expect(cut('道を聞きたいんですけど。', true)).toBe('道を|聞きたいんです|けど。')
    expect(cut('何時までやってるの？', true)).toBe('何時まで|やってるの？')
  })
  it('a cell of a notice: between two times, after a weekday, in a list of short words', () => {
    const cell = (text: string) => at(text, lineBreaks(text, 'cell'))
    expect(cell('午前十時〜午後八時')).toBe('午前十時〜|午後八時')
    expect(cell('午後一時半〜二時')).toBe('午後一時半〜|二時')
    expect(cell('月〜金18:00〜23:00')).toBe('月〜|金|18:00〜|23:00')
    expect(cell('土・日・祝日')).toBe('土・日・|祝日')
    expect(cell('7〜12歳')).toBe('7〜12歳')
    expect(cell('〜月〜日')).not.toMatch(/〜\|/)
    // Nowhere else.
    expect(cut('午前十時〜午後八時', true)).toBe('午前十時〜午後八時')
    expect(cut('土・日・祝日', true)).toBe('土・日・祝日')
  })
  it('ません|でした only in a table', () => {
    expect(cut('朝はコーヒーしか飲みませんでした。')).toBe('朝は|コーヒーしか|飲みませんでした。')
    expect(cut('朝はコーヒーしか飲みませんでした。', true)).toBe('朝は|コーヒーしか|飲みません|でした。')
  })
  it('〜 stays with what follows it, a range does not', () => {
    for (const text of ['〜てくれる', '〜でしょう', '〜頭', '〜（よ）うとする', 'お〜する', '〜なければなりません', '〜を〜と言う', '第〜条', '〜月〜日']) {
      expect(cut(text), text).not.toMatch(/〜\|/)
      expect(afterTilde(text), text).toEqual([...text].flatMap((c, i) => (c === '〜' ? [i + 1] : [])))
    }
    for (const text of ['平日9:00〜17:00', '月〜金18:00', '7月下旬〜8月上旬', '〜、', '「〜」', '〜（　）']) expect(afterTilde(text), text).toEqual([])
    // A long pattern breaks before its second 〜.
    expect(cut('〜なければよかったのに')).toBe('〜なければ|よかったのに')
    expect(cut('もう少しで〜ところだった')).toBe('もう少しで|〜ところだった')
    // Quoted in a narrow column a short one too, and お〜ください as お待ち|ください does.
    expect(at('せっかく〜のに', lineBreaks('せっかく〜のに', 'quote'))).toBe('せっかく|〜のに')
    expect(at('お〜ください', lineBreaks('お〜ください', 'quote'))).toBe('お〜|ください')
    expect(cut('せっかく〜のに', true)).toBe('せっかく〜のに')
  })
  it('a phrase that is longer than a narrow column has a place', () => {
    expect(cut('タクシーで行ったほうがいいですよ。')).toBe('タクシーで|行ったほうが|いいですよ。')
    expect(cut('先生にも送っとかなきゃだめだよ。')).toBe('先生にも|送っとかなきゃ|だめだよ。')
    expect(cut('出張にかこつけて、京都を観光してきた。')).toContain('かこつけて、')
    expect(cut('ちょっとよろしいですか。')).toBe('ちょっと|よろしいですか。')
    expect(cut('（話し言葉：ったらない）')).toBe('（話し言葉：|ったらない）')
    expect(cut('Vなかった形（書かなかった・食べなかった）')).toMatch(/形\|（書かなかった・\|/)
    expect(cut('（口語：〜ちゃいられない／〜じゃいられない）')).toMatch(/：\|?〜ちゃ\|いられない／/)
    expect(cut('アフターサービスが充実している', true)).toBe('アフター|サービス|が|充実している')
  })
  it('squares cut a long verb where its parts meet', () => {
    const rows = (text: string, cols = PHONE_COLS) =>
      rowsOf(phrases([{ base: text }]), cols)
        .map((r) => r.map((c) => c.ch + (c.hang ?? '')).join(''))
        .join('|')
    expect(rows('教えてもらいました')).toBe('教えて|もらいました')
    expect(rows('起きてはいけません')).toBe('起きては|いけません')
    expect(rows('申し訳ございません')).toBe('申し訳|ございません')
    expect(rows('いらっしゃいました')).toBe('いらっしゃい|ました')
    const units = phrases([{ base: 'お礼を申し上げます。' }])
    expect(rows('お礼を申し上げます。', bestCols(units, PHONE_COLS))).toBe('お礼を|申し上げます。')
  })
})

describe('every Japanese text in src/data', () => {
  let tok: Tokenizer
  beforeAll(async () => {
    tok = await loadTokenizer()
  }, 60_000)

  it('is found', () => {
    expect(texts.length).toBeGreaterThan(80_000)
  })

  it('never breaks inside もらう, やる, いけない, んですか, にくい, たら, たり, ますか, ない', () => {
    const wrong: string[] = []
    for (const text of texts) {
      for (const narrow of [false, true]) {
        const line = cut(text, narrow)
        if (NEVER.test(line)) wrong.push(line)
      }
    }
    expect(wrong).toEqual([])
  }, 120_000)

  it('never breaks inside a word of the dictionary', () => {
    const wrong: string[] = []
    for (const text of texts) {
      const places = lineBreaks(text)
      if (!places.size) continue
      const starts = new Set<number>()
      let p = 0
      for (const t of tok.tokenize(text)) {
        starts.add(p)
        p += t.surface_form.length
      }
      for (const b of places) {
        // A formula: 〜て（普通形）|+ いる. The dictionary takes signs together.
        if (starts.has(b) || /[+）；：]/.test(text[b] + text[b - 1])) continue
        const place = `${text.slice(Math.max(0, b - 4), b)}|${text.slice(b, b + 3)}`
        if (!GOOD.has(place)) wrong.push(place)
      }
    }
    expect(wrong).toEqual([])
  }, 120_000)

  it('never breaks after a 〜 that stands for a word', () => {
    const wrong = texts.flatMap((text) => {
      if (!text.includes('〜')) return []
      const held = afterTilde(text)
      return [false, true].filter((narrow) => held.some((i) => lineBreaks(text, narrow).has(i))).map((narrow) => cut(text, narrow))
    })
    expect(wrong).toEqual([])
  })

  it('has a place before a line of a phone is full', () => {
    const width = (s: string) => [...s].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.55 : 1), 0)
    const long = texts.flatMap((text) =>
      cut(text)
        .split(/\||(?<= )/)
        .filter((piece) => width(piece.trim()) > 14.5),
    )
    expect(long).toEqual([])
  }, 60_000)

  it('is not cut inside these words on manuscript squares either', () => {
    const wrong: string[] = []
    for (const text of texts) {
      if (text.length > 24) continue
      const units = phrases([{ base: text }], text.includes(BLANK) ? 3 : 0)
      if (!isShort(units)) continue
      for (const cols of new Set([PHONE_COLS, bestCols(units, PHONE_COLS)])) {
        const rows = rowsOf(units, cols)
        const line = rows.map((r) => r.map((c) => (c.blank === undefined ? c.ch : '＿') + (c.hang ?? '')).join('')).join('|')
        if (rows.some((r) => r.length > cols) || NEVER.test(line)) wrong.push(line)
      }
    }
    expect(wrong).toEqual([])
  }, 120_000)
})
