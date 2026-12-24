/**
 * The pieces of a ★ question (put four pieces in order) are cut where a speaker would pause: a particle goes with the
 * word before it or stands alone (never 「の先生」, 「に会社」), and a word stays whole with its ending (never 「行き／ます」,
 * 「食べ／すぎ」, 「寒く／ない」, 「お／名前」, 「100／円」). A grammar pattern may begin with a particle (に限ります, に足る, が最後).
 */
import type { GrammarPoint } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import type { Tokenizer } from './particles.ts'
import type { FullTokenizer } from './taught.ts'

type Order = GrammarPoint['order'][number]
type Word = ReturnType<FullTokenizer['tokenize']>[number] & { pos_detail_2?: string }
interface Tok { at: number; end: number; s: string; base: string; pos: string; d1: string; d2: string; form: string }

const PARTICLE = '助詞'
/** Endings that never leave their verb or adjective. です, だ, でしょう, らしい, ようだ and そうだ (hearsay) stand after whole words. */
const ENDINGS = new Set(['ます', 'た', 'だ', 'たい', 'ない', 'ぬ', 'ん', 'う', 'よう', 'まい', 'れる', 'られる', 'せる', 'させる', 'たがる', 'そう', 'なきゃ'])
const JOINED = new Set(['て', 'で', 'ば', 'ながら', 'たり', 'だり', 'ちゃ', 'じゃ', 'つつ'])

function tokens(tok: Tokenizer, text: string): Tok[] {
  let at = 0
  return (tok as unknown as FullTokenizer).tokenize(text).map((t: Word) => {
    const x = { at, end: at + t.surface_form.length, s: t.surface_form, base: t.basic_form === '*' ? t.surface_form : t.basic_form, pos: t.pos, d1: t.pos_detail_1, d2: t.pos_detail_2 ?? '*', form: t.conjugated_form ?? '*' }
    at = x.end
    return x
  })
}

/** Good cuts that the tokenizer misreads: it takes 「はいら」 (入る), 「かし」 (貸す), 「してやる」 and 「いっ」 out of the words around them. */
const FINE = new Set(['聞く／とか', 'とか／して', '仕方／からして', 'からして／やる気', '一番／下の', 'といい／色といい', 'そんなに急げ／ったって', '泣かずには／いられませんでした', '面倒くさい／ったら', '未練／がましく'])

const isVerbStem = (t: Tok) => (t.pos === '動詞' || t.pos === '助動詞') && /^(連用|未然|仮定|命令)/.test(t.form)

/** Does a piece that begins here cut a word off from the one before it? */
function cutsWord(a: Tok, b: Tok): boolean {
  if (a.pos === '接頭詞') return true
  if (a.d1 === '数' && (b.d1 === '数' || b.d2 === '助数詞')) return true
  if (b.pos === '名詞' && b.d1 === '接尾' && !['助動詞語幹'].includes(b.d2)) return true
  if ((a.pos === '動詞' || a.pos === '助動詞') && !['だ', 'です'].includes(a.base)) {
    if (b.pos === '助動詞' && ENDINGS.has(b.base) && isVerbStem(a)) return true
    if (b.pos === '動詞' && b.d1 === '接尾') return true
    if (b.pos === '助詞' && JOINED.has(b.s) && isVerbStem(a)) return true
    // 食べ／すぎる, 降り／始める, 住み／やすい: a stem with nothing of its own.
    if (a.pos === '動詞' && a.form.startsWith('連用') && (b.pos === '動詞' || b.pos === '形容詞') && b.d1 !== '自立') return true
  }
  // 寒く／ない, 寒く／ありません: なる, する and other verbs may stand apart.
  if (a.pos === '形容詞' && a.form.startsWith('連用') && (b.base === 'ない' || b.base === 'た' || b.base === 'ある')) return true
  return false
}

export function starProblems(tok: Tokenizer, o: Order, patterns: readonly string[]): string[] {
  const out: string[] = []
  const texts = [o.prefix, ...o.pieces, o.suffix].map(stripFurigana)
  const all = tokens(tok, texts.join(''))
  // 〜だらけ, 〜目, 〜おきに: the pattern the question is about may stand apart from a noun, never from a verb.
  const known = patterns.join('／')
  const isPattern = (piece: string) => piece.length > 0 && known.includes(piece.replace(/[はがをにので]$/, '') || piece)
  const starts: number[] = []
  let at = 0
  for (const t of texts) {
    starts.push(at)
    at += t.length
  }
  for (let i = 1; i <= 5; i++) {
    const [from, to] = [starts[i], i < 5 ? starts[i + 1] : at]
    if (from === to || from === 0) continue
    const k = all.findIndex((t) => t.end > from)
    if (k < 0 || FINE.has(`${texts[i - 1]}／${texts[i]}`)) continue
    // A word of the dictionary cut inside: fine only inside a pattern of particles (からと／いって).
    if (all[k].at < from) {
      if (all[k].pos !== PARTICLE && all[k].pos !== '接続詞' && !(all[k].pos !== '動詞' && isPattern(texts[i]))) out.push(`「${texts[i - 1]}／${texts[i]}」 cuts 「${all[k].s}」 in two`)
      continue
    }
    if (k > 0 && /[^。、？！「」・…]/.test(all[k - 1].s) && cutsWord(all[k - 1], all[k]) && !(all[k - 1].pos === '名詞' && isPattern(texts[i]))) out.push(`「${texts[i - 1]}／${texts[i]}」 cuts a word from its ending: keep 「${texts[i - 1]}${texts[i]}」 together`)
    if (i === 5) continue
    // A particle with the next word stuck to it.
    let j = k
    while (j < all.length && all[j].end <= to && all[j].pos === PARTICLE) j++
    if (j > k && j < all.length && all[j].at < to && all[j].pos !== '助動詞' && !texts[i].startsWith('かどうか')) {
      const next = all[j]
      const lead = texts[i].slice(0, next.at - from)
      if (!known.includes(lead + next.s) && !known.includes(lead + next.base)) out.push(`「${texts[i]}」 begins with the particle of the word before it: 「${lead}」 goes with that word or stands alone`)
    }
  }
  return out
}
