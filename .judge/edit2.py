import sys
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
edit('scripts/judge/rows.ts',[
("""import { allRows } from './sets.ts'
""","""import { rngOf } from './candidates.ts'
import { allRows, controlRows } from './sets.ts'
"""),
("""  const index: { batch""","""  // Control questions: known to have a second right answer. A judge who passes one has not read carefully.
  const controls = controlRows(types)
  for (const [i, b] of batches.entries()) {
    const mine = controls.filter((c) => c.type === b.type)
    const rng = rngOf(`${set}${i}`)
    for (let k = 0; k < Math.min(3, mine.length); k++) {
      const c = mine[Math.floor(rng() * mine.length)]
      if (!b.rows.includes(c)) b.rows.splice(1 + Math.floor(rng() * b.rows.length), 0, c)
    }
  }
  const index: { batch"""),
])
edit('scripts/judge/sets.ts',[
("""export function allRows(set: string)""","""/** Questions with a second right answer, mixed into the batches to check the judges (never stored). */
export function controlRows(types: readonly string[]): Row[] {
  const out: Row[] = []
  const add = (type: string, q: string, a: string, w: string[], line: string, bad: string) => types.includes(type) && out.push({ key: `control:${type}:${out.length}`, type, level: 'all', q, a, w, line, data: { bad } })
  const FILLS: [string, string, string[], string][] = [
    ['図書館（　）本を借りました。', 'で', ['から', 'を', 'が'], 'a'],
    ['明日、友達（　）会います。', 'に', ['を', 'と', 'で'], 'b'],
    ['夏休みに北海道（　）行きました。', 'へ', ['を', 'が', 'に'], 'c'],
    ['雨が降った（　）、試合は中止になった。', 'ので', ['から', 'のに', 'まで'], 'a'],
    ['母に手紙を（　）。', '書きました', ['書かれました', '送りました', '読まれました'], 'b'],
    ['疲れていた（　）、早く寝ました。', 'から', ['ので', 'のに', 'なら'], 'a'],
    ['駅（　）歩いて十分かかります。', 'から', ['を', 'まで', 'が'], 'b'],
  ]
  for (const [q, a, w, bad] of FILLS) add('fill', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  for (const [q, a, w, bad] of FILLS.slice(0, 5)) add('topic', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  const CX: [string, string, string[], string][] = [
    ['（　）は日本の車です。', 'あれ', ['高い', 'これ', '歩く', '静か', 'とても'], 'b'],
    ['（　）はお元気ですか。', 'お母さん', ['机', '電車', '友達', '雨', '病院'], 'c'],
    ['（　）、映画を見に行きました。', '昨日', ['先週', '椅子', '来年', 'りんご', '銀行'], 'a'],
    ['新しい（　）を買いました。', '靴', ['天気', 'かばん', '誕生日', '朝', '夏'], 'b'],
    ['この部屋はとても（　）です。', '静か', ['きれい', '三つ', '昨日', '先生', '歩く'], 'a'],
    ['毎朝、（　）を飲みます。', 'コーヒー', ['新聞', '牛乳', '机', '電話', '帽子'], 'b'],
  ]
  for (const [q, a, w, bad] of CX) add('cx', q, a, w, `${q} ✔ ${a} ✘ ${opts(w)}`, bad)
  const pairs = [...byId.values()].filter((v) => v.level !== 'N1').map((v) => ({ v, s: C.synonymCandidates(v, [...byId.values()].filter((x) => x.level !== 'N1'), C.rngOf(v.id)) })).filter((x) => x.s).slice(0, 40)
  pairs.forEach(({ v, s }, i) => {
    const w = s!.wrong.slice(0, 4)
    w.splice(i % 4, 0, s!.answer)
    const bad = L[i % 4]
    add('m', v.word, gloss(v), w.map((x) => x.word), `${v.word}[${v.reading}] ＝ ${gloss(v)} ✘ ${opts(w.map((x) => `${x.word} ${x.meanings.en[0]}`))}`, bad)
  })
  add('odd', 'food', '', [], 'category「food」 IN: a) パン  b) 卵  c) 机  d) 肉  e) 魚 | OUT: v) 本  w) りんご  x) 駅', 'cw')
  add('odd', 'animals', '', [], 'category「animals」 IN: a) 犬  b) 猫  c) 鳥  d) 電車  e) 馬 | OUT: v) 魚  w) 窓  x) 空', 'dv')
  add('km', '大', 'big', [], '大 ＝ big, large／大 ✘ a) 山 mountain／山  b) 巨 gigantic, big, large／巨大、大  c) 水 water／水  d) 食 eat／吃  e) 手 hand／手', 'b')
  add('km', '道', 'road', [], '道 ＝ road, way／道路、路 ✘ a) 路 path, road／路、道路  b) 犬 dog／狗  c) 青 blue／藍  d) 体 body／身體  e) 紙 paper／紙', 'a')
  add('ko', '生', 'せい', [], '生 ✔ せい ✘ a) はこ  b) なま  c) けん  d) つくえ  e) とう', 'b')
  add('ko', '上', 'じょう', [], '上 ✔ じょう ✘ a) した  b) かく  c) のぼる  d) いぬ  e) れん', 'c')
  add('kanjiword', '測る', '', [], '体温を【測る】。 ✔ はかる ✘ a) ばかる  b) はがる  c) はける  d) はわる  e) はたる ‖ ✘ p) 計る  q) 図書る  r) 則る  s) 話る  t) 側る', 'p')
  add('kanjiword', '明日', '', [], '【明日】、東京へ行きます。 ✔ あした ✘ a) あじた  b) あす  c) あした゛  d) めした  e) あちた ‖ ✘ p) 朝日  q) 明目  r) 名日  s) 昨日  t) 赤日', 'b')
  add('kf', '〇校', '学', [], '〇生[がくせい] student／學生 ✔ 学 ✘ a) 山  b) 犬  c) 楽  d) 赤  e) 川  f) 水', '')
  add('sy', '美しい', '', [], '美しい[うつくしい] ≒ きれい ✘ a) 高い  b) 綺麗な  c) 遠い  d) 寒い  e) 古い  f) 若い', 'b')
  add('sy', '話す', '', [], '話す[はなす] ≒ しゃべる ✘ a) 走る  b) 食べる  c) 語る  d) 泳ぐ  e) 買う  f) 寝る', 'c')
  add('pattern', '〜だけ', '', [], '〜だけ ＝ only, just／只、僅 ✘ a) because／因為  b) nothing but, only／只有…  c) when／…的時候  d) want to／想…  e) must not／不可以', 'b')
  add('pattern', '〜ので', '', [], '〜ので ＝ because, so／因為…所以 ✘ a) although／雖然  b) while／一邊  c) since (reason)／由於…  d) before／之前  e) let\\'s／…吧', 'c')
  add('order', '', '', [], '昨日、【A 友達と】【B 公園で】【C サッカーを】【D しました】。 (I played football in the park with a friend yesterday.)', 'order')
  add('order', '', '', [], '母は【A 毎朝】【B 台所で】【C コーヒーを】【D 飲みます】。 (My mother drinks coffee in the kitchen every morning.)', 'order')
  return out.filter((r) => (r.data as { bad: string }).bad)
}

export function allRows(set: string)"""),
])
