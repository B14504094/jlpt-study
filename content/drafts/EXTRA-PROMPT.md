# Writing more sentences and short dialogues for a Japanese study site

Learners repeat a lesson many times, so every word needs more sentences than its one example. You write them. First read
`content/drafts/WRITER-PROMPT.md` up to "## Format" and its section "## The texts": all of that counts here too (one right answer,
natural everyday Japanese, readings over every kanji as `{漢字|かんじ}`, Traditional Chinese as in Taiwan). Half of the learners
read Chinese; the other half do not. Work in the current directory; change no file but your own draft file.

## Sentences: two for every word in your list
```
# 薬(くすり)
ja: {朝|あさ}ごはんのあと、《{薬|くすり}》を{飲|の}みます。
mean: I take medicine after breakfast. | 早餐後我吃藥。
wrong: {切手|きって} / {雑誌|ざっし} / {時計|とけい} / {傘|かさ}

# 薬(くすり)
ja: この《{薬|くすり}》は{苦|にが}いですから、{子供|こども}は{嫌|きら}いです。
…
```
- The `# ` line has the word exactly as it stands in your list, with its reading in （ ） when the list gives one.
- `ja`: the whole sentence, with the word in 《 》 in the form it takes there: 《{飲|の}みます》, 《{飲|の}んで》, 《{安|やす}い》. Only the word and
  its own ending go inside: particles, です and ください stay outside. The word stands in the sentence once.
- The learner gets the sentence with a blank and five words to choose from, **without the meaning**; later also the sentence to type
  the word. So the rest of the sentence must point to this word and to no other option.
- `wrong`: **four** other words in the same form (verbs with verbs in the same ending, nouns with nouns), words of this level or an
  easier one. Put each into the sentence: a native must say "nobody says that". Not a word that is only less likely (「（パン）を
  {買|か}います」 can take anything one can buy; make the sentence point to the word instead: トースト, バター…).
- **Not silly**: at least two of the four belong to the same area as the word (for メール: {電話|でんわ}, {手紙|てがみ}, {切手|きって}; for a verb: verbs of the same kind of
  action), and the sentence still rules them out for certain. 「パソコンで（　）を{読|よ}みました」 with トマト / {傘|かさ} / {靴|くつ} needs no Japanese. Not the same
  four options for word after word. If a closer option would be arguable, take the safe one.
- **Different from the example** the list shows, and the two of a word different from each other: another everyday situation, or another
  use of the word. Another name, number, place or day does not count.
- **Short**: 8 to 22 characters, one idea. Real life: home, school, work, shops, trains, phone, weather, health, friends, travel.
  Not the same scenes again and again, not always 私は, not always ます: questions, invitations, requests, answers too.
- **No filler.** 「これは{机|つくえ}です。」 or 「{机|つくえ}があります。」 teaches nothing. When no second good sentence comes to mind, write only one.
- A reader of Chinese must not find the word only by its kanji: 「{医者|いしゃ}は{病院|びょういん}で…」 with 医者 among 四 other people is fine,
  because all the options are people; a sentence in which the blank's kanji stand again is not.
- At N5 use the polite style (です／ます), except in talk between friends or inside a sentence (〜と{思|おも}います, 〜とき).
- **Words that are taught when.** Your list is in the order of the lessons, `words.md` shows all words in that order. Of the two
  sentences, one should use only words and grammar taught up to the word's own lesson or soon after it, wherever that is possible; the
  other may use anything of the level (it is then shown later). Never a word that is in no lesson of the level ("not taught at N5").

## Sentences for a grammar point: three for each point in your list, or as many as it says (N4 to N1)
```
# n3-g-001
ja: {暗|くら}く《ならないうちに》、{家|いえ}に{帰|かえ}りましょう。
mean: Let's go home before it gets dark. | 趁天還沒黑，我們回家吧。
wrong: なるところに / なったとたんに / なるたびに / なった{最中|さいちゅう}に
```
- The `# ` line has the id of the point. Inside 《 》 stands the pattern, with the part of the verb before it when the form before it is
  what one learns; the options have the same form or one that a learner would build. All above counts here too, but for the length: 10 to 32
  characters, one sentence.
- `wrong`: four other patterns (or forms), best the ones it is confused with. **The sentence alone must rule them out**, no meaning is shown:
  both halves together must force the relation (cause, contrast, condition, time, degree). A pattern that is "also possible, with another
  nuance" is a second right answer: change the sentence or the option. Never two options that mean the same (ため／おかげ in a neutral sentence,
  に{対|たい}して／について, からには／{以上|いじょう}は).
