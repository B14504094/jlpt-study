"""python ../content-work/topics321.py n3|n2|n1 : marks what Chinese gives away and adds questions worth asking"""
import sys; sys.path.insert(0,'../content-work')
from topic import *
R=('How is the underlined word read?','畫線的單字怎麼唸？')
lv=sys.argv[1]
def do(topic,free,new):
    p,s=load(topic,lv)
    for i in free.split(): s=mark(s,f'{lv}-q-{topic}-{i}')
    for sec,qs in new.items(): s=add_quiz(s,sec,[Q(f'{lv}-q-{topic}-{k}',*rest) for k,*rest in qs])
    save(p,s)
if lv=='n3':
    do('confusables','10 12 14',{
     'temperature-and-life':[
      ('21',R,'{人生|じんせい}は{一度|いちど}しかないから、{好|す}きなことをしたいです。','人生',['じんせい','にんせい','じんしょう','ひとせい'],0,('You only live once, so I want to do what I like.','人生只有一次，所以我想做自己喜歡的事。'),
        ('{人|ひと} is じん here, as in {日本人|にほんじん}, and {生|せい} is せい.','這裡的「{人|ひと}」唸「じん」（和「{日本人|にほんじん}」一樣），「{生|せい}」唸「せい」。')),
      ('22',('You feel ill and take your temperature. Which verb goes with {熱|ねつ}?','你不舒服，要量體溫。「{熱|ねつ}」要配哪一個動詞？'),'{体|からだ}が{熱|あつ}いので、{熱|ねつ}を（　）みました。',None,['はかって','かぞえて','くらべて','ためて'],0,('I felt hot, so I took my temperature.','身體很燙，所以我量了體溫。'),
        ('Taking your temperature is {熱|ねつ}をはかる. かぞえる is to count, くらべる to compare and ためる to save up.','量體溫說「{熱|ねつ}をはかる」。「かぞえる」是數，「くらべる」是比較，「ためる」是存。')),
      ('23',('It is a hot summer day. Which spelling is right?','夏天的大熱天。要用哪一個漢字？'),'{今日|きょう}は{朝|あさ}から{気温|きおん}が{高|たか}くて、とても（　）です。',None,['{暑|あつ}い','{熱|あつ}い','{厚|あつ}い'],0,('The temperature has been high since morning, and it is very hot today.','今天從早上氣溫就很高，非常熱。'),
        ('Hot weather is {暑|あつ}い. {熱|あつ}い is for things you touch, such as soup, and {厚|あつ}い means thick.','天氣熱用「{暑|あつ}い」。「{熱|あつ}い」用在摸得到的東西（例如湯），「{厚|あつ}い」是厚。中文都寫『熱』，要特別注意。'))],
     'chance-and-preparation':[
      ('24',('You ask a new friend what first made them come to Japan.','你問新朋友，當初是因為什麼來日本的。'),'{日本|にほん}へ{来|く}ることになった（　）は{何|なん}ですか。',None,['きっかけ','チャンス','{支度|したく}','{都合|つごう}'],0,('What made you come to Japan?','你當初為什麼會來日本？'),
        ('きっかけ is the thing that started it. チャンス is a good opportunity, {支度|したく} is getting ready and {都合|つごう} is whether the time suits you.','「きっかけ」是事情的開端、契機。「チャンス」是好機會，「{支度|したく}」是準備，「{都合|つごう}」是時間方不方便。'))]})
    do('proverbs-compared','02 03',{'same-picture':[
      ('21',R,'{光陰|こういん}{矢|や}のごとし','光陰',['こういん','こうおん','ひかりかげ','こういち'],0,('Time flies like an arrow.','光陰似箭。'),
        ('{光|こう} is こう and {陰|いん} is いん: こういん.','「{光|こう}」唸「こう」，「{陰|いん}」唸「いん」：「こういん」。')),
      ('22',R,'{朱|しゅ}に{交|まじ}われば{赤|あか}くなる','交われば',['まじわれば','かわれば','まがわれば','こうわれば'],0,('You become like the people you mix with.','近朱者赤。'),
        ('{交|まじ}わる (to mix with) is read まじわる. かわる is {変|か}わる, to change.','「{交|まじ}わる」（來往、交雜）唸「まじわる」。「かわる」是「{変|か}わる」（改變）。')),
      ('23',('How does Japanese say “while it is hot” in this proverb?','這句諺語的『趁熱』，日語怎麼說？'),'{鉄|てつ}は{熱|あつ}い（　）{打|う}て',None,['うちに','まえに','たびに','とおりに'],0,('Strike while the iron is hot.','打鐵趁熱。'),
        ('うちに means “while it is still so”. まえに is before, たびに every time and とおりに just as.','「うちに」表示『趁還是…的時候』。「まえに」是之前，「たびに」是每次，「とおりに」是照著。'))]})
