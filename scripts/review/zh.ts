// Chinese (zh-Hant, Taiwan) and English wording checks over all authored content and the UI strings.
//   1. Simplified or mainland-variant characters (OpenCC cn → tw changes the text)
//   2. Japanese-only kanji forms inside Chinese text (OpenCC jp → tw changes the text)
//   3. mainland vocabulary (OpenCC tw → twp phrase table, plus a list kept here)
//   4. half-width punctuation and stray spaces in Chinese text
//   5. terminology: which variant of each grammar term is used where (both languages)
// Japanese quoted in 「」 and furigana markup are ignored. Run: npx tsx scripts/review/zh.ts < /dev/null
import * as OpenCC from 'opencc-js'
import { allLeaves, chineseOnly, readJson, ROOT, join, writeOut, type Leaf } from './lib.ts'

const cn2tw = OpenCC.Converter({ from: 'cn', to: 'tw' })
const jp2tw = OpenCC.Converter({ from: 'jp', to: 'tw' })
const tw2twp = OpenCC.Converter({ from: 'tw', to: 'twp' })

// UI strings as leaves
function uiLeaves(lang: 'zh' | 'en'): Leaf[] {
  const file = `src/i18n/${lang === 'zh' ? 'zh-Hant' : 'en'}.json`
  const out: Leaf[] = []
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'string') out.push({ file, level: 'all', module: 'ui-strings', id: path, path, key: path, value: v, lang })
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k)
  }
  walk(readJson(join(ROOT, file)), '')
  return out
}
const leaves = [...allLeaves(), ...uiLeaves('zh'), ...uiLeaves('en')]
const zh = leaves.filter((l) => l.lang === 'zh')
const en = leaves.filter((l) => l.lang === 'en')

interface Hit {
  kind: string
  file: string
  level: string
  module: string
  id: string
  path: string
  found: string
  suggest: string
  text: string
}
const hits: Hit[] = []
const hit = (kind: string, l: Leaf, found: string, suggest: string) =>
  hits.push({ kind, file: l.file, level: l.level, module: l.module, id: l.id, path: l.path, found, suggest, text: l.value.length > 160 ? l.value.slice(0, 160) + '…' : l.value })

