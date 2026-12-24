# Writing practice questions for a Japanese study site

You write questions for learners of Japanese (JLPT). Half of them read Chinese (Taiwan). You are given a level (N5 … N1),
a list of words in the order they are taught, and what to write. Work in the current directory; do not change any file but
your own draft file.

## What makes a question good
1. **Exactly one right answer.** Before you write a question down, put each wrong option into the sentence and ask a strict
   native teacher: "can anybody say this here, with this meaning?" If the answer is "maybe", change the option or the
   sentence. The scene (`ask`) and the meaning (`mean`) are shown to the learner: use them to make only one option work.
   No questions about style, politeness taste, or "more natural".
2. **It tests something a learner really gets wrong**, most of all what comes from thinking in Chinese. The wrong options are
   mistakes people make, not nonsense.
3. **A reader of Chinese who knows no Japanese cannot pick the answer by its kanji.** Give the options the same kanji or no
   kanji where you can (飲みます／食べます after 薬 is fine: Chinese leads to the wrong one).
4. **Only words and grammar taught by that point.** Use the word list. Prefer words taught early, so the question can stand
   close to its grammar lesson. Any Japanese in the question counts, the wrong options too.
5. Natural, everyday Japanese, short sentences (6–25 characters), varied people, places and verbs. Do not reuse the
   sentences listed under "have already" or in the notes, nor the same scene again and again.
6. Better fewer than weak: skip a question you are not sure of.

### Faults the judges found again and again (they are strict, so avoid these)
- A "mistake" that natives do say: a dropped particle (どこ行きますか, 一週間二回), casual forms, 〜でした after たり, 旅行まえに.
- A sentence that can be put right in **another** part: 銀行はあそこにです (あそこ or あります), コーヒーをします (に or 飲みます),
  紙を三枚を (either を), 英語か日本語と. Test every other part before you write it down.
- Putting `right` in place of the bad part must leave nothing over: when the order is wrong, the bad part holds all the words
  that move (`{読|よ}みます{本|ほん}を。` → `{本|ほん}を{読|よ}みます。`).
- In `similar`, a scene that does not force the answer: 安い（けど／から）、おいしくない — both can be said. The scene must make the
  relation certain (cause, contrast, order, who does it), and the other patterns must be wrong in it, not just less good.
- Options that Chinese gives away: 誰／何 against each other, 冊 or 回 as counters, the only option with kanji, and in
  `partner` a verb whose kanji already says it (風が吹く, 雪が降る, 山に登る).
- Options that are no Japanese at all (貸りました): use real forms that are wrong here, or forms learners really build.
- A polite or old variant that is also right: 食べませんで, たばこを飲む, かぎをする, あす for 明日, こんねん for 今年.

## Format: plain text, one block a question, an empty line between blocks
`{漢字|かんじ}` puts the reading over kanji: **every kanji in Japanese text has it**, also inside `why` and the English text.
Options are separated by ` / ` (space slash space). `en | zh` = English, then Chinese.
The `# ` line: the kind, then what it is about (first the main one): a grammar id (`n5-g-010`) or a word as in the list
(`薬`, or `開く(あく)` when a spelling has two readings).

### mistake — 中文式日文: one part of the sentence is a mistake Chinese speakers make
```
# mistake n5-g-061
mean: This shop is cheap and tasty. | 這家店又便宜又好吃。
parts: この{店|みせ}は / {安|やす}いと / おいしいです。
bad: 2
right: {安|やす}くて
wrong: {安|やす}いで / {安|やす}いそして
why: An い-adjective joins the next one with 〜くて; と only joins nouns. | 「い」形容詞用「〜くて」接下一個形容詞，「と」只能連接名詞。
```
`parts`: the whole sentence in 3–5 parts; `bad`: number of the wrong part (from 1). Putting `right` in its place gives a
perfect sentence. No other single part may be fixed instead, and the sentence with the mistake must really be wrong for
this meaning. `wrong`: 2–3 other "corrections" that are wrong too. The learner sees `mean`, so the meaning decides.
The bad part may be any part, not always the same place. A missing word is a mistake as well: `parts: … / {学生|がくせい}ません。`

### similar — 相似文法: two or three patterns that are alike, in a situation where only one works
```
# similar n5-g-021 n5-g-020
ask: You say where you eat lunch every day. | 你在說每天在哪裡吃午餐。
ja: {毎日|まいにち}、{食堂|しょくどう}（　）{昼|ひる}ご{飯|はん}を{食|た}べます。
right: で
wrong: に / を / へ
mean: I eat lunch in the cafeteria every day. | 我每天在餐廳吃午餐。
why: で marks where an action happens; に marks where something is. | 動作發生的地點用「で」，「に」用在東西存在的地點。
```
Name the point asked first, then the ones it is confused with. `ask` tells the situation in one short sentence, without
giving the pattern away. The options are the patterns (or the words with them). 3 wrong options where 3 good ones exist, else 2.

