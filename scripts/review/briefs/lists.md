
## What to check: readings and sentences flagged by the automated checks

This unit has no content file of its own. A script compared every furigana reading in the level's {{what}} with what a tokenizer (kuromoji with the IPA dictionary) reads in that sentence, and listed the places where the two differ and the tokenizer's reading is also a real reading of the word. Most entries are tokenizer mistakes and the site is right. Your job is to find the ones where the site is wrong.

For every entry of the list:
1. Read the whole sentence (the flagged group is inside 【 】). If you need more context, open the file and id given on the first line.
2. Decide which reading is right in this sentence: think about the meaning (今日 きょう／こんにち, 一日 いちにち／ついたち, 方 かた／ほう, 上手 じょうず／うわて, 人気 にんき／ひとけ, 生物 せいぶつ／なまもの, 市場 いちば／しじょう, 大事 だいじ／おおごと, 開く あく／ひらく, 辛い からい／つらい, 行った いった／おこなった, 通る／通う, 入る はいる／いる, 空く あく／すく, 汚れ, 後 あと／のち／ご, 間 あいだ／ま／かん, 家 いえ／うち／や／け, 日 ひ／にち／か, 分 ふん／ぶん／ぷん, 中 なか／ちゅう／じゅう, 他 ほか／た, 私, 明日, 昨日, 何, 風, 本), the word boundaries (the tokenizer often splits a compound or a name wrongly), and sound changes after numbers.
3. Also check that the reading sits on the right characters (okurigana outside the braces, the reading of each group belongs to that group only).
4. Report only the entries where the site's reading is wrong or doubtful. Where both readings are possible and the site's choice is the more natural one, report nothing.

While you read each sentence, also report any other error you notice in it (grammar, unnatural wording, another wrong reading).
