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
const SECOND = /^[出込上下合付切返取抜止直戻替換掛続過違越立当落通起入残着払継寄除終]/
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
const HELPS = /^(くださ|せん|いまし|いませ|ます|ました|ません|んで|いる|いた|います|しま|さい|らい|さっ|した|なり|なさい|た|て|ん)/

/** Words of their own after て, though they begin like a particle: 教えて|もらいました, 暑くて|たまらない. */
const OWN = /^(?:もら[いうえおっわ]|はばか|かま[いわ]|かなわ|たまら)/
/** A place before a helper or an ending (食べ|ました): only when there is no better one. */
const weak = (text: string, at: number) =>
  !OWN.test(text.slice(at)) && (HELPS.test(text.slice(at)) || LEANS.test(text.slice(at, at + 1)) || LEANS.test(text.slice(at, at + 2)))

/** Where a verb that is longer than a row of squares is cut: いらっしゃい|ました. */
const ENDING = /^(?:ませ|まし|ます|なが|なか|なく|なけ|ない|たい|たか)/

const HOLE = '\uE000'

/** Words a segmenter takes apart although they have to stay whole: a particle or an ending inside, or a long compound. */
const WHOLE =
  /(?:普通|辞書|可能|意向|命令|仮定|受身|使役|連用|終止|尊敬|謙譲|丁寧|否定|疑問|過去|名詞|ない|ます|[てた])形|[どこそあ]の(?:くらい|ぐらい)|間に合|気に入|気を付け|世話にな|男の人|女の人|取り替|書き取|聞き取|差し支|突き当|乗り越|話し中|酔っ払|打ち消|噛み切|送り仮名|代わる代わる|つり革|真っ二つ|きまり悪|ねじ回|さ来[年月週]|か月|かみそり|ひらがな|いってまいり|いってらっしゃ|おかまいなく|おいでにな|ご覧にな|ひっくり返|たどり着|話しかけ|日の出|寄りかか|見せびらか|浮かべ|振る舞|立て[替込]|甘やか|騒がし|役に立|再生可能|在宅勤務|この上な|もったいな|ありが[たと]|閉じ込|存じ上|申し[上伝出込]|なだれ込|つぎ込|つき合|かけ合|にらみ合|向かい合|くみ[出上]|ふき取|追い詰|静まり返|生まれ変|建て直|か国語|いいにおい|におい(?=がす|です|を|の|ませ)|のぞき込|じゃま(?=に|を|な|だ|で|し)|つかまえ|かざ(?=っ[てた]|り|る|ら)|たい(?=もの[だで])/g

/**
 * Places inside a word (｜), where the segmenter took a kana of the word for a particle, or cut off an ending: も｜らう,
 * 最後までや｜る, 分か｜ります, で｜んき. No word begins there, so no line does either, in running text, tables and squares.
 */
