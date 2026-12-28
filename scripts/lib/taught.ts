/**
 * "Taught before use": every study-path step may only use the verb and adjective forms and the grammar
 * that earlier steps (this level's path, or a lower level) have taught. The Japanese of each step is
 * tokenized with kuromoji (IPADIC, the tokenizer of the furigana checks) and every form or grammar
 * point it uses is compared with the step that introduces it.
 *
 * The order follows the textbook order of the site's grammar lessons (みんなの日本語 / Genki): the polite
 * endings です and ます first (N5 "Sentence basics", concepts only), the noun negative じゃありません (N5
 * grammar 1), the verb forms ません / ました (3), the adjective forms and でした (5), then the て-form (7),
 * the ない-form (8), the plain forms (9), and at N4 the potential (1), volitional (2), conditionals (3), imperative (4), passive and
 * causative (8).
 *
 * A use is accepted where the text explains it: a `gloss` on the example or block names the features
 * it uses ahead of time (see GLOSSES), shown to the learner under the sentence.
 */
import { foldKanji, vocabOrder, type FoldedLevel } from '../../src/lib/foldedKanji.ts'
import { readerPath, type Reader } from '../../src/lib/readerPath.ts'
import { join } from 'node:path'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { topicSections } from '../../src/lib/topicReader.ts'
import {
  LEVELS,
  type AheadFile,
  type AheadNote,
  type CheckpointData,
  type Drill,
  type GrammarFile,
  type KanjiFile,
  type Level,
  type ListeningFile,
  type PathFile,
  type PathStep,
  type ReadingFile,
  type TopicFile,
  type TopicIndex,
  type VocabItem,
} from '../../src/data/schema.ts'
import { pathStepKey } from '../../src/lib/path.ts'
import { checkpointVerbForms } from '../../src/lib/conjDrill.ts'
import type { VerbForm } from '../../src/lib/conjugate.ts'
import { CONTENT, DATA, existsSync, lower, readJson } from './paths.ts'

export interface Token {
  surface_form: string
  pos: string
  pos_detail_1: string
  conjugated_type: string
  conjugated_form: string
  basic_form: string
}
export interface FullTokenizer {
  tokenize(text: string): Token[]
}

// ---------------------------------------------------------------------------------------------
// Features: forms and grammar points, and the path step that teaches each one.
// ---------------------------------------------------------------------------------------------

export interface Feature {
  /** Where it is taught: a level and the key of a step of that level's path. */
  level: Level
  step: string
  en: string
  zhHant: string
}

const f = (level: Level, step: string, en: string, zhHant: string): Feature => ({ level, step, en, zhHant })

export const FEATURES = {
  // N5 "Sentence basics": the polite endings, no conjugation
  polite: f('N5', 'topic:sentence-basics', 'polite endings ます / です', '禮貌句尾（ます／です）'),
  // N5 grammar
  nounNeg: f('N5', 'grammar:1', 'noun + じゃありません', '名詞＋じゃありません'),
  politeForms: f('N5', 'grammar:3', '〜ません / 〜ました / 〜ませんでした', '〜ません／〜ました／〜ませんでした'),
  adjPolite: f('N5', 'grammar:5', 'adjective + です (〜くないです, 〜かったです, 〜じゃありません)', '形容詞＋です（〜くないです、〜かったです、〜じゃありません）'),
  deshita: f('N5', 'grammar:5', '〜でした', '〜でした'),
  mashou: f('N5', 'grammar:6', '〜ましょう', '〜ましょう'),
  tai: f('N5', 'grammar:6', '〜たい', '〜たい'),
  te: f('N5', 'grammar:7', 'て-form', 'て形'),
  teMoIi: f('N5', 'grammar:7', '〜てもいい', '〜てもいい'),
  naiForm: f('N5', 'grammar:8', 'ない-form (〜ないで, 〜なければ, 〜なくても)', 'ない形（〜ないで、〜なければ、〜なくても）'),
  kute: f('N5', 'grammar:8', '〜くて / 〜で', '〜くて／〜で'),
  teKara: f('N5', 'grammar:8', '〜てから', '〜てから'),
  plain: f('N5', 'grammar:9', 'plain form', '普通形'),
  tari: f('N5', 'grammar:9', '〜たり〜たり', '〜たり〜たり'),
  toOmou: f('N5', 'grammar:10', '〜と思う', '〜と思う'),
  toIu: f('N5', 'grammar:10', '〜と言う', '〜と言う'),
  deshou: f('N5', 'grammar:10', '〜でしょう / 〜だろう', '〜でしょう／〜だろう'),
  kotoGaDekiru: f('N5', 'grammar:10', '〜ことができる', '〜ことができる'),
  tsumori: f('N5', 'grammar:10', '〜つもり', '〜つもり'),
  kara: f('N5', 'grammar:11', '〜から (because)', '〜から（因為）'),
  node: f('N5', 'grammar:11', '〜ので (because)', '〜ので（因為）'),
  but: f('N5', 'grammar:11', '〜が / 〜けど (but)', '〜が／〜けど（但是）'),
  sugiru: f('N5', 'grammar:12', '〜すぎる', '〜すぎる'),
  naru: f('N5', 'grammar:13', '〜くなる / 〜になる', '〜くなる／〜になる'),
  nDesu: f('N5', 'grammar:14', '〜んです', '〜んです'),
  // N4 grammar
  potential: f('N4', 'grammar:1', 'potential form', '可能形'),
  volitional: f('N4', 'grammar:2', 'volitional form', '意向形'),
  conditional: f('N4', 'grammar:3', 'conditional (〜ば / 〜たら / 〜なら / 〜と)', '條件形（〜ば／〜たら／〜なら／〜と）'),
  temo: f('N4', 'grammar:3', '〜ても', '〜ても'),
  imperative: f('N4', 'grammar:4', 'imperative (〜なさい, command form)', '命令形（〜なさい）'),
  teAux: f('N4', 'grammar:5', '〜てみる / 〜ておく / 〜てある / 〜てしまう', '〜てみる／〜ておく／〜てある／〜てしまう'),
  teGive: f('N4', 'grammar:6', '〜てあげる / 〜てくれる / 〜てもらう', '〜てあげる／〜てくれる／〜てもらう'),
  hearsay: f('N4', 'grammar:7', '〜そうだ / 〜らしい / 〜ようだ / 〜みたいだ', '〜そうだ／〜らしい／〜ようだ／〜みたいだ'),
  passive: f('N4', 'grammar:8', 'passive form', '被動形'),
  causative: f('N4', 'grammar:9', 'causative form', '使役形'),
  nagara: f('N4', 'grammar:10', '〜ながら', '〜ながら'),
  noniShi: f('N4', 'grammar:11', '〜のに / 〜し', '〜のに／〜し'),
} as const satisfies Record<string, Feature>
export type FormId = keyof typeof FEATURES
/** A form, or a grammar point `g:<id>` found by its keys (GRAMMAR_KEYS). */
export type FeatureId = FormId | `g:${string}`

/**
 * Grammar points (N4–N1) found in text by regular expressions: `true` uses the point's own `keys`, a list
 * replaces them with tighter ones. Points left out cannot be told from ordinary words by their spelling
 * (って, ように, 合う, 通す, 〜的, まで…) or are forms already found above (passive, 〜ておく…).
 */