// Characters OpenCC would change that are standard in Taiwan as written (reviewed by hand).
const CHAR_OK = new Set(['台', '臺', '着'].filter((c) => c !== '着'))
// Mainland words → Taiwan words. A regex source on the left; context-dependent ones are marked "?" in the suggestion.
const MAINLAND: [string, string][] = [
  ['軟件', '軟體'], ['硬件', '硬體'], ['視頻', '影片'], ['音頻', '音訊'], ['信息', '資訊／訊息'], ['質量', '品質（物理量以外）'], ['網絡', '網路'],
  ['互聯網', '網際網路／網路'], ['短信', '簡訊'], ['打印', '列印'], ['鼠標', '滑鼠'], ['硬盤', '硬碟'], ['內存', '記憶體'], ['服務器', '伺服器'],
  ['默認', '預設'], ['屏幕', '螢幕'], ['博客', '部落格'], ['激光', '雷射'], ['數碼', '數位'], ['智能', '智慧'], ['筆記本電腦', '筆記型電腦'],
  ['U盤', '隨身碟'], ['充電寶', '行動電源'], ['鏈接', '連結'], ['登錄', '登入'], ['在線', '線上'], ['攝像', '攝影'], ['錄像', '錄影'],
  ['出租車', '計程車'], ['的士', '計程車'], ['公交', '公車'], ['公共汽車', '公車'], ['自行車', '腳踏車'], ['土豆', '馬鈴薯'], ['西紅柿', '番茄'],
  ['酸奶', '優格'], ['奶酪', '起司'], ['黃油', '奶油'], ['菠蘿', '鳳梨'], ['獼猴桃', '奇異果'], ['三文魚', '鮭魚'], ['金槍魚', '鮪魚'],
  ['方便麵', '泡麵'], ['盒飯', '便當'], ['快餐', '速食'], ['外賣', '外送／外帶'], ['勺子', '湯匙'], ['衛生間', '洗手間／廁所'], ['圓珠筆', '原子筆'],
  ['塑料', '塑膠'], ['賓館', '旅館／飯店'], ['服務員', '服務生／店員'], ['售貨員', '店員'], ['營業員', '店員'], ['班主任', '導師'], ['本科', '大學部'],
  ['普通話', '中文／華語'], ['早上好', '早安'], ['晚上好', '晚安'], ['堵車', '塞車'], ['擁堵', '壅塞／塞車'], ['登機牌', '登機證'], ['銀行卡', '金融卡／提款卡'],
  ['取款', '提款'], ['賬', '帳'], ['二維碼', 'QR Code'], ['郵遞員', '郵差'], ['郵編', '郵遞區號'], ['回復', '回覆（答覆的意思）?'], ['答復', '答覆'],
  ['反饋', '回饋／意見'], ['水平', '程度／水準?'], ['通過(?=[^了]{0,12}(?:來|學|練習|了解|知道|表達|表示|判斷|記|看出|得知))', '透過?'], ['打車', '搭計程車'],
  ['幼兒園', '幼兒園（台灣亦用）?'], ['初中', '國中'], ['小時候', ''], ['立刻馬上', ''], ['倆', '兩個／兩人?'], ['咋', '怎麼'], ['啥', '什麼'],
  ['挺(?=[好大多高長快慢難累貴便方])', '很／蠻?'], ['估計', '大概／應該?'], ['沒準', '說不定'], ['特別是', ''], ['搞', '弄／做?'], ['給力', ''],
  ['酒店', '飯店（旅館）?'], ['空調', '冷氣／空調?'], ['地鐵', '地下鐵／捷運?'], ['摩托車', '機車／摩托車?'], ['冰激凌', '冰淇淋'], ['洗手液', '洗手乳'],
  ['沐浴露', '沐浴乳'], ['洗髮水', '洗髮精'], ['創可貼', 'OK繃'], ['口罩', ''], ['快遞', '宅配／快遞?'], ['外教', '外籍老師'], ['留學生', ''],
  ['計算機', '電腦（computer）／計算機（calculator）?'], ['程序', '程式（program）／程序（procedure）?'], ['文件夾', '資料夾'], ['文檔', '文件／檔案'],
  ['數據', '資料／數據?'], ['用戶', '使用者／用戶?'], ['界面', '介面'], ['菜單', '選單（menu of software）／菜單（food）?'], ['點擊', '點選／點擊?'],
  ['下劃線', '底線'], ['劃線', '畫線?'], ['括號', ''], ['引號', ''], ['粘貼', '貼上'], ['複製粘貼', '複製貼上'], ['卸載', '解除安裝'], ['安裝', ''],
  ['視頻通話', '視訊通話'], ['視頻會議', '視訊會議'], ['網上', '網路上／線上?'], ['上網', ''], ['聯網', '連網'], ['寬帶', '寬頻'], ['光盤', '光碟'],
  ['磁盤', '磁碟'], ['字符', '字元'], ['拼音', ''], ['繁體字', ''], ['簡體字', ''], ['漢語', '中文／華語?'], ['外語', ''], ['口語', ''],
  ['走後門', ''], ['公安', '警察'], ['居民樓', '公寓'], ['小區', '社區'], ['單位(?=[的裡上])', '公司／機關?'], ['領導', '主管／上司?'], ['同志', ''],
  ['愛人', '先生／太太?'], ['對象', '（戀愛）對象?'], ['土豆絲', ''], ['牛逼', ''], ['靠譜', '可靠'], ['不靠譜', '不可靠'], ['給我(?:整|來)', ''],
].filter(([, s]) => s !== '') as [string, string][]
const MAINLAND_RE = MAINLAND.map(([re, s]) => [new RegExp(re, 'g'), s] as const)

