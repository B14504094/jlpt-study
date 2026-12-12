# -*- coding: utf-8 -*-
exec(open('.judge/fix1.py',encoding='utf-8').read())
BAD=[]
def one(i,old_en,new_en,old_zh,new_zh,opts=None,**kw):
    """replace a part of the explanation"""
    f,a,b,o=idspan(i); e=o['explain']
    if e['en'].count(old_en)!=1 or e['zhHant'].count(old_zh)!=1: BAD.append(i); print('BAD',i,e,o['options'],o.get('ja')); return
    q(i,opts,explain=(e['en'].replace(old_en,new_en),e['zhHant'].replace(old_zh,new_zh)),**kw)
q('n5-q-casual-06',{'ううん':'うん','うん':'ううん','はい':'いいえ'} if 0 else None,
  ja='（　）、もう{終|お}わったよ。',ask=("A friend asks {宿題|しゅくだい}、もう{終|お}わった？ You have finished. Complete your answer.","朋友問：「{宿題|しゅくだい}、もう{終|お}わった？」你已經做完了。請完成你的回答。"),
  translation=("Yeah, I've finished it.","嗯，已經做完了。"),
  explain=("うん is the casual \"yes\". ううん and いいえ both mean \"no\", which does not fit with もう{終|お}わったよ.","「うん」是口語的『是』。「ううん」和「いいえ」都是『不』，和「もう{終|お}わったよ」互相矛盾。"),
  ans=1)
q('n5-q-casual-06',{'はい':'いいえ'})
one('n1-q-confusables-12','{指向|しこう} is a technical word for pointing in a direction, as in {指向性|しこうせい}マイク.','{施行|しこう} is putting a law into force.','「{指向|しこう}」是表示指向某方向的技術用語，例如「{指向性|しこうせい}マイク」。','「{施行|しこう}」是法律開始實施。',{'指向':'{施行|しこう}'})
q('n2-q-confusables-10',ja='{日当|ひあ}たりがいいように、{机|つくえ}を{窓|まど}のそばに（　）した。',ans=1,
  translation=("I moved the desk next to the window so that it gets plenty of sun.","為了採光好一點，我把書桌移到窗邊。"),
  explain=("Shifting something from one place to another is {移動|いどう}. {異動|いどう} is a change of post decided by the company, as in {人事|じんじ}{異動|いどう}.","把東西從一個地方移到另一個地方是「{移動|いどう}」。「{異動|いどう}」是公司決定的職務調動，例如「{人事|じんじ}{異動|いどう}」。"))
q('n2-q-confusables-11',ja='アンケートへの（　）は、{今週|こんしゅう}の{金曜日|きんようび}までにお{願|ねが}いします。',ans=1,
  translation=("Please reply to the survey by this Friday.","請在這星期五以前填覆問卷。"),
  explain=("A reply to a question or a survey, with no single right answer, is {回答|かいとう}. {解答|かいとう} is the solution to a problem, as in a workbook or an exam.","回覆提問或問卷，沒有標準答案的是「{回答|かいとう}」。「{解答|かいとう}」是題目的答案，例如習題本或考試的解答。"))