export const GRAMMAR_KEYS: Record<string, true | string[]> = {
  // N5
  'n5-g-086': true, // 〜たほうがいい
  // N4
  'n4-g-006': true, // 〜ために
  'n4-g-033': true, // 〜ちゃう
  'n4-g-039': true, // 〜ていただけませんか
  'n4-g-041': true, // 〜てほしい
  'n4-g-049': ['はず(です|だ|が|では|じゃ|な|の)'], // not 恥ずかしい
  'n4-g-056': ['(?<=[いきしちにひみりぎじびえけせてねめれ])(やす|にく)(い|く|かっ|そう)'],
  'n4-g-059': true, // 〜たばかり
  'n4-g-060': true, // 〜までに
  'n4-g-071': ['とか[^、。]*とか'],
  'n4-g-073': true, // 〜かどうか
  'n4-g-076': ['と言ってい(まし)?た'],
  'n4-g-077': true, // 〜によると
  'n4-g-078': true, // 〜について
  'n4-g-083': ['(音|におい|匂い|味|声)が(する|し)'],
  'n4-g-084': true, // 〜まま
  'n4-g-086': ['しか(?![っしたるめらりれろ])[^。、]*(ない|ません|なかった)'], // not 叱らない
  'n4-g-087': ['(?<!た|だ)ばかり'],
  'n4-g-088': ['ほど[^、。]*(ない|ません)'],
  'n4-g-089': true, // 〜ずつ
  'n4-g-090': true, // 〜おきに
  'n4-g-093': ['いらっしゃ(?!い)', '召し上が', 'おっしゃ', 'ご覧', 'ご存じ'],
  'n4-g-094': ['[おご][一-鿿]{1,2}にな[りるっ]'],
  'n4-g-095': ['[おご][一-鿿]{1,2}ください'],
  'n4-g-097': ['拝見', '伺', '参ります', '参りました', '申します', '申しました', 'おります', 'おりました'],
  'n4-g-102': true, // 〜かな／〜かしら
  'n4-g-103': true, // 〜なきゃ
  'n4-g-104': true, // 〜てもかまわない
  'n4-g-105': true, // 〜てはだめ
  'n4-g-108': ['ような気', 'みたいな気'],
  // N3
  'n3-g-011': true, // 〜一方だ
  'n3-g-117': true, // 〜ごとに
  'n3-g-118': true, // 〜てごらん
  // looks (young, like a student); not よく見える, きれいに見える (can be seen well) and みんなに見える (can be seen by all)
  'n3-g-119': ['(?<!よ|早|遅|遠|近|高|べ)く見え(?!ない|ませ)', '(?<!きれい|はっきり|非常|みんな|目|人)に見え(?!ない|ませ|るよう)'],
  'n2-g-139': ['のもとで(?!す|し)', 'のもとに'], // 〜のもとで; not トラブルのもとです
  'n2-g-140': ['だけまし(?!た)'], // 〜だけましだ; not いただけました
  'n3-g-120': true, // 〜とは限らない
  'n2-g-141': ['も[^、。もば]{1,8}(?<!れ)ば、?[^、。もば]{1,10}も'], // 〜も〜ば〜も
  'n2-g-142': ['[ただ](上|うえ)で'], // 〜た上で
  'n1-g-133': true, // 〜もそこそこに
  'n1-g-134': true, // 〜て久しい
  'n1-g-135': true, // 〜あっての
  'n1-g-138': true, // 〜にかこつけて
  'n1-g-139': true, // 〜ぐるみ
  'n1-g-140': true, // 〜を兼ねて
  'n1-g-141': ['(けが|怪我|熱|病気|反対|痛み|無理)を押して'], // not ボタンを押して
  'n1-g-142': ['[てで]みせ(る|ます|た|まし)'], // 〜てみせる
  'n1-g-143': ['(?<!食べ)(?<!飲み)放題'], // 〜放題; 食べ放題 and 飲み放題 are words of N4 and N3
  'n1-g-144': ['[ただの]かい(が|も)'], // 〜かいがある／〜かいもなく
  'n1-g-145': true, // 〜を機に
  'n1-g-146': ['[いきしちにひみりぎじびえけせてねべめれ]まく(り|る|っ)'], // 〜まくる
  'n3-g-015': ['[えけげせてねべめれ]ば[^、。]{0,6}ほど', 'なら[^、。]{1,8}?ほど'], // not かばんほど
  'n3-g-024': true, // 〜せいで
  'n3-g-026': true, // 〜からこそ
  'n3-g-030': true, // 〜わけではない
  'n3-g-033': ['[うくぐすつぬぶむる]ことは(ない|なかった|ありません)'], // not そんなことはありません
  'n3-g-043': ['に関し', 'に関する'],
  'n3-g-044': true, // 〜に対して
  'n3-g-045': true, // 〜にとって
  'n3-g-046': ['(?<!う|よう|た|だ)として(?!も)'], // not 〜ようとして, 〜たとしても
  'n3-g-054': true, // 〜なんて
  'n3-g-060': true, // 〜さえ
  'n3-g-062': true, // 〜だけでなく
  'n3-g-063': ['(?<![一二三四五六七八九十0-9０-９])[うくぐすつぬぶむる]しか(ない|なかった|ありません)'], // not 〜しか〜ない (only), 一つしか
  'n3-g-064': true, // 〜に違いない
  'n3-g-066': true, // 〜べきだ
  'n3-g-068': ['だもん'],
  'n3-g-070': ['っけ(?=[。？！、」]|ね)'], // not せっけん
  'n3-g-071': true, // 〜ことになっている
  'n3-g-072': true, // 〜ことにしている
  'n3-g-073': ['どおり', 'とおりに'],
  'n3-g-075': true, // 〜ずに済む
  'n3-g-076': ['(よ|[おこごそとのぼもろ])うとし(ない|ません|なかった)'],
  'n3-g-078': true, // 〜てもらえませんか
  'n3-g-079': true, // 〜させてもらう
  'n3-g-080': true, // 〜ていただけないでしょうか
  'n3-g-081': true, // 〜ばいいのに
  'n3-g-082': ['(?<!ちょっ)といい(なあ|な|ね|のに|けど|が|んだけど|んですが|のですが|ですね|ですが)'], // 〜といいね (hope), not advice 〜といい or ちょっといい
  'n3-g-083': true, // 〜させてあげる
  'n3-g-089': true, // 〜だらけ
  'n3-g-090': ['がち(だ|で|な|に|です)'],
  'n3-g-097': ['[0-9０-９一二三四五六七八九十百何][年月日週間時]*ぶり'],
  'n3-g-101': ['(?<!目)を通(し|じ)て'], // 〜を通じて, not 目を通す
  'n3-g-102': true, // 〜をもとに
  'n3-g-103': true, // 〜を中心に
  'n3-g-108': true, // 〜ような気がする
  'n3-g-110': true, // 〜たつもり
  'n3-g-112': true, // 〜てたまらない
  'n3-g-113': ['(?<!っ)て(仕方が|しょうが)(ない|なかった|ありません)'], // 〜て仕方がない, not 〜たってしょうがない
  'n3-g-114': true, // 〜ないかな
  'n3-g-116': true, // 〜ばよかったのに
  // N2
  'n2-g-012': ['次第(で|だ|です)'], // not 〜次第 (as soon as), 次第に
  'n2-g-037': true, // 〜ないことには
  'n2-g-047': true, // 〜どころではない
  'n2-g-053': ['もの(だ|です)から', 'もんだから', 'もので、'],
  'n2-g-056': true, // 〜だけあって
  'n2-g-073': true, // 〜をもって
  'n2-g-086': true, // 〜かねない
  'n2-g-087': true, // 〜おそれがある
  'n2-g-089': ['かねます', 'かねる'],
  'n2-g-093': true, // 〜ほかない
  'n2-g-096': true, // 〜までもない
  'n2-g-104': ['のことだから'], // 〜ことだから (彼のことだから), not 終わったことだから
  'n2-g-110': true, // 〜づらい
  'n2-g-111': true, // 〜っこない
  'n2-g-113': ['たての', 'たてだ'],
  'n2-g-121': true, // 〜くらいなら
  'n2-g-123': true, // 〜とされる
  'n2-g-124': true, // 〜とみられる／〜と思われる
  'n2-g-126': true, // 〜において
  'n2-g-127': true, // 〜にて
  'n2-g-128': true, // 〜につき
  'n2-g-132': ['た末[に、]', 'の末、'], // not 今月の末に
  'n2-g-135': true, // 〜というより
  // N1
  'n1-g-019': true, // 〜だに
  'n1-g-020': true, // 〜たりとも
  'n1-g-034': true, // 〜ようでは
  'n1-g-044': ['であれ、', 'であろうと', 'であろうが'], // not であれほど
  'n1-g-050': true, // 〜ゆえ
  'n1-g-052': true, // 〜ばこそ
  'n1-g-059': true, // 〜んばかり
  'n1-g-066': true, // 〜を踏まえて
  'n1-g-076': true, // 〜であれ〜であれ
  'n1-g-077': true, // 〜なり〜なり
  'n1-g-081': ['(る|た|する)に足(る|らない|りない)'], // not すぐに足りない
  'n1-g-082': true, // 〜に堪えない
  'n1-g-089': true, // 〜ずにはすまない
  'n1-g-094': true, // 〜ないものでもない
  'n1-g-113': true, // 〜にかたくない
  'n1-g-122': true, // 〜を前提に
  'n1-g-125': true, // 〜にかかっている
  'n1-g-129': true, // 〜てもともとだ
}

