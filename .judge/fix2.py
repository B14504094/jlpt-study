# -*- coding: utf-8 -*-
exec(open('.judge/fix1.py',encoding='utf-8').read())
BAD=[]
def one(i,old_en,new_en,old_zh,new_zh,opts=None):
    f,a,b,o=idspan(i); e=o['explain']
    if e['en'].count(old_en)!=1 or e['zhHant'].count(old_zh)!=1: BAD.append(i); print('BAD',i,e,o['options']); return
    q(i,opts,explain=(e['en'].replace(old_en,new_en),e['zhHant'].replace(old_zh,new_zh)))
def oneb(i,n,old_en,new_en,old_zh,new_zh,opts):
    f,a,b,o=idspan(i); e=o['blanks'][n]['explain']
    if e['en'].count(old_en)!=1 or e['zhHant'].count(old_zh)!=1: BAD.append(i); print('BAD',i,e,o['blanks'][n]['options']); return
    blank(i,n,opts,(e['en'].replace(old_en,new_en),e['zhHant'].replace(old_zh,new_zh)))
fill('n5-g-019',1,{'へ':'ペンへ','を':'ペンを','が':'ペンでを','で':'ペンで'},furigana='（　）{名前|なまえ}を{書|か}きます。')
fill('n5-g-037',1,{'会います':'{会|あ}て'})
fill('n4-g-021',0,{'呼んで':'{呼|よ}ぶ'})
fill('n4-g-059',1,{'こと':'の'})
fill('n3-g-049',1,{'では':'をも','から':'へも'})
fill('n2-g-027',1,{'がすら':'のすら'})
fill('n2-g-110',1,{'かねる':'ながら'})
fill('n1-g-028',1,{'限り':'かたわら'})
oneb('n3-cz-002',0,'だから would present the question as a result of the first paragraph','おまけに would add one more point of the same kind','「だから」會變成這個問題是第一段的結果','「おまけに」是再追加一件同類的事',{'だから':'おまけに'})
oneb('n2-cz-001',3,'この must be followed by a noun, ああ points to something far from both speaker and listener or known to both, and','この and その must be followed by a noun, and','「この」後面要接名詞；「ああ」指離說話者和聽話者都遠、或雙方都知道的事；','「この」和「その」後面要接名詞；',{'ああ':'その'})
oneb('n1-cz-002',2,'この must be followed by a noun, ああ refers to something distant or known to both writer and reader, and','この and その must be followed by a noun, and','「この」後面要接名詞，「ああ」指距離遠或雙方都知道的事物，','「この」和「その」後面要接名詞，',{'ああ':'その'})
one('n5-q-conjunctions-10','だから sounds pushy here','とても means "very"','「だから」在這裡聽起來很強硬','「とても」是『非常』',{'だから':'とても'})
q('n2-q-conjunctions-11',{'それはそうと':'もしくは','ところで':'すると'},explain=("A formal notice adds a practical rule with なお. そのくせ means \"and yet\" and criticises someone, もしくは offers a choice (\"or\"), and すると introduces what happened next.","正式公告補充讀者必須遵守的規定時用「なお」。「そのくせ」是『明明…卻』，帶有批評的語氣；「もしくは」是『或者』；「すると」用來帶出接著發生的事。"))
one('n2-q-conjunctions-12','それはそうと changes the topic','そのくせ means "and yet" and criticises someone','「それはそうと」則是轉換話題','「そのくせ」則是『明明…卻』，帶有批評的語氣',{'それはそうと':'そのくせ'})
one('n1-q-conjunctions-06','すなわち needs an exact equivalent','もしくは offers a choice ("or")','「すなわち」需要完全相等的說法','「もしくは」是『或者』',{'すなわち':'もしくは'})
q('n5-q-ending-particles-05',{'か':'へ','ぞ':'に'},explain=("You are sharing a feeling your friend has too, so ね. を, へ and に mark nouns and cannot end a sentence like this.","你是在分享朋友也有的感受，所以用「ね」。「を」「へ」「に」要接在名詞後面，不能像這樣放在句尾。"))
q('n5-q-ending-particles-07',{'ぞ':'に'},explain=("You are telling your friend something they do not know, so よ. を and に mark nouns and cannot end a sentence, and か would make it a question.","你是在告訴朋友他不知道的事，所以用「よ」。「を」和「に」要接在名詞後面，不能放在句尾，「か」則會變成問句。"))
print(idspan('n4-q-ending-particles-11')[3]['explain'])
q('n4-q-ending-particles-11',{'試験は難しいかな。':'{試験|しけん}は{難|むずか}しいだ。'},explain=("With a teacher, the polite way to wonder is 〜でしょうか. {難|むずか}しいだ is not a correct form, and ぞ and ぜ are rough statements, not wondering at all.","對老師說話時，禮貌的猜想說法是「〜でしょうか」。「{難|むずか}しいだ」不是正確的形式；「ぞ」和「ぜ」則是粗獷的斷定，完全沒有猜想的意思。"))
q('n4-q-kosoado-07',{'あそこ':'この'},explain=("そこ points back to the library just mentioned. この must be followed by a noun, and どこ and いつ are question words.","「そこ」指前面剛提到的圖書館。「この」後面要接名詞，「どこ」和「いつ」是疑問詞。"))
one('n1-q-onomatopoeia-09','ちらちら is quick repeated glances, which does not fit a magnifying glass','ぽかぽか is pleasantly warm','「ちらちら」是一再瞄一眼，和拿放大鏡細看不合','「ぽかぽか」是暖洋洋的',{'ちらちら':'ぽかぽか'})
one('n4-q-question-words-02','いくつか (several) makes no sense with only two colours','いつか means "some day"','「いくつか」（幾個）在只有兩種顏色時說不通','「いつか」是『總有一天』',{'いくつか':'いつか'})
if not BAD: save()
