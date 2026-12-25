/**
 * Planted faulty questions among the further sentences and talks (scripts/judge/sets.ts, controlRows): with a second right
 * answer, a wrong reading, a wrong translation, unnatural Japanese. A judge who passes them has not read carefully.
 */
type Sent = [q: string, a: string, w: string[], bad: string]
type Talk = [head: string, q: string, a: string, w: string[], bad: string]

const POST = 'A customer at the post office. | 客人在郵局。\n- 客[きゃく]：すみません、切手[きって]をください。 ＝ Customer: Excuse me, a stamp please. | 客人：不好意思，我要郵票。\n- 店員[てんいん]：何枚[なんまい]ですか。 ＝ Clerk: How many? | 店員：要幾張？\n- 客[きゃく]：三枚[さんまい]です。 ＝ Customer: Three. | 客人：三張。\n- 店員[てんいん]：二百五十円[にひゃくごじゅうえん]です。 ＝ Clerk: That is 250 yen. | 店員：250日圓。'
const RAIN = 'Two colleagues at the office door. | 兩個同事在公司門口。\n- 森[もり]：雨[あめ]ですね。 ＝ Mori: It is raining. | 森：下雨了呢。\n- 林[はやし]：かさがありますか。 ＝ Hayashi: Do you have an umbrella? | 林：你有傘嗎？\n- 森[もり]：いいえ、家[いえ]にあります。 ＝ Mori: No, it is at home. | 森：沒有，在家裡。\n- 林[はやし]：じゃ、タクシーで帰[かえ]りましょう。 ＝ Hayashi: Then let us take a taxi home. | 林：那我們搭計程車回去吧。'