export interface Use {
  feature: FeatureId
  /** The words that show it. */
  at: string
}

// ---------------------------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------------------------

const E_TO_U: Record<string, string> = { え: 'う', け: 'く', げ: 'ぐ', せ: 'す', て: 'つ', ね: 'ぬ', べ: 'ぶ', め: 'む', れ: 'る' }

/** Set phrases learnt as words (greetings): their forms are not grammar yet. */
const SET_PHRASES = [
  'ございます', 'ございました', 'お願いします', 'お世話になります', 'お世話になる', 'お世話になりました',
  // The question of most reading items
  'について、正しいものはどれですか', 'について正しいものはどれですか', 'おねがいします', 'いただきます', 'ごちそうさまでした', 'いってきます',
  'いってらっしゃい', 'いってまいります', 'おやすみなさい', 'お休みなさい', 'ごめんなさい', 'ごめんください', 'どういたしまして',
  'はじめまして', 'よろしくお願いします', 'お疲れさまでした', 'おつかれさまでした', 'お大事に', 'いらっしゃいませ',
  'かしこまりました', 'お待たせしました', 'すみません', '失礼します', 'しつれいします', 'わかりました', '分かりました',
  'おめでとうございます', 'ありがとうございました', 'ただいま', 'おかえりなさい', 'お帰りなさい', 'ください',
  // The question of every 発話表現 item, read by the narrator
  '何と言いますか', 'なんと言いますか',
]

const OK_WORDS = new Set(['いい', 'よい', 'よろしい', 'かまう'])

/** Endings that hang on the word before them: auxiliaries, て / から / ね, helper verbs (〜ている, 〜てくれる). */
const attached = (t: Token) =>
  t.pos === '助動詞' ||
  t.basic_form === 'みたい' ||
  (t.pos === '助詞' && (t.pos_detail_1 === '接続助詞' || t.pos_detail_1 === '終助詞')) ||
  ((t.pos === '動詞' || t.pos === '形容詞') && (t.pos_detail_1 === '非自立' || t.pos_detail_1 === '接尾')) ||
  (t.pos === '名詞' && t.pos_detail_1 === '接尾')

/** The words of tokens from..to (inclusive) with the word they hang on and their endings: 運んでくれて, 早いね, 雨だから. */
function phraseAt(ts: readonly Token[], from: number, to = from): string {
  let start = from
  while (start > 0 && attached(ts[start])) start--
  let end = to + 1
  while (end < ts.length && attached(ts[end])) end++
  return ts.slice(start, end).map((t) => t.surface_form).join('').replace(/[、。，！？!?]+$/, '')
}

/** The whole words around characters [from, to) of a text: 召し上が → 召し上がります. */
export function wordsAround(ts: readonly Token[], from: number, to: number): string {
  let pos = 0
  let first = -1
  let last = -1
  ts.forEach((t, k) => {
    const end = pos + t.surface_form.length
    if (end > from && pos < to) {
      if (first < 0) first = k
      last = k
    }
    pos = end
  })
  return first < 0 ? '' : phraseAt(ts, first, last)
}

/**
 * Is ts[i] (ある / ない) the negative of a noun (学生じゃ / 学生では) or of an adjective (静かじゃ, 高く)?
 * null when it is something else (本がありません).
 */
function negativeOf(ts: readonly Token[], i: number): 'noun' | 'adj' | null {
  const p = ts[i - 1]
  if (!p) return null
  if (p.pos === '形容詞' && p.conjugated_form === '連用テ接続') return 'adj'
  let before: Token | undefined
  if (p.surface_form === 'じゃ') before = ts[i - 2]
  else if (p.surface_form === 'は' && ts[i - 2]?.surface_form === 'で') before = ts[i - 3]
  else return null
  if (!before) return null
  return before.pos_detail_1 === '形容動詞語幹' ? 'adj' : 'noun'
}

export class FormDetector {
  private godan = new Map<string, boolean>()
  constructor(
    readonly tokenizer: FullTokenizer,
    /** Words that are vocabulary items in their own right (売れる, 聞こえる…): never a potential form. */
    private words: ReadonlySet<string>,
  ) {}

  /** Is `verb` (dictionary form) a 五段 verb? */
  private isGodan(verb: string): boolean {
    let v = this.godan.get(verb)
    if (v === undefined) {
      const t = this.tokenizer.tokenize(verb)
      v = t.length === 1 && t[0].pos === '動詞' && t[0].conjugated_type.startsWith('五段') && t[0].basic_form === verb
      this.godan.set(verb, v)
    }
    return v
  }

  /** 行ける, 読める…: an 一段 verb that is the potential of a 五段 verb and not a word of its own. */
  private isPotential(t: Token): boolean {
    const b = t.basic_form
    // Kana-only "verbs" are mostly misread words (まえ → まえる).
    if (t.pos !== '動詞' || t.conjugated_type !== '一段' || this.words.has(b) || b.length < 2 || !/[一-鿿]/.test(t.surface_form)) return false
    const u = E_TO_U[b.at(-2)!]
    const base = b.slice(0, -2) + u
    return !!u && this.words.has(base) && this.isGodan(base)
  }

