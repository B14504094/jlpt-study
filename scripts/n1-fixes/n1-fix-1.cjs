// Clean the N1 word list, round 1 (batches 01–18). Examples are given whole.
// Run once from the repository root: node scripts/n1-fixes/n1-fix-1.cjs (safe to run again; it changes nothing the second time).
// Edits content/vocab/n1/base.json, todo/ and done/, and adds the matching entries to content/vocab/overrides.json.
const fs = require('fs')
const dir = 'content/vocab/n1'
const drop = {
  'n1-v-0660': '於いて|おいて', // only in において／における (N2 grammar n2-g-126)
}
const ex = (ja, furigana, target) => ({ ja, furigana, target })
const respell = [
  { id: 'n1-v-0390', key: '副|とりわけ', word: 'とりわけ', alt: [], setAlt: true },
  { id: 'n1-v-0417', key: '情無い|なさけない', word: '情けない', alt: ['情無い'] },
  { id: 'n1-v-0418', key: '情深い|なさけぶかい', word: '情け深い', alt: ['情深い'] },
  { id: 'n1-v-0434', key: '嘗める|なめる', word: 'なめる', alt: ['嘗める', '舐める'] },
  { id: 'n1-v-0442', key: '馴々しい|なれなれしい', word: 'なれなれしい', alt: ['馴れ馴れしい', '馴々しい'] },
  { id: 'n1-v-0458', key: 'にせ物|にせもの', word: '偽物', alt: ['にせ物'] },
  { id: 'n1-v-0372', key: '取扱|とりあつかい', word: '取り扱い', alt: ['取扱', '取扱い'],
    ex: ex('個人情報の取り扱いには、細心の注意を払っています。', '{個人|こじん}{情報|じょうほう}の{取|と}り{扱|あつか}いには、{細心|さいしん}の{注意|ちゅうい}を{払|はら}っています。', '取り扱い') },
  { id: 'n1-v-0510', key: '軒並|のきなみ', word: '軒並み', alt: ['軒並'] },
  { id: 'n1-v-0482', key: 'ねじまわし|ねじまわし', word: 'ねじ回し',
    ex: ex('ねじ回しで、緩んだ棚のねじを締め直した。', 'ねじ{回|まわ}しで、{緩|ゆる}んだ{棚|たな}のねじを{締|し}め{直|なお}した。', 'ねじ回し') },
  { id: 'n1-v-0208', key: 'さらう (こどもを～)|さらう (こどもを～)', word: 'さらう', affix: false },
  { id: 'n1-v-0230', key: '仕上|しあげ', word: '仕上げ', alt: ['仕上'] },
  { id: 'n1-v-0242', key: '仕掛|しかけ', word: '仕掛け', alt: ['仕掛'] },
  { id: 'n1-v-0336', key: '戸締り|とじまり', word: '戸締まり', alt: ['戸締り'],
    ex: ex('出かける前に、戸締まりをしっかり確認してください。', '{出|で}かける{前|まえ}に、{戸締|とじ}まりをしっかり{確認|かくにん}してください。', '戸締まり') },
  { id: 'n1-v-0320', key: 'とぎれる|とぎれる', word: '途切れる',
    ex: ex('山の中に入ると、電話の声がたびたび途切れるようになった。', '{山|やま}の{中|なか}に{入|はい}ると、{電話|でんわ}の{声|こえ}がたびたび{途切|とぎ}れるようになった。', '途切れる') },
  { id: 'n1-v-0344', key: 'とって|とって', word: '取っ手',
    ex: ex('鍋の取っ手が熱くなっているので、気をつけてください。', '{鍋|なべ}の{取|と}っ{手|て}が{熱|あつ}くなっているので、{気|き}をつけてください。', '取っ手') },
  { id: 'n1-v-0099', key: 'こす (みずを～)|こす (みずを～)', word: 'こす', affix: false },
  { id: 'n1-v-0087', key: '心掛け|こころがけ', word: '心がけ', alt: ['心掛け'],
    ex: ex('健康でいられるかどうかは、日ごろの心がけ次第だ。', '{健康|けんこう}でいられるかどうかは、{日|ひ}ごろの{心|こころ}がけ{次第|しだい}だ。', '心がけ') },
  { id: 'n1-v-0088', key: '心掛ける|こころがける', word: '心がける', alt: ['心掛ける'],
    ex: ex('毎日、野菜を多めに食べるように心がけています。', '{毎日|まいにち}、{野菜|やさい}を{多|おお}めに{食|た}べるように{心|こころ}がけています。', '心がけています') },
  { id: 'n1-v-0683', key: 'おごる (ゆうしょくを～)|おごる (ゆうしょくを～)', word: 'おごる', affix: false },
  { id: 'n1-v-0594', key: '受身|うけみ', word: '受け身', alt: ['受身'],
    ex: ex('彼は何事にも受け身で、自分から意見を言うことがない。', '{彼|かれ}は{何事|なにごと}にも{受|う}け{身|み}で、{自分|じぶん}から{意見|いけん}を{言|い}うことがない。', '受け身') },
  { id: 'n1-v-0595', key: '受持ち|うけもち', word: '受け持ち', alt: ['受持ち'],
    ex: ex('新学期から、三年二組が私の受け持ちになった。', '{新学期|しんがっき}から、{三年|さんねん}{二組|にくみ}が{私|わたし}の{受|う}け{持|も}ちになった。', '受け持ち') },
  { id: 'n1-v-0701', key: '落葉|おちば', word: '落ち葉', alt: ['落葉'],
    ex: ex('秋になると、毎朝家の前の落ち葉を掃くのが日課になる。', '{秋|あき}になると、{毎朝|まいあさ}{家|いえ}の{前|まえ}の{落|お}ち{葉|ば}を{掃|は}くのが{日課|にっか}になる。', '落ち葉') },
  { id: 'n1-v-0584', key: 'インターフォン|インターフォン', word: 'インターホン', reading: 'インターホン', alt: ['インターフォン'],
    ex: ex('インターホンが鳴ったので出てみると、宅配便だった。', 'インターホンが{鳴|な}ったので{出|で}てみると、{宅配便|たくはいびん}だった。', 'インターホン') },
  { id: 'n1-v-0610', key: '空ろ|うつろ', word: 'うつろ', alt: ['虚ろ', '空ろ'],
    ex: ex('事故の知らせを聞いた彼女は、うつろな目で窓の外を見つめていた。', '{事故|じこ}の{知|し}らせを{聞|き}いた{彼女|かのじょ}は、うつろな{目|め}で{窓|まど}の{外|そと}を{見|み}つめていた。', 'うつろ') },
  { id: 'n1-v-0713', key: '怯える|おびえる', word: 'おびえる', alt: ['怯える'],
    ex: ex('激しい雷の音に、犬は部屋の隅でおびえていた。', '{激|はげ}しい{雷|かみなり}の{音|おと}に、{犬|いぬ}は{部屋|へや}の{隅|すみ}でおびえていた。', 'おびえて') },
  { id: 'n1-v-0876', key: '交す|かわす', word: '交わす', alt: ['交す'],
    ex: ex('朝、近所の人と挨拶を交わすのが日課になっている。', '{朝|あさ}、{近所|きんじょ}の{人|ひと}と{挨拶|あいさつ}を{交|か}わすのが{日課|にっか}になっている。', '交わす') },
  { id: 'n1-v-0877', key: '代る代る|かわるがわる', word: '代わる代わる', alt: ['代る代る'],
    ex: ex('入院中の祖母のもとへ、家族が代わる代わる見舞いに訪れた。', '{入院|にゅういん}{中|ちゅう}の{祖母|そぼ}のもとへ、{家族|かぞく}が{代|か}わる{代|が}わる{見舞|みま}いに{訪|おとず}れた。', '代わる代わる') },
  { id: 'n1-v-0812', key: '賭|かけ', word: '賭け', alt: ['賭'] },
  { id: 'n1-v-0823', key: '箇条書|かじょうがき', word: '箇条書き', alt: ['箇条書'] },
  { id: 'n1-v-0722', key: '思い付き|おもいつき', word: '思いつき', alt: ['思い付き'],
    ex: ex('その場の思いつきで政策を決めるべきではない。', 'その{場|ば}の{思|おも}いつきで{政策|せいさく}を{決|き}めるべきではない。', '思いつき') },
  { id: 'n1-v-0789', key: '顔付き|かおつき', word: '顔つき', alt: ['顔付き'],
    ex: ex('結果を聞いた彼は、急に真剣な顔つきになった。', '{結果|けっか}を{聞|き}いた{彼|かれ}は、{急|きゅう}に{真剣|しんけん}な{顔|かお}つきになった。', '顔つき') },
  { id: 'n1-v-0869', key: '体付き|からだつき', word: '体つき', alt: ['体付き'],
    ex: ex('水泳を続けている彼は、引き締まった体つきをしている。', '{水泳|すいえい}を{続|つづ}けている{彼|かれ}は、{引|ひ}き{締|し}まった{体|からだ}つきをしている。', '体つき') },
  { id: 'n1-v-0871', key: 'かりに|かりに', word: '仮に',
    ex: ex('仮に試験に落ちたとしても、来年また挑戦すればいい。', '{仮|かり}に{試験|しけん}に{落|お}ちたとしても、{来年|らいねん}また{挑戦|ちょうせん}すればいい。', '仮に') },
  { id: 'n1-v-1062', key: 'くじ (～をひく)|くじ (～をひく)', word: 'くじ', affix: false },
  { id: 'n1-v-1066', key: '口吟む|くちずさむ', word: '口ずさむ', alt: ['口遊む', '口吟む'],
    ex: ex('母は台所で、昔の歌を口ずさみながら料理をしていた。', '{母|はは}は{台所|だいどころ}で、{昔|むかし}の{歌|うた}を{口|くち}ずさみながら{料理|りょうり}をしていた。', '口ずさみ') },
  { id: 'n1-v-0908', key: '完ぺき|かんぺき', word: '完璧', alt: ['完ぺき'],
    ex: ex('彼女は本番のスピーチを一度も間違えず、完璧にこなした。', '{彼女|かのじょ}は{本番|ほんばん}のスピーチを{一度|いちど}も{間違|まちが}えず、{完璧|かんぺき}にこなした。', '完璧に') },
  { id: 'n1-v-0946', key: '傷付く|きずつく', word: '傷つく', alt: ['傷付く'],
    ex: ex('何気ない一言に傷ついた経験は、誰にでもあるだろう。', '{何気|なにげ}ない{一言|ひとこと}に{傷|きず}ついた{経験|けいけん}は、{誰|だれ}にでもあるだろう。', '傷ついた') },
  { id: 'n1-v-0947', key: '傷付ける|きずつける', word: '傷つける', alt: ['傷付ける'],
    en: ["to hurt (someone's feelings)", 'to wound, to injure', 'to damage, to scratch (a thing)'],
    ex: ex('相手を傷つけないように、言葉を選んで断った。', '{相手|あいて}を{傷|きず}つけないように、{言葉|ことば}を{選|えら}んで{断|ことわ}った。', '傷つけない') },
  { id: 'n1-v-0939', key: '兆|きざし', word: '兆し', alt: ['兆'] },
  { id: 'n1-v-0974', key: 'きまりわるい|きまりわるい', word: 'きまり悪い', alt: ['決まり悪い'],
    ex: ex('人の名前を間違えて呼んでしまい、きまり悪い思いをした。', '{人|ひと}の{名前|なまえ}を{間違|まちが}えて{呼|よ}んでしまい、きまり{悪|わる}い{思|おも}いをした。', 'きまり悪い') },
  { id: 'n1-v-1063', key: 'くじびき|くじびき', word: 'くじ引き',
    ex: ex('商店街のくじ引きで、一等の温泉旅行が当たった。', '{商店街|しょうてんがい}のくじ{引|び}きで、{一等|いっとう}の{温泉|おんせん}{旅行|りょこう}が{当|あ}たった。', 'くじ引き') },
  { id: 'n1-v-1038', key: '切替|きりかえ', word: '切り替え', alt: ['切替'] },
]