if lv=='n2':
    do('confusables','02 05 08 09 10 13 14',{
     'surprise-and-for-now':[
      ('21',('You are at the office and want to go home first and come back.','你在公司，想先回家一趟再過來。'),'（　）{家|いえ}に{帰|かえ}って、{着替|きが}えてからまた{来|き}ます。',None,['{一旦|いったん}','{一度|いちど}に','{一斉|いっせい}に','{意外|いがい}に'],0,('I will go home for now, change and come back.','我先回家一趟，換好衣服再過來。'),
        ('{一旦|いったん} often means “for the moment”, before you go on. Chinese 一旦 only means “once, if ever”. {一度|いちど}に and {一斉|いっせい}に are “all at once”.'.replace('Chinese 一旦','The same word in Chinese'),'日語的「{一旦|いったん}」常表示『先暫時…（之後再繼續）』，中文的『一旦』沒有這個意思。「{一度|いちど}に」是一次全部，「{一斉|いっせい}に」是大家同時。')),
      ('22',R,'{信号|しんごう}が{青|あお}になると、{車|くるま}が{一斉|いっせい}に{動|うご}き{出|だ}した。','一斉に',['いっせいに','いちせいに','いっさいに','いっせつに'],0,('When the light turned green, the cars all started at once.','燈一變綠，車子就同時開動了。'),
        ('{一|いち} becomes いっ before {斉|せい}: いっせいに. いっさい is {一切|いっさい} (not at all).','「{一|いち}」在「{斉|せい}」前面變成「いっ」：「いっせいに」。「いっさい」是「{一切|いっさい}」（完全不）。'))],
     'interest-and-caution':[
      ('23',('A neighbour says this to you. What do they mean?','鄰居對你這樣說。對方是什麼意思？'),'この{辺|へん}は{夜|よる}{暗|くら}いから、{用心|ようじん}してくださいね。',None,[('Be careful.','要小心。'),('Study hard.','要認真、用功。'),('Be kind to others.','要體貼別人。'),('Go to bed early.','要早點睡。')],0,('It is dark around here at night, so be careful.','這一帶晚上很暗，請小心。'),
        ('{用心|ようじん} means being on your guard. Working with care, as the same word means in Chinese, is {熱心|ねっしん}に or {一生懸命|いっしょうけんめい}.','日語的「{用心|ようじん}」是小心、提防。中文『用心』（做事認真）在日語要說「{熱心|ねっしん}に」或「{一生懸命|いっしょうけんめい}」。')),
      ('24',('You say you are interested in politics. Which particle does {関心|かんしん} take?','你要說自己對政治有興趣。「{関心|かんしん}」前面要用哪一個助詞？'),'{最近|さいきん}、{政治|せいじ}（　）{関心|かんしん}を{持|も}つようになりました。',None,['に','を','で','から'],0,('Lately I have become interested in politics.','最近我開始對政治感興趣。'),
        ('What you are interested in takes に: {政治|せいじ}に{関心|かんしん}を{持|も}つ.','感興趣的對象用「に」：「{政治|せいじ}に{関心|かんしん}を{持|も}つ」。'))],
     'same-sound-kanji-words':[
      ('25',('A survey was made among students. Which particle fits?','這份調查是針對學生做的。要用哪一個助詞？'),'{大学生|だいがくせい}を{対象|たいしょう}（　）した{調査|ちょうさ}が{行|おこな}われた。',None,['に','で','へ','が'],0,('A survey of university students was carried out.','進行了一項以大學生為對象的調查。'),
        ('A を{対象|たいしょう}に(する) means “with A as the target”.','「Aを{対象|たいしょう}に（する）」表示『以A為對象』。'))],
     'shared-kanji-pairs':[
      ('26',R,'{店|みせ}のサービスは{少|すこ}しずつ{改善|かいぜん}されています。','改善',['かいぜん','かいせん','がいぜん','かいしん'],0,('The service in the shop is getting better little by little.','店裡的服務一點一點在改善。'),
        ('{善|ぜん} is ぜん with a voiced sound: かいぜん. かいせん is {海鮮|かいせん} (seafood).','「{善|ぜん}」唸濁音「ぜん」：「かいぜん」。「かいせん」是「{海鮮|かいせん}」（海鮮）。')),
      ('27',R,'{写真|しゃしん}はパソコンに{保存|ほぞん}してあります。','保存',['ほぞん','ほそん','ほうぞん','ほうそん'],0,('The photos are saved on the computer.','照片存在電腦裡。'),
        ('{保|ほ} is short and {存|ぞん} is voiced: ほぞん.','「{保|ほ}」是短音，「{存|ぞん}」唸濁音：「ほぞん」。'))]})
    do('proverbs-compared','02 05 08',{
     'from-chinese-classics':[
      ('21',R,'どちらの{案|あん}も{五十歩百歩|ごじっぽひゃっぽ}だ。','百歩',['ひゃっぽ','ひゃくほ','ひゃくぽ','びゃくほ'],0,('Neither plan is any better than the other.','兩個方案都半斤八兩。'),
        ('{百|ひゃく} becomes ひゃっ and {歩|ほ} becomes ぽ: ひゃっぽ.','「{百|ひゃく}」變成「ひゃっ」，「{歩|ほ}」變成「ぽ」：「ひゃっぽ」。')),
      ('22',('Which verb goes with {漁夫|ぎょふ}の{利|り}?','「{漁夫|ぎょふ}の{利|り}」要配哪一個動詞？'),'{二社|にしゃ}が{争|あらそ}っている{間|あいだ}に、{小|ちい}さな{会社|かいしゃ}が{漁夫|ぎょふ}の{利|り}を（　）。',None,['{得|え}た','した','{入|はい}った','{勝|か}った'],0,('While two companies were fighting, a small one took the profit.','兩家公司相爭時，一家小公司坐收了漁翁之利。'),
        ('A profit is something you obtain: {利|り}を{得|え}る.','『得利』在日語是「{利|り}を{得|え}る」。'))],
     'half-a-proverb':[
      ('23',R,'{郷|ごう}に{入|い}っては{郷|ごう}に{従|したが}え','入っては',['いっては','はいっては','いれっては','おってば'],0,('When in Rome, do as the Romans do.','入鄉隨俗。'),
        ('This old saying keeps the old verb {入|い}る, so it is いっては, not はいっては.','這句老話保留了古語的動詞「{入|い}る」，所以唸「いっては」，不唸「はいっては」。')),
      ('24',('Someone you were just talking about walks in. How does the saying end?','剛說到的那個人就走進來了。這句諺語的後半是哪一個？'),'{噂|うわさ}をすれば（　）',None,['{影|かげ}がさす','{山|やま}となる','{福|ふく}がある','{水|みず}に{流|なが}す'],0,('Speak of the devil.','說曹操，曹操到。'),
        ('{影|かげ}がさす means that a shadow appears: talk about people and they turn up.','「{影|かげ}がさす」是『影子出現』：一說到某人，那個人就出現了。'))]})
    do('proverbs','05',{'luck-and-the-unexpected':[
      ('21',R,'{人間|にんげん}{万事|ばんじ}{塞翁|さいおう}が{馬|うま}','万事',['ばんじ','まんじ','ばんごと','まんごと'],0,('You never know what is good or bad luck.','塞翁失馬，焉知非福。'),
        ('{万|まん} is ばん here, as in {万歳|ばんざい}. まん is for the number 10,000.','這裡的「{万|まん}」唸「ばん」（和「{万歳|ばんざい}」一樣）。數字『一萬』才唸「まん」。')),
      ('22',('One trouble is over, and the next one comes. Which word is missing?','一個麻煩剛結束，下一個又來了。缺的是哪一個字？'),'{一難|いちなん}{去|さ}って（　）{一難|いちなん}',None,['また','まだ','もう','ただ'],0,('Out of the frying pan, into the fire.','一波未平，一波又起。'),
        ('また means “again”. まだ is “still, not yet”.','「また」是『又、再』，「まだ」是『還、尚未』，差一個濁音。'))]})
    do('yojijukugo','03 04 05 07 08 11',{
     'yoji-everyday':[
      ('21',R,'{宝|たから}くじが{当|あ}たったと{言|い}われても、{半信半疑|はんしんはんぎ}だった。','半信半疑',['はんしんはんぎ','はんしんはんい','ばんしんばんぎ','はんじんはんぎ'],0,('Even when I was told I had won the lottery, I only half believed it.','聽說中了彩券，我還是半信半疑。'),
        ('{疑|ぎ} is ぎ: はんしんはんぎ.','「{疑|ぎ}」唸「ぎ」：「はんしんはんぎ」。')),
      ('22',('You come straight to the point. Which particle fits?','你要開門見山地問。要用哪一個助詞？'),'{単刀直入|たんとうちょくにゅう}（　）{聞|き}きますが、{会社|かいしゃ}を{辞|や}めるんですか。',None,['に','を','が','と'],0,('Let me ask you straight out: are you leaving the company?','我就直接問了，你要辭職嗎？'),
        ('{単刀直入|たんとうちょくにゅう} becomes an adverb with に.','「{単刀直入|たんとうちょくにゅう}」加「に」才能修飾動詞。')),
      ('23',('What does this sentence say?','這句話是什麼意思？'),'{引|ひ}っ{越|こ}しをきっかけに、{心機一転|しんきいってん}、{早起|はやお}きを{始|はじ}めた。',None,[('I made a fresh start and began getting up early.','我換個心情重新開始，養成早起的習慣。'),('I changed my secret plan and got up early.','我改變了計謀，早早起床。'),('My heart started beating fast from getting up early.','我因為早起，心跳變快了。'),('I hesitated and could not get up early.','我猶豫不決，沒辦法早起。')],0,('When I moved, I made a fresh start and began getting up early.','趁著搬家，我換個心情重新開始，養成早起的習慣。'),
        ('{心機一転|しんきいってん} means changing how you feel and starting anew. It has nothing to do with scheming.','「{心機一転|しんきいってん}」是『轉換心情、重新開始』，和中文『心機』（算計）無關。'))],
     'yoji-different-characters':[
      ('24',R,'{初|はじ}めて{会|あ}ったのに、すぐに{意気投合|いきとうごう}した。','意気投合',['いきとうごう','いきとうあい','いけとうごう','いきなげあい'],0,('We had only just met, but we hit it off at once.','雖然是第一次見面，我們很快就合得來。'),
        ('{投合|とうごう} is read with the Chinese readings: とうごう.','「{投合|とうごう}」兩個字都唸音讀：「とうごう」。')),
      ('25',R,'{危機一髪|ききいっぱつ}のところで{車|くるま}が{止|と}まった。','危機一髪',['ききいっぱつ','ききいちはつ','ききいっかみ','きけいっぱつ'],0,('The car stopped in the nick of time.','車子在千鈞一髮之際停了下來。'),
        ('{一髪|いっぱつ}: いち becomes いっ and はつ becomes ぱつ.','「{一髪|いっぱつ}」：「いち」變成「いっ」，「はつ」變成「ぱつ」。'))],
     'yoji-buddhist-origins':[
      ('26',R,'{宿題|しゅくだい}をしなかったのだから、{叱|しか}られても{自業自得|じごうじとく}だ。','自業自得',['じごうじとく','じぎょうじとく','じごうじどく','じぎょうじどく'],0,('You did not do your homework, so being scolded is your own fault.','你沒寫作業，被罵也是自作自受。'),
        ('{業|ごう} is the Buddhist word for deeds and is read ごう, not ぎょう.','這裡的「{業|ごう}」是佛教用語（所作所為），唸「ごう」，不唸「ぎょう」。'))]})