  uses(markup: string, phrases: readonly string[] = []): Use[] {
    let text = stripFurigana(markup)
    // A word drill in kana (pronunciation, counters): too short to read as grammar.
    if (!/[一-鿿々。、？！「」\s]/.test(text)) return []
    for (const p of [...phrases, ...SET_PHRASES].sort((a, b) => b.length - a.length)) if (p) text = text.split(p).join('。')
    // A blank （　） stands for a missing word: keep the sentence around it apart.
    text = text.replace(/（\s*）|（　）|＿+/g, '。')
    const ts = this.tokenizer.tokenize(text)
    const out: Use[] = []
    // A word on its own in its dictionary form (a table cell, a list) is how words are cited, not plain style.
    const content = ts.filter((t) => t.pos !== '記号')
    if (content.length === 1 && content[0].conjugated_form === '基本形') return []
    const add = (feature: FeatureId, i: number, to = i) => out.push({ feature, at: phraseAt(ts, i, to) })
    const at = (i: number): Token | undefined => ts[i]
    const is = (t: Token | undefined, pos: string, base?: string) => !!t && t.pos === pos && (base === undefined || t.basic_form === base)
    const isVerb = (t: Token | undefined) => !!t && t.pos === '動詞'
    const isAux = (t: Token | undefined, base: string) => is(t, '助動詞', base)

    for (let i = 0; i < ts.length; i++) {
      const t = ts[i]
      const prev = at(i - 1)
      const next = at(i + 1)
      const next2 = at(i + 2)

      if (isAux(t, 'です') && t.conjugated_form === '連用形' && isAux(next, 'た') && !isAux(prev, 'ん')) {
        add(prev?.pos_detail_1 === '形容動詞語幹' ? 'adjPolite' : 'deshita', i, i + 1)
        continue
      }
      if (isAux(t, 'ます')) {
        // じゃありません / ではありません / 〜くありません: the negative of a noun or an adjective
        const neg = prev?.basic_form === 'ある' ? negativeOf(ts, i - 1) : null
        if (t.conjugated_form === '未然ウ接続') add('mashou', i)
        else if (neg) add(neg === 'noun' && !isAux(at(i + 2), 'です') ? 'nounNeg' : neg === 'noun' ? 'deshita' : 'adjPolite', i)
        else if (isAux(next, 'ん') || isAux(next, 'た')) add('politeForms', i)
        else add('polite', i)
        continue
      }
      if (isAux(t, 'たい') && isVerb(prev)) add('tai', i)

      if (this.isPotential(t)) add('potential', i)
      if (t.pos === '動詞' && t.pos_detail_1 === '接尾') {
        if (t.basic_form === 'られる') add(prev?.basic_form === '来る' || prev?.conjugated_type === '一段' ? 'potential' : 'passive', i)
        // 来られる is read 来ら (きたる) + れる
        else if (t.basic_form === 'れる') add(prev?.surface_form === '来ら' ? 'potential' : 'passive', i)
        else if (t.basic_form === 'せる' || t.basic_form === 'させる') add('causative', i)
      }
      // する → される / させる are tokenized as さ + れる / せる
      if (isVerb(t) && t.basic_form === 'する' && t.surface_form === 'さ' && next?.basic_form === 'れる') add('passive', i)

      // Volitional (not ましょう / でしょう / だろう, which are auxiliaries)
      if (isVerb(t) && t.conjugated_form === '未然ウ接続' && (isAux(next, 'う') || isAux(next, 'よう'))) add('volitional', i)
      if (isVerb(t) && t.conjugated_form === '未然形' && t.conjugated_type === '一段' && isAux(next, 'よう')) add('volitional', i)

      // Imperative: command forms, and 〜なさい after a verb stem
      if (isVerb(t) && /^命令[ｅｒｙ]/.test(t.conjugated_form) && t.basic_form !== 'くれる') add('imperative', i)
      if (isVerb(t) && t.basic_form === 'なさる' && t.conjugated_form === '命令ｉ' && prev && isVerb(prev)) add('imperative', i)

      // Conditionals
      if (is(t, '助詞', 'ば') && prev && (isVerb(prev) || prev.pos === '形容詞') && prev.conjugated_form === '仮定形') add('conditional', i)
      if (is(t, '助詞', 'ば') && isAux(prev, 'ない') && prev?.conjugated_form === '仮定形') add('naiForm', i)
      if (isAux(t, 'た') && t.conjugated_form === '仮定形') add('conditional', i)
      if (isAux(t, 'だ') && t.conjugated_form === '仮定形') add('conditional', i)
      if (t.pos === '助詞' && t.pos_detail_1 === '接続助詞' && t.surface_form === 'と' && prev && (isVerb(prev) || prev.pos === '助動詞' || prev.pos === '形容詞'))
        if (!(prev.basic_form === 'よる' && at(i - 2)?.surface_form === 'に')) add('conditional', i)

      // て-form and what follows it
      if (t.pos === '助詞' && t.pos_detail_1 === '接続助詞' && (t.surface_form === 'て' || t.surface_form === 'で')) {
        if (prev?.pos === '形容詞') add('kute', i)
        else if (isAux(prev, 'ない')) add('naiForm', i)
        else if (prev && (isVerb(prev) || prev.pos === '助動詞')) {
          add('te', i)
          const b = next?.basic_form
          if (b === 'みる' || b === 'おく' || b === 'ある' || b === 'しまう') add('teAux', i)
          else if (b === 'あげる' || b === 'くれる' || b === 'もらう' || b === 'やる' || b === 'いただく' || b === 'くださる') {
            if (!(b === 'くださる' && next?.conjugated_form.startsWith('命令'))) add('teGive', i)
          } else if (b === 'から' && next?.pos === '助詞') add('teKara', i)
          else if (b === 'も' && next?.pos === '助詞') add(OK_WORDS.has(next2?.basic_form ?? '') ? 'teMoIi' : 'temo', i)
        }
      }
      if (t.pos === '助詞' && t.pos_detail_1 === '接続助詞' && (t.surface_form === 'ても' || t.surface_form === 'でも')) {
        add(OK_WORDS.has(next?.basic_form ?? '') ? 'teMoIi' : 'temo', i)
      }
      if (t.pos === '助詞' && t.basic_form === 'ちゃ' && isVerb(prev)) add('te', i)
      if (isAux(t, 'だ') && t.conjugated_form === '連用形' && t.surface_form === 'で' && next?.pos !== '助動詞' && !['は', 'も'].includes(next?.surface_form ?? ''))
        add('kute', i)

      // Negative ない: after a verb, an adjective or じゃ / では
      if (isAux(t, 'ない') || (t.pos === '形容詞' && t.basic_form === 'ない' && (prev?.surface_form === 'じゃ' || prev?.surface_form === 'では'))) {
        const polite = isAux(next, 'です') || (isAux(next, 'た') && isAux(next2, 'です'))
        if (t.conjugated_form === '連用デ接続' || next?.surface_form === 'で' || (t.conjugated_form === '連用テ接続' && next?.surface_form === 'て')) add('naiForm', i)
        else if (t.conjugated_form === '仮定形') {
          /* handled with ば */
        } else if (t.conjugated_form === '連用テ接続' && next?.surface_form === 'ちゃ') add('naiForm', i)
        else if (prev?.pos === '形容詞' || isAux(prev, 'たい') || prev?.surface_form === 'じゃ' || prev?.surface_form === 'では')
          add(polite ? (isAux(prev, 'たい') ? 'tai' : prev?.pos === '形容詞' || negativeOf(ts, i) === 'adj' ? 'adjPolite' : isAux(next, 'た') ? 'deshita' : 'nounNeg') : 'plain', i)
        else if (isVerb(prev) || prev?.pos === '助動詞') add('plain', i)
      }

      // Past た / だ (not ました / でした): plain past, or an adjective's past before です
      if (isAux(t, 'た') && t.conjugated_form === '基本形' && prev && !isAux(prev, 'ます') && !isAux(prev, 'です')) {
        if (isAux(prev, 'たい') || (isAux(prev, 'ない') && isAux(at(i - 2), 'たい'))) add(isAux(next, 'です') ? 'tai' : 'plain', i)
        else if (prev.pos === '形容詞' || (isAux(prev, 'ない') && (at(i - 2)?.pos === '形容詞' || at(i - 2)?.surface_form === 'じゃ')))
          add(isAux(next, 'です') ? 'adjPolite' : 'plain', i)
        else add('plain', i)
      }
      if (is(t, '助詞', 'たり') || (t.pos === '助詞' && t.surface_form === 'だり')) add('tari', i)

      // Dictionary form of a verb, and the plain copula だ
      if (isVerb(t) && t.conjugated_form === '基本形') add('plain', i)
      if (isAux(t, 'だ') && t.conjugated_form === '基本形' && t.surface_form === 'だ') add('plain', i)
      if (isAux(t, 'だ') && t.conjugated_form === '未然ウ接続') add('deshou', i)
      if (isAux(t, 'です') && t.conjugated_form === '未然形' && isAux(next, 'う')) add('deshou', i)

      // い-adjective: before です (polite), before a noun (fine), otherwise plain
      if (t.pos === '形容詞' && t.pos_detail_1 === '自立' && t.conjugated_form === '基本形') {
        if (isAux(next, 'です')) add('adjPolite', i)
        else if (next && (next.pos === '名詞' || next.pos === '連体詞')) {
          /* before a noun */
        } else if (next?.surface_form === 'じゃ' || next?.surface_form === 'では') {
          /* 面白いじゃありません: a learner's mistake shown as a wrong option, not plain style */
        } else if (!(t.basic_form === 'ない' && (prev?.surface_form === 'じゃ' || prev?.surface_form === 'では'))) add('plain', i)
      }
      if (t.pos === '形容詞' && t.conjugated_form === '連用テ接続' && next?.basic_form === 'なる') add('naru', i, i + 1)
      if (t.pos === '名詞' && t.pos_detail_1 === '形容動詞語幹' && is(next, '助詞', 'に') && at(i + 2)?.basic_form === 'なる') add('naru', i, i + 2)

      // Conjunctions of reason and contrast
      if (t.pos === '助詞' && t.pos_detail_1 === '接続助詞') {
        const b = t.basic_form
        if (b === 'から') add('kara', i)
        else if (b === 'ので') add('node', i)
        else if (b === 'けど' || b === 'けれど' || b === 'けれども' || b === 'が') add('but', i)
        else if (b === 'のに') {
          // のに of purpose: 〜のに使う / 便利 / 必要 / かかる / いい
          const rest = ts.slice(i + 1).map((x) => x.basic_form).join('')
          if (!/^[^。、]*?(使う|便利|必要|かかる|いい|役に立つ|大切)/.test(rest.replace(/、/g, ''))) add('noniShi', i)
        }
        else if (b === 'し' && prev && (isVerb(prev) || prev.pos === '助動詞' || prev.pos === '形容詞')) add('noniShi', i)
        else if (b === 'ながら' && isVerb(prev)) add('nagara', i)
      }
      // な + ので is tokenized as な + の + で
      if (isAux(t, 'だ') && t.surface_form === 'な' && next?.surface_form === 'ので') add('node', i)

      // Grammar built from words
      if (is(t, '助詞', 'と') && t.pos_detail_1 === '格助詞' && next?.basic_form === '思う') add('toOmou', i, i + 1)
      if (is(t, '助詞', 'と') && t.pos_detail_1 === '格助詞' && (next?.basic_form === '言う' || next?.basic_form === 'いう')) add('toIu', i, i + 1)
      if (t.basic_form === 'こと' && next?.surface_form === 'が' && at(i + 2)?.basic_form === 'できる') add('kotoGaDekiru', i)
      if (t.basic_form === 'つもり') add('tsumori', i)
      if (isVerb(t) && t.basic_form === 'すぎる' && prev && (isVerb(prev) || prev.pos === '形容詞' || prev.pos === '名詞')) add('sugiru', i)
      // 〜んです / 〜のです after a verb, an adjective or な (not 誰のです "whose")
      if ((t.surface_form === 'ん' || t.surface_form === 'の') && t.pos === '名詞' && t.pos_detail_1 === '非自立' && (isAux(next, 'です') || isAux(next, 'だ')) &&
        prev && (isVerb(prev) || prev.pos === '助動詞' || prev.pos === '形容詞'))
        add('nDesu', i)
      // 〜そうだ / 〜らしい / 〜ようだ / 〜みたいだ
      if (t.pos === '名詞' && t.pos_detail_1 === '接尾' && t.basic_form === 'そう' && prev && (prev.pos === '形容詞' || isVerb(prev))) add('hearsay', i)
      if (t.pos === '名詞' && t.basic_form === 'そう' && prev && (isAux(prev, 'だ') || isAux(prev, 'た') || (isVerb(prev) && prev.conjugated_form === '基本形'))) add('hearsay', i)
      if (isAux(t, 'らしい')) add('hearsay', i)
      if (t.basic_form === 'みたい' && prev) {
        // 〜てみたい is 〜てみる + 〜たい, not 〜みたいだ
        if (prev.surface_form === 'て' || prev.surface_form === 'で') add('teAux', i)
        else add('hearsay', i)
      }
      if (t.basic_form === 'よう' && t.pos === '名詞' && t.pos_detail_1 === '非自立' && (isAux(next, 'だ') || isAux(next, 'です'))) add('hearsay', i)
    }
    return out
  }
}