function apply(w, r) {
  if (r.word) w.word = r.word
  if (r.reading) w.reading = r.reading
  if (r.pos) w.pos = r.pos
  const alt = r.setAlt ? r.alt : [...new Set([...(w.alt || []), ...(r.alt || [])])].filter((a) => a !== w.word)
  if (alt.length) w.alt = alt
  else delete w.alt
}

const indentOf = (raw) => raw.match(/\n( +)/)?.[1].length ?? 2
const baseFile = `${dir}/base.json`
const baseRaw = fs.readFileSync(baseFile, 'utf8')
let base = JSON.parse(baseRaw)
const before = base.length
base = base.filter((w) => !drop[w.id])
for (const r of respell) {
  const w = base.find((x) => x.id === r.id)
  if (!w) throw new Error('missing ' + r.id)
  apply(w, r)
}
fs.writeFileSync(baseFile, JSON.stringify(base, null, indentOf(baseRaw)) + '\n')
console.log(`base: ${before} → ${base.length}`)

for (const f of fs.readdirSync(`${dir}/todo`)) {
  const file = `${dir}/todo/${f}`
  const raw = fs.readFileSync(file, 'utf8')
  const data = JSON.parse(raw)
  const kept = data.filter((w) => !drop[w.id])
  let changed = kept.length !== data.length
  for (const w of kept) {
    const r = respell.find((x) => x.id === w.id)
    if (r) { apply(w, r); changed = true }
  }
  if (changed) {
    fs.writeFileSync(file, JSON.stringify(kept, null, indentOf(raw)) + '\n')
    console.log(`todo/${f}: ${data.length} → ${kept.length}`)
  }
}

