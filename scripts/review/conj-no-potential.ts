// Review helper: the reviewer's hand-picked list of non-volitional verbs (the subject cannot do the action at will:
// weather, natural change, things breaking / filling / ending) for which a potential form is not in real use. The script
// only validates the hand-written list against the vocabulary (the word exists, is intransitive-only, and the engine
// currently builds a potential that the tables and drills show) and writes scripts/review/out/conjugation-no-potential.txt.
// Borderline verbs (倒れる, 落ちる, 変わる, 慣れる, 眠る, 光る, つながる ...), whose potential is in real use for people, are NOT listed.
// Run: npx tsx scripts/review/conj-no-potential.ts < /dev/null
import { readFileSync, writeFileSync } from 'node:fs'
import { conjugate, isUsedForm } from '../../src/lib/conjugate.ts'
import type { VocabItem } from '../../src/data/schema.ts'

const PICK: Record<string, string> = {
  n5: '降る(ふる) 生まれる 疲れる 晴れる かかる 困る 開く(あく) 閉まる 始まる 違う 咲く 曇る 消える',
  n4: 'つく 込む 続く 間に合う 壊れる 足りる なくなる 見つかる 合う 亡くなる 似る 治る 焼ける 割れる 汚れる 止む 冷える 濡れる 過ぎる 増える 驚く 鳴る 乾く 空く(あく) 空く(すく) 済む 折れる 直る 決まる 沸く 揺れる 暮れる',
  n3: '渇く 効く 冷める 似合う 育つ 経つ 売れる 覚める 助かる 付く 届く 起こる 減る 震える 腐る 片付く まとまる 建つ 澄む 散る 流れる 生える 暖まる 温まる 凍る 積もる 混じる 強まる 弱まる 明ける 延びる 載る 広がる 広まる 飽きる たまる 重なる 切れる こぼれる 燃える 破れる 埋まる 揃う 溶ける 取れる 外れる 混ざる 優れる ずれる 異なる 高まる 伝わる 流行る 欠ける 基づく 分かれる 解ける 刺さる 煮える 射す 湧く 深まる 湿る 交じる 交ざる 劣る 満ちる 裂ける 映える 生じる 次ぐ',
  n2: '固まる 響く あふれる 枯れる 崩れる 膨らむ 長引く 余る 詰まる 引っ掛かる 傾く 恵まれる 潰れる あてはまる 浮かぶ 整う しびれる くたびれる 焦げる 散らかる 縮む 仕上がる 儲かる 凹む 茂る 透き通る 濁る 実る 荒れる 凍える 照る 売り切れる それる 呆れる 錆びる 出来上がる 挟まる ふさがる 見慣れる 砕ける くっつく 静まる 匂う 縮れる しぼむ 更ける 片寄る 尖る 飢える 生ずる 足る 釣り合う',
  n1: '衰える 弱る 漏れる 受かる 乱れる 賑わう 叶う 傷つく はかどる 富む 成り立つ 及ぶ 尽きる 勝る 老いる 老ける もめる 治まる しみる ぼける ばてる 腫れる 滞る 定まる 務まる 押し寄せる そびえる 染まる 連なる 滅びる かさむ こじれる 途切れる 途絶える 食い違う 改まる 弾む 懲りる たるむ 縮まる にじむ 収まる 垂れる ほどける 冴える 鈍る かさばる ありふれる 膨れる ぼやける 歪む 緩む 果てる 備わる 栄える 潤う 揺らぐ 絡む 絶える 紛れる 結び付く 障る かぶれる とろける しなびる きしむ はげる 漏る 擦れる ほころびる 納まる 煙る 植わる かすむ 朽ちる 赤らむ あせる ねじれる 湿気る 似通う ひずむ 隔たる 差し支える',
}

