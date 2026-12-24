"""python ../content-work/old321.py n3|n2|n1 : puts the decided words of a level on the old list (content/vocab/old.json)"""
import json,sys
lv=sys.argv[1]
L=lambda zh,en:{'en':en,'zhHant':zh}
N={
'n3':{
 '女史':('さん',L('以前用來尊稱有成就的女性，但只有女性才這樣叫，現在被認為不妥。稱呼用「さん」，新聞用「{氏|し}」。','A title once used for accomplished women only, now felt to be inappropriate. Use さん, or {氏|し} in the news.')),
 'ボーイ':('ホールスタッフ',L('以前指餐廳、飯店的男服務生。現在不分性別，說「ホールスタッフ」或「{店員|てんいん}さん」。','Once a waiter or porter. Now people use words for any gender: ホールスタッフ or {店員|てんいん}さん.')),
 'ハンサム':('イケメン',L('形容男性長得帥的舊說法。現在多說「イケメン」或「かっこいい」。','An older word for a good-looking man. People now say イケメン or かっこいい.')),
 'よす':('やめる',L('『停止、不做』的舊說法，現在幾乎都說「やめる」。只在「よしなさい」等少數說法聽得到。','An old-fashioned way to say “stop doing”. Nearly everyone says やめる; よす survives in よしなさい.')),
 'タイプライター':('パソコン',L('打字機已經沒有人用了，現在打字用「パソコン」。','Nobody uses typewriters any more; people type on a パソコン.')),
},
'n2':{
 '貸間':('貸し部屋',L('把家裡的一個房間租給別人，是以前的租屋方式。現在的廣告寫「{貸|か}し{部屋|べや}」或「{賃貸|ちんたい}」。','A room let in somebody’s house, a thing of the past. Adverts now say {貸|か}し{部屋|べや} or {賃貸|ちんたい}.')),
 '腰掛け':('いす',L('椅子的舊說法，現在說「いす」。','An old word for a chair. People say いす now.')),
 '助教授':('准教授',L('日本的大學在 2007 年把這個職稱改為「{准教授|じゅんきょうじゅ}」。','Japanese universities changed this title to {准教授|じゅんきょうじゅ} in 2007.')),
 '工員':('作業員',L('工廠工人的舊稱，現在說「{作業員|さぎょういん}」。','An old word for a factory worker. {作業員|さぎょういん} is used now.')),
 '速力':('速度',L('現在一般說「{速度|そくど}」或「スピード」，「{速力|そくりょく}」只用在船舶。','People say {速度|そくど} or スピード; {速力|そくりょく} is left to ships.')),
 '便所':('トイレ',L('聽起來粗俗、老舊，現在說「トイレ」或「お{手洗|てあら}い」。','Sounds old and blunt now. Say トイレ or お{手洗|てあら}い.')),
 '店屋':('店',L('商店的舊說法，現在只說「{店|みせ}」。','An old way to say “shop”. Just {店|みせ} now.')),
 '洋品店':('服屋',L('賣西式服裝、配件的老店名稱，現在說「{服屋|ふくや}」。','The name of old-style clothing shops. People say {服屋|ふくや} now.')),
 'しめた':('やった',L('事情如願時的舊感嘆詞，現在說「やった」。','An old cry of joy when something works out. People say やった now.')),
 'ちり紙':('ティッシュ',L('以前用的粗紙，現在用的是「ティッシュ」。','The rough paper people used before ティッシュ (tissues).')),
 '斜':('斜め',L('單獨唸「はす」的舊說法，現在說「{斜|なな}め」。','An old word on its own; people say {斜|なな}め now.')),
 'オートメーション':('自動化',L('1950 年代流行的外來語，現在說「{自動化|じどうか}」。','A loanword of the 1950s; {自動化|じどうか} is used now.')),
 '割合に':('割と',L('『比較、還算』的舊說法，現在說「{割|わり}と」。','An older way to say “rather”. People say {割|わり}と now.')),
 '坊や':('男の子',L('對小男孩的舊稱呼，現在說「{男|おとこ}の{子|こ}」或叫名字。','An old way to call a little boy. Now {男|おとこ}の{子|こ}, or the child’s name.')),
 'スチュワーデス':('客室乗務員',L('只指女性的舊稱，現在不分性別說「{客室乗務員|きゃくしつじょうむいん}」或「CA」。','The old word for women only. {客室乗務員|きゃくしつじょうむいん} (or CA) is used for everyone.')),
 '祭日':('祝日',L('戰前法律的說法，現在的國定假日是「{祝日|しゅくじつ}」。','A term of pre-war law. National holidays are {祝日|しゅくじつ} now.')),
 '瀬戸物':('陶器',L('陶瓷器的舊說法，現在說「{陶器|とうき}」或「{食器|しょっき}」。','An old word for pottery. People say {陶器|とうき} or {食器|しょっき} now.')),
 '寝間着・寝巻':('パジャマ',L('原本指睡覺穿的和服，現在都穿「パジャマ」。','It meant a kimono for sleeping; people wear パジャマ now.')),
 'ウエートレス':('ホールスタッフ',L('只指女性的舊稱，現在不分性別說「ホールスタッフ」。','The old word for women only. ホールスタッフ is used for everyone.')),
 'たいそう':('とても',L('『非常』的舊說法，只出現在老故事裡，現在說「とても」。','An old “very”, found in old stories. People say とても now.')),
 'カセット':(None,L('錄音帶、卡式帶。東西幾乎消失了，所以沒有新的說法。','A cassette tape. The thing has nearly disappeared, so there is no new word for it.')),
 'ビルディング':('ビル',L('現在一律簡稱「ビル」。','Always shortened to ビル now.')),
},
'n1':{
 '首飾り':('ネックレス',L('項鍊的舊說法，現在說「ネックレス」。','An old word for a necklace. People say ネックレス now.')),
 '蔵相':('財務相',L('{大蔵省|おおくらしょう}在 2001 年改為{財務省|ざいむしょう}，部長現在叫「{財務相|ざいむしょう}」。','The ministry was renamed in 2001; the minister is now {財務相|ざいむしょう}.')),
 '茶の間':('リビング',L('以前全家人吃飯、團聚的和室，現在的房子說「リビング」。','The room where a family used to eat and sit together. Homes have a リビング now.')),
 '給仕':('ホールスタッフ',L('餐廳服務生的舊稱，現在說「ホールスタッフ」。','An old word for a waiter. ホールスタッフ is used now.')),
 '目方':('重さ',L('重量的舊說法，現在說「{重|おも}さ」或「{重量|じゅうりょう}」。','An old word for weight. People say {重|おも}さ or {重量|じゅうりょう} now.')),
 '混血':('ミックス',L('這個詞把人分成『純』與『混』，現在避免用來說人。多說「ハーフ」或「ミックス」，也可以直接說父母來自哪裡。','It divides people into “pure” and “mixed”, so it is avoided. People say ハーフ or ミックス, or simply where the parents are from.')),
 '汽船':('フェリー',L('蒸汽船的時代已經過去，現在搭的是「フェリー」或「{船|ふね}」。','Steamships are gone; people take a フェリー or a {船|ふね}.')),
 '月賦':('分割払い',L('按月付款的舊說法，現在說「{分割払|ぶんかつばら}い」或「ローン」。','An old word for monthly payments. Now {分割払|ぶんかつばら}い or ローン.')),
 '大水':('洪水',L('洪水的舊說法，現在說「{洪水|こうずい}」。','An old word for a flood. {洪水|こうずい} is used now.')),
 '夜具':('寝具',L('棉被、枕頭等的舊稱，現在說「{寝具|しんぐ}」或「{布団|ふとん}」。','An old word for bedding. Now {寝具|しんぐ} or {布団|ふとん}.')),
 '共稼ぎ':('共働き',L('夫妻都工作的舊說法，現在說「{共働|ともばたら}き」。','An old word for a couple who both work. {共働|ともばたら}き is used now.')),
 '公団':('機構',L('這類公營機構在 2000 年代改制，現在多叫「{機構|きこう}」。','These public corporations were reorganised in the 2000s; most are called {機構|きこう} now.')),
 'ヤング':('若者',L('1970 年代的流行語，現在說「{若者|わかもの}」。','A vogue word of the 1970s. People say {若者|わかもの} now.')),
 'ビールス':('ウイルス',L('病毒的舊拼法，現在一律寫「ウイルス」。','The old spelling; it is always ウイルス now.')),
 'ノイローゼ':('うつ病',L('舊的醫學用語，現在不再使用。醫生會用「うつ{病|びょう}」等準確的病名。','An old medical term that is no longer used. Doctors use exact names such as うつ{病|びょう}.')),
 'ドライブイン':('道の駅',L('1970 年代很多的路邊餐廳，現在開車多在「{道|みち}の{駅|えき}」或「サービスエリア」休息。','Roadside restaurants of the 1970s. Drivers now stop at a {道|みち}の{駅|えき} or a サービスエリア.')),
 'テレックス':(None,L('用電傳打字機通訊的方式，服務早已結束，所以沒有新的說法。','A way of sending text by teleprinter. The service has ended, so there is no new word for it.')),
 'タイピスト':(None,L('專門打字的職業，電腦普及後就消失了。','A job typing for others, gone since everybody has a computer.')),
 'ジーパン':('ジーンズ',L('牛仔褲的舊說法，現在多說「ジーンズ」或「デニム」。','An older word for jeans. People now say ジーンズ or デニム.')),
 'なるたけ':('なるべく',L('『盡量』的舊說法，現在說「なるべく」。','An old way to say “as far as possible”. People say なるべく now.')),
 'せがれ':('息子',L('對別人謙稱自己兒子的舊說法，現在說「{息子|むすこ}」。','An old humble word for one’s own son. People say {息子|むすこ} now.')),
 '〜嬢':('さん',L('加在未婚女性姓名後的舊稱呼，現在不論男女都用「さん」。','An old title for unmarried women. さん is used for everyone now.')),
 '近眼':('近視',L('近視的舊說法，現在說「{近視|きんし}」。','An old word for being short-sighted. {近視|きんし} is used now.')),
 'モーテル':(None,L('在日本，這種汽車旅館幾乎都變成情侶旅館，旅行時不說這個詞。住宿說「ホテル」或「{宿|やど}」。','In Japan motels turned into love hotels, so travellers do not use the word. Look for a ホテル or a {宿|やど}.')),
 'ねじ回し':('ドライバー',L('螺絲起子的舊說法，現在說「ドライバー」。','An old word for a screwdriver. People say ドライバー now.')),
},
}
vocab=[v for l in ('n5','n4','n3','n2','n1') for v in json.load(open(f'src/data/vocab/{l}.json',encoding='utf-8'))]
mine=json.load(open(f'src/data/vocab/{lv}.json',encoding='utf-8'))
p='content/vocab/old.json'; o=json.load(open(p,encoding='utf-8'))
print(json.dumps(o,ensure_ascii=False)[:900])
for w,(now,note) in N[lv].items():
    hit=[v for v in mine if v['word']==w or w in v.get('alt',[]) or w in v['word'].split('・')]
    by=[v['id']+' '+v['word'] for v in vocab if now and (v['word']==now or now in v.get('alt',[]))]
    print(w,[f"{v['id']} {v['word']} {v['reading']} l{v['lesson']}" for v in hit],'→',now,by)