### partner — 搭配: the verb (or adjective) that goes with a word, where Chinese uses a different one
```
# partner 薬
ja: {毎日|まいにち}、{薬|くすり}を（　）。
right: {飲|の}みます
wrong: {食|た}べます / します / {使|つか}います
mean: I take medicine every day. | 我每天吃藥。
why: Japanese “drinks” medicine, pills too: {薬|くすり}を{飲|の}む. | 日文的藥用『喝』的，藥丸也一樣，說「{薬|くすり}を{飲|の}む」。
```
One of the wrong options is what a Chinese speaker would translate word for word. None of them can be said here.

### usage — 用法 (N4–N1): which sentence uses the word correctly
```
# usage 準備
ja: {準備|じゅんび}
right: {旅行|りょこう}の{準備|じゅんび}はもうできましたか。
wrong: {雨|あめ}が{準備|じゅんび}しています。 / … / …
mean: Are you ready for the trip? | 旅行準備好了嗎？
why: … | …
```
Four whole sentences of about the same length that all use the word; in three of them another word is needed. Best for
words whose Chinese look-alike is used differently, and for words that need a certain kind of subject or verb.

### sameKanji — 同字不同音: the same kanji, read differently in context
```
# sameKanji 今日
ja: {今日|きょう}は{暑|あつ}いです。
read: 今日
right: きょう
wrong: こんにち / こんひ
mean: It is hot today. | 今天很熱。
why: Alone it means “today” and is read きょう. | 單獨表示『今天』時唸「きょう」。
```
`read`: the part whose reading is asked, as it stands in the sentence without furigana (its furigana in `ja` must give
exactly `right`). The wrong options are the kanji's other real readings, and readings learners really mix up — never a
second accepted reading of the word here.

### life — 生活日語: what you hear, read or say in Japan
```
# life コンビニ
mode: hear
ask: At a convenience store. What is the clerk asking? | 在便利商店，店員在問什麼？
ja: お{弁当|べんとう}は{温|あたた}めますか。
right: Whether to heat it up | 要不要加熱
wrong: Whether you want chopsticks | 要不要筷子 / Whether you have a point card | 有沒有集點卡 / Whether you will eat here | 要不要在這裡吃
mean: Shall I heat up your lunch box? | 便當要加熱嗎？
why: {温|あたた}めます means “to heat up”. | 「{温|あたた}めます」是加熱的意思。
```
`mode: hear` — `ja` is spoken (not shown until answered); options in `en | zh`, or replies in Japanese.
`mode: read` — `ja` is a sign, a notice, a menu, a message (LINE) or a label; ask what it means or what to do. Beware: kanji
signs are free for readers of Chinese, so ask about what the kana part decides, or about words whose kanji mislead.
`mode: say` — the scene is in `ask`; no `ja` (or `ja` with a （　）); the options are Japanese sentences, one of them right.
Real phrases as they are said in Japan. The item is a word (or a grammar point) the question teaches.

## The texts
- `mean`, `ask`, `right`/`wrong` meanings and `why` need both languages, each written naturally in its own language.
- `why`: one line, **at most 130 characters in English and 60 in Chinese** (without readings), says why the right one is right
  and, if there is room, why the tempting one is wrong. In English do not mention Chinese, kanji of Chinese or "Chinese speakers".
- Chinese: Traditional characters, Taiwan wording (影片, 資訊, 品質, 計程車, 便當 …), full-width punctuation.
  Any Japanese inside Chinese — also a single kana — stands in 「」: 「い」形容詞, 「て」形, 「〜くて」. Chinese words quoted inside
  Chinese stand in 『』, never in 「」. Say 他／她 only when needed; no gender guesses.
- English quotes Japanese with its readings: {薬|くすり}を{飲|の}む.
- If the check says the kanji match the right option but they really do not give the answer away, add a line `free: no`.
- When a mistake is a missing or an extra word, say so in `why`.

## How to work
1. Read the files you are given.
2. Write the questions to your draft file (use the Write tool; write the file in two or three parts if it is long, and add to it).
3. Check: `npx tsx scripts/drills.ts check <level> <your file>` (a few seconds). It finds missing readings, untaught words
   and grammar, long texts, Chinese wording and doubles. Fix what it lists and run it again until every question is good; drop
   a question that cannot be fixed. "not taught at N5: 袋" means the word is in no lesson of the level: use another word.
4. Read your questions once more as a strict native teacher (rule 1) and repair or drop the doubtful ones.
5. Answer with one line: how many questions of each kind are in the file. Nothing else.