const INSIDE = new RegExp(
  [
    // No word begins with ん, and very few with ら to ろ or け: 教えても｜らう, した｜り, 知って｜る, してはい｜けない, よ｜ければ.
    /｜(?:ん|[らりるれろ](?!いしゅう|いねん|いげつ|んご|ゆう|ょこう|ょう|すで|すに|んしゅう|んらく|きし|いぞう|うそく|くに)|け(?![がさちむんいしっだど]|れど|な[すしさ]))/,
    // A number, a time: 22,｜000円, 9:｜00.
    /[0-9０-９,.]｜[0-9０-９,円]|[0-9]:｜[0-9]/,
    // Endings: 食べ｜ました, 行か｜ない, 行か｜ず, 行か｜まい, 食べて｜た, よ｜さ, 帰らなく｜ちゃ, 作り｜ながら.
    /ま｜(?:し[たてょ]|せん)|くだ｜さ|ら｜し[いく]|なく｜し/,
    /｜(?:まし[たょ]|ます(?!ま)|ません|まい(?:$|[^ぁ-ゖ]|[かがとし])|ちゃ[^ん]|へん(?:$|[。、])|ながら)/,
    /[^、。]｜さ(?:$|[^ぁ-ゖ]|[がをはにもの])|[がかさたばまらわなけせべえれねめみき]｜ず(?![っいうれらるきけばぶし])/,
    /(?:[かさたばまわ]|(?:^|[^っ]た|[^た])ら)｜な[いかくけ]|[えけせてねべめれみきりし]｜な(?:かっ|い|く(?![すし])|け|きゃ)|な｜きゃ|か｜な(?:$|[^ぁ-ゖ]|あ)|ゃ｜わ|て｜た[らの。、]/,
    // した｜い, かたくな｜い, 食べた｜くない, わかりに｜くい, ありま｜すか, んで｜すね, いいで｜しょ, すべ｜き.
    /[たなかしきくよらろ]｜い(?:$|[^ぁ-ゖ]|です|でし|じゃ|だ|と|ん|の(?!ち)|け|が|よ|ね|わ|こと|か[^がなつ])/,
    /[たなかしろやさべくするらよ]｜く(?:$|[^ぁ-ゖ]|[なてはあく]|も(?![りっ])|し(?!ゃ)|う(?!き))/,
    /に｜く[いくか]|と｜く(?:$|[^ぁ-ゖ])|と｜かな[きいく]/,
    /[まで]｜す(?![ぐみべごるっきわばてうん])/,
    /で｜し(?:た(?!い|く|こと)|ょ)/,
    /[べじ]｜[きく]/,
    // いい and いく: なくてい｜いよ, 増えてい｜く.
    /[てでとがはも]い｜[いきくこ]|[てで]い｜な|[てで]｜はい[けら]|｜ずつ/,
    // Words that begin like a particle: をも｜たらす, 時間がか｜かる, や｜る, をは｜く, の｜ど, と｜たん, に｜ぎわう.
    /[\u4e00-\u9fff]｜(?:かっ|ば[なれせしっ]|た[させ])|出｜せ|亡く｜な/,
    /も｜(?:たら[しすさ]|しそう|どか|ま[れむみん]|め[てたる]|つれ)|[^ど]も｜がい[たて]|がも｜た|もも｜て/,
    /(?:^|[^し])か｜か[っりるわらえれ]|か｜(?:ま[いわっ]|わ[らりるっいなずざせれさし]|え(?![いきびん])|ぶ[りるっらせ]|ゆ[いくみ]|び(?![っょじん])|し[いくかげ]|ば[っい]|すん)/,
    /(?![何誰])[\u4e00-\u9fff]か｜[さしせそめく]/,
    /や｜(?:[まむっ]|か[しさ]|す[いくかさ]|さ[しせなれ]|し[なまてた]|せ[たて]|め[たてるな]|わら|い[たて])/,
    /をは｜[きくこ]|[くう]は｜きま|ては｜ばか[らり]|は｜(?:ま(?:った(?!く)|って|[りら])|げ[てる]|がれ|め[てたる]|さ[まむみん])/,
    /の｜(?:ど[がをにはもの]|ぞ[いくきけこ]|ぼ[っせ]|せ[らたてる])/,
    /と｜(?:たん|がめ|げ[たてまらがを]|ま[りっれら])/,
    /に｜(?:て|ぎ(?:[わや]|っ(?!しり))|ご[っするり]|とっ[てた]|じん[だで])/,
    /が｜(?:まし[いくか]|てら|くせい|え[たてるりなず])|[しじ]が｜た[いくか](?!さ|へ)|にか｜た/,
    /よ｜(?:か[っりる]|し[まよた]|ごれ|こ[さし]|その)|ね｜だ[らっり]|な｜び|[らろ]｜え|ご｜ざ/,
    // Other words cut in the middle.
    /もら｜|しま｜[えわおいうっつ]|(?:まと|とど|とが)｜[まめ]|つか｜ま|とら｜え|(?:おい|うれ)｜し|ちゃ｜い(?!け)|ござ｜い|はば｜か|かま｜わ|がま｜し|か｜(?:ね[るまな]|こつけ)|かこ｜つけ|このか｜た|って｜いう|がから｜から|あり｜ふれ|に｜は(?:い[らた]|だれ)|な｜さい|おっ｜し|た｜され|果た｜さ|向か｜わ|読｜み|、と｜お(?:$|[^ぁ-ゖ])|かな｜わ|うる｜さ|ずか｜し|うか｜が[いうっ]/,
    /いただ｜[いきくけこ]|い｜じ[っらり]|決め｜つけ|読み｜ふけ|結び｜つ|へ｜え|は｜あ[、。]|ろ｜い[でだ]|さか｜の|かしこ｜ま|から｜かわれ/,
    /(?:^|[^\u4e00-\u9fff])気が｜[つ付]|(?:^|[^んい])やり｜[遂直抜方込合取過通返残切]/,
    /落と｜[さしせそ]|頼も｜し|逃が｜[しさ]|[\u4e00-\u9fff]ら｜[さしせそ]|なく｜さな/,
    /(?:^|[^かさたばまわべえれけせてねめみきしいこくじ])なく｜な[っるりれろくら]/,
    // A kana right after an opening bracket is no particle: 苦い（に｜がい）.
    /[「『（][はがをにでともやのへか]｜[ぁ-ゖ]/,
  ]
    .map((p) => p.source)
    .join('|'),
)
/** Is this place inside a word? */
const inside = (text: string, at: number) => {
  const last = text[at - 1]
  if (/[、。！？\s]/.test(last) || (!HIRAGANA.test(text[at]) && !/[りが0-9０-９,.:]/.test(last))) return false
  return INSIDE.test(`${text.slice(Math.max(0, at - 4), at)}｜${text.slice(at, at + 5)}`)
}
/**
 * Right after a 〜 that stands for a word: 〜｜てくれる, お〜｜する, 〜｜頭. It stays with what follows it. A range is no such
 * place: 9:00〜17:00, 月〜金.
 */