// ---------------------------------------------------------------------------------------------
// The Japanese of each path step
// ---------------------------------------------------------------------------------------------

export interface Text {
  /** Where it is: `vocab n5-v-0001`, `topic sentence-basics § word-order`, … */
  where: string
  markup: string
  /** Words and phrases explained right there (a glossary, a list of terms): not counted. */
  phrases?: string[]
  /** The phrases that excuse the words of a question or an option, when they are fewer than `phrases` (N4 reading). */
  wordPhrases?: string[]
  /** Expressions the page lists (short table cells, terms): a grammar point among them is taught there. */
  listed?: string[]
  /** A question, an option or an exercise: it may only use words taught before (wordAudit). */
  tested?: boolean
}

/** A wrong option that is a word or a short phrase is not read as a sentence: only the right one is checked. */
const sentenceLike = (o: string) => /[。？！、]/.test(o) || stripFurigana(o).length >= 8

export interface LevelData {
  level: Level
  path: PathFile
  vocab: VocabItem[]
  grammar: GrammarFile
  reading: ReadingFile | null
  listening: ListeningFile | null
  checkpoint: CheckpointData | null
  topics: Map<string, TopicFile>
  /** On the path of readers of Chinese: the kanji in each vocabulary lesson (src/lib/foldedKanji.ts). */
  folded?: FoldedLevel
  /** The written questions of the lessons (content/drills), each at the lesson it belongs to. */
  drills?: Drill[]
  /** Whose path this is: a topic can have sections and questions for one reader (src/lib/topicReader.ts). */
  reader?: Reader
}

let folded: Map<Level, FoldedLevel> | undefined
/** The kanji in the vocabulary lessons of every level, for readers of Chinese. */
export function foldedLevels(): Map<Level, FoldedLevel> {
  const at = <T>(dir: string, l: Level) => readJson<T>(join(DATA, dir, `${lower(l)}.json`))
  return (folded ??= foldKanji(
    LEVELS.map((level) => ({ level, vocab: at<VocabItem[]>('vocab', level), kanji: at<KanjiFile>('kanji', level).kanji, lessons: vocabOrder(at<PathFile>('path', level)) })),
  ))
}