q('n3-q-confusables-01',{'この頃':'{将来|しょうらい}','近頃':'これから'},explain=("The bookshop has already opened, and {最近|さいきん} introduces something that happened a short time ago. {将来|しょうらい} and これから are about the future, so they do not fit できました. この{頃|ごろ} and {近頃|ちかごろ} also mean \"these days\", but they usually describe a situation that has continued for some time.","書店已經開了，「{最近|さいきん}」用來說不久前發生的事。「{将来|しょうらい}」和「これから」說的是未來，和「できました」不相配。「この{頃|ごろ}」和「{近頃|ちかごろ}」也是『最近』，但多半用來描寫持續了一段時間的狀況。"))
one('n4-q-confusables-13','{間|あいだ} needs an action that lasts the whole time, such as テレビを{見|み}ていました, and まで and {中|じゅう} do not follow 〜ている here.','{前|まえ}に (before) follows the dictionary form, and まで and {中|じゅう} do not follow 〜ている here.','「{間|あいだ}」後面要接持續整段時間的動作，例如「テレビを{見|み}ていました」；','「{前|まえ}に」（…之前）要接辭書形；',{'間':'{前|まえ}に'})
one('n1-q-conjunctions-03','しかるに sets what should be against what is and sounds literary and critical','すなわち says the same thing in other words','「しかるに」把應然和實然對照，語氣文言而帶批評','「すなわち」是換句話說',{'しかるに':'すなわち'})
one('n1-q-conjunctions-06','{要|よう}は sums up the essential point of an argument','かたや contrasts two people or things','「{要|よう}は」概括論點的重點','「かたや」把兩個人或事物拿來對比',{'要は':'かたや'}) if '「{要|よう}は」概括論點的重點' in idspan('n1-q-conjunctions-06')[3]['explain']['zhHant'] else print('CHECK 06',idspan('n1-q-conjunctions-06')[3]['explain'],idspan('n1-q-conjunctions-06')[3]['options'])
one('n2-q-conjunctions-07','もしくは and あるいは mean "or", as if either one would do, and','すなわち means "that is", ところが means "however", and','「もしくは」「あるいは」是『或』，好像只要其中一項就好；','「すなわち」是『也就是』，「ところが」是『可是』；',{'もしくは':'すなわち','あるいは':'ところが'})
one('n2-q-conjunctions-11','ちなみに sounds too light for a rule the reader must accept','そのくせ means "and yet" and criticises someone','「ちなみに」對規定來說語氣太輕鬆','「そのくせ」是『明明…卻』，帶有批評的語氣',{'ちなみに':'そのくせ'})
one('n2-q-conjunctions-12','ちなみに would make the new address sound like a bonus detail','あるいは means "or"','用「ちなみに」會讓新地址聽起來像額外的小知識','「あるいは」是『或者』',{'ちなみに':'あるいは'})
one('n4-q-conjunctions-07','だけど means the same but is casual, and だから and すると do not show a contrast.','だから, すると and たとえば do not show a contrast.','「だけど」意思相同，但是口語；「だから」和「すると」都不表示轉折。','「だから」「すると」「たとえば」都不表示轉折。',{'だけど':'たとえば'},ask=("Which word fits the blank?","空格要填哪一個？"))
o=idspan('n5-q-conjunctions-06')[3]['options']; print(o)
q('n5-q-conjunctions-06',{P(o[1]):'{高|たか}いですだから、おいしいです。'},ask=("Which sentence is correct?","哪一句是正確的？"),
  explain=("けど joins two halves directly after です. しかし and だから start a new sentence, so they cannot hang on です the way けど does.","「けど」可以直接接在「です」後面，把前後兩句連起來。「しかし」和「だから」要放在新句子的開頭，不能像「けど」那樣接在「です」後面。"))