const lines: string[] = ['level\tid\tword\treading\tpotential the engine builds now\tnote']
const problems: string[] = []
const summary: string[] = []
for (const [lv, text] of Object.entries(PICK)) {
  const vocab = JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]
  const all = (['n5', 'n4', 'n3', 'n2', 'n1'] as const).flatMap((l) => (JSON.parse(readFileSync(`src/data/vocab/${l}.json`, 'utf8')) as VocabItem[]).map((v) => v))
  const words: string[] = []
  for (const token of text.split(' ')) {
    const m = /^([^(]+)(?:\((.+)\))?$/.exec(token)
    if (!m) throw new Error(token)
    const [, word, reading] = m
    const hits = vocab.filter((v) => v.word === word && (!reading || v.reading === reading) && (v.verbGroup === 1 || v.verbGroup === 2))
    if (hits.length !== 1) {
      problems.push(`${lv} ${token}: ${hits.length} matches`)
      continue
    }
    const v = hits[0]
    if (!v.pos.includes('vi') || v.pos.includes('vt')) problems.push(`${lv} ${token}: pos ${v.pos.join(',')} is not intransitive-only`)
    const p = conjugate(v.word, v.reading, v.verbGroup!, 'potential')
    if (!p || !isUsedForm(v.word, 'potential')) {
      problems.push(`${lv} ${token}: no potential shown`)
      continue
    }
    // does the built potential coincide with another vocabulary verb (usually the transitive partner)?
    const twin = all.find((o) => o.word === p.word && o.reading === p.reading && o.verbGroup !== undefined)
    // the set is keyed by written form only: would this hide the potential of a homograph that needs one?
    const homographs = all.filter((o) => o.word === v.word && o.id !== v.id && o.verbGroup !== undefined)
    lines.push([lv.toUpperCase(), v.id, v.word, v.reading, p.word, [twin ? `same as the verb ${twin.word} (${twin.id})` : '', homographs.length ? `homograph: ${homographs.map((o) => `${o.word}(${o.reading}) ${o.id}`).join(', ')}` : ''].filter(Boolean).join('; ')].join('\t'))
    words.push(reading ? `${word}(${reading})` : word)
  }
  summary.push(`${lv.toUpperCase()} (${words.length}): ${words.join(' ')}`)
}
// nouns that take する and name something that happens by itself (the engine builds 〜できる for them)
const PICK_SURU: Record<string, string> = {
  n4: '故障',
  n3: '渋滞 混雑 停電 絶滅 爆発 流行 不足 一致 混乱 荒廃 倒産 破産 発達',
  n2: '噴火 蒸発 伝染 矛盾 激増 開通 低下',
  n1: '悪化 崩壊 沸騰 膨張 氾濫 破裂 再発 腐敗 老衰 飽和 沈殿 発芽 墜落 沈没 滅亡 没落 窒息 発病 麻痺 結晶 屈折',
}
for (const [lv, text] of Object.entries(PICK_SURU)) {
  const vocab = JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]
  const words: string[] = []
  for (const word of text.split(' ')) {
    const hits = vocab.filter((v) => v.word === word && v.verbGroup === 3)
    if (hits.length !== 1) {
      problems.push(`${lv} ${word}: ${hits.length} matches`)
      continue
    }
    const v = hits[0]
    if (!v.pos.includes('vi') || v.pos.includes('vt')) problems.push(`${lv} ${word}: pos ${v.pos.join(',')} is not intransitive-only`)
    const p = conjugate(v.word, v.reading, 3, 'potential')
    if (!p) {
      problems.push(`${lv} ${word}: no potential built`)
      continue
    }
    lines.push([lv.toUpperCase(), v.id, v.word + 'する', v.reading + 'する', p.word, 'noun + する'].join('\t'))
    words.push(word)
  }
  summary.push(`${lv.toUpperCase()} する nouns (${words.length}): ${words.join(' ')}`)
}
if (problems.length) console.log('PROBLEMS\n' + problems.join('\n'))
writeFileSync('scripts/review/out/conjugation-no-potential.txt', lines.join('\n') + '\n')
console.log(summary.join('\n'))
console.log(`\n${lines.length - 1} verbs written to scripts/review/out/conjugation-no-potential.txt`)
console.log(lines.filter((l) => l.split('\t')[5]).join('\n'))
