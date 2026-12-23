/**
 * The Taiwan form of each kanji of the course that is written differently in Taiwan, in pairs (気氣). The same pairs as
 * `tw` in src/data/kanji (tests/taiwan-forms.test.ts), but small enough to load with every practice session.
 */
const PAIRS =
  '万萬円圓毎每気氣来來学學国國読讀姉姊体體医醫昼晝黒黑広廣悪惡駅驛図圖歩步帰歸転轉会會売賣着著験驗楽樂画畫写寫台臺発發権權顔顏歯齒髪髮戦戰争爭対對参參薬藥寝寢覚覺経經済濟産產収收増增労勞働動伝傳説說声聲' +
  '窓窗猫貓断斷遅遲変變続續戻戾関關与與盗盜険險両兩観觀払拂値值余餘辞辭歳歲単單内內様樣礼禮頼賴残殘点點数數抜拔乗乘絵繪状狀満滿賛贊静靜晩晚絶絕横橫雑雜予預号號処處欠缺実實当當込入党黨総總庁廳団團届屆県縣' +
  '区區欧歐辺邊双雙将將乱亂恋戀悩惱涙淚営營税稅鋭銳湾灣臓臟触觸汚汙塩鹽焼燒脳腦圧壓温溫効效帯帶齢齡児兒麦麥缶罐専專歴歷湿濕氷冰装裝浅淺沈沉録錄緑綠黄黃虫蟲芸藝仏佛戸戶蔵藏踊踴宝寶鉄鐵畳疊机桌奥奧灯燈軽輕' +
  '豊豐旧舊挟挾担擔拝拜栄榮囲圍巻卷裏裡鉱礦糸絲捜搜査查価價証證弁辯検檢条條廃廢挙舉衆眾沢澤浜濱渉涉従從拡擴独獨撃擊応應献獻倹儉継繼壊壞闘鬥弾彈拠據聴聽脱脫渋澀属屬掲揭択擇称稱駆驅恵惠稲稻譲讓秘祕徴徵仮假' +
  '銭錢携攜徳德誉譽訳譯釈釋剤劑脚腳斎齋郷鄉舎舍隣鄰縁緣縄繩斉齊桜櫻勧勸励勵尽盡隠隱滞滯圏圈歓歡騒騷揺搖犠犧陥陷瀬瀨縦縱虚虛霊靈奨獎寛寬黙默啓啟随隨覧覽狭狹荘莊懐懷惨慘胆膽駄馱剣劍径徑滝瀧舗鋪剰剩繊纖潜潛' +
  '没沒践踐朴樸痴癡砕碎殴毆碁棋疎疏壮壯穏穩謡謠酔醉獣獸巣巢穂穗顕顯粋粹禅禪鶏雞鉢缽暦曆渇渴閲閱枢樞殻殼峡峽娯娛戯戲挿插茎莖桟棧蛍螢嬢孃唇脣禄祿厳嚴艶豔冴冱塁壘却卻彦彥竜龍覇霸浄淨聡聰亀龜勲勳壌壤亜亞炉爐' +
  '恒恆粛肅姫姬鎌鐮庄莊呉吳弥彌髄髓猪豬晋晉亘亙醸釀暁曉薫薰猟獵嘱囑窃竊悦悅摂攝巌巖渓溪搾榨隷隸鋳鑄逓遞叙敘堕墮勅敕尭堯楼樓錬鍊惣總皐皋蛮蠻壱壹弐貳穣穰瑠琉遥遙蚕蠶瑶瑤叡睿'

let forms: Map<string, string> | undefined

/** A word as written in Taiwan (覚えました → 覺えました). */
export function taiwanForm(text: string): string {
  if (!forms) {
    const chars = [...PAIRS]
    forms = new Map(Array.from({ length: chars.length / 2 }, (_, i) => [chars[i * 2], chars[i * 2 + 1]]))
  }
  return [...text].map((c) => forms!.get(c) ?? c).join('')
}