one('n5-q-conjunctions-10','それで cannot come before a suggestion','どうして asks "why"','「それで」後面不能接建議','「どうして」是問『為什麼』',{'それで':'どうして'})
one('n3-q-ending-particles-09','ぜ is a rough masculine ending aimed at a listener','だね cannot follow a verb','「ぜ」是對著聽話者說的粗獷男性用語','「だね」不能直接接在動詞後面',{'よし、頑張るぜ。':'よし、{頑張|がんば}るだね。'})
one('n4-q-ending-particles-11','かしら is casual and sounds feminine and old-fashioned, and ぞ is a rough statement','and ぞ and ぜ are rough statements','「かしら」是口語，又偏女性、有點老派；「ぞ」則是粗獷的斷定','「ぞ」和「ぜ」則是粗獷的斷定',{'試験は難しいかしら。':'{試験|しけん}は{難|むずか}しいぜ。'})
one('n5-q-ending-particles-04','よ would sound as if you were telling them something they did not know','{寒|さむ}いでした is not a correct form','用「よ」聽起來像在告訴對方他不知道的事','「{寒|さむ}いでした」不是正確的形式',{'ええ、寒いですよ。':'ええ、{寒|さむ}いでした。'})
one('n5-q-ending-particles-05','おいしいよ is for telling someone who has not tried it yet, おいしいか','を marks an object and cannot end a sentence, おいしいか','「おいしいよ」是告訴還沒吃過的人；「おいしいか」','「を」表示受詞，不能放在句尾；「おいしいか」',{'よ':'を'})
one('n5-q-ending-particles-06','ね would sound as if they already knew','ええ、そうです answers a yes-or-no question','用「ね」好像對方本來就知道','「ええ、そうです」是回答是非問句',{'10時ですね。':'ええ、そうです。'})
one('n1-q-idioms-13','and {届|とど}く and {迫|せま}る are not used','and {届|とど}く, {迫|せま}る and {触|ふ}れる are not used','「{届|とど}く」和「{迫|せま}る」則完全','「{届|とど}く」「{迫|せま}る」「{触|ふ}れる」則完全',{'達しました':'{触|ふ}れました'}) if '「{届|とど}く」和「{迫|せま}る」則完全' in idspan('n1-q-idioms-13')[3]['explain']['zhHant'] else print('CHECK',idspan('n1-q-idioms-13')[3]['explain'])
q('n1-q-keigo-05',{'社長は何時ごろお見えになられますか。':'{社長|しゃちょう}は{何時|なんじ}ごろお{見|み}えしますか。'},explain=("お{見|み}えになる is the accepted respectful \"come\". There is no form お{見|み}えする, using お{見|み}えになる for your own visit raises yourself, and it can only mean \"come\": for someone who has gone home, say お{帰|かえ}りになりました.","「お{見|み}えになる」是被接受的『來』的尊敬語。沒有「お{見|み}えする」這種形式；用在自己的拜訪上是抬高自己；而且它只能表示『來』：對已經回家的人要說「お{帰|かえ}りになりました」。"))
q('n1-q-keigo-12',{'ご昇進と拝聴し、心よりお祝い申し上げます。':'ご{昇進|しょうしん}とご{覧|らん}になり、{心|こころ}よりお{祝|いわ}い{申|もう}し{上|あ}げます。'},explain=("〜の{由|よし} is the written \"I hear that\", and your congratulating is humble: お{祝|いわ}い{申|もう}し{上|あ}げます. なさる, お〜になる and ご{覧|らん}になる are respectful, so they raise your own action.","「〜の{由|よし}」是書面語的『聽說』，自己的祝賀要用謙讓語：「お{祝|いわ}い{申|もう}し{上|あ}げます」。「なさる」「お〜になる」「ご{覧|らん}になる」都是尊敬語，會把自己的動作抬高。"))
q('n2-q-keigo-10',{'ご利用できません':'ご{利用|りよう}いたしません'},explain=("The customer is the one who would use the coupon, so the respectful potential ご{利用|りよう}になれません is right. ご{利用|りよう}いたしません is humble and says \"we do not use it\", and {利用|りよう}なさいません means \"you do not use it\", not \"you cannot\".","使用優惠券的是客人，所以要用尊敬語的可能形「ご{利用|りよう}になれません」。「ご{利用|りよう}いたしません」是謙讓語，意思是『我們不使用』；「{利用|りよう}なさいません」是『您不使用』，不是『無法使用』。"))
q('n2-q-keigo-11',{'資料はもうご覧になられましたか。':'{資料|しりょう}はもうお{見|み}しましたか。'},explain=("ご{覧|らん}になる is the respectful \"see\". {拝見|はいけん}する is humble, with or without される, so it lowers the client. お{見|み}する is not used at all.","「ご{覧|らん}になる」是『看』的尊敬語。「{拝見|はいけん}する」是謙讓語，不管加不加「される」都會貶低客戶。「お{見|み}する」則是根本不存在的說法。"))
q('n3-q-keigo-01',{'伺います':'{参|まい}られます'},explain=("You are speaking about your own trip, so the {丁重語|ていちょうご} {参|まい}ります is right: it is polite to the client. いらっしゃいます and お{行|い}きになります are respectful and would raise yourself, and {参|まい}られます adds the respectful られる to a word for your own side.","你說的是自己的行程，所以用「{丁重語|ていちょうご}」的「{参|まい}ります」，對客戶表示禮貌。「いらっしゃいます」和「お{行|い}きになります」是尊敬語，等於抬高自己；「{参|まい}られます」則是在自己這一方的說法上又加了尊敬的「られる」。"))
one('n3-q-kosoado-02','その would mean a café the friend has just mentioned','どの asks "which"','「その」是對方剛才提到的咖啡廳','「どの」是在問『哪一家』',{'そのカフェ、また行かない？':'どのカフェ、また{行|い}かない？'})
one('n3-q-kosoado-11','こうして needs the steps of a story or process leading to a result','それとも offers a choice ("or")','「こうして」需要一連串的經過來帶出結果','「それとも」是『還是』，表示選擇',{'こうして':'それとも'})
one('n4-q-kosoado-10','この{頃|ごろ} is a stretch of time up to now, and これから is about the future, which does not fit','この{次|つぎ} and これから are about the future, which does not fit','「この{頃|ごろ}」是到現在為止的一段時間；「これから」說的是未來','「この{次|つぎ}」和「これから」說的都是未來',{'この頃':'この{次|つぎ}'})
one('n5-q-loanwords-07',' A short note you leave for someone is a メモ.',' ペン is what you write with.','留給別人的簡短字條是「メモ」。','「ペン」是拿來寫字的筆。',{'メモ':'ペン'})
one('n5-q-numbers-09','よんにん and しにん are not used.','しにん is not used.','不說「よんにん」或「しにん」。','不說「しにん」；「よっつ」用來數東西，不數人。',{'よんにん':'よっつ'})
q('n5-q-numbers-09',explain=("Four people is よにん; しにん is not used, and よっつ counts things, not people. Only one and two people (ひとり, ふたり) use the native numbers, so よったり is wrong too.",None))
one('n4-q-numbers-05','Only 1, 8 and 10','〜ひき is for small animals. Only 1, 8 and 10','只有 1、8、10','「〜ひき」用來數小動物。只有 1、8、10',{'ろっとう':'ろくひき'})
one('n2-q-onomatopoeia-12','すらすら means speaking without getting stuck, which is not a warning about secrets','そよそよ is a light breeze blowing','「すらすら」是說得順暢，和洩密的警告無關','「そよそよ」是微風輕吹',{'すらすら':'そよそよ'})
one('n1-q-onomatopoeia-08','Its partner ひりひり is only a stinging pain on the skin or tongue','さらさら is smooth and dry','只差一個音的「ひりひり」只用於皮膚或舌頭的刺痛','「さらさら」是乾爽滑順',{'ひりひり':'さらさら'})
one('n1-q-onomatopoeia-09','じろじろ is rude staring, usually at a person','ごろごろ is rolling or lazing about','「じろじろ」是不禮貌地盯著看，多半是看人','「ごろごろ」是滾動或閒躺著',{'じろじろ':'ごろごろ'})
one('n5-q-particles-06','{母|はは}は{作|つく}りました would sound as if you were comparing your mother with someone else.','を, に and で cannot mark the person who does the cooking.','說「{母|はは}は{作|つく}りました」聽起來像是在拿媽媽和別人做比較。','「を」「に」「で」都不能表示做菜的人。',{'母は作りました。':'{母|はは}で{作|つく}りました。'})
one('n5-q-particles-11','a time and a person','a clock time and a day','時間和對象','時刻和星期幾',{'友達に手紙を書きます。':'{日曜日|にちようび}に{友達|ともだち}と{会|あ}います。'})
one('n5-q-particles-19','With は the sentence would only say "my father is a teacher", or set him against your mother.','へ, を and に do not go with です here.','用「は」的話，只是說『我爸爸是老師』，或是拿爸爸和媽媽做對比。','「へ」「を」「に」在這裡都不能和「です」一起用。',{'は':'へ'})
one('n5-q-particles-25','と and や join both days into a list','へ marks a direction and を an object','「と」和「や」是把兩天都列進去','「へ」表示方向，「を」表示受詞',{'と':'へ','や':'を'})
one('n3-q-particles-08','なんか goes after a noun ({雨|あめ}なんか)','さえ cannot follow a plain-form verb','「なんか」要接名詞（「{雨|あめ}なんか」）','「さえ」不能直接接在動詞普通形後面',{'なんか':'さえ'})
one('n2-q-particles-09','と is for two moving things that collide, such as two cars.','が marks the subject, which is already {自転車|じてんしゃ}.','「と」用在兩個移動中的東西相撞，例如兩輛車。','「が」表示主語，但主語已經是「{自転車|じてんしゃ}」了。',{'と':'が'})
one('n5-q-polite-plain-07','{行|い}った.','{行|い}った.','「{行|い}った」。','「{行|い}った」。',{'行く':'{行|い}きました'}) if 0 else q('n5-q-polite-plain-07',{'行く':'{行|い}きました'})
one('n3-q-proverbs-02','{光陰|こういん}{矢|や}のごとし only says that time passes quickly, and the other two are about careless words and bad company.','The others are about experts making mistakes, careless words and bad company.','「{光陰|こういん}{矢|や}のごとし」只是說時間過得快，另外兩句則是關於說話不小心和交友的影響。','其他幾句說的是高手也會失誤、說話不小心，以及交友的影響。',{'光陰矢のごとし':'{猿|さる}も{木|き}から{落|お}ちる'}) if '{光陰|こういん}{矢|や}' in idspan('n3-q-proverbs-02')[3]['explain']['en'] else print('CHECK',idspan('n3-q-proverbs-02')[3])
one('n4-q-proverbs-08','Pearls go to a pig in the other version ({豚|ぶた}に{真珠|しんじゅ}), so {猫|ねこ}に{真珠|しんじゅ} is not a proverb.','Another version is {豚|ぶた}に{真珠|しんじゅ}, pearls to a pig. {餅|もち} belongs to {絵|え}に{描|か}いた{餅|もち}, a plan that cannot come true.','珍珠是給豬的（「{豚|ぶた}に{真珠|しんじゅ}」），所以沒有「{猫|ねこ}に{真珠|しんじゅ}」的說法。','另一種說法是「{豚|ぶた}に{真珠|しんじゅ}」，給豬珍珠。「{餅|もち}」用在「{絵|え}に{描|か}いた{餅|もち}」（畫餅充飢）。',{'真珠':'{餅|もち}'})
one('n4-q-question-words-01','いつも means "always", ','いつ cannot be followed by が like this, ','「いつも」是『總是』，','「いつ」後面不能這樣接「が」，',{'いつも日本に行きたいです。':'いつが{日本|にほん}に{行|い}きたいです。'})
one('n4-q-question-words-02','どれか is for three or more','どこか means "somewhere"','「どれか」用於三個以上','「どこか」是『某處』',{'どれか':'どこか'})
one('n4-q-question-words-03','かどうか is never used with a question word, and が and と','どうか is only half of かどうか ("whether or not"), and が and と','「かどうか」不和疑問詞一起用','只用「どうか」不成句（『是否』是「かどうか」）',{'かどうか':'どうか'})
one('n5-q-question-words-09','どんな must be followed by a noun (どんな{天気|てんき}ですか)','だれ asks who','「どんな」後面一定要接名詞（「どんな{天気|てんき}ですか」）','「だれ」問誰',{'どんな':'だれ'})
q('n5-q-transitivity-03',{'開けましょう':'あけましょう','開きましょう':'あきましょう','閉まりましょう':'しまりましょう','始まりましょう':'はじまりましょう'})
if not BAD: save()
