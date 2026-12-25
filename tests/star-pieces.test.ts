import { beforeAll, describe, expect, it } from 'vitest'
import { loadTokenizer, type Tokenizer } from '../scripts/lib/particles.ts'
import { starProblems } from '../scripts/lib/starPieces.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import type { GrammarFile } from '../src/data/schema.ts'
import { readJson, DATA } from '../scripts/lib/paths.ts'
import { join } from 'node:path'

// ★ questions: the four pieces are cut where a speaker would pause.

let tok: Tokenizer
beforeAll(async () => {
  tok = await loadTokenizer()
}, 60_000)
const cut = (prefix: string, pieces: [string, string, string, string], suffix: string, pattern = '〜') =>
  starProblems(tok, { prefix, pieces, suffix, en: '', zhHant: '' }, [pattern])

describe('the pieces of a ★ question', () => {
  it('may not begin with a particle that has the next word stuck to it', () => {
    expect(cut('私の', ['母は', '英語', 'の先生', 'です'], '。').join()).toContain('の先生')
    expect(cut('父は朝、', ['八時', 'に会社', 'へ', '行きます'], '。').join()).toContain('に会社')
    expect(cut('誕生日に', ['姉', 'がセーター', 'を', 'くれました'], '。').join()).toContain('がセーター')
    expect(cut('', ['あそこに', '私の', '友達', 'がいます'], '。').join()).toContain('がいます')
  })

  it('may not cut a word from its ending', () => {
    expect(cut('父は', ['会社', 'へ', '行き', 'ます'], '。').join()).toContain('行きます')
    expect(cut('デパートで', ['白い', 'シャツ', 'を', '買い'], 'ました。').join()).toContain('買いまし')
    expect(cut('私は', ['辛い', '料理が', '食べられ', 'ない'], 'です。').join()).toContain('食べられない')
    expect(cut('この町は', ['駅が', '近くて', '住み', 'やすい'], 'です。').join()).toContain('住みやすい')
    expect(cut('', ['お', '名前は', '何', 'です'], 'か。').join()).toContain('お名前')
  })

  it('may be a particle alone, or a particle with the word before it', () => {
    expect(cut('父は朝、八時', ['に', '会社', 'へ', '行きます'], '。')).toEqual([])
    expect(cut('私の', ['母は', '英語の', '先生', 'です'], '。')).toEqual([])
    expect(cut('冷蔵庫の', ['中に', 'は', '何も', 'ありません'], '。')).toEqual([])
  })

  it('may begin with a grammar pattern that starts with a particle', () => {
    expect(cut('分からないことは、', ['詳しい', '人に', '聞く', 'に限ります'], 'よ。', '〜に限る')).toEqual([])
    expect(cut('この結果だけでは、', ['考えを', '証明する', 'に足る', '根拠'], 'とは言えない。', '〜に足る／〜に足りない')).toEqual([])
    expect(cut('彼は', ['ゲームを', '始めた', 'が最後', '画面から'], '離れない。', '〜が最後／〜たら最後')).toEqual([])
  })

  it('are cut like that in every question of every level', () => {
    const bad: string[] = []
    for (const level of ['n5', 'n4', 'n3', 'n2', 'n1']) {
      const file = readJson(join(DATA, 'grammar', `${level}.json`)) as GrammarFile
      for (const p of file.points)
        p.order.forEach((o, i) => {
          for (const m of starProblems(tok, o, [p.pattern, p.formation])) bad.push(`${p.id} ${i} ${o.pieces.map(stripFurigana).join('／')}: ${m}`)
        })
    }
    expect(bad).toEqual([])
  })
})