export function afterTilde(text: string): number[] {
  const out: number[] = []
  for (const { index: i } of text.matchAll(/[〜～]/g)) {
    const range = /[0-9０-９]$|(?:^|[^〜～])[月火水木金土日]$/.exec(text.slice(0, i))?.[0]
    if (range && (/[0-9０-９]/.test(range) || /^[月火水木金土日]/.test(text.slice(i + 1)))) continue
    if (/^[\p{L}々（]/u.test(text.slice(i + 1)) && !text.startsWith(BLANK, i + 1) && text[i + 1] !== HOLE) out.push(i + 1)
  }
  return out
}
/** A word written only in kana: でんき, もらいました. */
const KANA_WORD = /^[ぁ-ゖー.]{1,12}$/
/** The longest one that stays whole in a table cell. */
const KANA_CELL = 7

/** The first kana of a word that looks like a particle: も(らう), か(かる), の(ど). */
const LIKE_PARTICLE = /^[もやはかのにとがよで]$/

let segmenter: Intl.Segmenter | null | undefined
/** Where the segmenter starts a piece. Without Intl.Segmenter: where hiragana turns into kanji or katakana. */
function pieceStarts(text: string): number[] {
  segmenter ??= typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('ja', { granularity: 'word' }) : null
  if (segmenter) return [...segmenter.segment(text)].map((s) => s.index)
  return [...text].flatMap((c, i, all) => (i === 0 || (HIRAGANA.test(all[i - 1]) && !HIRAGANA.test(c)) ? [i] : []))
}

/** A long katakana word that the segmenter does not know comes in crumbs (コン|プライア|ンス): it stays whole. */
function crumbs(text: string, pieces: readonly number[]): Set<number> {
  const out = new Set<number>()
  for (const m of text.matchAll(/[ァ-ヺー]{3,}/g)) {
    const cuts = pieces.filter((at) => at > m.index && at < m.index + m[0].length)
    const edges = [m.index, ...cuts, m.index + m[0].length]
    if (edges.some((e, i) => i > 0 && e - edges[i - 1] < 3)) for (const at of cuts) out.add(at)
  }
  return out
}