/** A level as the audits see it: the path of one learner profile (src/lib/readerPath.ts; both are checked). */
export function loadLevel(level: Level, topics: Map<string, TopicFile>, reader: Reader = 'other'): LevelData | null {
  const lv = lower(level)
  const file = (dir: string) => join(DATA, dir, `${lv}.json`)
  if (!existsSync(file('path'))) return null
  const opt = <T>(dir: string): T | null => (existsSync(file(dir)) ? readJson<T>(file(dir)) : null)
  return {
    level,
    path: readerPath(readJson<PathFile>(file('path')), reader),
    vocab: readJson<VocabItem[]>(file('vocab')),
    grammar: readJson<GrammarFile>(file('grammar')),
    reading: opt<ReadingFile>('reading'),
    listening: opt<ListeningFile>('listening'),
    checkpoint: opt<CheckpointData>('checkpoint'),
    topics,
    reader,
    drills: opt<Drill[]>('drills') ?? [],
    ...(reader === 'chinese' ? { folded: foldedLevels().get(level) } : {}),
  }
}

export function loadTopics(): Map<string, TopicFile> {
  const index = readJson<{ id: string }[]>(join(DATA, 'topics.json'))
  return new Map(index.map((t) => [t.id, readJson<TopicFile>(join(DATA, 'topics', `${t.id}.json`))]))
}

/**
 * Levels whose reading and listening may use words that are not taught yet in a question or an option, when
 * the passage glossary (reading) or the item's `gloss` (listening) explains them, as the real test does with
 * its 注 notes. N5 and N4 stay strict: every word there is taught first, a glossary does not excuse it.
 */
export const GLOSSED_LEVELS: readonly Level[] = ['N3', 'N2', 'N1']

/** The Japanese of a written question: everything but wrong forms on purpose has been taught by its lesson. */
export function drillTexts(x: Drill): Text[] {
  const where = `question ${x.id}`
  const gloss = x.gloss?.map((g) => stripFurigana(g.ja))
  const text = (markup: string): Text => ({ where, markup, tested: true, ...(gloss && { phrases: gloss }) })
  const fill = (o: string) => (x.ja ?? '').replace('（　）', o)
  const right = typeof x.right === 'string' ? x.right : ''
  const wrong = x.wrong.filter((o): o is string => typeof o === 'string')
  switch (x.kind) {
    case 'mistake':
      return [text(x.parts!.map((p, i) => (i === x.bad ? right : p)).join(''))]
    case 'partner':
    case 'similar':
      return [right, ...wrong].map((o) => text(fill(o)))
    case 'sameKanji':
      return [text(x.ja!)]
    default:
      return [...(x.ja ? [text(x.ja.includes('（　）') ? fill(right) : x.ja)] : []), ...[right, ...wrong].filter(Boolean).map(text)]
  }
}

/** The Japanese a step shows or asks about. */
export function stepTexts(step: PathStep, d: LevelData): Text[] {
  const out: Text[] = []
  const push = (where: string, markup: string | undefined, phrases?: string[], tested?: boolean, wordPhrases?: string[]) => {
    if (markup && /[ぁ-んァ-ン一-鿿]/.test(markup)) out.push({ where, markup, phrases, ...(wordPhrases && { wordPhrases }), ...(tested && { tested }) })
  }
  const options = (where: string, opts: readonly string[], answer: number, phrases?: string[], wordPhrases?: string[]) =>
    opts.forEach((o, n) => (n === answer || sentenceLike(o)) && push(`${where} option ${n + 1}`, o, phrases, true, wordPhrases))
  if (step.kind === 'vocab' || step.kind === 'grammar') for (const x of d.drills ?? []) if (x.step === pathStepKey(step)) out.push(...drillTexts(x))
  switch (step.kind) {
    case 'checkpoint':
      // The text the path writes, a line a stage: whoever finishes the level reads all of it.
      d.path?.stages.forEach((s, k) => push(`${d.level} sheet ${k + 1}`, s.sheet, undefined, true))
      break
    case 'vocab':
      for (const v of d.vocab.filter((x) => x.lesson === step.lesson)) push(`${v.id} example`, v.example.furigana)
      break
    case 'grammar':
      for (const p of d.grammar.points.filter((x) => x.lesson === step.lesson)) {
        p.examples.forEach((e, k) => push(`${p.id} example ${k + 1}`, e.furigana))
        p.fill.forEach((q, k) => {
          // The wrong choices of a form question are wrong forms on purpose: only the right sentence is read.
          push(`${p.id} fill ${k + 1}`, q.furigana.replace('（　）', q.options[q.answer]), undefined, true)
        })
        p.order.forEach((q, k) => push(`${p.id} order ${k + 1}`, q.prefix + q.pieces.join('') + q.suffix, undefined, true))
      }
      break
    case 'topic': {
      const whole = d.topics.get(step.topic)?.levels.find((l) => l.level === d.level)
      const page = whole && { ...whole, sections: topicSections(whole.sections, d.reader ?? 'other') }
      // Terms are listed with their meaning: they are glossed wherever the page uses them.
      const terms = (page?.sections ?? []).flatMap((s) => s.blocks.flatMap((b) => (b.type === 'terms' ? b.items.map((i) => stripFurigana(i.ja)) : b.type === 'pairs' ? b.items.flatMap((i) => [i.a, i.b].map((w) => stripFurigana(w.ja))) : [])))
      const termPhrases = terms.flatMap((t) => t.split(/[／/、]/)).map((t) => t.replace(/[〜~（）()]/g, '').trim()).filter((t) => t.length >= 2)
      const cells = (page?.sections ?? []).flatMap((s) =>
        s.blocks.flatMap((b) => (b.type === 'table' ? b.rows.flatMap((r) => r.filter((c): c is string => typeof c === 'string').map(stripFurigana)) : [])),
      )
      const listed = [...terms, ...cells.filter((c) => c.length <= 12)]
        .flatMap((t) => t.split(/[／/、]/))
        .map((t) => t.replace(/[〜~（）()…]/g, '').trim())
        .filter((t) => t.length >= 2)
      const before = out.length
      for (const s of page?.sections ?? []) {
        const at = `topic ${step.topic} § ${s.id}`
        for (const b of s.blocks) {
          if (b.type === 'examples') b.items.forEach((e) => push(at, e.ja, termPhrases))
          else if (b.type === 'dialogue') b.lines.forEach((e) => push(at, e.ja, termPhrases))
          else if (b.type === 'table') b.rows.forEach((r) => r.forEach((c) => typeof c === 'string' && push(at, c, termPhrases)))
        }
        for (const q of s.quiz) {
          const opts = q.options.filter((o): o is string => typeof o === 'string')
          push(`${q.id}`, q.ja && opts.length ? q.ja.replace('（　）', opts[q.answer] ?? '') : q.ja, [...termPhrases, ...(q.gloss ?? []).map((g) => stripFurigana(g.ja))], true)
          options(q.id, opts, q.answer, [...termPhrases, ...(q.gloss ?? []).map((g) => stripFurigana(g.ja))])
        }
      }
      for (const t of out.slice(before)) t.listed = listed
      break
    }
    case 'reading':
      if (step.format === 'cloze') {
        for (const c of d.reading?.cloze ?? []) {
          c.text.forEach((t) => push(c.id, t))
          c.blanks.forEach((b, k) => options(`${c.id} blank ${k + 1}`, b.options, b.answer))
        }
      } else {
        for (const p of d.reading?.passages.filter((x) => x.format === step.format) ?? []) {
          // The glossary (注釋) explains its words and phrases where they appear. It excuses a word of a question
          // or an option from N3 on only; at N5 and N4 every word there is taught first.
          const gloss = p.glossary.map((g) => stripFurigana(g.ja))
          const wordGloss = GLOSSED_LEVELS.includes(d.level) ? gloss : []
          ;[...p.text, ...(p.textB ?? []), ...(p.notice?.lines ?? [])].forEach((t) => push(p.id, t, gloss))
          p.questions.forEach((q, k) => {
            push(`${p.id} question ${k + 1}`, q.q, gloss, true, wordGloss)
            options(`${p.id} question ${k + 1}`, q.options, q.answer, gloss, wordGloss)
          })
        }
      }
      break
    case 'listening':
      for (const it of d.listening?.items.filter((x) => x.format === step.format) ?? []) {
        // The `gloss` of an item (shown above its choices) explains its words, from N3 on.
        const gloss = GLOSSED_LEVELS.includes(d.level) ? (it.gloss ?? []).map((g) => stripFurigana(g.ja)) : []
        push(`${it.id} setup`, it.setup)
        push(`${it.id} question`, it.question, gloss, true)
        it.script.forEach((l, k) => push(`${it.id} line ${k + 1}`, l.ja))
        options(it.id, it.options, it.answer, gloss)
      }
      break
    case 'checkpoint':
      for (const p of d.checkpoint?.paraphrase ?? []) {
        push(`${p.id}`, p.furigana, undefined, true)
        options(p.id, p.options, p.answer)
      }
      for (const p of d.checkpoint?.passages ?? []) {
        p.paragraphs.forEach((t) => push(p.id, t))
        p.questions.forEach((q, k) => {
          push(`${p.id} question ${k + 1}`, q.q, undefined, true)
          options(`${p.id} question ${k + 1}`, q.options, q.answer)
        })
      }
      for (const u of d.checkpoint?.usage ?? []) options(u.id, u.options, u.answer)
      break
    default:
      break
  }
  return out
}