for (const f of fs.readdirSync(`${dir}/done`)) {
  const file = `${dir}/done/${f}`
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  const kept = data.filter((e) => !drop[e.id])
  let changed = kept.length !== data.length
  for (const e of kept) {
    const r = respell.find((x) => x.id === e.id)
    if (!r) continue
    if (r.ex) Object.assign(e.ex, r.ex)
    if (r.en) e.en = r.en
    delete e.note
    changed = true
  }
  if (changed) {
    fs.writeFileSync(file, JSON.stringify(kept, null, 2) + '\n')
    console.log(`done/${f}: ${data.length} → ${kept.length}`)
  }
}

const ovFile = 'content/vocab/overrides.json'
let ov = fs.readFileSync(ovFile, 'utf8')
const parsed = JSON.parse(ov)
const add = [
  ...Object.values(drop).map((k) => [k, { skip: true }]),
  ...respell.map((r) => {
    const o = {}
    if (r.affix === false) o.affix = false
    for (const k of ['word', 'reading', 'pos']) if (r[k]) o[k] = r[k]
    if (r.alt && (r.alt.length || r.setAlt)) o.alt = r.alt
    return [r.key, o]
  }),
].filter(([k]) => !(k in parsed))
if (add.length) {
  ov = ov.replace(/\n}\s*$/, ',\n' + add.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n')
  JSON.parse(ov)
  fs.writeFileSync(ovFile, ov)
}
console.log(`overrides: +${add.length}`)