/** Where a line may break: `phrase` between phrases (子供が｜います), `word` between words (only when a phrase is too long). */
export function breaks(text: string): { phrase: Set<number>; word: Set<number> } {
  const pieces = [...new Set([...pieceStarts(text), ...[...text].flatMap((c, i) => (c === HOLE ? [i, i + 1] : [])), text.length])].sort((a, b) => a - b)
  const whole = crumbs(text, pieces)
  const starts = pieces.filter((at) => at === 0 || at === text.length || text[at] === HOLE || text[at - 1] === HOLE || (!whole.has(at) && !inside(text, at)))
  const phrase = new Set<number>()
  const word = new Set<number>()
  for (let k = 1; k < starts.length - 1; k++) {
    const at = starts[k]
    const before = text.slice(starts[k - 1], at)
    // Its first piece tells an ending or a helper (だろ|うか); of a word like もらう that piece is no word.
    const first = text.slice(at, pieces[pieces.indexOf(at) + 1])
    const after = LIKE_PARTICLE.test(first) ? text.slice(at, starts[k + 1]) : first
    if (CLOSING.test(after) || OPENING.test(before) || (NUMBER.test(before) && !HIRAGANA.test(after))) continue
    // The segmenter may cut 飛び出す into 飛|び|出す, so the two characters before decide, unless they end in a particle.
    const tail = PARTICLES.has(before) ? before : text.slice(Math.max(0, at - 2), at)
    if (/^[おご]$/.test(before) || (tail !== '少し' && HALF.test(tail) && !HIRAGANA.test(after)) || (HALF_I.test(tail) && SECOND.test(after))) continue
    if (/^[\u4e00-\u9fff々]$/.test(before) && !HIRAGANA.test(after)) continue
    if (/^[ぁ-ゖ]$/.test(before) && !PARTICLES.has(before) && HIRAGANA.test(after) && !/^で[すし]/.test(after) && !(/[てで]/.test(before) && OWN.test(text.slice(at)))) continue
    if (KANJI_END.test(before) && HIRAGANA.test(after) && !LEANS.test(after) && !ownWord(before, after)) continue
    word.add(at)
    if (PAUSE.test(before) || before === '　') phrase.add(at)
    else if (before === HOLE) continue
    else if (after === HOLE || !HIRAGANA.test(after)) {
      // Before a kanji or katakana word: after hiragana only, so 日本語学校 and お茶 stay whole.
      if (HIRAGANA.test(before[before.length - 1])) phrase.add(at)
    } else if ((PARTICLES.has(before) || /^(?:もら|しま|や)って$/.test(before)) && !LEANS.test(after)) phrase.add(at)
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
  /([\u4e00-\u9fffきぎしちびみりいえけげせてべめれ])(?=くださ[いるっ]|いただ(?:[いき]|け[まるなれ]))/g,
  /(では|じゃ)(?=な[いか]|ありま)/g,
  /([くに])(?=なりま|なった|なられ)/g,
  /(く)(?=ない|なか|ありま)/g,
  /([うるいくすつぬむぐんし])(?=でしょう|でした|だろう)/g,
  /([るたい])(?=とおり|ところ|とき|つもり|はず)/g,
  /(ば|たら)(?=いい|よか|する)/g,
  /(を)(?=[^、。？！」』）])/g,
  /([\u4e00-\u9fffせ])(?=いたし|いかが)/g,
  /(が(?=いら[なず])|から(?=うかが)|に(?=のっと))/g,
  /(昨日|今日|明日|毎日|来月|先月|去年|来年|今年)(?=[ご\u4e00-\u9fff])(?![中末])/g,
  /(とても|めっちゃ|ちょっと|おはよう|ありがとう)(?=[おござ\u4e00-\u9fff])/g,
  /(申し訳)(?=ありま|ござい)/g,
  /(っと|ことに)(?=しま|した)/g,
  /(かも)(?=しれ)/g,
  /(しか|くらい|ぐらい)(?=かか)/g,
  /([ァ-ヺー]{3})(?=ばかり|だけ|くらい|ぐらい)/g,
  /(ちゃくちゃ)(?=しゃべ)/g,
  /(には)(?=いられ|いたし|だれ)/g,
  /(ければ|なくては|ちゃ|ては|では|ないと)(?=なり|なら|いけ)/g,
  /(という)(?=こと|もの|わけ)/g,
  /(といったら)(?=な[いか])/g,
  /(た)(?=ばかり|にも)/g,
  /(ない|[かっいん][ただ])(?=もの|わけ|こと)/g,
  /(く|なくて)(?=なる|よかっ)/g,
  /(て)(?=どう|わか|かかれ|おいし)/g,
  /(くて)(?=[^はもいか])/g,
  /([ァ-ヺー]{3})(?=ペーパー|ストア|レストラン|ハラスメント|ガバナンス|ストーミング|リテラシー|ストラクチャー)/g,
]
/** Only in a phrase that could fill a line, in a narrow column too. */
const LONG_JOINTS = [/(ほうが)(?=いい|よ)/g, /(ちょっと)(?=よろし)/g, /(なきゃ|なくちゃ|ちゃ|ては|では|ないと)(?=だめ)/g, /(形)(?=（.{4})/g]
/** Only in a line that has a label beside it, which is short on a small phone (how a grammar point is formed). */
const LABEL_JOINTS = [/([〜～]ちゃ)(?=いられ)/g]
const ends = (text: string, patterns: readonly RegExp[]) => patterns.flatMap((p) => [...text.matchAll(p)].map((m) => m.index + m[0].length))
const jointsOf = (text: string, joints = JOINTS) => ends(text, joints).filter((at) => !inside(text, at) && !CLOSING.test(text.slice(at)))

/** Only in a narrow column. */
const NARROW_JOINTS = [/(です)(?=けど)/g, /(た)(?=でしょう)/g, /(円)(?=お[\u4e00-\u9fff])/g, /([^（「『〜／＝+\sおご])(?=（[^　])/g, /(当社)(?=[ァ-ヺ])/g, /([\u4e00-\u9fff]{2})(?=切れ)/g, /([ァ-ヺー]{3})(?=サービス|スケジュール|キャスター)/g, /([ァ-ヺー]{8})(?=[をがはにでの])/g]

/** After a mark there is always a place, never before a slash, a dot or a colon: 安い／|安くない. */
const MARKS = [/[、。？！／；](?=[^」』）、。？！／；])/g]
/** In a narrow column, and in a long list, after a dot too: 安全保障・|社会保障. */
const DOTS = [/[^・／]{2}・(?=[^・／]{2})/g]

/** A long pattern breaks before its second 〜: 疑問詞を伴って|〜ことか. */
const BEFORE_TILDE = [/[^〜～][^\P{L}おご](?=[〜～][\p{L}（])/gu]

/** And a long phrase after a colon: （話し言葉：|ったらない）, （丁寧形：|〜てやみません）. */
const AFTER_COLON = [/：(?=.{4})/g]

/** One quoted in a narrow column breaks there from five characters on, and as お待ち|ください does: 〜のは|〜だ, お〜|ください. */
const NARROW_TILDE = [...BEFORE_TILDE, /[おご]〜(?=くださ|いただ)/g]
const TILDE_PHRASE = 4

/** In a cell of a notice's table: after the 〜 of two times, between a weekday and a time, and in a list of short words. */
const CELL_JOINTS = [/(?:[時分半]|:[0-9]{2})〜(?=[午0-9一二三四五六七八九十])/g, /[月火水木金土日](?=[0-9]{1,2}:)/g, /[^・／（]・[^・／]・(?=[^・／]{2})/g]

const NO_MARK = [/.(?=[／・：；])/g]
/** The longest phrase that stays whole in a narrow column. */
const NARROW_PHRASE = 6

/** The longest phrase that is never cut in running text; a longer one may also break between its words. */
const LONG_PHRASE = 9
/** One that could be longer than a line of a phone with large text also breaks at its joints. */
const LINE_PHRASE = 10
/** And this one would fill the line. */
const FULL_LINE = 13
/** The text is in a narrow column, by itself, as a pattern quoted in a sentence or in a cell of a notice's table. */
export type Narrow = boolean | 'quote' | 'cell'
const placesOf = new Map<string, ReadonlySet<number>>()

/** Where a line of running text may break (positions in `text`, which may hold a blank); `narrow`: at the joints of a phrase too. */
export function lineBreaks(text: string, narrow: Narrow = false): ReadonlySet<number> {
  const key = narrow ? `${text}|${narrow}` : text
  let out = placesOf.get(key)
  if (!out) {
    if (placesOf.size > 4000) placesOf.clear()
    placesOf.set(key, (out = findBreaks(text, narrow)))
  }
  return out
}

function findBreaks(text: string, narrow: Narrow): Set<number> {
  const places = new Set<number>()
  /** Adds the places that are in a piece longer than `longest`. */
  const split = (more: Iterable<number>, longest: number) => {
    const edges = [0, ...[...places].sort((a, b) => a - b), text.length]
    for (const at of more) {
      const k = edges.findIndex((e) => e > at)
      if (k > 0 && edges[k] - edges[k - 1] > longest) places.add(at)
    }
  }
  if (!KANA_WORD.test(text) || (narrow && text.length > KANA_CELL)) {
    const hole = text.indexOf(BLANK)
    const flat = hole < 0 ? text : text.replace(BLANK, HOLE)
    const { phrase, word } = breaks(flat)
    for (const i of afterTilde(flat)) {
      phrase.delete(i)
      word.delete(i)
    }
    const at = (i: number) => (hole >= 0 && i > hole ? i + BLANK.length - 1 : i)
    for (const p of phrase) places.add(at(p))
    split([...word].filter((w) => !weak(flat, w)).map(at), LONG_PHRASE)
  }
  for (const p of ends(text, narrow ? [...MARKS, ...DOTS] : MARKS)) places.add(p)
  for (const p of ends(text, NO_MARK)) places.delete(p)
  split([...ends(text, AFTER_COLON), ...ends(text, BEFORE_TILDE), ...jointsOf(text, LONG_JOINTS)], LINE_PHRASE)
  split(ends(text, LABEL_JOINTS), LONG_PHRASE - 1)
  const joints = jointsOf(text)
  if (narrow) {
    if (narrow === 'quote') split(ends(text, NARROW_TILDE), TILDE_PHRASE)
    if (narrow === 'cell') for (const p of ends(text, CELL_JOINTS)) places.add(p)
    split(joints, NARROW_PHRASE)
    split(jointsOf(text, NARROW_JOINTS), NARROW_PHRASE)
  } else {
    // 飲みません|でした only in a phrase that fills a line.
    split(joints.filter((p) => !text.startsWith('でした', p)), LINE_PHRASE)
    split(joints, FULL_LINE)
    split(ends(text, DOTS), LINE_PHRASE)
  }
  return places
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
  if (KANA_WORD.test(text)) phrase.clear()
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

/** The places of a whole sentence of squares, one character for each. */
interface Places {
  text: string
  /** At a joint or between words. */
  good: ReadonlySet<number>
  /** Before an ending or a helper too. */
  word: ReadonlySet<number>
}
let lastPlaces: Places | undefined
function placesIn(cells: readonly Cell[]): Places {
  const text = cells.map((c) => (c.blank === undefined ? c.ch : HOLE)).join('')
  if (lastPlaces?.text === text) return lastPlaces
  const { word } = breaks(text)
  return (lastPlaces = { text, word, good: new Set([...jointsOf(text), ...[...word].filter((i) => !weak(text, i))]) })
}

/**
 * Cut a phrase that is longer than a line: at the blank's edges, at a joint or between words, before an ending, and only
 * when it has none of these inside a word, but never under a reading. `start` is its place in the sentence.
 */
function cut(unit: Cell[], cols: number, start: number, { text, good, word }: Places, torn?: { words: number }): Cell[][] {
  const out: Cell[][] = []
  let rest = unit
  while (rest.length > cols) {
    const from = start + unit.length - rest.length
    let at = 0
    const last = (least: number, ok: (place: number, i: number) => boolean) => {
      for (let i = cols; i >= least && !at; i--) if (ok(from + i, i) && !covered(rest, i)) at = i
    }
    const starts = (i: number) => !CLOSING.test(rest[i].ch)
    last(1, (_, i) => (rest[i].blank === undefined) !== (rest[i - 1].blank === undefined) && starts(i))
    last(2, (p) => good.has(p))
    last(1, (p) => word.has(p))
    if (!at && torn) torn.words += 1
    last(2, (p, i) => ENDING.test(text.slice(p)) && starts(i))
    if (!at && torn) torn.words += 1
    last(2, (p, i) => !inside(text, p) && starts(i))
    last(1, (_, i) => starts(i))
    out.push(rest.slice(0, at || cols))
    rest = rest.slice(at || cols)
  }
  out.push(rest)
  return out
}

/** Rows of at most `cols` squares. A closing mark that would start a row, or need one more square, hangs in the last. */
export function rowsOf(units: readonly Cell[][], cols: number, torn?: { words: number }): Cell[][] {
  const rows: Cell[][] = [[]]
  let start = 0
  const pieces = units.flatMap((u) => {
    start += u.length
    const fits = u.length <= cols || (u.length === cols + 1 && /^[。、？！」]$/.test(u.at(-1)!.ch))
    return fits ? [u] : cut(u, cols, start - u.length, placesIn(units.flat()), torn)
  })
  for (const unit of pieces) {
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
 * `max`, as even as they can be without cutting a word or making a closing mark share a square.
 */
export function bestCols(units: readonly Cell[][], max: number, min = 5): number {
  const total = units.reduce((n, u) => n + u.length, 0)
  if (total <= max) return Math.max(total, min)
  const at = (cols: number) => {
    const torn = { words: 0 }
    const rows = rowsOf(units, cols, torn)
    return { rows: rows.length, hanging: rows.flat().filter((c) => c.hang).length, torn: torn.words }
  }
  const most = at(max)
  let best = max
  for (let cols = max - 1; cols >= min; cols--) {
    const x = at(cols)
    if (x.rows > most.rows) break
    if (x.hanging <= most.hanging && x.torn <= most.torn) best = cols
  }
  return best
}