// ---------------------------------------------------------------------------------------------
// The audit
// ---------------------------------------------------------------------------------------------

/**
 * Steps that teach a form or a grammar point before its own lesson: a topic page with a section on it, or
 * a lesson whose point is built from it (〜ことにしている is 〜ことにする + 〜ている; 〜てもらえませんか is
 * 〜てもらう + the potential + 〜ませんか).
 */
export const ALSO_TAUGHT: Partial<Record<Level, Record<string, FeatureId[]>>> = {
  N4: {
    // 〜ことにする, 〜ことになる, 〜（よ）うとする
    'grammar:2': ['g:n3-g-071', 'g:n3-g-072', 'g:n3-g-076'],
    // 〜てもらう, 〜ていただけませんか
    'grammar:6': ['g:n3-g-078'],
    // the causative with 〜てもらう / 〜ていただく
    'grammar:9': ['g:n3-g-079'],
    // 〜かな after a negative
    'grammar:16': ['g:n3-g-114'],
  },
  N3: {
    // 〜さえ〜ば
    'grammar:3': ['g:n3-g-060'],
    // 〜からといって〜わけではない
    'grammar:4': ['g:n3-g-030'],
  },
}

/** Every place that teaches a feature: its own step, and the steps of ALSO_TAUGHT. */
export function teachingSteps(id: FeatureId, feature: Feature): { level: Level; step: string }[] {
  const also = LEVELS.flatMap((level) =>
    Object.entries(ALSO_TAUGHT[level] ?? {})
      .filter(([, ids]) => ids.includes(id))
      .map(([step]) => ({ level, step })),
  )
  return [{ level: feature.level, step: feature.step }, ...also]
}

/** The feature each verb form of the conjugation drill needs. */
export const DRILL_FORM_FEATURE: Record<VerbForm, FormId> = {
  masu: 'polite',
  dict: 'plain',
  nai: 'naiForm',
  nakatta: 'plain',
  te: 'te',
  ta: 'plain',
  potential: 'potential',
  volitional: 'volitional',
  ba: 'conditional',
  tara: 'conditional',
  imperative: 'imperative',
  prohibitive: 'imperative',
  passive: 'passive',
  causative: 'causative',
  causativePassive: 'causative',
}

export interface Finding {
  level: Level
  /** 1-based position of the step in the level's path. */
  n: number
  step: string
  where: string
  text: string
  feature: FeatureId
  at: string
  /** Where the feature is taught. */
  taught: string
}

const rank = (l: Level) => LEVELS.indexOf(l) // N5 = 0 … N1 = 4

/** Position of every step key in each level's path. */
export function stepIndex(levels: readonly LevelData[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const d of levels) d.path.stages.flatMap((s) => s.steps).forEach((s, i) => m.set(`${d.level}:${pathStepKey(s)}`, i))
  return m
}

/** The place in a level's path from which a feature is taught: -1 from the start, undefined when only a later level does. */
export function taughtFrom(places: readonly { level: Level; step: string }[], level: Level, index: Map<string, number>): number | undefined {
  if (places.some((p) => rank(p.level) < rank(level))) return -1
  const at = places.filter((p) => p.level === level).flatMap((p) => index.get(`${p.level}:${p.step}`) ?? [])
  return at.length ? Math.min(...at) : undefined
}

/** Is a feature taught before (or at) position `i` of `level`'s path? */
function taughtAt(places: readonly { level: Level; step: string }[], level: Level, i: number, index: Map<string, number>): boolean {
  return places.some((p) => {
    if (rank(p.level) < rank(level)) return true
    if (rank(p.level) > rank(level)) return false
    const at = index.get(`${p.level}:${p.step}`)
    return at !== undefined && at <= i
  })
}

/** Finds the grammar points of GRAMMAR_KEYS. */
export class GrammarDetector {
  readonly points = new Map<string, { feature: Feature; res: RegExp[] }>()
  /** `tok` widens a match to whole words for the note (召し上が → 召し上がります). */
  constructor(
    levels: readonly LevelData[],
    private tok?: FullTokenizer,
  ) {
    for (const d of levels)
      for (const p of d.grammar.points) {
        const keys = GRAMMAR_KEYS[p.id]
        if (!keys) continue
        this.points.set(p.id, {
          feature: { level: d.level, step: `grammar:${p.lesson}`, en: p.pattern, zhHant: p.pattern },
          res: (keys === true ? p.keys : keys).map((k) => new RegExp(k)),
        })
      }
  }
  uses(markup: string, phrases: readonly string[] = [], listed: readonly string[] = []): Use[] {
    let text = stripFurigana(markup)
    // Longest first: a glossary word must not break up a set phrase around it.
    for (const p of [...phrases, ...SET_PHRASES].sort((a, b) => b.length - a.length)) if (p) text = text.split(p).join('。')
    const out: Use[] = []
    for (const [id, { res }] of this.points) {
      const m = res.map((r) => r.exec(text)).find(Boolean)
      if (m && !listed.some((l) => l.includes(m[0]) || m[0].includes(l)))
        out.push({ feature: `g:${id}`, at: (this.tok && wordsAround(this.tok.tokenize(text), m.index, m.index + m[0].length)) || m[0] })
    }
    return out
  }
}

export function featureOf(id: FeatureId, grammar: GrammarDetector): Feature {
  if (id.startsWith('g:')) return grammar.points.get(id.slice(2))!.feature
  return FEATURES[id as FormId]
}

