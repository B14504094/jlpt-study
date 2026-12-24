/**
 * Planted faulty questions among the further sentences and talks (scripts/judge/sets.ts, controlRows): with a second right
 * answer, a wrong reading, a wrong translation, unnatural Japanese. A judge who passes them has not read carefully.
 */
type Sent = [q: string, a: string, w: string[], bad: string]
type Talk = [head: string, q: string, a: string, w: string[], bad: string]

const POST = 'A customer at the post office. | 客人在郵局。\n- 客[きゃく]：すみません、切手[きって]をください。 ＝ Customer: Excuse me, a stamp please. | 客人：不好意思，我要郵票。\n- 店員[てんいん]：何枚[なんまい]ですか。 ＝ Clerk: How many? | 店員：要幾張？\n- 客[きゃく]：三枚[さんまい]です。 ＝ Customer: Three. | 客人：三張。\n- 店員[てんいん]：二百五十円[にひゃくごじゅうえん]です。 ＝ Clerk: That is 250 yen. | 店員：250日圓。'
const RAIN = 'Two colleagues at the office door. | 兩個同事在公司門口。\n- 森[もり]：雨[あめ]ですね。 ＝ Mori: It is raining. | 森：下雨了呢。\n- 林[はやし]：かさがありますか。 ＝ Hayashi: Do you have an umbrella? | 林：你有傘嗎？\n- 森[もり]：いいえ、家[いえ]にあります。 ＝ Mori: No, it is at home. | 森：沒有，在家裡。\n- 林[はやし]：じゃ、タクシーで帰[かえ]りましょう。 ＝ Hayashi: Then let us take a taxi home. | 林：那我們搭計程車回去吧。'

export const EXTRA_CONTROLS: { sent: Sent[]; talk: Talk[] } = {
  sent: [
    ['駅[えき]の前[まえ]で友達[ともだち]を（　）。 ## meaning: I waited for my friend in front of the station. | 我在車站前等朋友。', '待[ま]ちました', ['読[よ]みました', '書[か]きました', '見[み]ました', '脱[ぬ]ぎました'], 'c'],
    ['寒[さむ]いですから、（　）を着[き]ます。 ## meaning: It is cold, so I will put on a coat. | 因為很冷，我要穿大衣。', 'コート', ['くつ', 'セーター', 'めがね', 'ぼうし'], 'b'],
    ['昨日[きのう]、図書館[とうしょかん]で（　）を借[か]りました。 ## meaning: I borrowed a book at the library yesterday. | 我昨天在圖書館借了書。', '本[ほん]', ['水[みず]', '天気[てんき]', '料理[りょうり]', '駅[えき]'], 'RD'],
    ['この部屋[へや]は（　）です。 ## meaning: This room is spacious. | 這個房間很寬敞。', '広[ひろ]い', ['甘[あま]い', '若[わか]い', '明[あか]るい', '辛[から]い'], 'c'],
    ['毎朝[まいあさ]、六時[ろくじ]に（　）。 ## meaning: I go to bed at six every morning. | 我每天早上六點起床。', '起[お]きます', ['泳[およ]ぎます', '曲[ま]がります', '閉[し]まります', '吸[す]います'], 'TR'],
    ['お湯[ゆ]を（　）ください。 ## meaning: Please boil some water. | 請燒開水。', 'わいて', ['ぬいで', '歩[ある]いて', '覚[おぼ]えて', '死[し]んで'], 'ANS'],
    ['弟[おとうと]は（　）が好[す]きです。 ## meaning: My younger brother likes dogs. | 我弟弟喜歡狗。', '犬[いぬ]', ['昨日[きのう]', '猫[ねこ]', '三時[さんじ]', 'とても'], 'b'],
    ['電気[でんき]を（　）、部屋[へや]を出[で]ました。 ## meaning: I turned off the light and left the room. | 我關了燈，走出房間。', '消[き]えて', ['飲[の]んで', '着[き]て', '乗[の]って', '泣[な]いて'], 'ANS'],
    ['ここに名前[なまえ]を（　）ください。 ## meaning: Please write your name here. | 請在這裡寫上名字。', '書[か]いて', ['入[い]れて', '開[あ]いて', '起[お]きて', '降[お]りて'], 'a'],
    ['大人[だいじん]は千円[せんえん]、（　）は五百円[ごひゃくえん]です。 ## meaning: It is 1,000 yen for adults and 500 yen for children. | 大人一千日圓，小孩五百日圓。', '子[こ]ども', ['病院[びょういん]', '電話[でんわ]', '天気[てんき]', '写真[しゃしん]'], 'RD'],
    ['母[はは]は（　）に電話[でんわ]をかけました。 ## meaning: My mother called my father. | 我媽媽打電話給爸爸。', '父[ちち]', ['雨[あめ]', '机[つくえ]', '兄[あに]', '朝[あさ]ご飯[はん]'], 'c'],
    ['週末[しゅうまつ]は、いつも家[いえ]で（　）。 ## meaning: I always read books at home at weekends. | 週末我總是在家聽音樂。', '本[ほん]を読[よ]みます', ['駅[えき]に着[つ]きます', '雨[あめ]が降[ふ]ります', '電車[でんしゃ]を降[お]ります', '橋[はし]を渡[わた]ります'], 'TR'],
  ],
  talk: [
    [POST, 'ask: What does the customer buy? | 客人買了什麼？ ## why: The customer asks for 切手. | 客人說要「切手」。', 'Stamps | 郵票', ['Postcards | 明信片', 'Something to put on a letter | 貼在信上的東西', 'An envelope | 信封'], 'b'],
    [POST, 'ask: How much does the customer pay? | 客人付多少錢？ ## why: The clerk says 二百五十円. | 店員說「二百五十円」。', '350 yen | 350日圓', ['250 yen | 250日圓', '200 yen | 200日圓', '520 yen | 520日圓'], 'a'],
    [POST, 'ask: How many stamps does the customer want? | 客人要幾張郵票？ ## why: 三枚 means three sheets of paper, so the customer wants paper, not stamps. | 「三枚」是三張紙，所以客人要的是紙，不是郵票。', 'Three | 三張', ['Two | 兩張', 'Five | 五張', 'One | 一張'], 'WHY'],
    [RAIN, 'ask: How do the two go home? | 兩個人怎麼回家？ ## why: Hayashi suggests タクシーで帰りましょう. | 林提議「タクシーで帰りましょう」。', 'By taxi | 搭計程車', ['By car, with a driver | 搭有司機的車', 'On foot | 走路', 'By train | 搭電車'], 'a'],
    [RAIN, 'ask: Where is Mori’s umbrella? | 森的傘在哪裡？ ## why: Mori says it is at the office: 家にあります. | 森說傘在公司：「家にあります」。', 'At home | 在家裡', ['At the office | 在公司', 'In the taxi | 在計程車上', 'At a shop | 在店裡'], 'WHY'],
    [RAIN, 'ask: What is the weather like? | 天氣怎麼樣？ ## why: Mori says 雨ですね. | 森說「雨ですね」。', 'It is raining | 在下雨', ['It is sunny | 出太陽', 'It is wet outside | 外面濕濕的', 'It is snowing | 在下雪'], 'b'],
  ],
}
