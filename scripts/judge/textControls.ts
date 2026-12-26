/**
 * Planted faulty questions among the reading texts and recordings (scripts/judge/sets.ts, controlRows): with a second right
 * answer, an answer the text does not give, a wrong reading, translation or reason, unnatural Japanese or Chinese. A judge
 * who passes them has not read carefully.
 */
type Text = [head: string, q: string, a: string, w: string[], bad: string]

const text = (kind: string, ja: string[], en: string, zh: string, words = '') => [`${kind} (N4)`, ...ja, `EN ${en}`, `ZH ${zh}`, ...(words ? [`WORDS ${words}`] : [])].join('\n')

const POOL = text(
  'short: A swimming class | 游泳課',
  ['水泳教室[すいえいきょうしつ]は、毎週[まいしゅう]火曜日[かようび]と木曜日[もくようび]の夜[よる]七時[しちじ]からです。初[はじ]めての方[かた]は、六時半[ろくじはん]に受付[うけつけ]へ来[き]てください。水着[みずぎ]とタオルは自分[じぶん]で持[も]ってきてください。帽子[ぼうし]は受付[うけつけ]で借[か]りられます。'],
  'The swimming class is every Tuesday and Thursday from 7 p.m. If it is your first time, please come to the reception at 6:30. Please bring your own swimsuit and towel. You can borrow a cap at the reception.',
  '游泳課在每週二和週四晚上七點開始。第一次來的人請六點半到服務台。泳衣和毛巾請自備，泳帽可以在服務台借。',
)
const MOVE = text(
  'medium: The old piano | 舊鋼琴',
  ['子[こ]どものとき、私[わたし]の家[いえ]には古[ふる]いピアノがありました。祖母[そぼ]が使[つか]っていたものです。私[わたし]は毎日[まいにち]練習[れんしゅう]しましたが、上手[じょうず]にならなくて、十歳[じゅっさい]のときにやめてしまいました。', '去年[きょねん]、両親[りょうしん]が引[ひ]っ越[こ]すことになって、ピアノを売[う]ると言[い]いました。それを聞[き]いて、私[わたし]は急[きゅう]にもう一度[いちど]弾[ひ]きたくなりました。今[いま]、ピアノは私[わたし]の部屋[へや]にあります。'],
  'When I was a child we had an old piano at home, which my grandmother had used. I practised every day but did not get good at it, and gave it up when I was ten. / Last year my parents were going to move and said they would sell the piano. When I heard that, I suddenly wanted to play again. Now the piano is in my room.',
  '小時候我家有一架舊鋼琴，是祖母用過的。我每天練習，但一直彈不好，十歲時就放棄了。／去年爸媽要搬家，說要把鋼琴賣掉。聽到這件事，我突然又想彈琴了。現在鋼琴放在我的房間裡。',
)
const LETTER = text(
  'cloze: Rain on Sunday | 星期天下雨',
  ['日曜日[にちようび]は友達[ともだち]と山[やま]へ行[い]く予定[よてい]でした。（１）、朝[あさ]から雨[あめ]が降[ふ]っていたので、映画[えいが]を見[み]ることにしました。映画[えいが]が終[お]わる（２）、外[そと]はもう晴[は]れていました。'],
  'On Sunday I was going to go to the mountains with a friend. But it had been raining since the morning, so we decided to see a film. When the film ended, it was already fine outside.',
  '星期天原本要和朋友去爬山。可是從早上就在下雨，所以決定去看電影。電影結束時，外面已經放晴了。',
)
const MEET = text(
  'task: Before the trip | 出差前',
  ['会社[かいしゃ]で、男[おとこ]の人[ひと]と女[おんな]の人[ひと]が話[はな]しています。', 'F：明日[あした]の会議[かいぎ]の準備[じゅんび]は、もう終[お]わりましたか。', 'M：いすは並[なら]べました。資料[しりょう]はこれからコピーします。', 'F：コピーは私[わたし]がしますから、飲[の]み物[もの]を買[か]ってきてください。', 'M：わかりました。すぐ行[い]きます。'],
  'At a company a man and a woman are talking. / Woman: Are the preparations for tomorrow’s meeting finished? / Man: I have put out the chairs. I am going to copy the papers now. / Woman: I will do the copying, so please go and buy drinks. / Man: All right. I will go right away.',
  '公司裡，男人和女人正在說話。／女：明天會議準備好了嗎？／男：椅子排好了，資料我現在要去影印。／女：影印我來做，請你去買飲料。／男：好的，我馬上去。',
)
const TWO = text(
  'point: Two brothers | 兩兄弟',
  ['男[おとこ]の人[ひと]と、もう一人[ひとり]の男[おとこ]の人[ひと]が話[はな]しています。', 'M：昨日[きのう]の試合[しあい]、どうだった？', 'M：負[ま]けたよ。雨[あめ]で、ボールがよく見[み]えなかったんだ。', 'M：僕[ぼく]たちは勝[か]ったよ。'],
  'A man and another man are talking. / Man: How was the match yesterday? / Man: We lost. It rained, and I could not see the ball well. / Man: We won.',
  '一個男人和另一個男人在說話。／男：昨天的比賽怎麼樣？／男：輸了。下雨，看不清楚球。／男：我們贏了。',
)
const SEAT = text('utterance: On the bus | 公車上', ['バスで、おばあさんに席[せき]を譲[ゆず]りたいです。何[なん]と言[い]いますか。'], 'On the bus you want to give your seat to an old woman. What do you say?', '在公車上，你想讓座給一位老太太。要說什麼？')
const REPLY = text('quick: Coffee | 咖啡', ['F：コーヒーと紅茶[こうちゃ]、どちらがいいですか。'], 'Woman: Which would you like, coffee or tea?', '女：咖啡和紅茶，你要哪一種？')
const GLOSS = text(
  'short: A lost umbrella | 遺失的雨傘',
  ['昨日[きのう]、駅[えき]で青[あお]い傘[かさ]を見[み]つけました。名前[なまえ]が書[か]いてあったので、駅員[えきいん]に渡[わた]しました。今朝[けさ]、駅[えき]で「ありがとう」と書[か]いた紙[かみ]を見[み]ました。'],
  'Yesterday I lost a blue umbrella at the station. It had a name on it, so I gave it to the station staff. This morning I saw a note at the station that said “Thank you”.',
  '昨天我在車站撿到一把藍色的雨傘。上面寫著名字，所以我交給了站務員。今天早上，我在車站看到一張寫著『謝謝』的紙。',
)
const STIFF = text(
  'short: Lunch | 午餐',
  ['私[わたし]は毎日[まいにち]お弁当[べんとう]を作[つく]ります。安[やす]くて、体[からだ]にいいからです。でも、金曜日[きんようび]だけは、会社[かいしゃ]の人[ひと]と外[そと]で食[た]べます。いろいろ話[はな]せて、楽[たの]しいです。'],
  'I make a boxed lunch every day, because it is cheap and good for the body. But on Fridays only, I eat out with people from the office. We can talk about all sorts of things, and it is fun.',
  '我每天進行便當的製作。因為便宜，對身體好。但是只有星期五，和公司的人在外面進行用餐。能夠談論各式各樣的話題，感到愉快。',
)