export function audit(levels: readonly LevelData[], detector: FormDetector): Finding[] {
  const index = stepIndex(levels)
  const grammar = new GrammarDetector(levels, detector.tokenizer)
  const findings: Finding[] = []
  for (const d of levels) {
    d.path.stages.flatMap((s) => s.steps).forEach((step, i) => {
      // The drill step drills the level's verb forms (the path link picks them): each must be taught by then.
      // A conjugation lesson teaches its own forms, and offers only those of the lessons before it (which
      // pathCoverage keeps in teaching order).
      if (step.kind === 'conjugation' && !step.lesson)
        for (const form of checkpointVerbForms(d.level)) {
          const id = DRILL_FORM_FEATURE[form]
          const feat = FEATURES[id]
          if (!taughtAt(teachingSteps(id, feat), d.level, i, index))
            findings.push({ level: d.level, n: i + 1, step: pathStepKey(step), where: 'conjugation drill', text: form, feature: id, at: form, taught: `${feat.level} ${feat.step}` })
        }
      for (const t of stepTexts(step, d)) {
        const seen = new Set<FeatureId>()
        for (const u of [...detector.uses(t.markup, t.phrases), ...grammar.uses(t.markup, t.phrases, t.listed)]) {
          if (seen.has(u.feature)) continue
          seen.add(u.feature)
          const feat = featureOf(u.feature, grammar)
          if (taughtAt(teachingSteps(u.feature, feat), d.level, i, index)) continue
          findings.push({
            level: d.level,
            n: i + 1,
            step: pathStepKey(step),
            where: t.where,
            text: stripFurigana(t.markup),
            feature: u.feature,
            at: u.at,
            taught: `${feat.level} ${feat.step}`,
          })
        }
      }
    })
  }
  return findings
}

/** Words that are vocabulary items (any level), as written and in kana. */
export function vocabWords(): Set<string> {
  const s = new Set<string>()
  for (const l of LEVELS) {
    const f = join(DATA, 'vocab', `${lower(l)}.json`)
    if (!existsSync(f)) continue
    for (const v of readJson<VocabItem[]>(f)) {
      s.add(v.word)
      s.add(v.reading)
      for (const a of v.alt ?? []) s.add(a)
    }
  }
  return s
}

// ---------------------------------------------------------------------------------------------
// Notes on forms used ahead of time (content/ahead.json → src/data/ahead.json)
// ---------------------------------------------------------------------------------------------

/** content/ahead.json: level → sentence (without furigana) → [words, feature] pairs, one per use. */
export type AheadContent = Partial<Record<Level, Record<string, [string, FeatureId][]>>>

export const AHEAD_FILE = join(CONTENT, 'ahead.json')

/** Grammar points by id, from src/data/grammar. */
export function grammarPoints(): Map<string, GrammarFile['points'][number]> {
  const m = new Map<string, GrammarFile['points'][number]>()
  for (const l of LEVELS) {
    const f = join(DATA, 'grammar', `${lower(l)}.json`)
    if (existsSync(f)) for (const p of readJson<GrammarFile>(f).points) m.set(p.id, p)
  }
  return m
}

/** What a feature is, where it is taught and a link to it, for the note under a sentence. */
export function aheadNote(at: string, id: FeatureId, points: Map<string, GrammarFile['points'][number]>, topics: TopicIndex): AheadNote {
  if (id.startsWith('g:')) {
    const p = points.get(id.slice(2))
    if (!p) throw new Error(`ahead: unknown grammar point ${id}`)
    return {
      at,
      what: { en: p.pattern, zhHant: p.pattern },
      where: { en: `${p.level} grammar lesson ${p.lesson}`, zhHant: `${p.level} 文法第 ${p.lesson} 課` },
      to: `/grammar/${p.id}`,
    }
  }
  const f = FEATURES[id as FormId]
  if (!f) throw new Error(`ahead: unknown feature ${id}`)
  const [kind, arg] = f.step.split(':')
  if (kind === 'grammar')
    return {
      at,
      what: { en: f.en, zhHant: f.zhHant },
      where: { en: `${f.level} grammar lesson ${arg}`, zhHant: `${f.level} 文法第 ${arg} 課` },
      to: `/level/${f.level}/grammar/${arg}`,
    }
  const topic = topics.find((t) => t.id === arg)
  if (kind !== 'topic' || !topic) throw new Error(`ahead: ${id} is taught at ${f.step}, which has no page`)
  return {
    at,
    what: { en: f.en, zhHant: f.zhHant },
    where: { en: `${f.level} topic: ${topic.title.en}`, zhHant: `${f.level} 主題：${topic.title.zhHant}` },
    to: `/topic/${topic.id}?level=${f.level}`,
  }
}

export function buildAhead(content: AheadContent, points: Map<string, GrammarFile['points'][number]>, topics: TopicIndex): AheadFile {
  const out: AheadFile = {}
  for (const level of LEVELS) {
    const entries = Object.entries(content[level] ?? {})
    if (entries.length) out[level] = Object.fromEntries(entries.map(([text, uses]) => [text, uses.map(([at, id]) => aheadNote(at, id, points, topics))]))
  }
  return out
}

/**
 * Uses a note may explain: example sentences, topic page text and listening transcripts. A question, its
 * options, an exercise, a reading passage (it has a glossary) or a drill must be rewritten instead, so that
 * it only tests what earlier steps taught.
 */
export function noteAllowed(where: string): boolean {
  return /^n\d-[vg]-\d+ example( \d+)?$/.test(where) || where.startsWith('topic ') || /^n\d-ls-\d+ line \d+$/.test(where)
}

const useKey = (level: Level, text: string, id: FeatureId) => `${level}\t${text}\t${id}`

/** `npm run validate`: every use before the step that teaches it is rewritten or has a note; no note is stale. */
export function taughtProblems(findings: readonly Finding[], ahead: AheadContent): string[] {
  const out: string[] = []
  const used = new Set<string>()
  for (const f of findings) {
    const noted = !!ahead[f.level]?.[f.text]?.some(([, id]) => id === f.feature)
    if (noted) used.add(useKey(f.level, f.text, f.feature))
    const what = `taught before use: ${f.level} step ${f.n} (${f.step}) ${f.where}: 「${f.text}」 uses ${f.feature} (「${f.at}」), taught at ${f.taught}`
    if (!noteAllowed(f.where)) out.push(`${what}: rewrite it with what earlier steps teach${noted ? ' (no note is shown there)' : ''}`)
    else if (!noted) out.push(`${what}: rewrite it, or explain it in content/ahead.json (npm run audit:taught -- --add)`)
  }
  for (const level of LEVELS)
    for (const [text, uses] of Object.entries(ahead[level] ?? {}))
      for (const [, id] of uses)
        if (!used.has(useKey(level, text, id))) out.push(`content/ahead.json: ${level} 「${text}」 ${id} is no longer used before it is taught; remove the note`)
  return out
}

/** Add a note for every use a note may explain and none does yet, and drop the notes nothing needs any more. */
export function syncNotes(findings: readonly Finding[], ahead: AheadContent): { added: number; removed: number } {
  let added = 0
  let removed = 0
  const needed = new Set(findings.map((f) => useKey(f.level, f.text, f.feature)))
  for (const level of LEVELS) {
    const texts = ahead[level]
    if (!texts) continue
    for (const [text, uses] of Object.entries(texts)) {
      const kept = uses.filter(([, id]) => needed.has(useKey(level, text, id)))
      removed += uses.length - kept.length
      if (kept.length) texts[text] = kept
      else delete texts[text]
    }
  }
  for (const f of findings) {
    if (!noteAllowed(f.where)) continue
    const uses = ((ahead[f.level] ??= {})[f.text] ??= [])
    if (uses.some(([, id]) => id === f.feature)) continue
    uses.push([f.at, f.feature])
    added++
  }
  return { added, removed }
}

/** content/ahead.json with one sentence per line. */
export function formatAhead(ahead: AheadContent): string {
  const levels = LEVELS.filter((l) => Object.keys(ahead[l] ?? {}).length)
  const body = levels.map((l) => {
    const lines = Object.entries(ahead[l]!).map(([text, uses]) => `    ${JSON.stringify(text)}: ${JSON.stringify(uses).replace(/","/g, '", "').replace(/\],\[/g, '], [')}`)
    return `  "${l}": {\n${lines.join(',\n')}\n  }`
  })
  return `{\n${body.join(',\n')}\n}\n`
}
