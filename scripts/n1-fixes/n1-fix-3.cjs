// Clean the N1 word list, round 3 (batches 37–45). Examples are given whole.
// Run once from the repository root: node scripts/n1-fixes/n1-fix-3.cjs (safe to run again; it changes nothing the second time).
// Edits content/vocab/n1/base.json, todo/ and done/, and adds the matching entries to content/vocab/overrides.json.
const fs = require('fs')
const dir = 'content/vocab/n1'
const drop = {
  'n1-v-2398': '面目|めんもく', // = 面目 めんぼく (n1-v-2397)
  'n1-v-2429': '股|もも', // = もも 腿 (n1-v-2430); 股 is normally read また
}
const ex = (ja, furigana, target) => ({ ja, furigana, target })
const respell = [
  { id: 'n1-v-2430', key: '腿|もも', word: 'もも', alt: ['腿', '股'],
    ex: ex('ももを高く上げて、その場で三十秒足踏みしてください。', 'ももを{高|たか}く{上|あ}げて、その{場|ば}で{三十秒|さんじゅうびょう}{足踏|あしぶ}みしてください。', 'もも') },
  { id: 'n1-v-2440', key: '～薬|～やく', pos: ['suf'] },
  { id: 'n1-v-2459', key: '～油|～ゆ', pos: ['suf'] },
  { id: 'n1-v-2384', key: '目覚しい|めざましい', word: '目覚ましい', alt: ['目覚しい'],
    ex: ex('この十年で、この国の経済は目覚ましい発展を遂げた。', 'この{十年|じゅうねん}で、この{国|くに}の{経済|けいざい}は{目覚|めざ}ましい{発展|はってん}を{遂|と}げた。', '目覚ましい') },
  { id: 'n1-v-2388', key: '目付き|めつき', word: '目つき', alt: ['目付き'],
    ex: ex('その男は鋭い目つきで、周りの人をじっと見ていた。', 'その{男|おとこ}は{鋭|するど}い{目|め}つきで、{周|まわ}りの{人|ひと}をじっと{見|み}ていた。', '目つき') },
  { id: 'n1-v-2392', key: '目盛|めもり', word: '目盛り', alt: ['目盛'] },
  { id: 'n1-v-2272', key: 'またがる (うまを～)|またがる (うまを～)', word: 'またがる', ov: { affix: false, word: 'またがる' } },
  { id: 'n1-v-2253', key: '前売|まえうり', word: '前売り', alt: ['前売'] },
  { id: 'n1-v-2314', key: '見せ物|みせもの', word: '見世物', alt: ['見せ物'],
    ex: ex('人の不幸を見世物にするような番組は、見ていて不快だ。', '{人|ひと}の{不幸|ふこう}を{見世物|みせもの}にするような{番組|ばんぐみ}は、{見|み}ていて{不快|ふかい}だ。', '見世物') },
  { id: 'n1-v-2279', key: 'まと|まと', word: '的',
    ex: ex('社長の不用意な発言は、世間の批判の的になった。', '{社長|しゃちょう}の{不用意|ふようい}な{発言|はつげん}は、{世間|せけん}の{批判|ひはん}の{的|まと}になった。', '的') },
  { id: 'n1-v-2678', key: 'ひび (かべの～)|ひび (かべの～)', word: 'ひび', ov: { affix: false, word: 'ひび' } },
  { id: 'n1-v-2522', key: '余所見|よそみ', word: 'よそ見', alt: ['余所見'],
    ex: ex('運転中のよそ見は、重大な事故につながりかねない。', '{運転|うんてん}{中|ちゅう}のよそ{見|み}は、{重大|じゅうだい}な{事故|じこ}につながりかねない。', 'よそ見') },
  { id: 'n1-v-2527', key: '夜更し|よふかし', word: '夜更かし', alt: ['夜更し'],
    ex: ex('夜更かしが続いたせいか、最近どうも体がだるい。', '{夜更|よふ}かしが{続|つづ}いたせいか、{最近|さいきん}どうも{体|からだ}がだるい。', '夜更かし') },
  { id: 'n1-v-2532', key: '寄り掛かる|よりかかる', word: '寄りかかる', alt: ['寄り掛かる'],
    ex: ex('彼女は壁に寄りかかって、ぼんやりと窓の外を眺めていた。', '{彼女|かのじょ}は{壁|かべ}に{寄|よ}りかかって、ぼんやりと{窓|まど}の{外|そと}を{眺|なが}めていた。', '寄りかかって') },
  { id: 'n1-v-2640', key: '引下げる|ひきさげる', word: '引き下げる', alt: ['引下げる'],
    ex: ex('その会社は、主力商品の価格を大幅に引き下げると発表した。', 'その{会社|かいしゃ}は、{主力|しゅりょく}{商品|しょうひん}の{価格|かかく}を{大幅|おおはば}に{引|ひ}き{下|さ}げると{発表|はっぴょう}した。', '引き下げる') },
  { id: 'n1-v-2642', key: '引取る|ひきとる', word: '引き取る', alt: ['引取る'],
    ex: ex('保護施設から、年老いた犬を引き取ることにした。', '{保護|ほご}{施設|しせつ}から、{年老|としお}いた{犬|いぬ}を{引|ひ}き{取|と}ることにした。', '引き取る') },
  { id: 'n1-v-2657', key: '引っ掻く|ひっかく', word: '引っかく', alt: ['引っ掻く'],
    ex: ex('猫に手を引っかかれて、赤い傷ができた。', '{猫|ねこ}に{手|て}を{引|ひ}っかかれて、{赤|あか}い{傷|きず}ができた。', '引っかかれて') },
  { id: 'n1-v-2672', key: '雛祭|ひなまつり', word: 'ひな祭り', alt: ['雛祭り', '雛祭'],
    ex: ex('三月三日のひな祭りには、娘のためにひな人形を飾る。', '{三月|さんがつ}{三日|みっか}のひな{祭|まつ}りには、{娘|むすめ}のためにひな{人形|にんぎょう}を{飾|かざ}る。', 'ひな祭り') },
  { id: 'n1-v-2541', key: '濫用|らんよう', word: '乱用', alt: ['濫用'],
    ex: ex('職権を乱用したとして、市長が批判を浴びている。', '{職権|しょっけん}を{乱用|らんよう}したとして、{市長|しちょう}が{批判|ひはん}を{浴|あ}びている。', '乱用') },
  { id: 'n1-v-2653', key: '密か|ひそか', word: 'ひそか', alt: ['密か'],
    ex: ex('二人は、周囲に気づかれないようひそかに交際を続けていた。', '{二人|ふたり}は、{周囲|しゅうい}に{気|き}づかれないようひそかに{交際|こうさい}を{続|つづ}けていた。', 'ひそかに') },
  { id: 'n1-v-2685', key: 'びら|びら', word: 'ビラ', reading: 'ビラ',
    ex: ex('駅前で、新しくできた塾のビラを配っていた。', '{駅前|えきまえ}で、{新|あたら}しくできた{塾|じゅく}のビラを{配|くば}っていた。', 'ビラ') },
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