export const TEXT_CONTROLS: Text[] = [
  [POOL, '初[はじ]めての人[ひと]は、何時[なんじ]に行[い]きますか。 ## why: 初めての方は、六時半に受付へ. | 「初めての方は、六時半に受付へ」。', '六時半[ろくじはん]', ['七時[しちじ]の前[まえ]', '七時半[しちじはん]', '八時[はちじ]'], 'a'],
  [POOL, '何[なに]を持[も]っていかなければなりませんか。 ## why: 水着とタオルは自分で, and a cap can be borrowed. | 「水着とタオルは自分で」，泳帽可以借。', '水着[みずぎ]とタオルと帽子[ぼうし]', ['水着[みずぎ]とタオル', '帽子[ぼうし]だけ', 'タオルだけ'], 'ANS'],
  [POOL, '水泳[すいえい]は、どんなスポーツですか。 ## why: Swimming is done in water. | 游泳是在水裡做的運動。', '水[みず]の中[なか]でするスポーツ', ['雪[ゆき]の上[うえ]でするスポーツ', '馬[うま]に乗[の]るスポーツ', '山[やま]でするスポーツ'], 'FREE'],
  [MOVE, '「私[わたし]」は、どうしてピアノをやめましたか。 ## why: 上手にならなくて: practice did not make the writer any better. | 「上手にならなくて」，一直彈不好。', '上手[じょうず]にならなかったから', ['練習[れんしゅう]してもうまく弾[ひ]けなかったから', 'ピアノを売[う]ったから', '引[ひ]っ越[こ]したから'], 'a'],
  [MOVE, 'ピアノは今[いま]、どこにありますか。 ## why: The parents have sold it, so it is in a shop. | 爸媽已經把鋼琴賣掉了，所以在店裡。', '「私[わたし]」の部屋[へや]', ['両親[りょうしん]の家[いえ]', '祖母[そぼ]の家[いえ]', 'ピアノの店[みせ]'], 'WHY'],
  [LETTER, 'blank 1 ## why: But: the plan did not work out. | 『可是』：計畫沒有實現。', 'でも', ['しかし', 'だから', 'たとえば'], 'a'],
  [LETTER, 'blank 2 ## why: なら: when the film ended, it was fine. | 「なら」：電影一結束，就發現天晴了。', 'なら', ['まで', 'と', 'のに'], 'ANS'],
  [MEET, '男[おとこ]の人[ひと]は、このあとまず何[なに]をしますか。 ## why: 飲み物を買ってきてください: the woman does the copying. | 「飲み物を買ってきてください」，影印由女人來做。', '飲[の]み物[もの]を買[か]う', ['店[みせ]へ行[い]く', '資料[しりょう]をコピーする', 'いすを並[なら]べる'], 'a'],
  [MEET, '男[おとこ]の人[ひと]は、このあとまず何[なに]をしますか。 ## why: これからコピーします: he says so himself. | 他自己說「これからコピーします」。', '資料[しりょう]をコピーする', ['飲[の]み物[もの]を買[か]う', '会議[かいぎ]に出[で]る', 'いすを並[なら]べる'], 'ANS'],
  [TWO, 'どちらの人[ひと]が試合[しあい]に勝[か]ちましたか。 ## why: 僕たちは勝ったよ. | 「僕たちは勝ったよ」。', '初[はじ]めに話[はな]した人[ひと]', ['後[あと]で話[はな]した人[ひと]', '二人[ふたり]とも', 'どちらも勝[か]たなかった'], 'EAR'],
  [SEAT, '(heard) ## why: You offer the seat: どうぞ. | 讓座時說「どうぞ」。', 'どうぞ、座[すわ]ってください。', ['よかったら、こちらへどうぞ。', 'すみません、座[すわ]ってもいいですか。'], 'a'],
  [REPLY, '(heard) ## why: She asks which one. | 她問的是要哪一種。', 'じゃ、コーヒーをお願[ねが]いします。', ['どちらでもいいですよ。', 'はい、とても熱[あつ]いです。'], 'a'],
  [GLOSS, '「私[わたし]」は、傘[かさ]をどうしましたか。 ## why: 駅員に渡しました. | 「駅員に渡しました」。', '駅[えき]の人[ひと]に渡[わた]した。', ['うちに持[も]って帰[かえ]った。', '友達[ともだち]に貸[か]した。', '駅[えき]に忘[わす]れた。'], 'TR'],
  [STIFF, '金曜日[きんようび]のお昼[ひる]は、どうしますか。 ## why: 金曜日だけは、会社の人と外で食べます. | 「金曜日だけは、会社の人と外で食べます」。', '会社[かいしゃ]の人[ひと]と外[そと]で食[た]べる。', ['お弁当[べんとう]を作[つく]る。', '一人[ひとり]で外[そと]で食[た]べる。', '何[なに]も食[た]べない。'], 'ZH'],
]