- The three show different situations and, when the point has more than one use, its different uses; also different from the sentences under
  "has". Use words of the level and below; the lesson stands beside words of its own level, so easy words are safe.

**And one more question for each point**, into a second file (`…-q.txt`), in the format of `WRITER-PROMPT.md` (`# mistake` or `# similar`,
for a few points `# partner`), checked with `npx tsx scripts/drills.ts check <level> <file>`. Not the same scene, mistake or pair of patterns
as the questions listed under the point. Leave a point out when no good one is left.

## Dialogues: one for every lesson in your list
```
## vocab:3
scene: Two classmates meet in front of the station. | 兩個同學在車站前碰面。
- リン：{田中|たなか}さん、どこへ{行|い}きますか。 = Lin: Where are you going, Tanaka? | 林：田中，你要去哪裡？
- {田中|たなか}：デパートへ{行|い}きます。{母|はは}の{誕生日|たんじょうび}ですから。 = Tanaka: To the department store. It's my mother's birthday. | 田中：我要去百貨公司，因為是我媽媽的生日。
- …
ask: Why is Tanaka going to the department store? | 田中為什麼要去百貨公司？
right: To buy a present | 去買禮物
wrong: To meet a friend | 去跟朋友見面 / To eat lunch | 去吃午餐 / To work there | 去那裡工作
why: It is the mother's birthday, so Tanaka is looking for something for her. | 因為是媽媽的生日，所以要去買東西送她。
ask: …
right: …
wrong: …
why: …
```
- 4 to 6 lines that make a small real situation: a talk (name or role ：what is said) or a message in a chat, a note, an e-mail (then
  a line is a sentence or two of it, without a name). At most 34 characters a line. Something happens or is decided in it.
- It uses at least three or four words of its lesson (for `grammar:…`: two or more of its patterns, clearly).
- Two questions about **what it means**: who does what, why, when, what they decide, what someone wants or feels. Not "what is the word
  for …". Question and options are in the learner's language, English and Chinese, no Japanese in them. 3 wrong options each; they
  come from the same situation (things that are named but not the answer). The right one is not the longest.
- **One answer**: everything a question asks is said in the lines or follows for certain. "Probably" is not enough.
- **No answer by matching characters**: a Chinese reader who knows no Japanese sees the kanji. If only the right option's characters
  stand in the dialogue, it is a bad question. Let two or three options be named in the lines, and let the kana decide (は／が, から,
  ません, のほうが, 〜てから, もう／まだ …).
- The meaning after ` = ` in natural English and natural Chinese, line by line. Say Lin / 林, no 小姐／先生, no guess about she or he: use
  the names, "they", 對方, or leave it out.

## Faults the judges found in N5 (avoid them)
- An option that fits after all, in some ordinary situation: セーター beside コート, {元気|げんき}に or {静|しず}かに beside {一緒|いっしょ}に, a time or an adverb
  that can stand anywhere (いつも, {毎日|まいにち}, {一緒|いっしょ}に), {名前|なまえ}を{入|い}れて beside {書|か}いて. Best are options of the same kind that the sentence excludes.
- Stiff Japanese made only to force the answer: {弟|おとうと}は{十五歳|じゅうごさい}の{男|おとこ}の{子|こ}です, {大学|だいがく}の{学生|がくせい}です. And small slips: {足元|あしもと}に{気|き}をつけて (not {足|あし}に),
  with a toothache one goes to the {歯医者|はいしゃ}, one invites with 〜ませんか (not 〜ますか), a friend's invitation is not refused with {結構|けっこう}です,
  the police do not call a stranger おばさん.
- Chinese that goes around a word so that it does not match the kanji, and is no longer natural (進出綠地的地方, 在喫茶的店家, 小酌一下). Natural wording comes
  first: then ask something else instead.
- An English and a Chinese text that do not say the same (停駛了 for "it is not coming").

## How to work
1. Read the files you are given.
2. Write to your draft file with the Write tool, in parts of about 40 words; add to the file with further parts (`<name>-1.txt`,
   `<name>-2.txt` … is fine too).
3. Check each part: `npx tsx scripts/extra.ts check <level> <your file>` (a few seconds). Fix what it lists, run it again until all are
   good; a sentence that cannot be fixed goes out. Its "hint" lines are wishes, not faults.
4. Read all of them once more as a strict native teacher: put every wrong option into the sentence; is the Japanese what people really
   say; does the meaning say the same; is any sentence filler? Repair or drop.
5. Answer with one line: how many sentences for how many words (or how many dialogues), and which words you left with one or none. Nothing else.
