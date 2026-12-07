/**
 * Characters that must not appear in Traditional Chinese (Taiwan) text.
 * Only code points that are NOT standard Traditional forms are listed, so a
 * hit always means a Simplified or Japanese-only glyph slipped in.
 */

/** Common Simplified-only characters. */
const SIMPLIFIED =
  '们这来对时会国过说没还为与让边发现见关开门问间题无长车东马鸟鱼语请读写买卖饭饮馆钱银铁听电话书报纸张给经济学习惯爱亲儿孙妈岁该当应样极机场广厂产业专亚从众优传伤体价个两丽举义乐乡乱争亏亩亿仅仓仪伟侧侦债倾储兰兴养兽冈军农冯决况冻净凤凭凯击凿刘则刚创删别剂剑剧劝办务动励劲劳势勋区医华协单卢卫却厅历厉压厌厕县参双变叙叠号叹吓吕吗吨启吴员呜咏响哑哗唤啰啸喷嘱团园围图圆圣坏块坚坛坝垄垒垦墙壮声壳处备复够头夹夺奋奖妆妇娄娱婴宁宝实宠审宪宫宽宾寻导寿将尔尘尝层属岛岭岗峡币帅师帐带帮庄庆庐库庙废异弃弯弹强归录彻径忆忧怀态怜总恋恳恶悦悬惊惧惨惩惫愤懒戏战户扑执扩扫扬扰抚抛抢护担拟拢拣拥拦拧拨择挂挚挠挡挣挤挥捞损捡换捣掳掷搀搁搂搅携摄摆摇摊撑敌敛数斋斩断旧旷昼显晋晒晓晕暂杀杂权条杨杰构枢枣枪枫柜柠标栈栋栏树档桥梦检楼榄槛横樱橱欢欧歼残殴毁毕毙毡气氢汇汉汤沟沪沦沧泪泼泽洁洒浅浆浇测浏浑浓涛涝润涨涩渊渐渔渗湾湿溃溅滚滞滥滨滩满潇潜澜灭灯灵灾灿炉点炼炽烁烂烛烟烦烧烫热焕爷牍牵牺状犹狞独狭狮猎猪猫献玛环珑琐琼瑶画畅疗疟疮疯痒瘪瘫瘾癣皑皱盏盐监盖盗盘睁瞒矫矿码砖础硕确碍礼祷祸禀禅离秃种积称稳穷窃窍窜窝窥竖竞笔笼筛签简箩篮篱类粮纠红约级纪纤纬纯纱纲纳纵纷纹纺纽线练组细织终绍绑结绕绘绝统绢绣续综绩绪维绵绷绸绿缀缅缆缉缎缓缔缕编缘缚缝缩缴网罗罚罢羁翘耸耻聂聋职联聪肃肠肤肾肿胀胁胆胜胶脉脏脐脑脓脸腊腻舆舰舱艰艺节芜芦苍苏苹茎荆荐荡荣药莱莲获莹萝萤营萧萨葱蒋蓝蔼蕴虏虑虚虫虽蚀蚁蚂蚕蛮蜡蝇蝉衅补衬袄袜袭装裤观规觅视览觉触誉计订认讨训议讯记讲讳讶许论讼设访证评识诈诉词译试诗诚诞询详诬误诱诸诺课谁调谅谈谊谋谎谐谓谜谢谣谤谦谨谬谱贝贞负贡财责贤败账货质贩贪贫购贯贱贴贵贷贸费贺贼赁资赋赌赏赐赔赖赚赛赞赠赡赢赵赶趋跃践踪躯轨轩转轮软轰轻载轿较辅辆辈辉辑输辖辙辞辽达迁迈运进远违连迟迹适选逊递逻遗遥邓邮邻郑酝酱酿释鉴针钉钓钙钝钞钟钢钥钦钩钮钻铃铅铜铝铭铲铸铺链销锁锄锅锈锋锐错锡锣锤锦键锯锻镇镜镶闪闭闯闲闷闸闹闻阀阁阅阔队阳阴阵阶际陆陈陕险随隐隶难雏雾静韩顶顷项顺顽顾顿颁颂预领颇颈频颗颜额风飘飞饥饰饱饲饺饼饿馈馒驮驰驱驳驴驶驻驼驾骂骄骆骇验骏骑骗骚骤髅鲁鲜鲸鸡鸣鸥鸦鸭鸽鸿鹅鹊鹏鹰麦黄龄龙龟齐齿么万'

/** Japanese shinjitai / kokuji whose code point differs from the Taiwan standard form. */
const JAPANESE_ONLY =
  '気対図楽薬駅円売読広帰辺変発鉄伝転軽経済営県歯髪絵総続単団弾遅聴庁党届脳悩拝抜浜払仏弁歩豊満黙訳予揺様頼覧両猟緑涙戻霊齢暦歴録亜悪圧囲隠栄塩奥応桜仮価壊懐拡殻覚勧巻寛歓観関陥顔亀戯犠拠挙挟郷暁駆恵渓継蛍鶏芸倹剣険圏検権顕験厳効鉱黒砕斎剤雑賛糸児実釈収従渋獣縦粛処渉焼証奨乗浄剰畳縄壌嬢譲醸寝尽粋酔髄斉摂専繊銭捜挿窓聡荘騒増臓蔵堕帯滝択沢鋳徴勅逓闘徳毎歳値晩絶働込畑戸説内温縁艶戦産労穏掲撃恒穂瀬巣稲廃謡竜塁税鋭脱閲査曽姫呉姉'

export const NOT_TRADITIONAL: ReadonlySet<string> = new Set([...SIMPLIFIED, ...JAPANESE_ONLY])

/**
 * Return the non-Traditional characters found in `text`.
 * Text inside Japanese quote brackets 「…」 / 『…』 is ignored, because Chinese
 * explanations quote Japanese words and patterns there.
 */
export function nonTraditionalChars(text: string): string[] {
  const outside = text.replace(/「[^」]*」/g, '').replace(/『[^』]*』/g, '')
  const hits = new Set<string>()
  for (const ch of outside) if (NOT_TRADITIONAL.has(ch)) hits.add(ch)
  return [...hits]
}

const KANA_RE = /[぀-ゟ゠-ヺー-ヿ]/

/** True when Chinese text contains kana outside 「…」 quotes. */
export function hasBareKana(text: string): boolean {
  const outside = text.replace(/「[^」]*」/g, '').replace(/『[^』]*』/g, '')
  return KANA_RE.test(outside)
}

/**
 * Characters that mark a quoted segment as Chinese, not Japanese: particles
 * and pronouns Japanese does not write with kanji, and Traditional forms whose
 * Japanese form is different (說 and 说 are 説 in Japanese, 來 is 来, ...).
 * Kanji and punctuation shared with Japanese (是, 的, 了, 個, 那, ？, …) are not listed, so a bare
 * 「是」 is not caught here; the 「」 → 『』 conversion of those was done by hand.
 */
const CHINESE_ONLY_CHARS: ReadonlySet<string> = new Set(
  '嗎吧呢喔唷啊嘛啦欸她你您們這沒麼跟' + '說來對國與讓邊發關讀寫賣鐵聽會學當點經實體歲樣處變從歸氣錄驗歡覺擔幫',
)

/** True when a 「…」 segment of Chinese prose is itself Chinese (it must be written 『…』). Kana, or furigana markup, means Japanese. */
export function isChineseQuote(segment: string): boolean {
  if (/[぀-ヿ{|}]/.test(segment)) return false
  for (const ch of segment) if (CHINESE_ONLY_CHARS.has(ch)) return true
  return false
}