if lv=='n1':
    do('confusables','02 03 07 11',{
     'tsuikyuu-and-hoshou':[
      ('21',R,'{彼|かれ}は{一生|いっしょう}をかけて{罪|つみ}を{償|つぐな}うと{誓|ちか}った。','償う',['つぐなう','おぎなう','まかなう','やしなう'],0,('He swore to spend his whole life making up for his crime.','他發誓要用一生來贖罪。'),
        ('{償|つぐな}う is to make amends, {補|おぎな}う to fill a gap, {賄|まかな}う to cover costs and {養|やしな}う to support a family.','「{償|つぐな}う」是賠償、贖罪；「{補|おぎな}う」是補足；「{賄|まかな}う」是籌措、供應；「{養|やしな}う」是養育。'))],
     'systems-and-readiness':[
      ('22',('A discussion got out of hand. Which one completes the set phrase?','討論已經無法收場了。哪一個能構成固定說法？'),'{全員|ぜんいん}が{勝手|かって}なことを{言|い}い{出|だ}し、{議論|ぎろん}は{収拾|しゅうしゅう}が（　）なった。',None,['つかなく','きかなく','とれなく','あわなく'],0,('Everyone started saying whatever they liked, and the discussion got out of hand.','所有人開始各說各話，討論變得不可收拾。'),
        ('The set phrase is {収拾|しゅうしゅう}がつかない, “cannot be brought under control”.','固定說法是「{収拾|しゅうしゅう}がつかない」（無法收拾）。')),
      ('23',('The city gets everything ready for the typhoon. Which verb goes with {態勢|たいせい}?','市政府為颱風做好準備。「{態勢|たいせい}」要配哪一個動詞？'),'{市|し}は{台風|たいふう}に{備|そな}えて、{万全|ばんぜん}の{態勢|たいせい}を（　）。',None,['{整|ととの}えた','{片付|かたづ}けた','{並|なら}べた','{飾|かざ}った'],0,('The city made itself fully ready for the typhoon.','市政府為了因應颱風，做好了萬全的準備。'),
        ('{態勢|たいせい}を{整|ととの}える: to put oneself in a state of readiness.','「{態勢|たいせい}を{整|ととの}える」表示做好應變的準備。'))],
     'kaihou-fushin-shikou':[
      ('24',('A company has been doing badly. Which verb goes with {不振|ふしん}?','公司的業績變得很差。「{不振|ふしん}」要配哪一個動詞？'),'{円高|えんだか}の{影響|えいきょう}で、{輸出|ゆしゅつ}{産業|さんぎょう}は{不振|ふしん}に（　）。',None,['{陥|おちい}った','{倒|たお}れた','{転|ころ}んだ','{崩|くず}れた'],0,('Because of the strong yen, export industries fell into a slump.','受日圓升值影響，出口產業陷入低迷。'),
        ('Falling into a bad state is {陥|おちい}る: {不振|ふしん}に{陥|おちい}る, {危機|きき}に{陥|おちい}る.','陷入不好的狀態用「{陥|おちい}る」：「{不振|ふしん}に{陥|おちい}る」、「{危機|きき}に{陥|おちい}る」。')),
      ('25',('What does {嗜好品|しこうひん} mean in this sentence?','這句話裡的「{嗜好品|しこうひん}」指什麼？'),'{健康|けんこう}のため、{嗜好品|しこうひん}を{控|ひか}えるように{医者|いしゃ}に{言|い}われた。',None,[('things such as alcohol, tobacco and coffee','菸、酒、咖啡這類東西'),('things collected as a hobby','因為興趣而收藏的東西'),('expensive brand goods','昂貴的名牌商品'),('sweet and oily dishes','又甜又油的菜餚')],0,('For my health, the doctor told me to cut down on things like alcohol, tobacco and coffee.','醫生叫我為了健康，少碰菸酒咖啡之類的東西。'),
        ('{嗜好品|しこうひん} are things taken for pleasure and not for nutrition: alcohol, tobacco, coffee, tea. A hobby is {趣味|しゅみ}.','「{嗜好品|しこうひん}」是為了享受而不是為了營養才吃喝的東西，例如菸、酒、咖啡、茶。『興趣、愛好』是「{趣味|しゅみ}」。'))]})
    do('near-synonyms','02 06',{
     'rules-and-objections':[
      ('21',('Some people raised an objection. Which verb goes with {異議|いぎ}?','有人提出反對。「{異議|いぎ}」要配哪一個動詞？'),'{計画|けいかく}の{変更|へんこう}に{異議|いぎ}を（　）{住民|じゅうみん}もいた。',None,['{唱|とな}える','{鳴|な}らす','{歌|うた}う','しゃべる'],0,('Some residents objected to the change of plan.','也有居民對變更計畫提出異議。'),
        ('To raise an objection is {異議|いぎ}を{唱|とな}える.','『提出異議』的固定說法是「{異議|いぎ}を{唱|とな}える」。'))],
     'money-building-outcomes':[
      ('22',R,'{新|あたら}しい{橋|はし}は{来年|らいねん}{着工|ちゃっこう}する。','着工',['ちゃっこう','ちゃくこう','きっこう','ちゃっく'],0,('Work on the new bridge starts next year.','新橋明年動工。'),
        ('{着|ちゃく} becomes ちゃっ before {工|こう}: ちゃっこう.','「{着|ちゃく}」在「{工|こう}」前面變成「ちゃっ」：「ちゃっこう」。')),
      ('23',('You went further than your ticket allows. What is written on the machine?','你坐過站了，票的金額不夠。機器上寫的是哪一個？'),'{乗|の}り{越|こ}した{分|ぶん}は、{改札|かいさつ}の{横|よこ}の（　）{機|き}で{払|はら}ってください。',None,['{精算|せいさん}','{清算|せいさん}','{決算|けっさん}'],0,('Please pay the extra fare at the machine beside the ticket gate.','坐過站的車資，請在驗票口旁的補票機支付。'),
        ('{精算|せいさん} is working out the exact amount, such as an extra fare. {清算|せいさん} is settling debts or leaving the past behind, and {決算|けっさん} is a company’s accounts.','「{精算|せいさん}」是精確算出該付的錢，例如補票。「{清算|せいさん}」是還清債務或了結過去，「{決算|けっさん}」是公司的年度結算。'))]})
    do('proverbs','02 04 05 07',{
     'kanbun-classics':[
      ('21',('How does this saying end?','這句諺語怎麼結尾？'),'{鶏口|けいこう}となるも{牛後|ぎゅうご}となる（　）',None,['なかれ','なし','まじき','ごとし'],0,('Better the head of a small group than the tail of a big one.','寧為雞首，不為牛後。'),
        ('なかれ is the old way of saying “do not”: となるなかれ = となるな.','「なかれ」是文言的禁止：「となるなかれ」等於「となるな」（不要成為）。'))],
     'reworded-sayings':[
      ('22',R,'{人事|じんじ}を{尽|つ}くして{天命|てんめい}を{待|ま}つ','人事',['じんじ','ひとごと','にんじ','じんこと'],0,('Do all you can and leave the rest to fate.','盡人事，聽天命。'),
        ('Here it is what people can do: じんじ. Read ひとごと it means “somebody else’s business”.','這裡是『人能做的事』，唸「じんじ」。唸成「ひとごと」就變成『別人的事』。')),
      ('23',('They fight with no way back. Which verb goes with {背水|はいすい}の{陣|じん}?','背水一戰。「{背水|はいすい}の{陣|じん}」要配哪一個動詞？'),'{最後|さいご}の{試験|しけん}に、{彼|かれ}は{背水|はいすい}の{陣|じん}を（　）{臨|のぞ}んだ。',None,['{敷|し}いて','{開|ひら}いて','{掛|か}けて','{立|た}てて'],0,('He went into the last exam with no way back.','他抱著背水一戰的決心迎接最後一次考試。'),
        ('Drawing up a formation is {陣|じん}を{敷|し}く.','『擺陣』在日語是「{陣|じん}を{敷|し}く」。'))],
     'meanings-that-moved':[
      ('24',('The worry was for nothing. Which verb goes with {杞憂|きゆう}?','原來是白擔心一場。「{杞憂|きゆう}」要配哪一個動詞？'),'{間|ま}に{合|あ}わないかと{心配|しんぱい}したが、{杞憂|きゆう}に（　）。',None,['{終|お}わった','{消|き}えた','{止|と}まった','{閉|と}じた'],0,('I was afraid we would be late, but the worry was for nothing.','我擔心會來不及，結果只是杞人憂天。'),
        ('The set phrase is {杞憂|きゆう}に{終|お}わる, “to turn out to be a needless worry”.','固定說法是「{杞憂|きゆう}に{終|お}わる」（結果是白擔心）。'))]})
    do('yojijukugo','02 03 04 06 07 08 10 14',{
     'yoji-criticism':[
      ('21',R,'その{規則|きそく}は{有名無実|ゆうめいむじつ}になっている。','有名無実',['ゆうめいむじつ','ゆうめいぶじつ','ゆうみょうむじつ','ゆうなむじつ'],0,('That rule exists in name only.','那條規則已經有名無實了。'),
        ('{無|む} is む here; ぶ is heard in words such as {無事|ぶじ}.','這裡的「{無|む}」唸「む」；「{無事|ぶじ}」等字才唸「ぶ」。'))],
     'yoji-praise-and-effort':[
      ('22',R,'{誠心誠意|せいしんせいい}、{対応|たいおう}いたします。','誠心誠意',['せいしんせいい','せいしんせいぎ','じょうしんじょうい','せいじんせいい'],0,('We will deal with it in all sincerity.','我們會誠心誠意地處理。'),
        ('{誠|せい} is せい and {意|い} is い: せいしんせいい.','「{誠|せい}」唸「せい」，「{意|い}」唸「い」：「せいしんせいい」。'))],
     'yoji-chinese-differences':[
      ('23',R,'{会議|かいぎ}のための{会議|かいぎ}では{本末転倒|ほんまつてんとう}だ。','本末転倒',['ほんまつてんとう','ほんすえてんとう','もとすえてんどう','ほんまつてんどう'],0,('A meeting for the sake of meetings puts the cart before the horse.','為了開會而開會，根本是本末倒置。'),
        ('{転倒|てんとう} ends in とう, without a voiced sound. The Chinese saying turns the last two characters round in another way.','「{転倒|てんとう}」唸「とう」，不是濁音。中文寫『本末倒置』，日語用「{転倒|てんとう}」。')),
      ('24',('Chinese has a saying “new every day, different every month” for fast progress. What is it in Japanese?','中文說『日新月異』，日語的寫法是哪一個？'),'{医学|いがく}は（　）で{進歩|しんぽ}している。',None,['{日進月歩|にっしんげっぽ}','{日新月異|にっしんげつい}','{日進月異|にっしんげつい}'],0,('Medicine is making progress day by day.','醫學日新月異。'),
        ('Japanese says {日進月歩|にっしんげっぽ}: forward every day, a step every month.','日語說「{日進月歩|にっしんげっぽ}」：每天前進、每月進步。')),
      ('25',('In Japanese, what does {朝三暮四|ちょうさんぼし} say about the plan?','在日語裡，「{朝三暮四|ちょうさんぼし}」是怎麼批評這個方案的？'),'{税金|ぜいきん}を{下|さ}げても{料金|りょうきん}を{上|あ}げるのでは、{朝三暮四|ちょうさんぼし}だ。',None,[('It only looks different; in the end it is the same.','只是表面上不同，結果其實一樣。'),('It changes from day to day.','朝令夕改，一直變來變去。'),('It takes far too much time.','花費的時間太長。'),('It has been thought out with care.','考慮得十分周到。')],0,('Lowering taxes but raising charges is the same thing in another form.','稅金調降了，費用卻調漲，只是換個方式，結果一樣。'),
        ('In Japanese it keeps the meaning of the old story: being taken in by a difference on the surface. For “always changing”, say {朝令暮改|ちょうれいぼかい}.','日語保留原來故事的意思：被表面的差別蒙騙。中文現在多指『反覆無常』，日語要說「{朝令暮改|ちょうれいぼかい}」。'))],
     'yoji-writing-traps':[
      ('26',R,'{信頼|しんらい}は{一朝一夕|いっちょういっせき}には{築|きず}けない。','一朝一夕',['いっちょういっせき','いっちょういちゆう','ひとあさひとゆう','いっちょういっさく'],0,('Trust cannot be built in a day.','信任不是一朝一夕就能建立的。'),
        ('{夕|ゆう} is せき here: いっせき. It is a rare Chinese reading of this kanji.','這裡的「{夕|ゆう}」唸「せき」：「いっせき」，是很少見的音讀。')),
      ('27',R,'{企画|きかく}は{竜頭蛇尾|りゅうとうだび}に{終|お}わった。','竜頭蛇尾',['りゅうとうだび','りゅうずじゃび','りゅうとうじゃび','たつがしらへびお'],0,('The project started grandly and fizzled out.','這個企劃虎頭蛇尾地結束了。'),
        ('{蛇|じゃ} is だ in this saying. Japanese has a dragon where Chinese has a tiger.','這裡的「{蛇|じゃ}」唸「だ」。中文是『虎頭蛇尾』，日語開頭是「{竜|りゅう}」。'))]})
