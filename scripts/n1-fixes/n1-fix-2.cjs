// Clean the N1 word list, round 2 (batches 19–36). Examples are given whole.
// Run once from the repository root: node scripts/n1-fixes/n1-fix-2.cjs (safe to run again; it changes nothing the second time).
// Edits content/vocab/n1/base.json, todo/ and done/, and adds the matching entries to content/vocab/overrides.json.
const fs = require('fs')
const dir = 'content/vocab/n1'
const drop = {
  'n1-v-1324': '情緒|じょうしょ', // = 情緒 じょうちょ (n1-v-1323); じょうしょ is now rare
  'n1-v-1477': '世辞|せじ', // = お世辞 (n1-v-0693)
  'n1-v-1993': '執着|しゅうじゃく', // = 執着 しゅうちゃく (n1-v-1994)
}
const ex = (ja, furigana, target) => ({ ja, furigana, target })
const respell = [
  { id: 'n1-v-1209', key: 'あせる (こえが～)|あせる (こえが～)', word: 'あせる', alt: ['褪せる'], ov: { affix: false, word: 'あせる', alt: ['褪せる'] } },
  { id: 'n1-v-1255', key: '～合せ|～あわせ', word: '〜合わせ', alt: ['〜合せ'], ov: { word: '合わせ', alt: ['合せ'] },
    ex: ex('お中元に、果物の詰め合わせを贈った。', 'お{中元|ちゅうげん}に、{果物|くだもの}の{詰|つ}め{合|あ}わせを{贈|おく}った。', '合わせ') },
  { id: 'n1-v-1154', key: '湿気る|しける', pos: ['v5', 'vi'], verbGroup: 1 },
  { id: 'n1-v-1152', key: '仕組|しくみ', word: '仕組み', alt: ['仕組'] },
  { id: 'n1-v-1276', key: '(花を〜) 生ける, 活ける|(はなを～) いける', word: '生ける', alt: ['活ける'], setAlt: true, ov: { affix: false, word: '生ける', alt: ['活ける'] },
    ex: ex('玄関に季節の花を生けて、お客様をお迎えした。', '{玄関|げんかん}に{季節|きせつ}の{花|はな}を{生|い}けて、お{客様|きゃくさま}をお{迎|むか}えした。', '生けて') },
  { id: 'n1-v-1408', key: 'すくう (みずを～)|すくう (みずを～)', word: 'すくう', alt: ['掬う'], ov: { affix: false, word: 'すくう', alt: ['掬う'] } },
  { id: 'n1-v-1361', key: '～心|～しん', pos: ['suf'] },
  { id: 'n1-v-1401', key: '推理|すいり', pos: ['n', 'vs', 'vt'], verbGroup: 3 },
  { id: 'n1-v-1333', key: '蒸溜|じょうりゅう', word: '蒸留', alt: ['蒸溜'],
    ex: ex('ウイスキーは、大麦から造った酒を蒸留し、たるで長く寝かせて作られる。', 'ウイスキーは、{大麦|おおむぎ}から{造|つく}った{酒|さけ}を{蒸留|じょうりゅう}し、たるで{長|なが}く{寝|ね}かせて{作|つく}られる。', '蒸留') },
  { id: 'n1-v-1271', key: '生き甲斐|いきがい', word: '生きがい', alt: ['生き甲斐'],
    ex: ex('定年後の父にとって、孫の成長を見守ることが何よりの生きがいだ。', '{定年|ていねん}{後|ご}の{父|ちち}にとって、{孫|まご}の{成長|せいちょう}を{見守|みまも}ることが{何|なに}よりの{生|い}きがいだ。', '生きがい') },
  { id: 'n1-v-1265', key: 'イェス|イェス', word: 'イエス', reading: 'イエス', alt: ['イェス'],
    ex: ex('上司に何でもイエスと答える部下が、良い部下とは限らない。', '{上司|じょうし}に{何|なん}でもイエスと{答|こた}える{部下|ぶか}が、{良|よ}い{部下|ぶか}とは{限|かぎ}らない。', 'イエス') },
  { id: 'n1-v-1428', key: 'すみやか|すみやか', word: '速やか',
    ex: ex('火災報知器が鳴ったら、速やかに建物の外へ避難してください。', '{火災|かさい}{報知器|ほうちき}が{鳴|な}ったら、{速|すみ}やかに{建物|たてもの}の{外|そと}へ{避難|ひなん}してください。', '速やか') },
  { id: 'n1-v-1433', key: 'すれちがい|すれちがい', word: 'すれ違い',
    ex: ex('夫は夜勤が多く、私とはすれ違いの生活が続いている。', '{夫|おっと}は{夜勤|やきん}が{多|おお}く、{私|わたし}とはすれ{違|ちが}いの{生活|せいかつ}が{続|つづ}いている。', 'すれ違い') },
  { id: 'n1-v-1551', key: '損う|そこなう', word: '損なう', alt: ['損う'] },
  { id: 'n1-v-1619', key: '焚火|たきび', word: 'たき火', alt: ['焚き火', '焚火'],
    ex: ex('キャンプの夜は、たき火を囲んで遅くまで語り合った。', 'キャンプの{夜|よる}は、たき{火|び}を{囲|かこ}んで{遅|おそ}くまで{語|かた}り{合|あ}った。', 'たき火') },
  { id: 'n1-v-1569', key: 'そり (～にのる)|そり (～にのる)', word: 'そり', ov: { affix: false, word: 'そり' } },
  { id: 'n1-v-1537', key: '相対|そうたい', pos: ['n'] },
  { id: 'n1-v-1772', key: 'つじつま (はなしの～)|つじつま (はなしの～)', word: 'つじつま', ov: { affix: false, word: 'つじつま' } },
  { id: 'n1-v-1788', key: 'つぶる (めを～)|つぶる (めを～)', word: 'つぶる', ov: { affix: false, word: 'つぶる' } },
  { id: 'n1-v-1622', key: '巧み|たくみ', pos: ['adj-na', 'n'] },
  { id: 'n1-v-1736', key: '直面|ちょくめん', pos: ['n', 'vs', 'vi'], verbGroup: 3 },
  { id: 'n1-v-1784', key: '募る|つのる', pos: ['v5', 'vt', 'vi'] },
  { id: 'n1-v-1646', key: '辿り着く|たどりつく', word: 'たどり着く', alt: ['辿り着く'],
    ex: ex('何度も道に迷いながら、ようやく山頂の小屋にたどり着いた。', '{何度|なんど}も{道|みち}に{迷|まよ}いながら、ようやく{山頂|さんちょう}の{小屋|こや}にたどり{着|つ}いた。', 'たどり着いた') },
  { id: 'n1-v-1654', key: '溜まり|たまり', word: 'たまり', alt: ['溜まり'],
    ex: ex('駅前の公園は、夜になると若者のたまり場になる。', '{駅前|えきまえ}の{公園|こうえん}は、{夜|よる}になると{若者|わかもの}のたまり{場|ば}になる。', 'たまり') },
  { id: 'n1-v-1680', key: '蛋白質|たんぱくしつ', word: 'たんぱく質', alt: ['蛋白質'],
    ex: ex('大豆は、肉に負けないほどたんぱく質が豊富だ。', '{大豆|だいず}は、{肉|にく}に{負|ま}けないほどたんぱく{質|しつ}が{豊富|ほうふ}だ。', 'たんぱく質') },
  { id: 'n1-v-1762', key: '月並|つきなみ', word: '月並み', alt: ['月並'],
    ex: ex('月並みな表現ですが、皆様のおかげで今日の私があります。', '{月並|つきな}みな{表現|ひょうげん}ですが、{皆様|みなさま}のおかげで{今日|きょう}の{私|わたし}があります。', '月並みな') },
  { id: 'n1-v-1763', key: '継目|つぎめ', word: '継ぎ目', alt: ['継目'],
    ex: ex('電車が線路の継ぎ目を通るたびに、ガタンと音がする。', '{電車|でんしゃ}が{線路|せんろ}の{継|つ}ぎ{目|め}を{通|とお}るたびに、ガタンと{音|おと}がする。', '継ぎ目') },
  { id: 'n1-v-1789', key: '壷|つぼ', word: 'つぼ', alt: ['壺', '壷'],
    ex: ex('床の間には、古いつぼに季節の花が生けてあった。', '{床|とこ}の{間|ま}には、{古|ふる}いつぼに{季節|きせつ}の{花|はな}が{生|い}けてあった。', 'つぼ') },
  { id: 'n1-v-1790', key: '蕾|つぼみ', word: 'つぼみ', alt: ['蕾'],
    ex: ex('桜のつぼみがふくらみ始め、春の訪れを感じる。', '{桜|さくら}のつぼみがふくらみ{始|はじ}め、{春|はる}の{訪|おとず}れを{感|かん}じる。', 'つぼみ') },
  { id: 'n1-v-1795', key: '吊り革|つりかわ', word: 'つり革', alt: ['吊り革'],
    ex: ex('電車が急に揺れたので、慌ててつり革につかまった。', '{電車|でんしゃ}が{急|きゅう}に{揺|ゆ}れたので、{慌|あわ}ててつり{革|かわ}につかまった。', 'つり革') },
  { id: 'n1-v-1774', key: '突く|つつく', word: 'つつく', alt: [], setAlt: true },
  { id: 'n1-v-1802', key: 'ティシュペーパー|ティシュペーパー', word: 'ティッシュペーパー', reading: 'ティッシュペーパー', alt: ['ティシュペーパー'],
    ex: ex('花粉の季節は、ティッシュペーパーが手放せない。', '{花粉|かふん}の{季節|きせつ}は、ティッシュペーパーが{手放|てばな}せない。', 'ティッシュペーパー') },
  { id: 'n1-v-1861', key: 'ロープウエイ|ロープウエイ', word: 'ロープウェイ', reading: 'ロープウェイ', alt: ['ロープウエイ'],
    ex: ex('山頂までは、ロープウェイで10分ほどで行ける。', '{山頂|さんちょう}までは、ロープウェイで10{分|ぷん}ほどで{行|い}ける。', 'ロープウェイ') },
  { id: 'n1-v-1878', key: '割当|わりあて', word: '割り当て', alt: ['割当'] },
  { id: 'n1-v-1879', key: '割込む|わりこむ', word: '割り込む', alt: ['割込む'], pos: ['v5', 'vi'],
    ex: ex('レジの列に割り込んできた男性に、店員が丁寧に注意した。', 'レジの{列|れつ}に{割|わ}り{込|こ}んできた{男性|だんせい}に、{店員|てんいん}が{丁寧|ていねい}に{注意|ちゅうい}した。', '割り込んで') },
  { id: 'n1-v-1836', key: '手引|てびき', word: '手引き', alt: ['手引'] },
  { id: 'n1-v-2039', key: 'フィルタ|フィルタ', word: 'フィルター', reading: 'フィルター', alt: ['フィルタ'],
    ex: ex('エアコンのフィルターは、二週間に一度は掃除したほうがいい。', 'エアコンのフィルターは、{二週間|にしゅうかん}に{一度|いちど}は{掃除|そうじ}したほうがいい。', 'フィルター') },
]

function apply(w, r) {
  if (r.word) w.word = r.word
  if (r.reading) w.reading = r.reading
  if (r.pos) w.pos = r.pos
  if (r.verbGroup) w.verbGroup = r.verbGroup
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
    if (r.word) delete e.note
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
    if (r.ov) return [r.key, r.ov]
    const o = {}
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