const charDiff = new Map<string, { n: number; ex: Hit[] }>()
function charHits(kind: string, l: Leaf, text: string, conv: (s: string) => string) {
  const out = conv(text)
  if (out === text || out.length !== text.length) return
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== out[i] && !CHAR_OK.has(text[i])) {
      const key = `${kind}\t${text[i]}→${out[i]}`
      const b = charDiff.get(key) ?? { n: 0, ex: [] }
      b.n++
      const h: Hit = { kind, file: l.file, level: l.level, module: l.module, id: l.id, path: l.path, found: text[i], suggest: out[i], text: text.slice(Math.max(0, i - 12), i + 12) }
      if (b.ex.length < 400) b.ex.push(h)
      charDiff.set(key, b)
      hits.push(h)
    }
  }
}

for (const l of zh) {
  const text = chineseOnly(l.value)
  charHits('simplified-or-variant', l, text, cn2tw)
  charHits('japanese-form', l, text, jp2tw)
  const twp = tw2twp(text)
  if (twp !== text) {
    // show the differing window
    let a = 0
    while (a < text.length && text[a] === twp[a]) a++
    let b = 0
    while (b < text.length - a && text[text.length - 1 - b] === twp[twp.length - 1 - b]) b++
    hit('mainland-phrase-opencc', l, text.slice(Math.max(0, a - 2), text.length - b + 2), twp.slice(Math.max(0, a - 2), twp.length - b + 2))
  }
  for (const [re, suggest] of MAINLAND_RE) for (const m of text.matchAll(re)) hit('mainland-term', l, m[0], suggest)
  // punctuation: half-width , ? ! : ; ( ) next to Chinese characters
  const half = text.match(/[一-鿿][,?!:;()]|[,?!:;()][一-鿿]/g)
  if (half) hit('half-width-punctuation', l, half.slice(0, 3).join(' '), '，？！：；（）')
  if (/[一-鿿] +[一-鿿]/.test(text)) hit('space-in-chinese', l, (text.match(/[一-鿿] +[一-鿿]/) ?? [''])[0], '')
  if (/\.\.\./.test(text)) hit('ascii-ellipsis', l, '...', '……')
  if (/[“”"]/.test(text)) hit('western-quotes', l, (text.match(/[“”"][^“”"]{0,12}/) ?? [''])[0], '「」／『』')
}

// ---------- terminology ----------
const ZH_TERMS: Record<string, string[]> = {
  'group 1 verbs': ['第一類動詞', '第Ⅰ類動詞', '第1類動詞', '第I類動詞', '第一類', '第Ⅰ類', '第1類', '第I類', '一類動詞', 'Ⅰ類動詞', '五段動詞', '五段活用', '第一組', '第1組', '第一群'],
  'group 2 verbs': ['第二類動詞', '第Ⅱ類動詞', '第2類動詞', '第II類動詞', '第二類', '第Ⅱ類', '第2類', '二類動詞', 'Ⅱ類動詞', '一段動詞', '一段活用', '上一段', '下一段', '第二組', '第2組'],
  'group 3 verbs': ['第三類動詞', '第Ⅲ類動詞', '第3類動詞', '第III類動詞', '第三類', '第Ⅲ類', '第3類', '三類動詞', '不規則動詞', '變格', '第三組', '第3組'],
  'dictionary form': ['辭書形', '字典形', '原形', '基本形', '終止形', '辭典形'],
  'masu form': ['連用形', '禮貌形', 'ます形（未加引號）'],
  'negative form': ['否定形', '未然形'],
  'potential': ['可能形', '可能動詞', '能力形'],
  'volitional': ['意向形', '意志形', '意量形', '意願形', '勸誘形'],
  'conditional': ['條件形', '假定形'],
  'imperative': ['命令形'],
  'prohibitive': ['禁止形'],
  'passive': ['被動形', '受身形', '被動式', '被動態', '受身'],
  'causative': ['使役形', '使役被動', '使役受身'],
  'i-adjective': ['「い」形容詞', 'い形容詞', 'イ形容詞'],
  'na-adjective': ['「な」形容詞', 'な形容詞', 'ナ形容詞', '形容動詞'],
  'transitive': ['他動詞', '及物動詞'],
  'intransitive': ['自動詞', '不及物動詞'],
  'plain style': ['普通形', '普通體', '常體', '簡體（非簡體字）', '簡單形'],
  'polite style': ['丁寧體', '禮貌體', '敬體', '丁寧形', '禮貌形', '客氣體'],
  'keigo types': ['尊敬語', '謙讓語', '謙遜語', '丁寧語', '鄭重語', '禮貌語', '美化語'],
  'word': ['單字', '單詞', '生詞', '詞彙', '字彙'],
  'grammar': ['文法', '語法'],
  'sentence pattern': ['句型', '句式'],
  'stroke': ['筆畫', '筆劃'],
  'listening': ['聽力', '聽解'],
  'reading': ['閱讀', '讀解'],
  'example': ['例句', '例子'],
  'particle': ['助詞', '粒子'],
  'furigana': ['振假名', '注音假名', '假名標音', '讀音標示', '假名注音'],
  'hiragana/katakana': ['平假名', '片假名'],
  'on/kun': ['音讀', '訓讀'],
  'week': ['星期', '禮拜', '週', '周'],
  'plan': ['計畫', '計劃'],
  'e-mail': ['電子郵件', '電郵', 'Email', 'E-mail', 'email', '郵件'],
  'convenience store': ['便利商店', '超商', '便利店'],
  'mobile phone': ['手機', '行動電話', '智慧型手機', '智慧手機'],
  'subway': ['地鐵', '地下鐵', '捷運'],
  'bicycle': ['腳踏車', '自行車', '單車'],
  'taxi': ['計程車', '出租車'],
  'bus': ['公車', '巴士', '公共汽車'],
  'restroom': ['洗手間', '廁所', '化妝室'],
  'te-form quoting': ['「て」形', 'て形', 'テ形'],
  'ta-form quoting': ['「た」形', 'た形'],
  'nai-form quoting': ['「ない」形', 'ない形'],
  'masu-form quoting': ['「ます」形', 'ます形'],
}
const EN_TERMS: Record<string, string[]> = {
  'group 1 verbs': ['Group 1', 'Group I\\b', 'godan', 'u-verb', 'Class 1', 'five-row', 'group 1'],
  'group 2 verbs': ['Group 2', 'Group II\\b', 'ichidan', 'ru-verb', 'Class 2', 'group 2'],
  'group 3 verbs': ['Group 3', 'irregular verb', 'group 3'],
  'te-form': ['て-form', 'て form', 'te-form', 'te form', 'テ-form'],
  'ta-form': ['た-form', 'た form', 'ta-form', 'ta form'],
  'nai-form': ['ない-form', 'ない form', 'nai-form', 'nai form'],
  'masu-form': ['ます-form', 'ます form', 'masu-form', 'masu form', 'ます-stem', 'ます stem', 'masu-stem', 'masu stem', 'verb stem'],
  'dictionary form': ['dictionary form', 'plain form', 'base form', 'citation form'],
  'i-adjective': ['い-adjective', 'い adjective', 'i-adjective', 'i adjective'],
  'na-adjective': ['な-adjective', 'な adjective', 'na-adjective', 'na adjective'],
  'plain / casual': ['plain style', 'plain form', 'casual form', 'informal form', 'short form', 'casual style', 'informal style'],
  'polite': ['polite style', 'polite form', 'です／ます', 'です/ます', 'desu/masu'],
  'on reading': ['on reading', 'on-reading', 'on’yomi', "on'yomi", 'onyomi', 'Chinese reading', 'Sino-Japanese reading'],
  'kun reading': ['kun reading', 'kun-reading', 'kun’yomi', "kun'yomi", 'kunyomi', 'native reading', 'Japanese reading'],
  'keigo': ['honorific', 'respectful', 'humble', 'keigo', 'sonkeigo', 'kenjougo', 'kenjōgo', 'teineigo'],
  'volitional': ['volitional', 'intentional form', "let's form"],
  'potential': ['potential form', 'potential verb', 'can-form'],
  'spelling': ['colour', 'color', 'favourite', 'favorite', 'realise', 'realize', 'centre', 'center', 'practise', 'practice', 'travelling', 'traveling', 'programme', 'grey', 'gray'],
  'e-mail': ['e-mail', 'email', 'E-mail', 'Email'],
}
function termTable(terms: Record<string, string[]>, list: Leaf[], prep: (s: string) => string, literal: boolean) {
  const table: Record<string, Record<string, { total: number; byModule: Record<string, number>; example?: string }>> = {}
  for (const [family, variants] of Object.entries(terms)) {
    const sorted = [...variants].sort((a, b) => b.length - a.length)
    const re = new RegExp(sorted.map((v) => (literal ? v.replace(/（.*）$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : v)).join('|'), literal ? 'g' : 'g')
    const row: (typeof table)[string] = {}
    for (const l of list) {
      const text = prep(l.value)
      for (const m of text.matchAll(re)) {
        const v = m[0]
        const cell = (row[v] ??= { total: 0, byModule: {} })
        cell.total++
        cell.byModule[l.module] = (cell.byModule[l.module] ?? 0) + 1
        cell.example ??= `${l.file} ${l.id}: ${text.slice(Math.max(0, (m.index ?? 0) - 15), (m.index ?? 0) + v.length + 15)}`
      }
    }
    table[family] = row
  }
  return table
}
// For the quoting families the Japanese must stay in; elsewhere strip quoted Japanese.
const zhTable = termTable(ZH_TERMS, zh, (s) => s.replace(/\{([^{}|]+)\|[^{}|]+\}/g, '$1'), true)
const enTable = termTable(EN_TERMS, en, (s) => s, false)

// ---------- output ----------
const byKind = new Map<string, number>()
for (const h of hits) byKind.set(h.kind, (byKind.get(h.kind) ?? 0) + 1)
console.log(`Chinese strings ${zh.length}, English strings ${en.length}`)
for (const [k, n] of byKind) console.log(k.padEnd(28), n)
console.log('\ncharacters OpenCC would change (kind, char→suggestion, count, first example):')
for (const [k, b] of [...charDiff.entries()].sort((a, b) => b[1].n - a[1].n)) console.log(` ${k}\t${b.n}\t${b.ex[0].file} ${b.ex[0].id} …${b.ex[0].text}…`)
const printTable = (name: string, t: typeof zhTable) => {
  console.log(`\n${name} terminology (variants in use):`)
  for (const [family, row] of Object.entries(t)) {
    const cells = Object.entries(row).sort((a, b) => b[1].total - a[1].total)
    if (cells.length) console.log(` ${family}: ${cells.map(([v, c]) => `${v} ×${c.total}`).join(', ')}`)
  }
}
printTable('Chinese', zhTable)
printTable('English', enTable)
writeOut('zh.json', { zhStrings: zh.length, enStrings: en.length, hits, chars: Object.fromEntries([...charDiff.entries()].map(([k, b]) => [k, b])), zhTerms: zhTable, enTerms: enTable })
const list = (kind: string) =>
  hits.filter((h) => h.kind === kind).map((h) => `${h.file} ${h.id} ${h.path}\n   ${h.found} → ${h.suggest}\n   ${h.text}`).join('\n')
for (const k of byKind.keys()) writeOut(`zh-${k}.txt`, list(k) + '\n')