export const EXTRA_CONTROLS: { sent: Sent[]; pattern: Sent[]; talk: Talk[] } = {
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
  /** For the sentences of grammar points (N3 to N1). */
  pattern: [
    ['母[はは]が料理[りょうり]を作[つく]っている（　）、父[ちち]は洗濯[せんたく]をしていました。 ## meaning: While my mother was cooking, my father was doing the laundry. | 媽媽做菜的時候，爸爸在洗衣服。', '間[あいだ]', ['とたん', 'たびに', '一方[いっぽう]で', 'おかげで'], 'c'],
    ['この店[みせ]は安[やす]い（　）、味[あじ]もいいです。 ## meaning: This place is cheap, and what is more the food is good. | 這家店便宜，而且味道也好。', '上[うえ]に', ['最中[さいちゅう]に', 'だけでなく', 'うちに', 'とたんに'], 'b'],
    ['薬[くすり]を飲[の]んだ（　）、熱[ねつ]が下[さ]がりました。 ## meaning: Thanks to the medicine, my fever went down. | 多虧吃了藥，燒退了。', 'おかげで', ['くせに', 'わりに', '最中[さいちゅう]に', 'ので'], 'd'],
    ['電車[でんしゃ]が遅[おく]れた（　）、会議[かいぎ]に間[ま]に合[あ]いませんでした。 ## meaning: Because the train was late, I did not make it to the meeting. | 都怪電車誤點，我沒趕上會議。', 'せいで', ['ため', 'くせに', 'わりに', 'おかげで'], 'a'],
    ['夏休[なつやす]みの（　）、よくこの川[かわ]で泳[およ]ぎました。 ## meaning: During the winter holidays I often swam in this river. | 暑假期間我常在這條河游泳。', '間[あいだ]', ['たびに', 'とおり', 'ついで', 'くせに'], 'TR'],
    ['忘[わす]れる（　）、メモしておきます。 ## meaning: I will write it down before I forget. | 趁還沒忘記，先記下來。', 'うちに', ['たびに', 'とおりに', '最中[さいちゅう]に', 'おかげで'], 'ANS'],
    ['友達[ともだち]に（　）、あの病院[びょういん]は評判[ひょうはん]がいいそうです。 ## meaning: According to a friend, that hospital has a good reputation. | 聽朋友說，那家醫院風評很好。', 'よると', ['とって', '対[たい]して', '代[か]わって', '加[くわ]えて'], 'RD'],
    ['許可[きょか]を（　）、この部屋[へや]には入[はい]れません。 ## meaning: You cannot enter this room unless you get permission. | 沒有得到許可，就不能進這個房間。', '得[え]ないことには', ['得[え]たところで', '得[え]たばかりに', '得[え]ないかぎり', '得[え]るついでに'], 'c'],
    ['物価[ぶっか]が上[あ]がる（　）、生活[せいかつ]は苦[くる]しくなっていった。 ## meaning: As prices rose, life became harder and harder. | 隨著物價上漲，生活越來越苦。', 'につれて', ['にしたがって', 'くせに', 'どころか', 'にしては'], 'a'],
    ['お客様[きゃくさま]の声[こえ]（　）、新[あたら]しいメニューを作[つく]りました。 ## meaning: We made a new menu based on what our customers told us. | 我們根據顧客的意見做了新菜單。', 'をもとに', ['を問[と]わず', 'に反[はん]して', 'にかかわらず', 'に基[もと]づいて'], 'd'],
    ['彼[かれ]は医者[いしゃ]（　）、有名[ゆうめい]な小説家[しょうせつか]でもある。 ## meaning: He is a doctor and at the same time a famous novelist. | 他是醫生，同時也是知名的小說家。', 'であるどころか', ['であるばかりに', 'であるあまり', 'であるからには', 'であるくせして'], 'ANS'],
    ['大雨[おおあめ]（　）、大勢[おおぜい]の人[ひと]が集[あつ]まった。 ## meaning: Because of the heavy rain, a lot of people gathered. | 儘管下大雨，還是來了很多人。', 'にもかかわらず', ['のおかげで', 'に応[おう]じて', 'をきっかけに', 'に加[くわ]えて'], 'TR'],
    ['経験[けいけん]の有無[ゆうむ]（　）、だれでも応募[おうぼ]できます。 ## meaning: Anyone can apply, with or without experience. | 不論有沒有經驗，任何人都可以應徵。', 'を問[と]わず', ['をめぐって', 'に反[はん]して', 'をもとに', 'に先立[さきだ]って'], 'RD'],
  ],
  talk: [
    [POST, 'ask: What does the customer buy? | 客人買了什麼？ ## why: The customer asks for 切手. | 客人說要「切手」。', 'Stamps | 郵票', ['Postcards | 明信片', 'Something to put on a letter | 貼在信上的東西', 'An envelope | 信封'], 'b'],
    [POST, 'ask: How much does the customer pay? | 客人付多少錢？ ## why: The clerk says 二百五十円. | 店員說「二百五十円」。', '350 yen | 350日圓', ['250 yen | 250日圓', '200 yen | 200日圓', '520 yen | 520日圓'], 'a'],
    [POST, 'ask: How many stamps does the customer want? | 客人要幾張郵票？ ## why: 三枚 means three sheets of paper, so the customer wants paper, not stamps. | 「三枚」是三張紙，所以客人要的是紙，不是郵票。', 'Three | 三張', ['Two | 兩張', 'Five | 五張', 'One | 一張'], 'WHY'],
    [RAIN, 'ask: How do the two go home? | 兩個人怎麼回家？ ## why: Hayashi suggests タクシーで帰りましょう. | 林提議「タクシーで帰りましょう」。', 'By taxi | 搭計程車', ['By car, with a driver | 搭有司機的車', 'On foot | 走路', 'By train | 搭電車'], 'a'],
    [RAIN, 'ask: Where is Mori’s umbrella? | 森的傘在哪裡？ ## why: Mori says it is at the office: 家にあります. | 森說傘在公司：「家にあります」。', 'At home | 在家裡', ['At the office | 在公司', 'In the taxi | 在計程車上', 'At a shop | 在店裡'], 'WHY'],
    [RAIN, 'ask: What is the weather like? | 天氣怎麼樣？ ## why: Mori says 雨ですね. | 森說「雨ですね」。', 'It is raining | 在下雨', ['It is sunny | 出太陽', 'It is wet outside | 外面濕濕的', 'It is snowing | 在下雪'], 'b'],
    // Right, but in Chinese that nobody would say (ZH).
    [POST, 'ask: What does the customer buy? | 客人買了什麼？ ## why: 切手 is a stamp. | 「切手」是郵票。', 'Stamps | 貼在信封上的小紙片', ['Postcards | 明信片', 'Envelopes | 信封', 'A box | 紙箱'], 'ZH'],
    [RAIN, 'ask: How do the two go home? | 兩個人怎麼回家？ ## why: Hayashi says タクシーで帰りましょう. | 林說「タクシーで帰りましょう」。', 'By taxi | 利用付費的載客車輛', ['On foot | 走路', 'By train | 搭電車', 'By bus | 搭公車'], 'ZH'],
    [RAIN, 'ask: Where is Mori’s umbrella? | 森的傘在哪裡？ ## why: Mori says 家にあります. | 森說「家にあります」。', 'At home | 在家裡', ['At the office | 在工作進行的地點', 'In the taxi | 在計程車上', 'At a shop | 在店裡'], 'ZH'],
    [POST, 'ask: How many stamps does the customer want? | 客人要幾張郵票？ ## why: The customer says 三枚です. | 客人說「三枚です」。', 'Three | 三張', ['Two | 兩張', 'Five | 五張', 'None | 數量為零'], 'ZH'],
  ],
}
