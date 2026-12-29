# Progress

Last updated: 2026-12-06. **Phases 1–5 (N5, N4, N3, N2, N1) are live with every module** at https://b14504094.github.io/jlpt-study/ (repository: https://github.com/B14504094/jlpt-study): foundations (kana, pronunciation, sentence basics), kanji, vocabulary, grammar, conjugation, the core and expression topics, reading, listening, the JLPT guide, a timed mock exam (N4 adds 用法 usage items, N2 adds 語形成 word formation) and the study path. All five levels are done; what is left is native review (see "For native review" under each phase).

## THE な LABELS (received 2026-12-30, after f26d27d2 went live)

Verbatim, from the user. **Where to continue is in "State" right below the request.**

> Yes, check the な labels the same way. Two parts.
>
> PART 1: RAW CODE ON THE SCREEN
> In Chinese explanations, furigana is only drawn inside 「」 (withJapanese in src/components/Loc.tsx). Outside it, the learner sees the code, for example 「山田先去{二階|にかい}，那裡是旅遊書。」. Five texts have this:
> - extra/n5.json: n5-t-013, n5-t-022 (the Japanese word needs 「」)
> - drills/n3.json: n3-d-0352 ({接|せつ}), n3-d-0365 and n3-d-0384 ({形|けい}): these are Chinese words, so remove the furigana
> 1. Fix the five texts.
> 2. npm run validate fails when a Chinese text has {…|…} outside 「」, or when its 「」 are not in pairs.
> 3. If such a text ever gets through, the page shows the word without the code.
> 4. Add to the browser tests: no { or | from furigana is ever visible, also after an answer and under 「更多」.
>
> PART 2: THE な LABELS
> 1. Two judges read all 497 words labelled な adjective, with planted wrong ones. The question is: does a careful speaker say 「Xな＋noun」 with the meaning we teach?
> 2. Three results: な (keep), の (本当の, 永遠の: remove な and its table, and show 「後面接 の」), or neither (noun or adverb only: remove). When both な and の are normal, as in 別 or 特別, keep な and mention の.
> 3. Look carefully at these, which I doubt: 大人, たくさん, あまり, 本当, 黄色, 久しぶり, たいてい, いっぱい, なかなか, 寝坊, 反対, 秘密, 突然, あいにく, 高速, 永遠, たま, 冒険, 疑問, 共通, 不足, 不可, アウト, 不平, 同一, 最〜, ご苦労様, 謙遜, 広々, 同格, 無数, イコール, 人柄, 未定, よほど, 真実, 空腹, ぺこぺこ, 未練, 倹約, 粉々, びっしょり, 必然, 年長, ネガ, 感無量, 閉口, むら, 台無し. Do not remove one only because it is on my list.
> 4. Also look for the opposite: words that are な adjectives but have no label.
> 5. 同じ keeps its own explanation (同じ日, without な).
> 6. Check that no question, table, example or explanation uses a form that is now wrong, for example 本当な or 冒険な. Words that lose the label also leave the adjective drills.
> 7. npm run validate keeps the judged labels in place, as with する.
>
> RULES
> - Tag first, all tests pass, deploy, run the live smoke suite, roll back if it fails. Never force-push.
> - Keep all ids and everyone's saved progress working. Do not change the study buddy.
> - The offline copy stays under 10 MB. At most 2 subagents, on Sonnet. Update PROGRESS.md.
> - Final report: short, plain words. List the words that lost な, those that now say の, those that gained な, and any on which the judges did not agree.

### State

Tag `before-na-labels` = f26d27d2 (live). Judging files: `.judge/p9/` (not in git).

- [x] Part 1: texts, validate (`quoteProblems`, every JSON of src/data and the Chinese interface texts), display (`withJapanese` leaves
  the code out), browser tests (`noCode` in e2e/test.ts watches every page of every test; e2e/raw-code.spec.ts)
- [x] Part 2: judged, applied, checked. Rules for judges: `scripts/judge/PROMPT-LABELS.md` (files `na-N.txt`). Lists `na`, `naNo` (both), `no`
  (only の) and `neither` in `content/vocab/labels.json`: **every** word with a な or の label must stand in one of them (also the old
  words), or validate fails. な 497 → 418 words: 76 now say 「後面接「の」」, 19 say nothing, 16 gained な, 64 mention both. 180 plain nouns
  lost the dictionary's の label, which now tells the learner something.
  - 1,119 lines read by two judges (41 planted, 39 caught by both, 割引 by none, 真珠 by one), then 88 hard ones by two more with two yes/no
    questions; the majority of the four decides. 2:2, decided by hand: 空腹 and 早口, 不評 (の), フリー and ふわふわ (な and の), 安静 (な), 寝坊 (neither).
  - The words that keep な and also take の stay in the adjective drills (`drillable`); 楽しみ, クラシック, 密, 安静, にわか are な but not drilled.
  - 確か, 高度, 感心, いたずら, おしゃべり: the meaning for their な use added. `n5-t-022` question 1 rewritten: a reader of Chinese could
    answer the old one from the kanji alone.
- [x] Live as 2206b7f2, live smoke suite 58 of 58 (2026-12-30). The full check found one more place with the code: the names of tables,
  which only a screen reader reads (`SideScroll` strips it now).
- [x] Report

## NINE FIXES (received 2026-12-29, after 70a7a33 went live)

Verbatim, from the user. **Where to continue is in "State" right below the request.**

> Fix these 9 things, in order. All were found by testing the live version 70a7a33. Reproduce each one first, then fix the cause everywhere, not only in my examples.
>
> 1. TYPED READINGS: RIGHT ANSWERS MARKED WRONG
> In kanji lessons 「輸入讀音」 shows a word without its meaning and accepts only one reading: 後 wants あと and refuses ご; 下 refuses しも; 〜人 wants にん and refuses じん. Also 上, 空, 角, 方, 音, 開く, 一日, 表, 種, 分 and more (109 pairs in all levels).
> - Always show the meaning under the word, as in the word lessons.
> - When another reading fits the meaning shown, accept it: 他 た／ほか, 数 かず／すう, 末 すえ／まつ, 球 たま／きゅう, 〜所 しょ／じょ, 紅葉 こうよう／もみじ. Go through all pairs with the two judges.
> - When the reading typed belongs to the same word with another meaning, do not count it as wrong. Say 「這個讀法也存在，但這裡是『…』的意思，再試一次」 and let the learner try again. In test mode the meaning must make the answer clear.
> - Add a test over every word with more than one reading.
>
> 2. WRONG READINGS OF WORD PARTS
> - 〜沿い is taught, asked and recorded as そい. After a noun it is ぞい, as in its own example 川沿い. Correct the word, its questions and its recording.
> - 〜ころ (N5): its example is 六時ごろ. Teach 〜ごろ／〜ころ, and accept both.
> - 〜ぽい (N2): teach it as 〜っぽい.
> - Compare every word that starts or ends with 〜 with the reading in its own example, and add that as a check to npm run validate. Changes of sound after numbers (〜歩 ほ／ぽ) are fine, but the card should mention them.
>
> 3. SEARCH
> - Results with the same score are sorted by id, so N1 comes before N5 (matches() in src/lib/search.ts). Sort by the best match, then the easier level, then the lesson.
> - An exact meaning comes before a part of a longer one, also across the sections: 吃 → 食べる first, 因為 → から／ので first, 學校 → 学校 before スクール, water → 水 before 水分, きのう → 昨日 before 機能.
> - Forms of verbs and adjectives find the word: たべます, 食べました, 行って, たかくない, also in romaji. Say which form it is.
>
> 4. OFFLINE ON THE FIRST VISIT
> Open the site for the first time, tap 「下載所有級別供離線使用」, wait for 「所有級別都已存到這台裝置」, then go offline: every lesson says 「無法載入內容」 until the site is reloaded. The service worker does not control the page that installed it. Make it work without a reload, and show 「已存到」 only when it is true. Updates must still wait for the learner. Test exactly this in the browser.
>
> 5. DOUBLE TAP
> A quick second tap on 「下一題」 can land on an answer of the next question and count as wrong. Ignore taps on answers for about 300 ms after a new question appears, for all question kinds. Fast keyboard use stays possible.
>
> 6. LESSON NOT FINISHED YET
> After one round of a word lesson with 100 %, the page says only 「練習完成」, but the lesson is at 13 / 17 and Home shows it again. When words or points are left, say 「這一課還有 4 個還沒練到」 and make 「再練一輪」 the main button. When the lesson is finished, say so, and the main button goes to the next step.
>
> 7. WRONG WORD LABELS
> - Not 「する」 verbs: 科学, 定年, 殺人, 共和, 究極, 製鉄, 妥当. Remove the label and their verb tables. Check 在庫 and every other する noun against a current JMdict (check its licence first).
> - 避ける (さける and よける) is only 他動詞. 向く is only 自動詞. Check the other verbs that have both labels.
>
> 8. LONG MISTAKES LIST
> With 1,200 mistakes the page draws all of them (47,000 elements, 7 s on a slow phone). Show the 30 newest and a button for 30 more. Nothing is deleted.
>
> 9. EMPTY EXERCISE
> With 「只有 JLPT 題型」 and every kind switched off, a lesson says 「這裡還沒有可以練習的內容」. Say that the question types are switched off, with a link to Settings.
>
> RULES
> - Tag first. Put 1 and 2 live together, then 3 to 9. All tests pass, run the live smoke suite each time, roll back if it fails. Never force-push.
> - New or changed text goes through the two judges with planted bad items. New recordings go through scripts/audio/melody.py.
> - Keep all ids and everyone's saved progress working. An answer that was wrongly counted as a mistake may stay in the list. Do not change the study buddy.
> - The offline copy stays under 10 MB.
> - 360x640 and 1452x900, light and dark, Chinese and English.
> - At most 2 subagents, on Sonnet. Commit often and update PROGRESS.md. If tokens run out, nothing half-finished may be live.
> - Final report: short, plain words. For each of the 9: what was wrong, what is fixed, and how you tested it. List how many readings are now accepted, and anything left out.

**State**

- [x] Tag `before-nine-fixes` = `70a7a33a` (the version before).
- [x] 1 typed readings, 2 word parts: made, judged and tested (full check: 1,552 unit, 610 browser, `audit:taught`; offline copy 8.2 MB). Two
  browser tests and one unit test only failed while a game was running, and passed alone.
  - `content/vocab/typed.json`: for 917 words `also` (281 more readings that are right with the meaning shown) and `others` (1,154 readings of
    the same characters as another word: a second try, never a mistake). `content/kanji/alone.json`: 171 readings of 155 kanji standing
    alone. `content/vocab/after.json`: 18 words with sounds that change after numbers or in a word (the line on the card).
  - `also` + the older `content/vocab/readings.json` (112) = 393 other readings accepted for words, and 171 for single kanji.
  - To judge a new pair: `scripts/judge/PROMPT-TYPED.md`; `npm run validate` says which are missing. Unit `tests/word-readings.test.ts` goes
    over every word with more than one reading; browser `e2e/typed-readings.spec.ts`.
  - `scripts/lib/exampleReading.ts` compares every 〜 word with the reading in its own example (part of `npm run validate`).
- [x] 1 and 2 live as `6df49aa6` (live smoke suite 58 of 58).
- [x] 3 to 9 made and tested on the branch `nine-fixes`, on top of the live version (tag `before-nine-fixes-2` = `6df49aa6`):
  - 3 search: `src/lib/search.ts` (`byBest`: match, easier level, lesson; exact meaning before a part) and `src/lib/findForm.ts` (which form of
    which word was typed). Unit `tests/search-index.test.ts`, browser `e2e/search-order.spec.ts`.
  - 4 offline: `src/lib/appCopy.ts`, `clientsClaim` in `vite.config.ts`: the service worker takes over the page that installed it. A new version
    still waits. 「已存到」 only once the page itself is served from the copy. Unit `tests/app-copy.test.ts`, browser `e2e/first-visit.spec.ts`.
  - 5 double tap: `src/components/tapGuard.ts` (300 ms, by CSS; keys are not touched). A browser test that taps by coordinates waits with
    `ready(page)` (`e2e/taps.ts`). Browser `e2e/double-tap.spec.ts`.
  - 6 the end of a lesson: `lesson` of `Session`, `lessonLeft` in `src/lib/path.ts`. Unit `tests/lesson-end.test.ts` (every sampled lesson is
    finished within three rounds), browser `e2e/lesson-end.spec.ts`.
  - 7 labels: JMdict itself (also the one of 2026-12-28) marks 科学, 殺人, 究極 and the others as する verbs, so a comparison finds nothing: two
    judges read all 1,473 する nouns and all 237 verbs with both labels (60 + 36 control rows; `scripts/judge/PROMPT-LABELS.md`). A noun keeps
    する only when both accept it: 109 lost it. 51 verbs are only 自動詞, 57 only 他動詞; where the judges differ, both labels stay.
    Decisions: `content/vocab/labels.json`; the import and `npm run data:class` apply it, `npm run validate` checks it. Unit
    `tests/word-labels.test.ts`. Not checked: the な label (`NOT_INFLECTED` in `src/lib/conjDrill.ts` still keeps 22 words out of the drills).
  - 8 mistakes list: 30 newest and 「再顯示 30 個」 (1,200 mistakes: 1,511 elements, not 52,210). Browser `e2e/mistakes-list.spec.ts`.
  - 9 empty exercise: `src/components/NoQuestions.tsx`. Browser in `e2e/lesson-end.spec.ts`.
- [x] 3 to 9 live as `f26d27d2`; the live smoke suite passed. The branch `nine-fixes` is merged and gone.
- [x] Report

## EVERY LESSON EXERCISE STARTED WITH THE SAME QUESTIONS (received 2026-12-29)

Verbatim, from the user. **Where to continue is in "State" right below the request.**

> A bug: whichever lesson exercise I open, it looks like the same exercise. The practice of every lesson starts with up to 3 due cards from other lessons (src/pages/lead.ts, src/pages/Practice.tsx). With only a few cards due, they are the same in every lesson until they are answered. Test: a learner with 3 due cards opens ten lessons one after the other, looks, and goes back. All ten start with おはよう, こんにちは or こんばんは.
>
> 1. A lesson exercise always starts with its own questions, at least the first 4. The due cards come later, spread through the exercise, never two in a row and never last. They keep the label 「複習」.
> 2. A due card that was already shown in one lesson exercise today is not put into another lesson's exercise that day, even if it was not answered. If no other card is due, the exercise has none. The daily review still asks it.
> 3. Opening an exercise, leaving, and opening another one must show different first questions. Opening the same lesson again also starts with a different question when the lesson has enough.
> 4. Check the other places for the same problem: path reviews, topic exercises, verb forms, the custom quiz, 「再練習一次」 and going on to the next step. No two different exercises may start with the same question because of due cards or mistakes.
> 5. Reloading in the middle of an exercise still keeps the same questions in the same order. Finishing a lesson does not change. Nobody loses cards, dates or mistakes.
>
> Tests: learners with 0, 1, 3, 10 and 300 due cards, both reader versions. Each opens 10 lessons in a row without answering, then again while answering. Compare the first 4 questions of all of them. Add this as a browser test. Run the 90-day memory simulation again: the result must stay close to 81.7 %.
>
> Rules: tag first, all tests pass, deploy, run the live smoke suite, roll back if it fails. Never force-push. Keep all ids and saved progress working. Do not change the study buddy. At most 1 subagent, on Sonnet. Report in short, plain words, with the first question of 10 lessons before and after.

**State**

- [x] Live 2026-12-29 as `70a7a33a`, live suite passed (58); tag `before-due-later` = `e33035c5` (the version before). Full check passed (1,542 unit, 606 browser; offline copy 8.39 MB).
- How it works: `src/lib/opening.ts` (first question, places of the due cards, which cards a lesson may have) and `src/store/opened.ts`
  (`jlpt.opened.v1` in this browser: the last 100 first questions, and what the lessons showed today). It is not part of the saved progress.
  - Lessons: four own questions first, then up to three due cards, never two in a row, never last, not inside a talk. A short lesson has fewer.
  - Whatever a lesson showed today, due or not, answered or not, is not a due card of another lesson that day (a word that was wrong in lesson
    3 is due at once and came back in lesson 4). The daily review still has it.
  - Lessons, topics, verb forms, mistakes and the daily review do not begin with what an exercise began with lately (`newStart`).
  - Path reviews begin with a question of their own, never of the level below; what they began with before is kept with the review for a reload.
  - New custom quizzes (`newQuiz` in `quizDeck.ts`): mistakes and due cards do not come first (`pl=1` in the address). Old links and saved
    quizzes keep their order.
  - `useLoad` no longer shows, for one moment, what was loaded for the page before; going straight from one lesson to another keeps nothing.
- Simulation (`npm run simulate:reviews`): 81.7 % as before (1,544 of 1,890 cards, it was 1,545).
- Tests: `tests/opening.test.ts` (every lesson of every level), `e2e/openings.spec.ts` (0, 1, 3, 10, 300 due cards, both readers).

## MELODY OF SINGLE WORDS, MORE GRAMMAR (received 2026-12-28 08:40)

Verbatim, from the user. **Where to continue is in "State" right below the request.**

> Two parts, in order. Put each one live before you start the next.
>
> PART 1: SINGLE WORDS WITH THE WRONG MELODY
> Many words recorded on their own do not follow their pitch accent, although the accent we gave the engine is right. Measured with Praat: 駅, 秋, 席, 元気, 天気, 電気, 荷物, 誰か, カフェ, バイク and テープ must start high and fall, but they rise. In N3 also 息, 涙, 選手, 歌手, 解く, 文句, キャンプ, スープ. About 1 in 10 of the words that should fall after the first mora is wrong. The same words inside sentences are right, and so are the words of the pitch chapter.
> 1. Find out why. Look first at the pitch of each mora that the engine returns for a word on its own.
> 2. Write a check that measures the finished sound (Praat or pyworld), not only the settings: does the pitch fall after the right mora, and nowhere else? A flat word must not fall. Take care with voiceless vowels, creaky endings and pitch read one octave too high or low.
> 3. Test the check first on 30 words that are surely right and 30 that are surely wrong. It must tell them apart.
> 4. Run it on every single word of all five levels, and on very short lines (one word, or an answer such as 「はい」). Then on 500 sentences and listening lines from all levels.
> 5. Repair what is wrong in the way that sounds most natural: correct the pitch of the morae in the query, or take the melody the word has inside a sentence. Change the voice only if nothing else works. Do not touch files that are right.
> 6. Give repaired files a new name through src/data/retakes.json, so no phone keeps the old sound. Remove the old files. The site stays under 500 MB.
> 7. Measure again. Fewer than 1 in 100 single words may be wrong, and none in N5 and N4. List what you could not repair.
> 8. Add the check to scripts/audio/README.md, so new recordings always go through it.
>
> PART 2: THE GRAMMAR THAT IS STILL MISSING
> Add these to a fitting existing lesson, the same way as last time: explanation, comparison with Chinese where Chinese misleads, two or three examples with recordings, enough questions, and a small 「新」. If one is already taught under another spelling, leave it and tell me.
> - N3: 〜とは限らない.
> - N2: 〜も〜ば〜も, 〜た上で.
> - N1: 〜を機に (compare with をきっかけに and を契機に), 〜あっての, 〜放題, 〜てみせる, 〜ぐるみ, 〜て久しい, 〜もそこそこに, 〜を押して, 〜かいがある／〜かいもなく, 〜まくる, 〜たまでだ.
> Add them to content/grammar/checklist.json, together with the "few more" from your last report. No lesson may become much longer than the others; if one does, move a point to a neighbouring lesson.
>
> RULES
> - All new text and questions go through the two judges with planted bad items. Exactly one right answer. npm run audit:taught stays at zero.
> - Finished lessons stay finished. Keep all ids and everyone's saved progress working. Do not change the study buddy.
> - The offline copy stays under 10 MB.
> - Tag before each part. All tests pass, deploy, run the live smoke suite, roll back if it fails. Never force-push.
> - At most 2 subagents, on Sonnet. Commit often and update PROGRESS.md. If tokens run out, nothing half-finished may be live.
> - Final report: short, plain words. How many words were wrong before and after, the cause, where each grammar point went, and 10 repaired words with links so I can listen.

**State**

- [x] Part 1 (tag `before-melody`): live 2026-12-28 as `f5acb909`; full check (1,478 unit, 588 browser) and live suite passed.
  - Cause: the narrator's voice (10003) is not sure whether the last vowel before a silence has a voice, and the engine then returns the
    average of a pitch and 0 (駅 キ 4.0, 荷物 ツ 0.4). No voice is that low: it squeaks up or disappears, and only the rising part is left.
  - Check: `scripts/audio/melody.py` (rules, proof and repair in `scripts/audio/README.md`, "The melody"). 30 of 30 right words pass, 30 of
    30 wrong ones are found; of 123 words labelled blind from their curves 91 of 95 right ones pass and 26 of 28 wrong ones are found.
  - Before: 1,568 of 9,813 single words wrong (N5 161, N4 136, N3 404, N2 353, N1 514), 2 very short lines, 215 of 16,453 longer lines.
    After: 0 words, 0 short lines, 2 longer lines (N1 「3、ありがとうございます。では、本日ご契約…」, N3 「大学生のうちに、車の免許を取りたいです。」).
  - Repaired: `content/audio/melodies.json` names the melody of each (mostly the one it has before 「が」), `src/data/retakes.json` gives it a new
    file name. The site gets that list in a packed form (`virtual:retakes`, 11 kB).
  - A grammar page no longer loads the outlines of other levels for its links to similar grammar (`near` in the lesson files): the N1 page
    that the tests measure went from 1.86 to 1.55 MB, which leaves room for part 2.
- [x] Part 2 (tag `before-more-grammar` = `f5acb909`): live 2026-12-28 as `e33035c5`, live suite passed; full check passed (1,516 unit, 591 browser; offline copy 8.39 MB, recordings 377 MB).
  - 17 new points. N3: 〜とは限らない (`n3-g-120`, lesson 10). N2: 〜も〜ば〜も (`n2-g-141`, lesson 4), 〜た上で (`n2-g-142`, lesson 8).
    N1: 〜もそこそこに (`n1-g-133`, 1), 〜て久しい (134, 2), 〜あっての (135, 3), ただ〜のみ (136, 4), 〜ところを（本来なら） (137, 6),
    〜にかこつけて (138, 7), 〜ぐるみ (139, 8), 〜を兼ねて (140, 8), 〜を押して (141, 10), 〜てみせる (142, 13), 〜放題 (143, 14),
    〜かいがある／〜かいもなく (144, 15), 〜を機に (145, 16), 〜まくる (146, 17). No lesson has more than 9 points, as before.
  - Taught already: 〜たまでだ = `n2-g-097` 〜までだ／〜までのことだ (N2 lesson 13, its use after the た-form). In the checklist as 〜たまでです.
  - Saved progress: version 10 (`migrateMorePoints`), paths and old lesson contents under "9" in `content/path/before.json`.
  - Two judges read about 170 questions and 224 texts with planted bad ones (all planted texts found); 5 exercises and 9 texts were changed
    and judged again. A question of `n2-g-125` used 〜てみせる before it is taught and was rewritten.
  - 68 new sentences recorded: none has a wrong melody. All 9,867 words and very short lines measured again: 0 wrong.

## CALM REVIEWS, SOUND, LEVEL BELOW, GRAMMAR, SMALL THINGS (received 2026-12-28 01:05, night; the user is asleep)

Verbatim, from the user. **Where to continue is in "State" right below the request.**

> Five parts. I am asleep, so do not stop to ask me anything. Do them in order, put each one live, then start the next without waiting. If a part is already done or started, do not do it twice. If something is unclear, choose the safer way and write it in the report. At most 2 subagents, on Sonnet.
>
> PART 1: CALM REVIEWS
> Now Home says 「333 個該複習了」, the review page says 「今天有 333 張卡片待複習」, and the tabs show 99+. A learner with 21 new cards a day can never clear that.
> 1. Never show how many reviews or mistakes are waiting: not on Home, the review page, the mistakes button or the tabs. A tab shows only a small dot when there is something.
> 2. Home says 「今日複習」 with its button. One round of 20 is enough for a day. Then: 「今天的複習完成了」, with a quiet 「再複習一輪」. Home stays quiet about reviews until tomorrow. In Settings, the size of the daily round: 20 (default), 30 or 40.
> 3. Choose the 20 well: forgotten ones first, then those most likely to be forgotten soon (how late compared with their interval), not simply the oldest. All levels mixed.
> 4. A right answer that comes late counts for the days that really passed, so its next interval is longer.
> 5. Lesson practice starts with 3 due cards from earlier lessons, multiple choice only, with a small label 「複習」. They come on top of the lesson's own questions and do not change when the lesson is finished. None if nothing is due.
> 6. Nobody loses cards, dates or mistakes.
>
> PART 2: NATURAL AND ACCURATE SOUND
> A. Better device voice, first and quickly (src/lib/speech.ts):
> 1. Rank the Japanese voices instead of taking the first offline one: natural and online voices first (names with Natural, Online, Google, Siri, Enhanced, Premium), old offline ones last. If an online voice fails or there is no network, use the offline one.
> 2. In conversations use a real male and a real female voice when the device has both. With only one voice, change the pitch only a little (0.85 to 1.15), never 0.6 or 1.5.
> 3. The voice must read what our furigana says. Where a kanji word can be read in more than one way (今日, 行って, 一日, 辛い, 方, 人気, 上手, 何), send that word in kana.
> 4. Settings: a list to choose the voice, with 「測試語音」.
> B. Recorded audio with VOICEVOX:
> 1. You may download the VOICEVOX engine for Windows, only from the official VOICEVOX releases on GitHub, and run it on this PC, outside the repo. Nothing else gets installed without need. If it does not work here, stop B, keep A, and tell me.
> 2. Before choosing voices, read the VOICEVOX terms and the terms of each voice on their official pages. Use only voices that allow a free public website with a credit. Choose calm, clear adult voices, not cartoon ones: one narrator, two women, two men. Put the credits and links on the About page.
> 3. Accuracy: compare the reading the engine returns with our own furigana for every line, and correct it with its kana notation when they differ. Check the pitch accent of words with an open accent dictionary (check its licence first), above all pairs like 箸／橋 and 雨／飴. Keep the corrections in a file. Questions end with a rising tone. Normal speed for N3 to N1, a little slower for N5 and N4, never dragged.
> 4. Order: N5 and N4 listening and mocks; N5 and N4 words; N5 and N4 example sentences; then the same for N3, N2 and N1 if there is time. One script makes only the missing or changed files, so it can run again after new content.
> 5. Files: small mono MP3, one per line or word, with names that change only when the text changes, so each file is committed once. The whole site stays under 500 MB. Audio is not part of the 10 MB offline copy: a file loads when it is needed and is kept after it was played once. The next line of a conversation loads ahead, so there is no gap.
> 6. With a recording the site uses it; without one it uses the device voice from A. Listening now also works on devices without a Japanese voice. The speed buttons keep the pitch natural.
> 7. Listen check: turn at least 200 files back into text with a free offline speech recogniser, compare with our readings, and fix what differs. List for me 10 files to listen to myself, from easy to hard.
>
> PART 3: THE LEVEL BELOW COMES BACK
> 1. In N4, N3, N2 and N1, about a quarter of every review step on the path asks about the level below: words, grammar and kanji mixed, due or wrong ones first. In all levels, due cards also come before other questions there. A review is not longer than before.
> 2. Someone who started at a higher level has no history below it. Give them the most common words and grammar of the level below.
> 3. The checkpoint of each level gets a few questions from the level below too. Its pass mark stays the same.
> 4. Mark these questions with a small level label, for example 「N5」.
> 5. A wrong answer goes to the mistakes list and the normal reviews. It does not reopen a finished step.
> 6. The Chinese-reader version never gets kanji questions that it hides.
>
> PART 4: MISSING GRAMMAR
> Add these points to a fitting existing lesson. Each gets the usual explanation, a comparison with Chinese where Chinese misleads, two or three examples, audio, and enough questions that the lesson still lasts at least 5 rounds.
> - N5: 〜たほうがいい／〜ないほうがいい, basic advice only, after the た and ない forms. The N4 point stays and becomes the deeper one (when it sounds too strong, 〜たらどうですか).
> - N5: どうやって, in the question word chapter about how and why. Now it is only in N4.
> - N3: 〜ごとに (compare with おきに and たびに), 〜てごらん, 〜に見える.
> - N2: 〜末に (compare with あげく), 〜のもとで, 〜だけましだ, 〜てまで.
> - N1: 〜ようにも〜ない, 〜はいざ知らず.
> If one is already taught under another spelling, leave it and tell me. A finished lesson stays finished; the new point shows a small 「新」. Then keep a checklist of the common grammar of each level in content/, and let npm run validate fail if a pattern on it is not taught in that level or below.
>
> PART 5: SMALL THINGS
> 1. Result page: the percentage counts only answered questions. Skipped ones are shown next to it, not as wrong. If fewer than 5 were answered, show no percentage.
> 2. Home: hide 「再學幾天就能估算」 until there is a real estimate. The JLPT date stays.
>
> QUALITY AND TESTS
> - All new text and questions go through the two judges with planted bad items. Exactly one right answer. Only words and grammar taught by then: npm run audit:taught stays at zero.
> - Simulate 90 days: 21 new cards a day, one review round and 3 lessons a day. Compare how much is remembered before and after Part 1, and put both numbers in the report. It must be clearly better.
> - Sound tests: recording present, recording missing, no Japanese voice, offline after one play, a slow phone, leaving the page while it plays, iPhone (sound only after a tap).
> - Test learners: brand new; half through N5 with 333 cards due; finished N5 and now in N4; placed into N4 or N3 with no history below; both reader versions; an old save in the middle of a review.
> - The offline copy without audio stays under 10 MB (it is 9.9 now), so first save space somewhere without removing content.
> - 360x640 and 1452x900, light and dark, Chinese and English: no split words, no sideways scroll, nothing moves on Home while it loads.
>
> RULES
> - Tag before each part. All tests pass, deploy, run the live smoke suite once per part, roll back if it fails. If a part fails twice, roll it back, note why and go on. Never force-push.
> - Keep all ids and everyone's saved progress working. Do not change the study buddy.
> - Commit often and update PROGRESS.md as you go. If tokens run out, nothing half-finished may be live, and PROGRESS.md must say exactly where to continue.
> - Final report: short, plain words. Give the two memory numbers, which voices were chosen and their terms, how many files were made and their size, how many readings had to be corrected, where each new grammar point went, and anything left out. Include phone screenshots of Home before and after the daily review.

**State**

- [x] Part 1 (tag `before-calm-reviews`). Live 2026-12-28 as `c2c7c8f`, live smoke suite passed
- [x] Part 2A (tag `before-device-voice`). Live 2026-12-28 as `06001fc`, 57 of 57 live tests pass
- [x] Part 2B (tag `before-recordings`): the player and all N5 and N4 recordings. Live 2026-12-28 as `bf09ae9`, 58 of 58 live tests pass. (`0274cd9` before it deployed too, but its live suite could not start: it looked for the recordings on disk.) Those of N3, N2 and N1 are made and go live with the next parts
- [x] Part 3 (tag `before-level-below`). Live 2026-12-28 as `e906c8c`, 58 of 58 live tests pass; see "Part 3, how it works"
- [x] Part 4 (tag `before-missing-grammar`), with all recordings of N3, N2 and N1. Live 2026-12-28 as `7edb92a`, 58 of 58 live tests pass; see "Part 4, how it works"
- [x] Part 5 (tag `before-small-things-2`): 1,476 unit tests and 582 browser tests pass. Live 2026-12-28 as `75af29c`, 58 of 58 live tests pass; see "Part 5, how it works"
- [x] Afterwards (tag `before-headings-2`): Chinese headings do not end a line inside a word. Its first deploy (`65b9d28`) had 57 of 58 live tests and was rolled back as `f8f050d` (58 of 58). The failure was an older weakness: a dictation whose recording cannot be had shows the word, the squares move down, and a tap on its way to them lands on the text. Now a tap on the text of a typed question opens its field (`src/components/questions.tsx`, `e2e/typing.spec.ts`). Goes live with this commit

**Part 1, how it works**

- `src/lib/srs.ts`: a late right answer grows from the days that really passed; `byNeed` = the order of a round (forgotten first, then lateness divided by interval + 3 days, levels mixed by chance); `DailyRound` = `progress.round` (day, answers in it, `done`), kept in the save and in exports, optional, so the save version stays 8. `useRound()` in `src/store/round.ts` is what Home, the tabs and the review page ask.
- The round is over when its session ends or all its cards were answered. One that was left goes on with the rest. Only answers on the review page count for it. Setting `roundSize` ('20', '30', '40').
- No page shows how many are waiting; the custom quiz does not say it beside 『我的錯題』 and 『待複習』 either.
- `src/pages/lead.ts` + `leadQuestion` (`src/lib/practiceSession.ts`): up to three due cards of other lessons, choices only, label `q.label`, (until 2026-12-29) at the start of word, grammar and kanji lessons (not conjugation lessons and topics: they are passed by score). They do not count for "enough right" at the end. The lesson never waits more than 3 s for them.
- `npm run simulate:reviews` (`scripts/lib/memoryModel.ts`, memory of the open FSRS-5 model): 21 new cards, 3 lessons and one round a day, 90 days, 1,890 cards: **75.2 % remembered before, 81.7 % now**. Most of it comes from the cards in the lessons.
- `scripts/vite-zod-slim.ts` leaves zod's JSON Schema output out of the build (18 kB of the main file).

**Part 2A, how it works**

- `src/lib/voices.ts` ranks the Japanese voices of the device (natural and online ones first, Apple's robots last) and casts them: a real man and a real woman when there are both, otherwise one voice with a pitch of 0.85 to 1.15. The voice chosen in Settings (`voice` in the settings of this device, not in exports) comes first.
- `src/lib/spoken.ts`: every speaker button and heard question passes its text **with furigana**; `spokenText` sends a word that can be read in more than one way (a list from our own sentences and the open dictionary UniDic), numbers with counters, and every word on its own in kana. `tests/speech.test.ts` fails when a new sentence brings a word with two readings that is not in the list.
- `src/lib/speech.ts`: an online voice that fails, or says nothing for 4 s, gives way to one on the device until the network comes back.
- `scripts/lib/spoken.ts` lists everything the site says (23,809 texts): for the test above and for the recordings of 2B.

**Part 2B, how it works**

- Voices: VOICEVOX Nemo (free for a public website with the credit 「VOICEVOX Nemo」; not for machine learning; https://voicevox.hiroshiba.jp/nemo/term/): narrator, words and sentences 女声4, women 女声1 and 女声3, men 男声2 and 男声1. Credit under every player, and on the About page with the links.
- `scripts/audio/README.md` says how to run it again after new content: `npm run audio:list` (every text and its file name), `readings.py` (how the engine reads it, compared with our furigana and with the accents of UniDic; writes `content/audio/corrections.json`), `record.py` (only the missing files), `hear.py` (turns recordings back into text with faster-whisper). The programs are outside the repo in `C:\Users\jacky\voicevox`.
- `audio/<last character>/<hash>.mp3`: 24 kHz mono 32 kbit/s. The name is a hash of the voice, the text and its reading (`src/lib/recordings.ts`), so there is no list to load: a file that is not there (404) gives way to the voice of the device. The deploy copies `audio/` into the site after the build; it is in no offline list and in no build.
- `src/lib/player.ts`: one `<audio>` element for everything, started by the first tap (iPhone); files are kept in the cache `jlpt-audio` after they were played once (4,000 at most); the speed buttons keep the pitch. `src/lib/speech.ts` asks for the recording first, 2.5 s at most when the device has a voice, and fetches two lines of a conversation ahead.
- Sound is there when there is a network or a Japanese voice on the device; with neither, heard questions are left out or written.
- `e2e/recordings.spec.ts`: recording there, missing, no voice, offline after one play, slow phone, leaving the page, first tap on an iPhone, speed. In WebKit on Windows files play only from their address, not from memory, so the player has both ways.

**Part 3, how it works**

- `src/lib/levelBelow.ts`: about a quarter of a review step of N4 to N1 (never more questions than before) asks words, grammar and kanji of the level below: due or once wrong ones first (`src/pages/reviewMix.ts`), then its most common words and its grammar for someone with no history there. Due cards of the level itself come first in all levels, N5 too.
- The checkpoint of N4 to N1 has 4 questions of the level below (a kanji reading, a word in a sentence, two of grammar) **in place of** 4 of its own, so its length and its pass mark are the same. Readers of Chinese never get a kanji question that is hidden for them.
- The label 「N5」 stands beside the kind of question (`QuestionLabel`). A wrong answer goes to the mistakes and the normal reviews; a finished step stays finished (`stepDays` in `src/lib/path.ts`).
- The level below is another file to load: a review waits 4 s for it at most (1.5 s without a network) and then starts without it.
- Tests: `tests/level-below.test.ts`, `e2e/level-below.spec.ts` (placed into N4, N3 and N1 without history, finished N5, both readers, a review that was running before the update).

**Part 4, how it works**

- New points: 〜たほうがいい／〜ないほうがいい (`n5-g-086`, N5 grammar 12; `n4-g-022` stays as 〜たほうがいい（言い方の強さ）), 〜ごとに (`n3-g-117`, N3 grammar 1), 〜てごらん (`n3-g-118`, N3 grammar 12), 〜に見える (`n3-g-119`, N3 grammar 16), 〜のもとで (`n2-g-139`, N2 grammar 10), 〜だけましだ (`n2-g-140`, N2 grammar 13); どうやって in the first part of `question-how` (N5), with two questions.
- Taught already, so nothing was added: 〜末に (`n2-g-132`), 〜てまで (in `n2-g-028` 〜まで（極端）, which got two more questions), 〜ようにも〜ない (`n1-g-114`), 〜はいざ知らず (`n1-g-039`, written いざしらず; the kanji spelling now stands in its formation).
- A finished lesson stays finished: the save version is 9 (`migrateNewPoints` in `src/data/movedIds.ts`, the lessons before it in `content/path/before.json`). `src/data/newPoints.ts` lists the new points: 「新」 on the step and on the point until it was learned.
- `content/grammar/checklist.json`: the common patterns of each level, each with the point or chapter that teaches it. `npm run validate` fails when one is not taught in its level or below (`scripts/lib/checklist.ts`, `tests/checklist.test.ts`). To add a pattern, write it there with the id of its point.
- `scripts/lib/taught.ts` knows the new points, so a sentence before them may not use them. One N5 sentence with 〜ごとに was changed for that (`n5-s-0308`).
- The offline copy is 9.3 MB (it was 9.9): the word lists of the conjugation drill repeat words of the lessons, so they are not saved twice; without a network the drill takes them from the lessons (`loadVerbs` in `src/data/packs.ts`).
- The recordings of N3, N2 and N1 come with this part: 26,320 files, 317 MB in all.
- Judged in five small rounds (`redop4` to `redop4e`); both judges found every planted mistake.
- Tests: `tests/moved-path.test.ts` (every place of every path, version 8 to 9), `e2e/new-points.spec.ts`.

**Part 5, how it works**

- `scoreOf` and `shownPercent` in `src/lib/path.ts`: a result counts what was answered, 「跳過 N 題」 stands next to it, and fewer than five answers get no percentage. The same for practice, reviews and custom quizzes (also their rows by source and type, the score in a shared link, and a timed quiz handed in early).
- A step of the path is still finished by the share of **all** its questions, so nobody finishes one by skipping; the text under a review step says so. The checkpoints, the kana test and the mock exams are tests: a blank answer counts as in the exam.
- The button after a quiz says what comes again: wrong ones, skipped ones, or both.
- Home (`EstimateLine`): without an estimate only the date of the next JLPT; `#/progress` still says when there will be one.
- Chinese headings (`h1` to `h3`) end a line after a mark or a space only (`src/index.css`; in Safari only those without Japanese): before, 20 lesson titles on Home were cut inside a word at 360 px (能|力、想法與打算). `e2e/chinese-headings.spec.ts`.
- Tests: `e2e/results.spec.ts`, `e2e/path-lessons.spec.ts` (five right and the rest skipped does not finish a review step), `e2e/progress.spec.ts`, `tests/custom-quiz.test.ts`.

## NOTICE TABLES AND 十 BEFORE A COUNTER (received 2026-12-27; tag `before-notice-tables`)

- [x] Live 2026-12-27 12:39 as `22ba58c`, 57 of 57 live tests pass. (The tag is the live commit before it, `3689bac`.)
- **Tables of notices** (`src/components/reading.tsx`, `.notice-table` in `src/styles/pages.css`): the cells wrap and have less padding, the text stays 18 px. `SideScroll` moved to `src/components/ui.tsx` and is shared with the topic tables: it fades out at the side with more of the table and stops at its end. At 360 px 9 of the 22 tables fit whole (`FITS` in `e2e/notice-tables.spec.ts`), the others have too many columns and slide; there, a cell with more than 12 characters is at least 9rem wide, so that rows do not get tall.
- **Line breaks in these cells only** (`narrow="cell"`, `CELL_JOINTS` in `src/lib/squares.ts`): after the 〜 between two times, between a weekday and a time, and in a list of short words (土・日・|祝日).
- Checkpoints have no notices (their texts are paragraphs only); practice, reviews and mocks all use this one component.
- **十 before a counter**: 三十ページ (3), 二十キロ, 二十キログラム, 三十パーセント and 十センチ are now read じゅっ. `src/lib/ten.ts` knows the counters (キロ, ページ, パーセント, センチ, 回, 個, 階, 歳, 冊, 分, 本, 杯, 匹); `tenProblems` in `npm run validate` looks for じゅう before them in every file of `src/data` (十分 as じゅうぶん, "enough", is right and allowed). Typed answers may have じゅう, じゅっ or じっ (`checkTyped`), also for the kanji 十 by itself, where じっ counted as wrong before.

## FEWER REPEATS IN READING, LISTENING AND MOCKS (received 2026-12-27, night; the user is asleep)

Four parts in order, each live before the next one starts, without asking. Branch `content-questions`. At most 2 subagents, on Sonnet.

- [x] Part 1: mocks take unseen texts and recordings first ("Part 1, as built" below). Tag `before-fresh-mocks`. Live 2026-12-27 01:29 as `50e04c0`, 57 of 57 live tests pass
- [x] Part 2: N5 and N4: exam-only sets for two mocks, twice the practice. Tag `before-new-texts`. Live 2026-12-27 02:24 as `68a8a80`, 57 of 57 live tests pass
- [x] Part 3: short lessons, and topic chapters with 10 of up to 24 questions ("Part 3, as built" below). Tag `before-topic-rounds`. Live 2026-12-27 03:14 as `0f770cb`, 57 of 57 live tests pass
- [x] Part 4: N3, N2, N1: exam-only sets for one mock; twice the practice at N3 ("Part 4, as built" below). Tag `before-n3-n1-texts`. Live 2026-12-27 12:05 as `3689bac`, 57 of 57 live tests pass

**Where to continue:** nothing is open. Later, if someone needs it: the double practice for N2 and N1 (below).

### Part 4, as built

What the user decided on 2026-12-27: the exam sets for N3, N2 and N1, the N3 double practice and the corrected readings go live; the double practice for N2 and N1 is not written.

- **Later, if someone needs it:** twice the practice at N2 (16 passages, 2 cloze texts, 38 recordings) and N1 (18, 2, 38). The way to do it is the one of Part 2: drafts `content/texts/n2-more-1.txt` …, `npx tsx scripts/texts.ts check n2`, `npx tsx scripts/merge.ts n2`, two judges. The pages show 「再練一組」 by themselves as soon as `src/data/more/n2.json` is there.
- **Exam sets** (only mock exams show them): N3 8 passages, 1 cloze text, 28 recordings; N2 11, 1, 30; N1 11, 1, 30. Drafts `content/texts/{n3,n2,n1}-mock-1.txt`.
- **N3 practice**: 14 passages, 2 cloze texts, 39 recordings more (`n3-more-1.txt`, `n3-more-2.txt`), as many of each kind as the path has.
- **Places of the right answers**: the page does not shuffle the options of recordings. At N3 to N1 `scripts/lib/texts.ts` spreads the right answers evenly over all recordings of an exam and over the extra practice (each place as often as the others, or one time more); `textChecks.ts` and `tests/seen-texts.test.ts` check it. The live N5 and N4 texts keep their order: there the fourth of four options is right in 15 of 88.
- **Replies to a negative question**: 「この部屋、ちょっと暑くないですか」 (`n4-xl-050`) had 「いいえ、暑いですよ」 as a wrong reply, which can be argued for; now it is 「そうですね。電気をつけましょう」. A test keeps any yes or no out of the wrong replies to such a question, at every level.
- **Judging**: rounds `redot4` (164 questions), `redot5` (114), `redot6` (35); every planted fault was caught by both judges in each. Found by them: a notice can hold only one table (the opening hours of the pool were lost; the script now refuses a second one), 土 read as ど, 立ちましょうか as an offer. Found by comparing with the rest of the site (`../p4/oddread.py`, `single.py`): 米, 市, 訳, 罰 and short weekdays （水）, 火・木 with a wrong reading; `furi.ts` reads the weekdays right now, and `tests/regress-furigana.test.ts` looks for these mistakes everywhere.
- **Ledger**: the order in which the options of a recording are read out is no longer part of its hash (`contentHash` in `scripts/judge/stored.ts`), so moving them does not make a question un-judged. The 77 entries of N5 and N4 were rewritten with the new hash after checking that each still matched the old one.
- Six old readings {何|なに}でも in `content/drills/n1–n3.json` are now なんでも.
- **Size of the offline copy**: the new texts add 222 KB, which made the download of all levels 10.1 MB (the test allows less than 10). The files of words (`vocab-*.json`, `conj-*.js`) no longer hold the plain text of an example beside the one with readings: `src/lib/plainExample.ts` puts it back when they load, and copies saved by an older version still work. Now about 9.9 MB, so the next big batch of content needs another saving first.
- **Line breaks**: のぞき込む, じゃま, つかまえる, かざる, においません and 〜たいものだ stay whole (`WHOLE` in `src/lib/squares.ts`); of all the texts on the site only the seven new places changed.
- Seven older example sentences read 十 before a counter as じゅう; corrected in the next round ("Notice tables and 十" below).

### Part 1, as built

- `src/lib/seenTexts.ts`: which reading texts, cloze texts and recordings were met, id and minute, in `jlpt.asked.v1` beside the asked questions (`texts`; older saves have none, the export file has it as an optional field). A text counts as met once it is on the screen: its own page, a quiz, a mock. Finished steps from before count at the time they were finished, so nobody starts from zero.
- `buildMock(..., seenAt)` sorts the texts of each kind: never met, then met longest ago. Only what was on the screen is remembered: a mock left before its listening section keeps those recordings new.
- Words and grammar in a mock are drawn as before (thousands of questions). No message anywhere.
- Tests: `tests/seen-texts.test.ts` (six mocks in a row at every level), `e2e/fresh-mocks.spec.ts`.

### Part 2, as built

- **Drafts** `content/texts/{n5,n4}-{mock-1,mock-2,more-1,more-2}.txt` (a plain text form, described at the top of `scripts/texts.ts`; furigana are added by `scripts/lib/furi.ts`, whose `AROUND` table holds the readings that depend on the words next to them). `npx tsx scripts/texts.ts check n5` checks a level: words and grammar of the level, lengths, places of the right answers, share of longest right options, numbers of an exam. `npx tsx scripts/merge.ts n5` builds `src/data/mock/n5.json` (two exam sets) and `src/data/more/n5.json` (extra practice).
- **Exam sets**: N5 2 × (4 passages, 1 cloze text, 24 recordings), N4 2 × (5, 1, 28). Ids `n5-xr-…`, `n5-xc-…`, `n5-xl-…`. Only `src/pages/Mock.tsx` loads them (`loadLevelData(level, { exams: true })`): no practice page, review, search or custom quiz knows them. The first mock takes one set, the second the other, later ones everything, longest ago first (`src/lib/mock.ts`).
- **Extra practice**: N5 9 passages, 2 cloze texts, 29 recordings; N4 10, 2, 32: as many of each kind as the path has. Ids from 101 on (`n5-rd-101`). They are not part of the path steps. 「再練一組」 on each kind of the reading and listening pages (`#/level/N5/reading/short/more`): two texts, or five short recordings, never met first (`moreSet` in `src/lib/seenTexts.ts`), a score at the end, then the next set. Once every extra one was met, texts of the path that were met longest ago come too.
- **Offline**: the new files are saved with their level like the others. Without a connection before that, a mock is made of the practice texts as before.
- **Judging**: question type `text` (`scripts/judge/PROMPT-TEXT.md`, 14 planted faulty ones in `textControls.ts`). 224 questions, three rounds; about 45 texts were changed for it. What it found most: explanations that counted the options (now an error in `textChecks.ts`), readings of 方, 間, 後, unnatural lines, loose Chinese.
- **Tests**: `tests/seen-texts.test.ts` (after all practice, the first two mocks of N5 and N4 show no text met before; ids of exams appear in no other file), `e2e/more-practice.spec.ts`, `e2e/fresh-mocks.spec.ts`, `e2e/side-columns.spec.ts`.

### Part 3, as built

- **Rounds of ten** (`topicRound` in `src/lib/topicDrill.ts`, `src/pages/Topic.tsx`): every topic chapter asks at most 10 questions, those never asked first, then missed ones, then those asked longest ago; the sections take turns. The memory is that of the lessons (`src/lib/asked.ts`). The numbers page asks 4 by ear and 6 written ones. 80 % of a round finishes the chapter; one that is finished stays finished.
- **More questions**, 236 in 18 chapter levels (before → now): noun-clauses N5 8 → 24, done-and-change N5 8 → 24, if-forms N4 8 → 24, seems-heard N4 8 → 24, be-let-make N4 8 → 24, particles N5 9 → 24 and N4 8 → 23, particles-place N5 9 → 22, particles-linking N5 11 → 21, transitivity N5 14 → 24 and N4 13 → 24, giving-receiving N5 12 → 24 and N4 13 → 24, counters N5 16 → 24 and N4 9 → 22, keigo N5 8 → 21 and N4 13 → 24, polite-plain N5 9 → 23. Written as plain text and stored with `scripts/topicQuiz.ts` (`check`, `add`, `fix`, `drop`); it never gives an id again that a moved question once had (`src/data/topicSplits.ts`).
- **Short lessons**, different questions (reader of Chinese): N4 grammar 8 35 → 80, 9 39 → 80, N5 grammar 13 55 → 78, N4 words 34 58 → 79, N3 words 106 35 → 78. To have five rounds everywhere, N5 words 1, 2, 37 and N5 kanji 5 got some, too. 142 sentences and 29 written questions.
- **Measuring**: `scripts/repeat-rate.ts` also shows the topic chapters, the texts of reading and listening and mock exams (`scripts/lib/textRounds.ts`; `--only topics|texts|mocks`).
- **Judging**: three rounds, every planted fault caught by both judges. What they found most: options that are right without the situation (「この店は八時に閉めます」, 「工場に働いている」), sentences too near to the example of the lesson.
- **Tests**: `tests/topic-rounds.test.ts` (rounds, chapters, short lessons, five rounds in every N5 and N4 lesson, texts, mocks), `e2e/topic-rounds.spec.ts`.

The request, word for word:

> Reading, listening and the mock tests repeat too much. I am asleep, so do not stop to ask me anything. Do the four parts in order, put each one live, then start the next without waiting. If something is unclear, choose the safer way and write it in the report. At most 2 subagents, on Sonnet.
>
> THE PROBLEM
> mock.ts takes reading and listening from the same files as the practice pages. N5 has 9 passages, 2 cloze texts and 29 listening items; one mock uses 4, 1 and 24 of them. So a second mock is mostly the same, and the learner has already practised the same texts.
>
> PART 1: MOCKS TAKE UNSEEN ITEMS FIRST (no new content)
> 1. Remember which reading and listening items a learner has seen, in practice and in mocks. A mock takes unseen ones first, then the ones seen longest ago.
> 2. Do not show any message about questions they have done before.
> 3. Old results and saved progress stay as they are.
>
> PART 2: N5 AND N4, NEW TEXTS
> 1. Exam-only sets: enough new reading, cloze and listening for 2 full mocks per level, with the numbers in guide.json. For N5 that is 8 passages, 2 cloze texts and 48 listening items; for N4 10, 2 and 56. They never appear in practice. The first two mocks use one set each; later ones mix, longest ago first.
> 2. Practice: write as many new passages, cloze texts and listening items as there are now, so the supply doubles. The path steps keep the items they have, so nobody loses a finished step. The new ones come as 「再練一組」 on the reading and listening pages, unseen first.
>
> PART 3: SHORT LESSONS AND TOPIC CHAPTERS
> 1. Bring these lessons to at least 75 different questions each: N4 grammar 8 (35 now) and 9 (39), N5 grammar 13 (55), N4 words 34 (58), N3 words 106 (35).
> 2. Topic chapters ask all their 8 to 20 questions every time. For these chapters, write up to 24 questions per level: 的, 了, 如果, 好像, 被／讓, particles, transitivity, giving-receiving, counters, keigo, polite-plain (N5 and N4 only). Ask 10 per round, unseen first, and use the asked-question memory for all topic chapters. A chapter that is finished stays finished.
>
> PART 4: N3, N2, N1
> The same as Part 2, with exam-only sets for 1 full mock per level first. Then double the practice supply, if there are tokens left.
>
> QUALITY
> - Everything new goes through the two judges with planted bad items. Exactly one right answer, and it must follow from the text, not from general knowledge.
> - Only words and grammar of that level or below; anything else gets a gloss. Lengths and question styles like the official samples, but all original: never copy or rewrite real JLPT questions or published books.
> - Different situations each time (shop, station, school, work, weather, family, notices, messages). Not the same story with other names. No sensitive or controversial topics.
> - Natural Japanese and natural Taiwan Chinese. Right answers spread evenly over the positions, and not always the longest option.
> - Listening must work by ear alone with the device voice: no two speakers who sound the same without names, no homophones that decide the answer.
> - Read every new item yourself once as a learner. Drop weak ones instead of keeping the number.
>
> TESTS
> - A learner who has done all practice and takes two N5 mocks: 0 reading or listening items seen before in either one. The same for N4, and for one mock in N3 to N1 after Part 4.
> - Exam-only items never show up in practice, reviews, search or custom quizzes.
> - npx tsx scripts/repeat-rate.ts: no lesson in N5 or N4 below 5 rounds of different questions. Add topic chapters, reading, listening and mocks to that script.
> - Keep the limits on files per page. Offline works. No split words, no sideways scroll at 360 px.
>
> RULES
> - Tag before each part. All tests pass, deploy, run the live smoke suite once per part, roll back if it fails. Never force-push.
> - Commit often and update PROGRESS.md as you go. If tokens run out, nothing half-finished may be live, and PROGRESS.md must say exactly where to continue.
> - If a part fails twice, roll it back, note why, and go on with the next one.
> - Keep all ids and everyone's saved progress working.
> - Final report: short, plain words, with a table of the numbers before and after, and anything you left out.

## THREE SMALL FIXES: MARKS, 診る, N5 STAGES (received 2026-12-26, afternoon)

- [x] 1. ✗ and ○ stay with the start of their sentence (`opening` in `src/components/Loc.tsx`, for every explanation in both languages): the mark and the 「 are one piece that does not wrap; in English the space after the mark does not break. A sentence still wraps after its first part. `e2e/line-breaks.spec.ts` (25 pages at 320, 360 and 390 px in the newest Chrome, an older one and Safari's engine; all six tests fail on the version before). Looked at once besides: all 184 pages with such marks, 1,899 marks, none alone, nothing scrolls sideways.
- [x] 2. 医者に診てもらいました in `n4-q-be-let-make-05`, with 診る, its reading and its meaning under the question (it is an N3 word: `KANJI_GLOSSES` in `scripts/lib/checks.ts` is the list of such exceptions). The same mistake stood in two more places: `n3-s-0038` (it now waits for the lesson of 診る, N3 vocab 28) and `n2-d-0349`. `tests/regress-content.test.ts` looks for it in all data. The three questions were read again by the main model, without two judges, as asked: only the kanji of one verb changed (and the English question of the first).
- [x] 3. N5 has 13 stages: 人際與禮貌 became 動詞的普通形 (9 steps for readers of Chinese, 10 for others) and 人際與禮貌 (8); 說得更自然 became 理由與日常對話 (10, 11) and 說得更自然 (11, 12). The steps are the same in the same order, so no path version was needed. Compared at every place of the path, for both readers, also with a step left out (484 cases): same next step, same number done, same finish estimate. The study buddy forgets once which N5 stages it knew (`src/store/buddy.ts`, version 3), so that it does not celebrate an old stage under a new name.
- [x] 1,363 unit tests and 504 browser tests pass. Tag `before-small-fixes`. LIVE since 2026-12-26 16:46 as `1dfc32d`; live smoke suite once, 57 of 57

The request, word for word:

> Three small fixes. No subagents needed.
>
> 1. The ✗ and ○ marks must stay on the same line as the start of the sentence they belong to. At 360 px the ✗ is often left at the end of a line, and the wrong sentence starts on the next line without a mark (noun-clauses, done-and-change, if-forms). Fix it with one rule where explanations are drawn, for topics and grammar notes in all levels. A long sentence may still wrap after its first part. Add a browser test at 320, 360 and 390 px that fails before the fix.
>
> 2. N4 be-let-make: a doctor examining someone is 診る, not 見る. Change 医者に見てもらいました, 見させました and 見られました to 診て…, 診させ… and 診られ…, in the question, the options and the explanation. If 診 has not been taught by then, show its reading. Check the rest of the site for the same mistake. 先生に作文を見てもらう is correct and stays.
>
> 3. N5 stages 6 (17 steps) and 7 (21 steps) are too long. Split each into two, with their own names, about 8 to 11 steps each. Keep the order of the steps exactly as it is, so nobody's place, reviews or finished steps change. Only the stage titles, the stage numbers and the counts on Home and the path page change.
>
> RULES
> - Tag first. All tests pass, deploy, run the live smoke suite once, roll back if it fails. Never force-push.
> - Keep all ids and everyone's saved progress working. Test with a Chinese reader half through N5: same next step, same number done.
> - Update PROGRESS.md.
> - Final report: short, plain words, with a phone screenshot of one ✗ sentence and the new N5 stage list.

## TEACHING FOR CHINESE READERS, AND THE ORDER OF CHAPTERS (received 2026-12-26, noon)

Three parts, each live before the next one starts. Branch `content-questions`.

- [x] Part 1: order (what moved: "Part 1, as built" below). Tag `before-order`. Live 2026-12-26 as `1e1dfcc`, 57 of 57 live tests pass
- [x] Part 2: seven new chapters ("Part 2, as built" below). Tag `before-chinese-chapters`. Live 2026-12-26 14:04 as `4e11ba1`, 57 of 57 live tests pass
- [x] Part 3: notes ("Part 3, as built" below). Tag `before-chinese-notes`. Live 2026-12-26 14:20 as `6ef39b9`, 57 of 57 live tests pass

### Part 1, as built

- N5 has 11 stages. 完成 N5 的學習 (25 steps) became 變化與授受 (9), 時間與日常表達 (8) and 完成 N5 的學習 (8). 疑問詞 is the last point of grammar 4, right before the question word page, and 何か／何も the last of grammar 9, right before どう・なぜ・いくつ.
- N4 has 17 grammar lessons (was 16). Lesson 8 is the passive (3 points), then two word lessons, two kanji lessons and a review, and lesson 9 the causative and the causative-passive (3 points). The old lessons 9 to 16 are 10 to 17. 〜がる and 〜やすい／〜にくい are in lesson 17.
- Topic pages moved in all five levels (`content/path/n*.json`). `npm run validate` now fails when a topic page stands before the grammar lesson of a pattern in its section titles, or when more than 3 topic pages follow each other (`scripts/lib/topicOrder.ts`; exceptions with a reason in `TOPIC_BEFORE_GRAMMAR`).
- 15 questions and examples were reworded, because their page now stands earlier than the words they used. Two judges, nothing left open.
- Saved progress is version 7: a save of version 6 gets a marker per level, and the first time a level is opened the place on the old path is carried over (`src/lib/movedPath.ts`, `src/store/movedPath.ts`; old paths in `content/path/before.json`, built into `src/data/formerPaths.json`). What is new behind that place counts as done and shows 「新」. Nobody is sent back; `tests/moved-path.test.ts` tries every place of every old path for both readers.
- **When a path changes again:** add the path as it is now to `content/path/before.json` under the version of the saved progress that knows it, raise that version, and set the marker in the migration (never over an older marker).
- Notes that name a lesson by its number are checked in `tests/topic-order.test.ts`.
- `Skills.tsx` and `Checkpoint.tsx` load when they are opened, which keeps the start file under its limit.

### Part 2, as built

| Chapter | Page | Where | For |
| --- | --- | --- | --- |
| Sounds | `pronunciation/n5`, four new sections | N5 stage 1 | readers of Chinese |
| Pitch | `pitch-accent/n5`, new opening | N5 | readers of Chinese; the others keep the old one |
| 『的』 | `noun-clauses/n5` and grammar point `n5-g-085` (lesson 9), three order and three fill questions | N5 stage 6, after grammar 9 | everyone |
| 『了』 | `done-and-change/n5` | N5 stage 9, after grammar 14 | everyone |
| 『如果』 | `if-forms/n4` | N4 stage 4, after grammar 3 | readers of Chinese |
| 『好像、聽說』 | `seems-heard/n4` | N4 stage 8, after grammar 7 | readers of Chinese |
| 『被、讓、叫、給』 | `be-let-make/n4` | N4 stage 9, after grammar 9 | readers of Chinese |

- Steps now: N5 117 for readers of Chinese and 123 for the others, N4 108 and 119.
- New in the data: `for` on a paragraph and on a topic (who sees it), blocks of `pairs` (two words side by side, each with a speaker), `hear` on a question (told apart by ear; left out without a Japanese voice), `grown` (new parts on an old page).
- Saved progress is version 8 (`migrateNewChapters` in `src/data/movedIds.ts`). A Chinese reader at 57 of 115 N5 steps has the same next step and reads 57 of 117. Whoever finished the page on sounds keeps it finished, with 「新」 until its questions are passed once more.
- `scripts/path-reviews.ts` can hold a review in its place (`REVIEW_AFTER`): the one between the passive and the causative.
- The new tables fit on a phone in both languages. A full-page screenshot of Playwright makes them look cut at the right edge; the page itself is fine.
- Two judges read 68 questions and about 220 texts in three rounds and found every planted mistake. What they found and is fixed: a question where なら was also possible, "never" where "usually not" is right, English in the present for a Japanese past.
- Checked before the deploy: 1,355 unit tests and 497 browser tests pass. Tests: `tests/moved-path.test.ts` (from every place of the old paths), `tests/topic-reader.test.ts`, `e2e/chinese-chapters.spec.ts`.

### Part 3, as built

- **English out of the Chinese notes:** 43 notes of grammar points and 7 texts on topic pages explained through English. Now they compare with Chinese, or the comparison is cut. The English version is as it was, but for one mistake (`n1-g-084`: に or には does not tell the two uses of 及ばない apart).
- **Where Chinese misleads:** 28 of the 208 points without a comparison got one or two sentences. In brackets the Chinese that misleads:

| Level | Points |
| --- | --- |
| N4 | 〜なら（『去北海道的話，要買大衣』）、〜てある（『窗戶開著』）、〜てほしい（『我想去』）、〜らしい（推量）（『好像』）、〜のに（逆接）（『雖然』）、〜なくて（理由）（『沒…』）、〜ばかり（『一直睡』） |
| N3 | 〜ばかりだ（変化）（『一直』）、〜こそ（『才』）、〜といい（願望）（『要是…就好了』）、〜っぱなし（『開著』）、〜がち（『容易』）、〜をもとに（『根據』） |
| N2 | 〜かと思うと／〜かと思ったら（『剛…就…』）、〜から〜にかけて（『從…到…』）、〜てこそ（『…才…』）、〜ところだった（『差點沒摔倒』）、〜がたい（『難以…』）、〜ようがない／〜ようもない（『沒辦法』）、〜たて（『剛…』）、〜まみれ（『滿…都是』）、〜において／〜における（『在』）、〜よりむしろ（『與其…不如…』） |
| N1 | 〜かたわら（『一邊…一邊…』）、〜をものともせず（に）（『不顧』）、〜には及ばない（『不必』）、〜てやまない（『疼痛不已』）、〜ぶる（『裝』） |

  The other points were left alone: Chinese helps there, or the note already warns in other words (at N1 most differ in style, not in meaning).
- **On readings:** Cantonese in Jyutping next to Mandarin in the -k and -t tables: 学 hok6, 国 gwok3, 六 luk6, 木 muk6, 日 jat6, 一 jat1, 八 baat3, 出 ceot1. Each one checked in Wiktionary and in the dictionary of readings of the Chinese University of Hong Kong.
- Two judges read all of it with planted mistakes (7 and 3; both found every one). 16 wordings were changed after the first round, 2 after the second. One old example had only one cause (円安と相まって), corrected too.
- Test: `tests/chinese-notes.test.ts` fails when a Chinese note explains through English again.

The request, word for word:

> Improve how the site teaches Chinese readers, and fix the order of some chapters. Three parts; put each one live before starting the next, so I can stop after any part. At most 2 subagents, on Sonnet.
>
> PART 1: ORDER (no new teaching text)
>
> 1. A chapter that compares or uses patterns must come after the lessons that teach them. Move:
>    - N3 particles (について／に対して／にとって／として): from stage 2 to after grammar 7 in stage 8.
>    - N3 giving-receiving (〜させてもらう): from stage 8 to after grammar 12 in stage 13.
>    - N3 particles-linking (なんて, くらい, ほど): from stage 7 to after grammar 9 in stage 10.
>    - N4 particles (によると, について, によって): from stage 2 to after grammar 11 in stage 12.
>    - N4 particles-linking and counters (しか, ばかり, ずつ, おきに): from stages 5 and 6 to stage 14, 數量與程度.
>    - N4 transitivity (〜てある): from stage 10 to right after grammar 5 in stage 6.
>    - N4 conjunctions-contrast: from stage 14 to stage 11, 理由與轉折.
>    Then check every other topic in all five levels the same way, and fill the gaps with chapters that need nothing later.
> 2. N5 stage 8 (完成 N5 的學習) has 25 steps. Split it into two or three stages with their own names, 8 to 12 steps each. Never more than 3 topic chapters in a row, here or anywhere else.
> 3. N5: 疑問詞 and 何か／何も are in grammar 13 (stage 8), but the question word chapters are in stages 3 and 6. Teach these two points next to those chapters.
> 4. N4 stage 9 has passive, causative, causative-passive and grammar 8 (8 points) in a row. Split it: passive form with its 3 points; word lessons and a review; then causative and causative-passive with their 3 points. Move 〜がる and 〜やすい／〜にくい to a lighter lesson.
> 5. Add a check to npm run validate: a topic may not come before the grammar lesson of a pattern in its section titles. Exceptions go in a short list, each with a reason.
>
> PART 2: NEW CHAPTERS FOR CHINESE READERS
>
> Write them the way the grammar notes are written: start from the Chinese sentence, show the typical wrong Japanese, then the right one and why. Short: at most 4 sections each, one table, one small quiz per section. No long texts. Use only words and grammar taught by then. Chapters 1, 2 and 5 to 7 are only for the Chinese-reader version; chapters 3 and 4 are for everyone, with the Chinese comparison only for Chinese readers.
>
> 1. N5 sounds, as new sections in the pronunciation chapter: か／が, た／だ, ぱ／ば are voiceless and voiced, not ㄎ／ㄍ; why わたし can sound like わだし; つ, す and ちゅ; ら行 is not ㄌ or ㄖ; ふ is not ㄈ; う without round lips; え and お without a glide at the end. With listening pairs.
> 2. N5 pitch: rewrite the opening. Now it compares with English stress. Compare with 聲調: in Chinese every syllable has its own tone, in Japanese the whole word has one pattern with at most one drop. Do not give each kana a tone.
> 3. N5 「的」: a verb or sentence before a noun (昨日買った本, 母が作ったケーキ, 帽子をかぶっている人). Same order as Chinese, plain form, no の, and が instead of は inside. After grammar 9. It is not taught anywhere now, but N5 sentences already use it. Add it to the practice and to the sentence order questions.
> 4. N5 「了」: 〜ました, もう〜ました, まだ〜ていません, 〜ています (結婚了), 〜くなりました (變貴了), and 我不去了. After grammar 14.
> 5. N4 「如果、…的話、一…就…」: と, ば, たら, なら. One small decision table (request or plan after it? always happens? the other person just said it?) and one situation said in all four ways. Right after grammar 3.
> 6. N4 「好像、看起來、聽說」: 〜そう (two kinds), 〜よう, 〜みたい, 〜らしい, sorted by where the information comes from: I see it, I conclude it, I heard it. Right after grammar 7.
> 7. N4 「被、讓、叫、給」: 〜られる, 〜させる, 〜させられる, 〜てもらう, 〜てくれる. One Chinese sentence with 讓 can need four different forms. After the causative lesson.
>
> PART 3: NOTES
>
> 1. About 30 Chinese grammar notes explain through English (英語母語者常說成…, 英文的 as long as…). Rewrite them with a Chinese comparison, or cut them. Keep English only where the word itself comes from English. Leave the English version as it is.
> 2. Grammar points without any Chinese comparison: N4 32, N3 48, N2 47, N1 81. List the ones where Chinese really misleads people (same kanji with another meaning, one Chinese word for two patterns, wrong particle) and add one or two sentences to those only. Do not force it on the rest.
> 3. N5 onyomi: add Cantonese (Jyutping) next to Mandarin in the -k and -t tables: 學 hok6, 國 gwok3, 日 jat6, 一 jat1. Check every reading in a dictionary.
>
> CHECKS
> - All new and changed text and every new question goes through the two judges with planted bad items. No question may have two right answers. Read everything yourself once as a Chinese reader who only knows the lessons before it.
> - Natural Taiwan Chinese, also clear for Hong Kong readers. Chinese quotes stay in 『』, Japanese in 「」.
> - Nobody is sent back. A new chapter behind someone's place counts as done on the path, with a small 「新」 so they can open it if they want. Test with a Chinese reader at 57 of 115 N5 steps: the next step stays the same or is one of the new chapters ahead.
> - Saved progress, step dates, skips and all ids keep working when lessons move or split. The step counts in the manifest and the finish estimate are updated.
> - Pages stay light: 360x640, 820x1100 and 1452x900, light and dark, Chinese and English, no split words, no sideways scroll.
>
> RULES
> - Tag before each part. All tests pass, deploy, run the live smoke suite once per part, roll back if it fails. Never force-push.
> - Update PROGRESS.md after each part.
> - Final report: short, plain words. Give the new stage list for N5 and N4, what moved, and anything you left out. Include phone screenshots of the 「的」, 「了」 and 「如果」 chapters.

## NO COUNTDOWN TO THE EXAM (received 2026-12-26)

Rollback tag: `before-no-countdown` on `b3fa85c`. Branch `content-questions`. It replaces what the request below says about the days left, 「今天」, the per cent and the steps a week.

- [x] 1. Only the date of the next JLPT, on Home and on `#/progress`; 「預計」 in front while it is not official, on Home too. Settings text and English texts changed, unused texts deleted
- [x] 2. The line with the steps a week needed is gone, with its code and tests
- [x] 3. `beforeExam` in `src/lib/estimate.ts` says which level is sure and which is possible
- [x] 4. The city switch stays where it was pressed: "Expected" made the date longer and moved it to another row on an English phone screen (`.exam-date` keeps the room)
- [x] 1,310 unit tests and 487 browser tests pass; tagged
- [x] LIVE since 2026-12-26 12:05 as `b2a007b`; live smoke suite once, 57 of 57

Decided on the way:

- Your example (57 of 115 steps in 21 days) is a learner whose lessons have no saved day, as everyone's are on 2026-12-26: N3 is 「2027 年 4–7 月」, so N4 is sure and N3 possible. When every step has its day the range is narrower: N3 is 「4–6 月」 and is sure itself, by the same rule. Both are tested (`tests/estimate.test.ts`).
- With no sure level, only the first unfinished level is named as possible.
- 200 made-up learners, asked every three weeks (`SHOW=1 npx vitest run tests/estimate-learners.test.ts`): a sure level was finished before the exam 748 of 763 times (98%), a possible one 426 of 726 (59%).

The request, word for word:

> Three small changes to the exam part. No subagents needed.
>
> 1. NO COUNTDOWN. Show only the date of the next JLPT, never how many days are left.
>    - Home line: 「N5 約 2027 年 1–2 月學完 ‧ 下次 JLPT：2027 年 7 月 4 日」. If it needs two lines on a phone, break after the ‧, never inside a date.
>    - #/progress: only the date, with 「預計」 in front when it is not official. Remove 「還有 190 天」 and the special text 「今天」. From the day after the exam, show the next one.
>    - Also change the description in Settings that mentions the days left, and the English texts. Delete the texts that are no longer used.
>
> 2. REMOVE 「想在考前學完 N2：每週約 19 步」 completely, with its code and tests.
>
> 3. MAKE THE PLAN LINE CAREFUL. Now it uses only the middle of the estimate: someone half through N5 after 3 weeks reads 「考試前可以學完 N3，N2 學到約 90%」, while the list below says N3 may take until July.
>    - A level is "sure" when its whole range ends before the month of the exam. It is "possible" when only its middle estimate is before the exam.
>    - Sure and possible: 「考試前應該可以學完 N4，順利的話還有 N3。」 Only sure: 「考試前應該可以學完 N4。」 Only possible: 「順利的話，考試前可以學完 N5。」 Neither: no line.
>    - Name the highest sure level and at most the one level after it. No percentages.
>    - Test case: Chinese reader, 57 of 115 N5 steps in 21 days, today 2026-12-26, exam 2027-07-04. It must say N4 is sure and N3 is possible, and never mention N2.
>
> Keep everything else: the ranges, the five levels, my speed, the city switch, the sign-up line and its links.
>
> RULES
> - Tag first. All tests pass, deploy, run the live smoke suite once, roll back if it fails.
> - Keep everyone's saved progress working. Never force-push.
> - Check Home and #/progress at 360x640 and 1452x900, light and dark, Chinese and English.
> - Update PROGRESS.md.
> - Final report: short, plain words, with a phone screenshot of Home and of #/progress.

## PROGRESS ESTIMATE AND NEXT JLPT (received 2026-12-26)

Rollback tag: `before-progress-estimate` on `960d942`. Branch `content-questions`.

- [x] 1. Home line (`src/components/Estimate.tsx`), page `#/progress` (`src/pages/Progress.tsx`), switch `settings.estimate`
- [x] 2. The day each step is first finished for real: `stepDays` in the saved progress and the export file (`src/lib/stepDays.ts`, `src/store/watchSteps.ts`)
- [x] 3. The estimate (`src/lib/estimate.ts`)
- [x] 4. Next JLPT (`src/lib/exams.ts`, `src/data/exams.json`), sign-up links
- [x] 5. Look: calm, both languages, no extra file on Home; Home no longer moves while it loads (it did before, by up to 260 px)
- [x] 6. Tests: `tests/estimate.test.ts`, `tests/estimate-learners.test.ts`, `tests/exams.test.ts`, `tests/step-days.test.ts`, `e2e/progress.spec.ts`
- [x] 1,306 unit tests and 485 browser tests pass; tagged
- [x] LIVE since 2026-12-26 02:19 as `b3fa85c`; live smoke suite once, 57 of 57

How often the real month was inside the range (200 made-up learners who were not used to choose the range; `SHOW=1 npx vitest run tests/estimate-learners.test.ts` prints it):

| Asked at | Inside the range | Width of the range |
| --- | --- | --- |
| 25% of a level | 87% | 4.5 months |
| 50% | 91% | 3.7 months |
| 75% | 98% | 2.7 months |

All together 92%. Old saves, whose steps have no days: 87%, 93%, 97%.

Decided on the way:

- `stepDays`: `N5` is the day the level was first looked at, `N5:vocab:3` the day of a step, `''` a step finished before days were kept, `-` a review that was only carried over (not speed).
- The range comes from the learner's own speeds (last 28 days, all days, all days with breaks) and from how much their weeks differ.
- A break of more than 14 days is also left out of the 28 days of the current level: else the first step after a break gives a date years away. In the first days after it the speed of the whole time counts.
- A range wider than 12 months is shown as 「約 1 年半後」; more than 10 years away as 「還太遠，先不估算」.
- A level before the one the learner started in, not finished: 「已跳過」. Home counts it neither as passed nor as work.
- The main file may not grow (size limits in `e2e/batch4-load-storage.spec.ts`): the speed round and the conjugation lessons now load when they are opened, so it is 1,052,834 bytes with the estimate and was 1,053,781 without it.
- With a full storage, reading the save again (another tab, or before a day is kept) brought back the state from before it was full. `src/store/safeStorage.ts` now keeps what could not be written.
- Two older browser tests depended on a random question or seed and failed now and then (`fresh-questions`, `declutter-desktop`); they now check the real rule.
- Official dates on 2026-12-26: jlpt.tw has 4 July 2027 for Taipei (in the file); nothing on sign-up, on December, or for Hong Kong. www.jlpt.jp was closed for maintenance, so the links are the organisers' own home pages, not from overseas_list.html. www.japanese-edu.org.hk answers automatic visits with a robot check, so whether it opens was not checked; open it once by hand.

The request, word for word:

> Add a progress estimate (when I will finish each level at my own speed) and the next JLPT in Taipei or Hong Kong. Keep it calm and small: my friend finds crowded screens tiring. Use at most 2 subagents, on Sonnet.
>
> 1. WHERE
> - Home: one quiet line near the stats, for example 「N5 約 2027 年 2–3 月學完 ‧ 下次 JLPT 還有 190 天」. It opens a new page, #/progress, 「學習進度」. Nothing else is added to Home.
> - The page has three short parts: next JLPT, the five levels, my speed.
> - One switch in Settings hides the line on Home. On by default.
>
> 2. SAVE WHEN STEPS ARE FINISHED
> - Cards have no date, so the site cannot know my speed yet. Save the day each study-path step is first finished for real, per level. Make it an optional field in the saved progress and the export file, so older saves and files still work.
> - If a finished step is only noticed later, use the last study day before that, not today.
> - Existing users: use the dates already in `done`. For finished steps with no date, start from: steps finished for real / days since the first day in `days`. Real dates replace this as they come in.
> - Skipped steps are not speed; they only make the remaining work smaller. Levels opened by the placement test do not count as passed.
>
> 3. THE ESTIMATE
> - Speed = steps finished for real per week, rest days included.
> - The level I am on: my speed over the last 28 days. If I have done fewer than 10 steps in it, use the speed of the levels I already passed.
> - Levels after that: my speed over all passed levels plus this one. Leave out breaks longer than 14 days.
> - Work left = unfinished steps on the path of my own version (Chinese reader or not). Levels differ a lot in size, so never reuse the number of days of another level.
> - Show a range of months, wider the further away it is: 「約 2027 年 8–10 月」. More than two years away: 「約 2 年半後」. Never one exact day.
> - Fewer than 7 days or 5 steps so far: 「再學幾天就能估算」. Nothing finished in the last 28 days: 「完成下一步後會重新估算」. Never show a silly date.
> - The five levels, one row each: passed = how long it really took; now = steps done / total and the estimate; later = the estimate.
> - Under them, one small line: 「學完路線不等於一定合格，可以先做模擬考。」 with a link to the mock test. Say 「學完」, never 「合格」 or 「達到」.
>
> 4. NEXT JLPT
> - A small switch 台北 / 香港, remembered. First guess from the browser's time zone: Asia/Hong_Kong = 香港, everything else = 台北. Never ask for location.
> - Both cities hold it in July and December, on the first Sunday. Work the date out by that rule, in UTC+8, so it never goes out of date: the next ones are 2027-07-04 and 2027-12-05. On the exam day show 「今天」; from the next day show the next exam.
> - The 2027 dates are not officially published yet, so show 「預計」. Put official dates and sign-up periods in one small file (src/data/exams.json), each with its source link and the day it was checked. A date in that file replaces the rule and removes 「預計」. Only official pages count: jlpt.jp, jlpt.tw, japanese-edu.org.hk. If you cannot open them, leave the file empty and tell me. Never guess.
> - Sign-up: 「報名通常在 3–4 月（7 月場）、8–9 月（12 月場），以官網為準」, with a link to the organiser of the chosen city: LTTC for 台北, 香港日本語教育研究會 for 香港. Take the links from https://www.jlpt.jp/tw/application/overseas_list.html and check that they open.
> - One line joins both parts: 「照現在的速度，考試前可以學完 N5，N4 學到約 60%」. If my next level just misses the exam and needs at most 1.5 times my speed, add: 「想在考前學完 N4：每週約 8 步」. Otherwise leave that out.
>
> 5. LOOK
> - Same design as the rest of the site. No red, no warning, no "behind", no charts, no new pictures. Chinese and English.
> - Home must not load any extra data file for this. Step counts come from the manifest.
>
> 6. TESTS
> - Made-up learners: brand new; 3 days in; steady; only weekends; a one-month break; N5 passed and N4 started; placed into N3; many skipped steps; everything finished; both reader versions.
> - Simulate 200 learners with uneven days, and compare the estimate at 25%, 50% and 75% of a level with the real finish. The real month should be inside the range at least 80% of the time. If not, adjust the range.
> - Dates: the day before, the day of and the day after 2027-07-04 and 2027-12-05, New Year, and a device in another time zone.
> - Old saves and old export files load, and nothing is lost. Two open tabs do not overwrite each other.
> - 360x640, 820x1100, 1452x900, light and dark, Chinese and English: no sideways scroll, no split words, nothing moves on Home while it loads.
>
> RULES
> - Tag first. All tests pass, deploy, run the live smoke suite once, roll back if it fails.
> - Keep all ids and everyone's saved progress working. Never force-push. No other unfinished work goes live with this.
> - Update PROGRESS.md, and add two lines to the README on how to fill in official exam dates.
> - Final report: short, plain words, with how often the real month was inside the range, and screenshots of Home and the new page on phone and desktop.

## LINE BREAKS BEFORE A READING (received 2026-12-25, evening)

Rollback tag: `before-ruby-breaks` on `68577ea`. Branch `content-questions`.

- [x] 1. `src/components/Ja.tsx` (`layer`): a reading stays with the character before it. Chrome before 159 ends a line before any `<ruby>`. The character before it is in a span that does not wrap; the `<ruby>` itself is NOT in the span: a span that ends with a `<ruby>` lets every Chrome, 159 too, break right after it (お待|ちください). Nothing goes into copied text.
- [x] 2. A 〜 stays with what follows it (`afterTilde` in `src/lib/squares.ts`; ranges such as 9:00〜17:00 and 月〜金 as before). Long patterns break before their second 〜 instead (〜なければ|よかったのに, もう少しで|〜ところだった) and after a colon (（話し言葉：|ったらない）); a time stays whole (9:|00 no more). Squares do not use the 〜 rule.
- [x] 3. `e2e/line-breaks.spec.ts` with `e2e/line-ends.ts`: 48 page views (vocab, grammar and topics of all five levels, both keigo pages, 8 in English), 7 widths from 320 to 430 px, in Chrome 159, in an older Chrome when Playwright has one here (153), and in Safari's engine. In Chrome 159 the splits before a reading do not show by themselves, so the test also looks for readings that are not held (`looseReadings`): that works on GitHub too. Unit tests: `tests/readings.test.ts`, `tests/line-breaks.test.ts`.
- [x] 4. Nothing else moved: see the numbers.
- [x] 1,262 unit tests and 467 browser tests pass; tagged
- [x] LIVE since 2026-12-26 00:51 as `960d942`; live smoke suite once, 57 of 57

Line ends inside a word, before and after:

| | before | after |
|---|---|---|
| All 619 vocab, grammar, topic and other pages, Chinese, 320, 344, 360, 375, 390, 412 and 430 px, Chrome 153 | 6,350 of 114,978 (506 pages) | 0 of 113,559 |
| The same in Safari's engine | 151 of 96,155 (26 pages) | 0 of 96,837 |
| English, 313 pages, 320 and 360 px, both engines | not counted | 0 of 45,598 |
| `e2e/line-breaks.spec.ts` (48 page views, 7 widths, three browsers) | 1,848 of 41,286, 20 of its 23 tests fail | 0 of 40,475, all pass |

What did not move: readings over their kanji (8,737 in Chrome: 0.00 px; in Safari's engine the spans move none of 173,593 characters), the copied text (no U+2060), tapping (same readings open), squares (1 of 91,894 texts differs: 平日17:|00以降のみ is whole now), tables (291 at 360 px: 82 scroll in both engines, before 82 and 83), no page scrolls sideways, pages open as fast as before.

Found on the way and fixed (Safari's engine): long readings were written on two lines and the second half was lost (ゆうびんき for ゆうびんきょく; live since `68577ea`: `text-wrap: wrap` also undid the nowrap of `<rt>`); 七転び八起|き, 奉|る, スマートフォ|ン were cut because `text-wrap: pretty` was still on in Chinese paragraphs that quote Japanese. The same rule made sentences 13 to 32 px taller when a question was answered in Safari (32 of 88 questions; 0 now). In English text Safari did not break between 「、」 and the Japanese after it, and cut the word instead (`Loc.tsx`: a `<wbr>`). The exam guide title in Safari is whole now too, by the same rule. The notes under examples (`Ahead.tsx`) and the names of forms (`FormName`) were bare Japanese without the rule.

Left: Firefox still breaks after 々 (少々|お待ち), as before. Chrome 158 itself is not on this computer: the site was tested on 153 and 159, a small test page on 156 too.

The request, word for word:

> One more line-break problem, and it is not in squares.ts. Chrome (I used 158) breaks a line right before a <ruby>, even with word-break: keep-all and no <wbr> there. lineBreaks() is right, but the page still shows お|待ちください, ご|覧ください, お|世話, お|願い, 思い|出す, お召し|上がり, スピーチ|大会.
>
> See it at 360 px, Chinese version, readings on: #/topic/keigo?level=N4 (少々お|待ちください) and #/topic/keigo?level=N3 (the list entry 「ご|苦労さま」). About 9,000 texts have a place like this.
>
> 1. Fix it in src/components/Ja.tsx, where readings are drawn. When a <ruby> follows a character and lineBreaks() allows no break between them, keep the two together. In a small test page, both of these gave zero splits:
>    - white-space: nowrap on a span around the text
>    - U+2060 before the <ruby>
>    Prefer the span, and only around the last character before the <ruby> and the <ruby> itself, so a long phrase can still wrap. Check that this smaller span also gives zero splits. U+2060 would get into copied text and search.
>    Several in a row (引っ越し, 取り扱い) must hold too, and so must two <ruby> next to each other.
> 2. A 〜 at the start of a pattern stays with what follows it: not 「〜|てくれる」, 「〜|でしょう」, 「〜|頭」.
> 3. e2e/line-breaks.spec.ts missed this. Add the two pages above plus vocab, grammar and topic pages of all five levels, at several widths from 320 to 430 px, in Chrome and in Safari's engine. It must fail before the fix and pass after.
> 4. Nothing else may move: readings stay centred over their kanji, no new gaps, tapping a reading still works, no sideways scroll at 360 px, nothing cut off in blanks, squares, ★ questions and tables.
>
> Leave these as they are: the 91 rows in squares, the exam guide title in Safari, the two tables that scroll.
>
> RULES
> - No subagents needed. Tag first. All tests pass, deploy, run the live smoke suite once, roll back if it fails.
> - Change only where lines break: no wording, ids or saved progress. Never force-push.
> - Update PROGRESS.md.
> - Final report: short, plain words. Say how many line ends the test looked at, and how many split a word before and after.

## LINE BREAKS INSIDE WORDS, THE WHOLE SITE (received 2026-12-25 15:50)

Rollback tag: `before-line-breaks` on `5057a8a`. Branch `content-questions`.

- [x] One shared rule in `src/lib/squares.ts` for running text, narrow tables, squares, blanks and ★ (`NOT_THERE` is gone). `INSIDE`: places inside a word (｜), where the segmenter took a kana of the word for a particle. `WHOLE`: words that stay whole. `JOINTS`: where a long phrase may break; `NARROW_JOINTS`: only in a narrow column.
- [x] Explanations did not use the rule at all: quotes, patterns and formation lines broke where the browser liked (Chrome `auto-phrase`, Safari anywhere). Now `JaText` / `JaWords` (`components/Ja.tsx`), and `:lang(ja)` is `keep-all`: Japanese breaks only at a `<wbr>` or after a mark. New Japanese on a page: use `Ja`, `JaText` or `JaWords`, never a bare `<span lang="ja">` for more than a word.
- [x] Safari: `text-wrap: pretty` cut words that would fit (off there), and word lists ran off the level pages (a `<wbr>` between words).
- [x] Long phrases can still break: none is longer than 14 characters. 360 px, 206 pages in both languages, and 249 views of lessons and quizzes (blanks, ★, readings): nothing scrolls sideways, nothing is cut off.
- [x] Tests: `tests/line-breaks.test.ts` (the examples, then every Japanese text in src/data against a dictionary; 24 of its tests fail on the version before) and `e2e/line-breaks.spec.ts` (the real line ends at 360 px; also passes in Safari's engine and Firefox: `E2E_BROWSERS=all`).
- [x] Three samples of 200 changed places read; the mistakes in them are fixed
- [x] scratch_w.py deleted (empty, nothing used it)
- [x] 1,240 unit tests and 449 browser tests pass. LIVE since 2026-12-25 20:53 as `68577ea`; live smoke suite once, 57 of 57.

Texts on the pages that could break inside a word: 1,943 before (1,415 with kanji, 323 of them at も|ら, and 528 readings in kana), 0 after. Real line ends inside a word at 360 px: 79 of 206 pages before, 0 after (Chrome); 36 of 135 before, the 5 exam guides after (Safari's engine: 文の文法2（文|の組み立て）).

Left as they are: on squares, 91 rows (before: 877) still cut a word that is longer than the row, mostly katakana of 9 letters and more. Two topic tables scroll that did not (N3 particles, N1 linking particles, Chinese only: 「により」 and 「かどうか」 were cut there), one no longer does.

The request, word for word:

> Yes, fix it across the whole site, but not only もらう. I checked every text in src/data with lineBreaks(): about 750 can break inside a word, and only half of those are もらう.
>
> Examples:
> - 教えても|らいました, 払っても|らって, 返事はも|らえない
> - 最後までや|ります, だれもや|りたがらない
> - してはい|けない, してはい|けません
> - 来られないんで|すか, ペンがないんで|すか
> - わかりに|くかった, 見極めに|くくなって
> - といった|らありゃしない
> - 買い物をした|りします, 洗濯した|りしました
> - コピーしてありま|すか, 六つありま|すね
> - かたくな|い, おもしろくな|い
> - で|んき (words written only in kana)
>
> 1. Fix it in src/lib/squares.ts, so sentences, questions, dialogues, readings and explanations all get it. The narrow tables already have some of this in NOT_THERE: use one shared rule for both.
> 2. Keep the good breaks: は|いつも, は|いき, で|もう一度, まで|もっと, 書いて|ください.
> 3. A long phrase must still be able to break somewhere: no sideways scroll at 360 px and nothing cut off, in the squares, the blanks and the ★ questions too.
> 4. Add a test that runs over every Japanese text in src/data and fails if a line can break inside one of these words. Add the examples above, good and bad, as fixed cases. Read a sample of 200 changed places yourself before going live.
> 5. scratch_w.py in the main folder looks like a leftover. If nothing uses it, delete it.
>
> Leave these as they are: the tables that still scroll, the long readings, and the width of Review and Mistakes when they have content.
>
> RULES
> - No subagents needed. Tag first. All tests pass, deploy, run the live smoke suite once, roll back if it fails.
> - Change only where lines break: no wording, ids or saved progress. Never force-push.
> - Update PROGRESS.md.
> - Final report: short, plain words. Say how many texts could break inside a word before and after, and list any that are left.

## SEVEN LAYOUT FIXES (received 2026-12-25, after the study buddy)

### Where it stands

- [x] 1. Topic pages: centred with the list closed (space left and right equal: 108, 144, 230 and 464 px at 1024, 1280, 1452 and 1920), reading position kept (`keepPlace` in `components/Shell.tsx`). With the list open nothing moved.
- [x] 2. The button of that list 44x44
- [x] 3. Short pages: one centred column of 40rem from 1024 px (`ShortPage` in `components/ui.tsx`); pixel for pixel the same as before at 360 and 820 px. The results of placement, speed, kana drill and kana test use the same column as their start pages; mock and checkpoint only the start page. Review with cards due and Mistakes with mistakes keep their width.
- [x] 4. Topic tables (574, both languages) at 360 px. Three columns: 279 of 367 fit (before: none); four: 36 of 159 (before: none); two: all 40. The rest scroll and fade at the side that has more (`SideScroll` in `components/study.tsx`). Text sizes unchanged. No Japanese word is cut: a line breaks only between phrases and, in these tables, at the joints of a long one (`lineBreaks(text, true)` in `lib/squares.ts`).
- [x] 5. Lesson lists in two columns: titles of a row level (`.rows .list-row`), on all tabs and on Learn
- [x] 6. Link rows: arrow inside the link and the hover colour, 0.75rem of colour at each side. A word's row too; its speaker button stays a button of its own.
- [x] 7. Conjugation page: each form a closed row (name, meaning, one example); 18,000 → 9,200 px on a computer, 30,500 → 14,200 on a phone. `#/conjugation#form-te` opens a form and goes to it; the link of a conjugation lesson uses it.
- [x] 8. Looked at 20 pages at the four sizes, light and dark, both languages (320 pictures). 1,201 unit tests and 444 browser tests pass (new: `e2e/layout-fixes.spec.ts`, 14 tests, 13 of them fail on the version before). LIVE since 2026-12-25 15:43 as `5057a8a`; live smoke suite once, 57 of 57. The version before: tag `before-layout-fixes` (`df0a6f4`).
- [x] 9. Short report with four screenshots

Tests time out when a game runs on the computer: use `W=4 bash ../check.sh` then.

### The request, word for word

> Fix these layout problems. Use at most 2 subagents, on Sonnet.
>
> 1. Topic pages, list closed (Layout.tsx). On desktop the content sticks to the left: at 1452 px wide there is 100 px free on the left and 360 on the right. Cause: the grid still has only two columns when the list is collapsed.
>    Fix: when collapsed, use three columns, var(--side) minmax(0,62rem) var(--side), with justify-content: center.
>    With the list open, nothing changes. Opening or closing it keeps the reading position.
>    Browser test: with the list closed, left and right space differ by 2 px at most at 1024, 1280, 1452 and 1920 wide, with no sideways scroll.
> 2. The button that opens and closes that list is 36x36 px. Make it 44x44.
> 3. Short pages on desktop: placement, speed challenge, kana drill, kana test, mock start, checkpoint start, and Review and Mistakes when empty. Their content sits in the left half of a 960 px column and the rest is empty.
>    Put the whole page, heading and previous/next links included, in one centred column of about 40rem. Phone and tablet stay the same.
> 4. Topic tables on phones: three-column tables are 416 px wide in a 328 px box, so the last column is cut mid-word with nothing to show it scrolls.
>    First try to make them fit at 360 px: smaller cell padding, narrower first column, normal wrapping, text no smaller than now. Where a table still cannot fit, show a soft fade on the side that has more, and remove it at the end of the scroll.
> 5. Level pages on desktop, two-column lesson lists: titles in the same row are not level (grammar tab: 4 of 7 rows, up to 40 px apart). Align every row to the top.
> 6. .line-row links (for example 容易混淆的文法): the hover colour stops before the arrow, and the arrow is outside the link. Make the whole row, arrow included, the link and the hover area, with a little space between the text and the edge of the colour.
> 7. Conjugation page: about 16,900 px long on desktop and 29,000 on a phone. More than half is 各種變化形.
>    Show each form there as one closed row: name, meaning, one example. Tapping opens the full content. Links to a form open it and scroll to it. Remove no content.
>
> Check every changed page at 360x640, 820x1100, 1452x900 and 1920x1080, in light and dark, Chinese and English.
>
> RULES
> - Tag first. All tests pass, deploy, run the live smoke suite once, roll back if it fails.
> - Keep all ids and everyone's saved progress working. Never force-push. No other unfinished work goes live with this.
> - Do not change the study buddy or its pictures.
> - Update PROGRESS.md.
> - Final report: short, plain words. Say what changed and anything you left out. Include screenshots of a topic page with the list closed, the placement page, a topic table on a phone and the conjugation page.

## STUDY BUDDY 「讀書小夥伴」 (received 2026-12-25 12:47)

### Where it stands

- [x] 0. The kanji round (next section) finished and live
- [x] 1. 「我的圖片」: add (PNG, JPG, WebP), crop, shrink to 512 px, 「去除白色背景」 with a preview, moods, delete, delete all, export/import as a separate file
- [x] 2. The switch 「讀書小夥伴」 (off by default), 「安靜」/「熱鬧」, 「先收起來」
- [x] 3. Home, result pages, stage / checkpoint / level finished, empty pages; 熱鬧: feedback area, a break after three rounds
- [x] 4. Sticker book 「貼紙簿」
- [x] 5. Script and credits for built-in pictures (none yet: invisible); tried once with grey placeholders, which were removed again
- [x] 6. Tests, three screen sizes, light and dark; full check (1,198 unit tests, 430 browser tests). LIVE since 2026-12-25 13:57 (commit df0a6f4, live smoke suite passed once, 57 of 57); the version before is tagged `before-buddy`
- [x] 7. Short report with screenshots (grey placeholders)

### How it is built

- `src/store/buddy.ts` (`jlpt.buddy.v1`: on, lively, number of pictures, stages seen, rounds) and `src/components/Buddy.tsx` (the places: `WithBuddy`, `Reaction`, `StickersLink`) are the only parts in the app's main code. Everything else is one file, `assets/buddy/buddy-*.js` (from `src/buddy/`), loaded only while the buddy is on, after the page.
- Pictures: IndexedDB `jlpt-buddy`, never in the export of the progress. `src/buddy/picture.ts` crops, shrinks and offers the picture without its white; `src/buddy/pixels.ts` has the pixel work (flood fill from the edge, so white inside the drawing stays).
- What it shows and says: `src/buddy/scene.ts`; which mood stands in for another: `src/buddy/moods.ts`. A round under 60% is always comforted, also when it finished a stage; Home celebrates that stage at the next visit.
- Offline: the file is in the cache `jlpt-buddy`, which exists only while the buddy is on; `buddyOffline()` in `scripts/vite-offline.ts` lets a new service worker fetch the new file there, and only there.
- Built-in pictures: put originals named after their moods (`happy+cheer-2.png`) and `credits.csv` in `buddy-source/`, then `npx tsx scripts/buddy-pictures.ts --write`. Without complete credits a picture is left out; `tests/buddy-pictures.test.ts` checks what is in the repository.
- Off is off: 56 pages (14 routes, phone and desktop, light and dark, both languages) were compared with the version before as pictures, byte for byte: no difference. Settings has the new part.
- Tests: `tests/buddy-*.test.ts`, `e2e/buddy.spec.ts` (grey figures from `e2e/greyPicture.ts`, never part of the site).

### The request, word for word

> Add an optional "study buddy" to the site: small Q版 pictures that keep the learner company, with one switch to turn it all on or off. If the kanji repeat job is still running, finish and deploy that first. If you already started an earlier version of this prompt, change it to match this one.
>
> WHERE THE PICTURES COME FROM
> 1. 「我的圖片」 (main way): in Settings the learner picks pictures from their own device and chooses a mood for each: hello, study, think, happy, cheer, comfort, sleep, celebrate, sticker. One picture can have several moods. They are saved only in this browser (IndexedDB) and never uploaded or sent anywhere. Say so in one short line.
> 2. When a picture is added: accept PNG, JPG and WebP, crop the empty edges, shrink it to at most 512 px, and offer 「去除白色背景」 with a preview. Remove only the white connected to the outer edge, never white inside the drawing. Never enlarge a small picture (one of mine is 300x300).
> 3. Let the learner change the mood, delete a picture, delete all, and export/import the pictures as one separate file, to move them to another device. The normal progress export stays small and doesn't include them.
> 4. Built-in pictures (optional, for everyone): originals go in buddy-source/ (in .gitignore) with credits.csv: file, artist, link, permission or licence, changed (yes/no). A script makes small WebP files (at most 40 KB each). A picture without complete credits is never added to the repo or the site. There are none yet, so this part stays invisible for now.
> 5. Don't draw or generate Miku, and don't download pictures from the web. Test with plain grey placeholders that never go live. Never commit my own pictures.
> 6. If a mood has no picture, use the closest one. If there are no pictures at all, turning the buddy on opens 「我的圖片」.
>
> THE SWITCH
> 1. Settings: 「讀書小夥伴」 on/off, off by default. When it's on, one more choice: 「安靜」 (default) or 「熱鬧」.
> 2. Tapping the buddy gives 「先收起來」, which turns it off right away and keeps the pictures.
> 3. Off means really off: no pictures loaded, no empty space, and the site looks exactly as it does now.
>
> WHERE IT APPEARS
> 安靜:
> - Home: a small buddy beside today's step, with a different hello for morning, evening and late at night.
> - Result page: by score. 90% or more: cheer. 60-89%: happy. Under 60%: comfort, always kind, never teasing.
> - Finishing a stage, passing a checkpoint, finishing a level: celebrate.
> - Empty pages (nothing to review, no mistakes): sleep.
> 熱鬧 adds:
> - A tiny reaction in the feedback area after an answer. Never before it, and never a hint.
> - After three practice rounds in a row, a suggestion on the result page to take a break.
>
> STICKER BOOK 「貼紙簿」
> - One page, opened from Home or Settings only when the buddy is on. Each finished stage gives one sticker, placed on the manuscript paper. Stickers not earned yet are empty squares.
> - Use the progress that is already saved, so people get stickers for stages they finished before. With few pictures, reuse them neatly (small turns, different sizes).
> - Only for fun: it never locks lessons, and there are no points, no streak pressure and no notifications.
>
> LOOK
> - It must fit the 原稿用紙 design: like a sticker on the paper, with a thin white edge so dark outlines still show in dark mode. One buddy per screen at most, about 72 to 96 px, never the main thing.
> - It never covers or moves text, furigana, options or buttons. Its space is reserved so nothing jumps. Check 360x640, 390x664 and desktop, light and dark.
> - One short line of text at most, in the chosen language only (繁體中文 or English). No quotes from songs, no music, no voice.
> - Small movements only, and none when the device asks for reduced motion. Pictures are decoration for screen readers.
> - Don't change the site's name, icon or colours.
>
> CREDITS (only when built-in pictures exist)
> - About page: every picture's artist, link and licence, and "This site features Hatsune Miku, © Crypton Future Media, Inc. 2007, licensed under CC BY-NC 3.0". For changed or fan-made pictures say "features an adaptation of Hatsune Miku". Link https://creativecommons.org/licenses/by-nc/3.0/ and https://piapro.net/license.
> - Say it is an unofficial, free, non-commercial fan use, not connected with Crypton. Never add ads, donations or anything paid while they are in the site.
>
> SPEED AND TESTS
> - Load the buddy's code and pictures only when it is on, after the page itself. It must work offline. Keep the limits on files per page.
> - Tests: off gives zero buddy requests and no change on the pages, nothing is ever sent over the network when a picture is added, white background removal keeps white inside the drawing, the right mood shows in each place, 「先收起來」 works, pictures survive a reload, a site update and an export/import, a full or blocked storage shows a clear message, old saves still work, and nothing moves or gets covered on the three screen sizes.
> - At most 2 subagents, on Sonnet. Tag first, all tests must pass, deploy, run the live smoke suite once, and roll back if it fails. Update PROGRESS.md.
>
> WHEN DONE
> Tell me in short plain words how to add my pictures and turn the buddy on. Send me screenshots with the grey placeholders: Home, a result page, the sticker book and 「我的圖片」, on a phone, light and dark.

## KANJI PRACTICE, DIALOGUE ANSWERS, FOUR N4 LESSONS (received 2026-12-25 12:09)

### Where it stands

- [x] 1. Kanji practice (built and tested, not live yet): unseen questions first, then those from longest ago, wrong answers soon again; more of the taught words and the new N5/N4 sentences; the lessons with few questions looked at; the "all done" line; in `scripts/repeat-rate.ts` and its test
- [x] 2. All 203 dialogue questions gone through for Chinese that nobody would say. 67 of them (40 N5, 27 N4) were changed, or had a line of their dialogue changed, and were judged again; two readers from a Taiwanese point of view then read all 203 with 13 planted wordings (both found all 13) and four more were repaired. The judges doubted eight of the changed ones (four could be answered by matching characters): repaired as well, and passed by both judges
- [x] 3. N4 grammar lessons 16, 13, 11 and 6 topped up: 54 new sentences, none dropped by the judges; every N4 grammar lesson now has at least 6.1 rounds of different questions, for both kinds of reader
- [x] Judged twice, with planted faults. One judge missed 1 of 4 and 1 of 3 planted readings in two batches: those two verdict files were not counted and a fresh judge read the batches again
- [x] Checked (1,160 unit tests, 401 browser tests), LIVE since 2026-12-25 13:22 (commit ef5eeed, live smoke suite passed once, 56 of 56); the version before is tagged `before-kanji-rounds`; reported

Kanji repeats in rounds 2 to 6 (everything answered right; every lesson; `npx tsx scripts/repeat-rate.ts --only kanji`):

| | before | now |
|---|---|---|
| N5, reader of Chinese | 30 46 63 70 77% | 0 0 0 0 3% |
| N4, reader of Chinese | 30 52 63 72 79% | 0 0 0 0 0% |
| N3, reader of Chinese | 19 39 54 63 70% | 0 0 0 0 1% |
| N2, reader of Chinese | 33 56 67 75 80% | 0 0 1 4 19% |
| N1, reader of Chinese | 57 69 74 79 81% | 30 33 39 52 61% (lessons 1–75: 0 1 10 31 47; optional 76–123: 77 84 84 84 84) |
| N5, other readers | 50 62 73 78 79% | 0 0 0 0 0% |
| N4, other readers | 45 60 69 76 81% | 0 0 0 0 0% |
| N3, other readers | 45 57 65 72 79% | 0 0 0 0 0% |
| N2, other readers | 46 59 68 77 82% | 1 1 1 1 1% (only lesson 38) |
| N1, other readers | 59 69 78 84 88% | 0 1 32 36 37% (lessons 1–75: 0 0 0 0 1) |

No question comes back while its lesson has one left that was not asked. What repeats does so because the lesson runs out:

- N2 lesson 38 has one kanji (隻), and no word in the app is written with it.
- The kanji of N1 lessons 76–123 (optional) are in no word of the app either: a reader of Chinese gets one or two questions for each.
- N1 (and a few N2) lessons have few words for each kanji, so a reader of Chinese has seen everything after 3 to 5 rounds.
- N4 lesson 6 had 2.4 rounds because its words were not used: now 5.9.
- A kanji round is 13 questions for everybody (readers who don't know Chinese had about 26).
- The options of N4's kanji questions are in two files now, as the one file had become too large (`scripts/vite-lesson-data.ts`).

### The request, word for word

> Good work. Yes, top up the four N4 grammar lessons, and fix two things a reviewer found. Then stop.
>
> 1. KANJI PRACTICE STILL REPEATS. Your table only covered words and grammar. Measured over 6 rounds with everything answered right, Chinese reader, round 2 / round 6: N5 25% / 74%, N4 30% / 79%, N3 18% / 70%, N2 34% / 78%, N1 58% / 81%. Non-Chinese readers are worse (about 50-70% / 74-89%). The cause: kanji practice takes the freshest of 16 random draws (freshestOf in src/lib/asked.ts) instead of picking unseen questions like words and grammar do.
> - Pick it the same way: never seen first, then longest ago, and wrong answers come back soon.
> - Most of the repeats are 「畫線部分怎麼唸」 for Chinese readers and the basic kanji questions for the others. Use more of the taught words that contain the kanji, and the new N5/N4 sentences where they fit.
> - Some lessons have very few questions (one N2 lesson has only about 1 round, one N4 lesson about 2.5). Check why, and fix it if there are enough taught words.
> - Show 「這一課的題目你都做過了」 for kanji lessons too.
> - Add kanji to scripts/repeat-rate.ts and to its test: no repeats until the lesson's questions run out.
>
> 2. STRANGE CHINESE IN DIALOGUE ANSWERS. Some right answers were reworded so far that no one would say them: n5-t-037 腦袋不舒服, n5-t-042 尺寸超出需要, n5-t-052 鼓鼓的, n5-t-043 路上奔跑, n5-t-048 這一餐吃海鮮. Go through all 203 dialogue questions. Every option must be normal 繁中 that a Taiwanese person would say. If the natural answer can be found by matching characters, ask about something else in the dialogue instead of bending the Chinese.
>
> 3. N4 GRAMMAR LESSONS 16, 13, 11 AND 6: add enough good sentences or questions for about 6 rounds. No filler: if a lesson can't reach it, tell me.
>
> RULES: the same as before (MY EARLIER RULES and CHECKING AND DEPLOYING in PROGRESS.md). Two judges with planted bad ones, at most 2 subagents on Sonnet, all tests pass, tag first, live smoke suite once, roll back if it fails.
>
> Tell me in short plain words when it's live, with the kanji repeat rate before and after for each level.

## THE REPEAT-RATE PLAN (received 2026-12-25 01:55; the user is asleep until about 12:00)

Status is kept in "Where the plan stands" right below; the plan itself follows word for word.

### Where the plan stands

- [x] Plan saved here; hourly task set in the session ("If the repeat-rate plan in PROGRESS.md isn't finished, carry on…"; cancel it when all is done).
- [x] Part 1: built, tested (1,113 unit tests, 398 browser tests), LIVE since 2026-12-25 02:32 (commit b2ba75a, live smoke suite passed); the version before is tagged `before-asked`
- [x] Part 2 (N5), LIVE since 2026-12-25 03:40 (commit 73556ff, live smoke suite passed): written and judged (1,419 sentences, 49 dropped; 51 dialogues with 100 questions, 2 dropped), checked (1,137 unit tests, 400 browser tests), pushed to main for deploying; the version before is tagged `before-n5-sentences`
- [x] Part 3 (N4), LIVE since 2026-12-25 06:21 (commit 47803eb, live smoke suite passed): written and judged (1,351 sentences, 63 dropped; 52 dialogues with 103 questions, 1 dialogue and 1 question dropped), checked (1,138 unit tests, 400 browser tests), pushed to main for deploying; the version before is tagged `before-n4-sentences`
- [x] Part 4 (N3–N1 grammar), LIVE since 2026-12-25 07:23 (commit 42ce69b, live smoke suite passed): written and judged: 1,231 sentences (N3 382, N2 429, N1 420; 41 dropped) and 367 questions (N3 116, N2 139, N1 112; 12 dropped); every one of the 386 points has at least one new sentence, 351 have three or more. 12 lessons that were still short got 122 of these sentences in an extra round, so every lesson has at least 6 rounds now; checked (1,138 unit tests, 400 browser tests), pushed to main for deploying; the version before is tagged `before-grammar-sentences`
- [x] Measured again after each part; final report given; hourly task cancelled. **The plan is finished.**

Decisions taken alone, and things skipped (for the report):

- **What is remembered** (`src/lib/asked.ts`, `src/store/asked.ts`, browser storage `jlpt.asked.v1`): a short hash of each question and one number (the minute its round began, and right / wrong / skipped). At most 8,000 questions (under 200 KB); the oldest go. It is in the export file (`asked`, optional: older files still load), and Settings → reset clears it.
- **How a round is picked** (`src/lib/freshPick.ts`): everything a lesson can ask is laid out; never asked first, then asked longest ago. A missed question counts as new again only when its word has no other question left. "Ask again soon" means first thing in the next round or review, with another question; it is not pushed back into the same round.
- **Skipped** questions count as seen but not as answered, so a lesson is "done" only when each one was answered.
- **Review**: a word known the last time comes back to be typed (reading or dictation), at most 5 a review, then as a card again. Path reviews take the best of 8 draws.
- **Custom quizzes with a number** (up to 200): a new quiz keeps its choice in the address (`pick=`), so a reload, resume or shared link has the same questions. "Go through all", links and recent quizzes without it are untouched.
- **Not remembered**: kana drills, speed rounds, checkpoints and mock exams (they are tests, or have no fixed questions).
- **Limits in the test** (`tests/repeat-rate.test.ts`): words 5% in round 2 and 10% in round 6, measured over all lessons of a level.
- **More sentences** (`content/extra/<level>.json`, written with `content/drafts/EXTRA-PROMPT.md`, checked and stored with `scripts/extra.ts`, judged with `scripts/judge/PROMPT-EXTRA.md`): asked with four or five options, typed, read or heard, in lesson practice only. A sentence knows the first lesson after which everything in it is taught; an earlier lesson uses it once 80% of the words up to there are learned. Options that would have made a sentence wait were left out where three easy ones stay.
- **Dialogues**: a talk takes the place of up to two questions of a round (15 as before), its two questions stand together, and it comes at most once a round. They count as 生活日語: that switch and "JLPT questions only" leave them out. Reports work as for every question.
- **Readings**: the judges miss a planted wrong reading more often than other faults, so every reading of the new sentences was also compared with the dictionary (`.judge/rep/readings.ts`) and each difference looked at in its sentence: none was wrong.
- **Failed sentences were dropped, not rewritten**; failed dialogues were repaired by hand and judged again by both judges.

Repeats in rounds 2 to 6 (reader of Chinese; `npx tsx scripts/repeat-rate.ts`):

| | before | after part 1 |
|---|---|---|
| N5 words | 34 53 63 65 69% | 0 0 0 4 12%, with part 2: 0 0 0 0 7% (10.3 rounds of different questions instead of 7.4) |
| N4 words | 40 59 62 67 70% | 0 0 2 3 5%, with part 3: 0 0 0 1 3% (12.1 rounds of different questions instead of 7.5) |
| N3 words | 33 49 60 64 69% | 0 0 1 1 1% |
| N2 words | 35 51 60 64 68% | 0 0 0 0 1% |
| N1 words | 32 51 57 63 68% | 0 0 0 0 1% |
| N5 grammar | 34 52 55 70 75% | 0 0 0 0 2% |
| N4 grammar | 25 53 61 67 80% | 0 0 0 5 19% |
| N3 grammar | 53 64 80 85 88% | 0 0 11 64 100%, with part 4: 0 0 0 0 0% (6.5 rounds of different questions instead of 4.3) |
| N2 grammar | 56 71 82 87 92% | 0 0 10 39 88%, with part 4: 0 0 0 0 0% (6.9 instead of 4.7) |
| N1 grammar | 50 69 82 89 89% | 0 0 2 50 99%, with part 4: 0 0 0 0 0% (6.7 instead of 4.6) |

Lessons that still have fewer than 6 rounds of different questions (reader of Chinese; rounds): N3 words 106 (2.6); N4 words 34 (4.2); N5 words 37 (4.7), 1 (4.9), 2 (5.0); N2 words 1 and 86 (5.8); N1 words 136 (5.8) and 137 (5.9); N4 grammar 16 (4.4), 13 (5.3), 11 (5.4), 6 (5.6); N5 grammar 12 (5.8). All N3 to N1 grammar lessons have 6 or more.

### The plan, word for word

> I'm asleep for about 10 hours, so nobody can answer you. Work through this whole plan by yourself.
>
> BEFORE YOU START
> 1. Save this whole plan (all rules and Parts 1 to 4) in PROGRESS.md.
> 2. Set up a recurring task in this session, every hour: "If the repeat-rate plan in PROGRESS.md isn't finished, carry on from where it stopped. If it is finished, cancel this task." This is so you start again by yourself after the usage limit resets.
>
> NIGHT RULES
> - Don't ask me anything. Take the safer choice and write it down in PROGRESS.md.
> - Commit and push after every small step, so nothing is lost if the limit hits.
> - If something fails twice, note it, skip it and go on.
> - Never deploy anything unjudged or with failing tests. If the live site breaks, roll back first, then look for the cause.
>
> MY EARLIER RULES (they apply to everything new)
> - Everything must be logically correct, with exactly one right answer. Nothing debatable or controversial. Unsure means drop it.
> - No speaking questions.
> - Nothing before it is taught. In N5, polite forms come first, and plain forms only from the step that teaches them.
> - Not crowded: short sentences, one language on the screen at a time, no extra text on the pages.
> - It must work for both kinds of user. Chinese readers get no question they can answer by matching characters. Non-Chinese readers get everything they need explained in English.
> - Skip, the report button, the question type switches and the "JLPT questions only" setting must work with every new question.
> - Don't use 舊詞 in new sentences, and don't mark something as a mistake if Japanese people really say it.
> - 用法 questions: every option is one sentence, and the right one is not clearly the longest.
> - Keep the practice mix rules (reading questions at most one third, and so on).
> - Don't burn my usage: at most 2 subagents at a time, on Sonnet.
>
> GOAL
> Repeating a lesson should not feel redundant. A reviewer built every lesson's practice 6 times (chinese reader, signature() from practiceMix.ts). Questions already seen: words 35-45% in run 2 and about 70% in run 6; grammar 28-56% in run 2 and 72-88% in run 6. But word lessons can already give about 9-10 rounds of different questions, N5/N4 grammar about 6, N3-N1 grammar only about 3.7 (worst 2.1). So the main cause is random picking, then one example sentence per word. Do the parts in order and deploy each before the next.
>
> PART 1: REMEMBER WHAT WAS ASKED (all levels, no new content)
> 1. Save which questions each learner has seen, when, and right or wrong. Keep it small and capped, separate from the main progress, and include it in the export file.
> 2. Practice, topic drills, conjugation drills and review pick in this order: never seen, then seen longest ago. A sentence used in the last two rounds of a lesson is not used again while others are left.
> 3. The same word or grammar point comes back in a different way. After a right answer, use a harder type (meaning, then in a sentence, then 搭配／用法／similar, then typing or building a sentence). After a wrong answer, ask it again soon, with another sentence or type if there is one.
> 4. A custom quiz with a chosen number of questions also prefers unseen ones. "Go through all", shared links and a quiz in progress must not change.
> 5. When a learner has done every question of a lesson, say so in one short line on the result page, 「這一課的題目你都做過了」, with a button to the next step and one to their mistakes. Practising again still works.
> 6. Add scripts/repeat-rate.ts, which measures the repeats for all lessons over 6 rounds, and a test for these limits: round 2 at most 5%, round 6 at most 10% for words. For grammar, no repeats until the lesson's questions run out. Changing only the wrong options does not make a question new.
>
> PART 2: N5
> 1. Two more example sentences for every word (759 words). Each shows a different everyday situation or a different use of the word. Changing only a name, number or place does not count.
> 2. In early lessons few words are known. A sentence may use later words or grammar if it is marked with the step where everything in it has been taught. It then appears only from that step on, so old lessons get fresh sentences as the learner moves forward.
> 3. One short dialogue or message per word lesson and grammar lesson (4 to 6 lines, a real situation, using that lesson's words), with 2 questions about what it means. Use the existing reading question screen, at most one per practice round.
> 4. Lesson pages stay as they are: don't show the extra sentences there. They are for practice only.
>
> PART 3: N4
> The same as Part 2 for all 719 words and all N4 lessons.
>
> PART 4: N3, N2, N1 GRAMMAR ONLY
> For each of the 386 grammar points: three more sentences in different situations, and at least one more good question (similar grammar, or a real mistake). Aim for at least 6 rounds of different questions per lesson. No new word sentences at these levels for now: measure again after Part 1 and tell me if any lessons are still short.
>
> CHECKING AND DEPLOYING
> - Quality over number. If a sentence is only filler, leave it out and tell me the count.
> - Every new sentence and question passes two separate judges, with planted bad ones to check the judges. They check my earlier rules above, natural Japanese, correct furigana, and correct 繁中 and English.
> - Follow WRITER-PROMPT.md. No new question types.
> - Keep ids and saved progress working, keep the limits on files per page, and keep offline use working.
> - For each deploy: tag first, all tests must pass, run the live smoke suite once, and roll back if it fails. Update CONTENT-REVIEW.md and PROGRESS.md.
>
> WHEN I'M BACK
> Give me one short report in plain words: what is live, what is left, the repeat rate before and after for each level, how many sentences, dialogues and questions were added and dropped, and anything you are unsure about.

## Counts

`npm run coverage -- --md` prints the full table for every module and level; `content/levels.json` lists the levels
that must have every module (`npm run coverage` fails otherwise, also in the deploy workflow).

| Level | Kana | Kanji | Words | Grammar | Conjugation | Topics | Reading | Listening | Mock | Path |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| N5 | 234 | 79 (8 lessons) | 712 (36 lessons) | 84 (14 lessons) | 127 verbs · 87 adj. + noun + だ | 17 pages · 265 quiz | 9 passages + 2 cloze | 29 scripts | 14 item types | 88 steps |
| N4 | – | 166 (17 lessons) | 659 (33 lessons) | 111 (16 lessons) | 244 verbs · 60 adj. | 15 pages · 196 quiz | 10 passages + 2 cloze | 32 scripts | 15 item types (+ 用法) | 93 steps |
| N3 | – | 367 (37 lessons) | 2107 (105 lessons) | 116 (17 lessons) | 773 verbs · 165 adj. | 14 pages · 184 quiz | 14 passages + 2 cloze | 39 scripts | 17 item types | 187 steps |
| N2 | – | 367 (37 lessons) | 1724 (86 lessons) | 138 (18 lessons) | 497 verbs · 136 adj. | 10 pages · 135 quiz | 16 passages + 2 cloze | 38 scripts | 19 item types (+ 語形成) | 166 steps |
| N1 | – | 1232 (123 lessons) | 2682 (134 lessons) | 132 (17 lessons) | 1109 verbs · 279 adj. | 9 pages · 124 quiz | 18 passages + 2 cloze | 38 scripts | 18 item types | 299 steps |

## Done

- **Licences checked.** open-anki-jlpt-decks: MIT (c) 2020 Jamie Sinclair. tanos.co.uk lists: Creative Commons BY (site is offline; confirmed from the archived "Use my data" page, snapshot 2025-01-24). JMdict via jmdict-simplified 3.6.2 (2026-11-30): CC BY-SA 4.0, EDRDG attribution required. Credited on the About page (`about.sources.*`), in `LICENSE-DATA.md` and in `README.md`.
- **Tooling.** Vite + React + TypeScript + Tailwind v4, HashRouter, vite-plugin-pwa, wanakana, zod, Vitest, Playwright. Vite base `/jlpt-study/`.
- **Data pipeline** (`scripts/`, documented in `content/README.md`): `data:import`, `data:export`, `data:check`, `data:merge`, `validate`. Schemas in `src/data/schema.ts`. Simplified / Japanese-only character list in `scripts/lib/hanzi.ts`.
- **N5 content, complete.** Vocabulary: `content/vocab/n5/base.json` (ids frozen) + `done/batch-01…12.json`. Grammar: `content/grammar/n5/outline.json`, `lessons.json`, `lesson-01…14.json`. Checkpoint: `content/checkpoint/n5.json`. Built output in `src/data/` (committed).
- **App.** Language picker and header toggle (zh-Hant / English, "show both"), furigana (always / on tap / hidden), romaji, dark mode. Pages in `src/pages/`: Home dashboard, Level, VocabLesson, Grammar (lesson + point), Practice, Review (SM-2), Mistakes, Checkpoint, Placement, Search, Settings (export / import / reset, unlock all), About. All text comes from `src/i18n/*.json`.
- **Exercises.** Flashcards with SM-2, meaning multiple choice (both directions), typed reading (romaji → kana), listening (hidden without a Japanese voice), grammar fill-in and particle choice, ★ ordering, timed matching. Keyboard: 1–4 and Enter.
- **Checkpoint engine.** 38 questions for N5 in eight sections (four of them conjugation), optional 40-minute timer, per-section score, 70% to pass, unlocks the next level and awards a badge, weak-point list, answer review. Placement test and "Unlock all levels".
- **Verb conjugation (動詞變化).**
  - *Engine:* `conjugate(word, reading, group, form)` in `src/lib/conjugate.ts` — one pure function behind every table, example and question. 15 verb forms × 3 groups, 6 adjective forms × 2 types, with the exceptions (行く, 問う, ある → ない, いらっしゃる / くださる / なさる / おっしゃる / ござる, くれる, いい, the こ / き / く readings of 来る). Tests: `tests/conjugate.test.ts`.
  - *Data:* every verb has `verbGroup` (1 / 2 / 3) and every adjective `adjType` (`i` / `na`) in `content/vocab/<level>/base.json` and the built files. `data:import` writes them, `npm run data:class` re-derives them from the part of speech (`src/lib/wordClass.ts`), and `npm run validate` fails when one is missing or does not match. N5: 127 verbs (78 / 30 / 19) and 87 adjectives (61 い / 26 な).
  - *Reference page* `/conjugation` (`src/pages/Conjugation.tsx`): the three groups, how to tell the group, the look-alike Group 1 verbs, a rule card per form with its level (N5 / N4) and links to grammar points, the て / た sound changes, する / 来る / ある / honorifics, adjectives including いい. Text lives in `content/conjugation/reference.json` (both languages, furigana markup); every example on the page is produced by the engine, and validation checks the text against the engine.
  - *Word page* `/word/<id>` (`src/pages/Word.tsx`): full conjugation table for any verb or adjective, linked from every word card ("All forms").
  - *Drill* `/conjugation/drill` (`src/pages/ConjDrill.tsx`, generators in `src/lib/conjDrill.ts`): the learner picks levels, verb forms, adjective forms, question types and length. Typed answers (kana via wanakana), multiple choice with typical learner mistakes as wrong options, and "Which group is this verb?". A wrong answer shows the rule. Accuracy per form is kept in `progress.conj`; each word-in-a-form has its own SRS card and Mistakes entry under the id `<vocab id>#<form>` (or `#group`), so Review and Mistakes practice bring it back.
  - *Checkpoints:* a "Conjugation" section — the N5 forms for N5 → N4, every form from N4 → N3 on (`checkpointVerbForms`).
- **Noun + だ** is a conjugation class of its own (`conjugate(word, reading, 'noun', form)`, five forms), with a table on the conjugation page.
- **Modules beyond vocabulary and grammar** (authoring rules in `content/README.md`, "Modules beyond vocabulary and grammar"):
  1. *Kana* `/kana`: 清音, 濁音, 半濁音, 拗音, 促音, 長音 and extended katakana in one chart per script, tap to hear a character and watch its KanjiVG stroke order; look-alike tips and a typing table. Drill `/kana/drill` (recognise, pick, type, listen; any groups and size) and a 40-question skip test `/kana/test` (90% marks kana done). Data: `src/lib/kanaChart.ts`, `src/lib/kanaDrill.ts`, notes in `content/foundations/kana.json`.
  2. *Pronunciation* and 3. *Sentence basics*: topic pages (long vowels, っ, ん, devoiced vowels, pitch accent with 箸 / 橋 / 端 drawn by `PitchWord`; word order, は / が, です / ます, questions, negation, modifiers).
  4. *Kanji*: `npm run data:kanji -- <level>` imports on / kun readings, meanings, stroke count and radical from KANJIDIC2 3.6.2; `npm run data:strokes` imports KanjiVG 20260714. `content/kanji/<level>/notes.json` adds the readings to learn, Chinese meanings, Taiwan forms, notes where Japanese differs from Chinese, compounds and false friends. Pages: kanji lessons, `/kanji/<id>` with animated stroke order. Drills: reading, meaning, choose the kanji, compounds (`src/lib/kanjiDrill.ts`); every kanji has an SRS card and Mistakes entry.
  5. *Conjugation*: see above.
  6–13. *Topics* `/topic/<id>?level=` with a drill per level `/topic/<id>/drill/<level>` (80% marks it done): particles, numbers and counters, こそあど, question words, conjunctions, ending particles, giving and receiving, transitive / intransitive, keigo, casual speech, onomatopoeia, idioms, proverbs, loanwords, confusables; 四字熟語 is tagged N2 / N1. Content: `content/topics/<topic>/<level>.json`, index `content/topics/index.json`.
  14. *Reading* (`content/reading/<level>/`): every format of the level (N5: short, medium, information retrieval, text grammar), passages with glossary, questions, translations and explanations.
  15. *Listening* (`content/listening/<level>/`): scripts read by the device's Japanese voice at 0.7 / 0.85 / 1×, transcript shown or hidden, spoken-only options hidden as in the test, and a note that TTS is not natural audio.
  16. *JLPT guide* `/guide/<level>`: sections, timing, scoring scales and pass marks from jlpt.jp (cited, with archived copies), and every item type with a strategy. Content: `content/guide/guide.json`.
  17. *Mock exam* `/mock/<level>`: timed section by section with the official minutes, questions per item type as in `guide.json`, a score report per scoring section with pass marks, a per-type table, weak items added to Mistakes.
  18. *Study path* `/path/<level>` (`content/path/<level>.json`): stages through every lesson, topic, format, the guide, the mock and the checkpoint; the next step shows on Home and on the level page. Progress covers every module (`progress.done`, SRS cards for kanji and topic quizzes, scores for reading, listening and the mock); backups include it.
  19. *Coverage* `npm run coverage` (`scripts/coverage.ts`).
  - *Navigation:* a Learn tab (`/learn`) lists the path, foundations, conjugation, topics and exam skills; the level page has Vocabulary, Grammar, Kanji, Reading and Listening tabs.
- **Credits** for KANJIDIC2 (CC BY-SA 4.0), KanjiVG (CC BY-SA 3.0, © Ulrich Apel), the kanji level lists (Jonathan Waller, CC BY, via davidluzgouveia/kanji-data, MIT) and jlpt.jp are on the About page, in `LICENSE-DATA.md` and in `README.md`.
- **Quality gates.** `npm run validate` ✓, `npm run coverage` ✓, `npm test` ✓ (225 tests in `tests/`), `npm run build` ✓, `npm run e2e` ✓ (four mobile tests, Pixel 7 viewport, `e2e/smoke.spec.ts`).
- **Deploy workflow:** `.github/workflows/deploy.yml` (validate, coverage, test, build, publish to GitHub Pages on push to `main`).

## Next

**Phase 2 (N4) done (2026-12-05).** Every module, 用法 (usage) items in the checkpoint and the mock (`UsageSchema`, `usageQuestion`; `data:check` verifies each option contains the word), `npm run data:path -- <level>` drafts the study path (N4's topic order then adjusted by hand), the N4 grammar ids are linked from the N4 forms in `content/conjugation/reference.json`, and a test checks that every finished level supplies its whole mock.

**Phase 3 (N3) done (2026-12-06).** 2107 words in 36 batches, 116 grammar points in 17 lessons, 367 kanji with notes (16 false friends), 14 topic pages, reading (short 6, medium 4, long 2, info 2, cloze 2), listening (task 8, point 8, summary 5, utterance 6, quick 12), a checkpoint with 16 paraphrase items, 4 passages and 16 用法 items, and a 187-step path (topic order adjusted by hand: keigo next to the polite-request lesson). Also:
- 概要理解 (summary) is played as in the test: the question is heard only after the talk (`clipLines`, `transcript`, test in `tests/modules.test.ts`).
- The word lists merge other spellings of one word (手ごろ / 手頃, 日にち / 日日) and the N3 list was cleaned the same way by hand (`content/vocab/overrides.json`); N2 and N1 were re-imported.
- `scripts/lib/hanzi.ts` now also rejects 戦産労穏掲撃恒穂瀬巣稲廃謡竜塁税鋭脱閲査曽姫呉姉 in Chinese text.
- Conjugation: 愛する → 愛さない / 愛せる / 愛そう (exception `kanjiSuru`); other one-kanji する verbs (達する, 関する) have no できる potential.
- For native review: 働 and 込 are Japanese-made kanji; their `tw` field gives the nearest Chinese words (動, 入). Some N3 distractors are only wrong in context; the casual and ending-particle pages overlap and link to each other.

**Phase 4 (N2) done (2026-12-06).** 1724 words in 29 batches, 138 grammar points in 18 lessons, 367 kanji with notes (16 false friends), 10 topic pages including the new 四字熟語 page, reading (short 6, medium 4, integrated 2, thematic 2, info 2, cloze 2), listening (task 7, point 8, summary 6, quick 13, integrated 4), a checkpoint with 16 paraphrase items, 4 passages, 16 用法 and 53 語形成 items, and a 166-step path (conjunctions moved next to the reason and cause lesson). Also:
- 語形成 (word formation): `npm run data:wordform -- <level>` drafts items from the affixes in `content/word-formation/affixes.json`, using only common JMdict compounds; wrong options are checked against JMdict and a list of real words JMdict lacks. Items live in `content/word-formation/<level>.json` and appear in the checkpoint and the mock.
- 〜ずる verbs conjugate like 〜じる verbs (応じない, 応ずれば / 応じれば; exception note `zuru`).
- The N2 list now uses the usual spellings (落ち着く, 関わる, 引き受ける, ひっくり返す, 田んぼ, タイヤ …) with the list form as `alt`, and drops seven duplicates of easier words (`content/vocab/overrides.json`).
- A saved language code the app does not know no longer blanks the page; the language picker shows again (`mergeSaved` in `src/store/settings.ts`).
- For native review: some fill-in distractors are wrong only in context; 統合理解 listening uses one printed question per conversation (the test's two-question form is not modelled).

**Phase 5 (N1) done (2026-12-06).** 2682 words in 45 batches, 132 grammar points in 17 lessons, 1232 kanji with notes in 123 lessons (24 false friends), 9 topic pages (no casual-speech page at N1), reading (short 6, medium 4, long 2, integrated 2, thematic 2, info 2, cloze 2), listening (task 7, point 8, summary 6, quick 13, integrated 4), a checkpoint with 16 paraphrase items, 4 passages and 16 用法 items, and a 299-step path (keigo moved to the lesson before formal and written expressions, onomatopoeia to the feelings lesson). Also:
- The kanji notes were written in eight themed parts and joined with whole lessons sorted by the median frequency rank of their kanji, so common kanji come first; the last lesson (12 kanji) holds name kanji such as 亨, 寅 and 鴻.
- N1 word-list fixes live in `scripts/n1-fixes/`: `n1-list-notes.md` records the list problems each vocabulary writer reported, and `n1-fix-1.cjs`, `n1-fix-2.cjs` and `n1-fix-3.cjs` apply them (batches 01–18, 19–36, 37–45): usual spellings with the list form as `alt`, stray 〜 on plain words, parts of speech, duplicates dropped, example sentences rewritten to the new spelling. Each script edits `content/vocab/n1/base.json`, `todo/` and `done/` and adds the same changes to `content/vocab/overrides.json`, so a re-import keeps them. Run from the repository root (`node scripts/n1-fixes/n1-fix-1.cjs`); running one again changes nothing. The three rounds took the list from 2688 to 2682 words and added 106 overrides; `npm run data:class` was run afterwards.
- For native review: the N1 glosses and notes for rare kanji (mostly seen in names); words the list keeps although they are grammar-like (〜どころか, にもかかわらず) are taught as vocabulary in lesson 1; kanji-reading distractors can add a long vowel no word has (勧告 → かんこくう).

**Phases 2–5: N4, N3, N2, N1**, one level per phase, each with **every module**. Follow "Workflow for one level" in
`content/README.md`. A phase is done when the level is in `content/levels.json` and `npm run check` and `npm run e2e` pass;
then commit, deploy and report the coverage table.

Every phase includes:

- [ ] Vocabulary: import, zh-Hant batches, lessons (`data:import`, `data:export`, `data:check -- vocab`).
- [ ] Kanji: `data:kanji`, `data:strokes`, `notes.json` with notes on how Japanese differs from Chinese, compounds, false friends.
- [ ] Grammar: outline, lessons, fill-in and ★ ordering exercises.
- [ ] Conjugation: `verbGroup` / `adjType` for the new words (validated); new forms or exceptions in `conjugate()` with tests.
- [ ] Topics at this level (see the list below), each with sections and a quiz.
- [ ] Reading: every reading format of the level, plus text grammar (cloze).
- [ ] Listening: every listening format of the level.
- [ ] Guide: already written for all levels in `content/guide/guide.json`; re-check against jlpt.jp.
- [ ] Mock: every item type of the level has questions (generators for new types in `src/lib/mock.ts`).
- [ ] Study path `content/path/<level>.json`.
- [ ] Checkpoint file `content/checkpoint/<level>.json`.
- [ ] Add the level to `content/levels.json`; `npm run check`, `npm run e2e`, deploy, report.

| Phase | Topics at this level | Reading formats | Listening formats | New mock item types |
| --- | --- | --- | --- | --- |
| 2 · N4 | particles, numbers, こそあど, question words, conjunctions, ending particles, giving and receiving, transitivity, keigo, casual, onomatopoeia, idioms, proverbs, loanwords, confusables (15) | short, medium, info, cloze | task, point, utterance, quick | `usage` (用法) |
| 3 · N3 | particles, numbers, こそあど, conjunctions, ending particles, giving and receiving, transitivity, keigo, casual, onomatopoeia, idioms, proverbs, loanwords, confusables (14) | short, medium, long, info, cloze | task, point, summary, utterance, quick | — |
| 4 · N2 | particles, conjunctions, keigo, casual, onomatopoeia, idioms, proverbs, **四字熟語**, loanwords, confusables (10) | short, medium, integrated, thematic, info, cloze | task, point, summary, quick, integrated | `wordFormation` (語形成) |
| 5 · N1 | particles, conjunctions, keigo, onomatopoeia, idioms, proverbs, **四字熟語**, loanwords, confusables (9) | short, medium, long, integrated, thematic, info, cloze | task, point, summary, quick, integrated | — |

Phase 2 (N4) is done: all of the above, and the N4 forms (可能, 意向, ば, たら, 命令, 禁止, 受身, 使役, 使役受身) in `content/conjugation/reference.json` link to their N4 grammar points.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml` (validate, coverage, test, build, publish). Pages is set to "GitHub Actions" as its source. The GitHub CLI lives at `C:\Program Files\GitHub CLI\gh.exe` and is logged in; git has no credential helper configured for GitHub, so push with
`git -c credential.helper= -c "credential.helper=!'/c/Program Files/GitHub CLI/gh.exe' auth git-credential" push` (or run `gh auth setup-git` once). Run `npm run check` before pushing, then `gh run watch` and open the live URL in a mobile viewport.

## Notes for whoever continues

- Content writers' conventions worth keeping: words are spelled as in `base.json` (私, 友達, 今日 with furigana); single-particle grammar points use bare `keys` and each example must contain exactly one match; some fill-in questions are one-line dialogues (`A「…」B「…」`) because only context makes the wrong option wrong.
- The N5 outline teaches the ない-form in lesson 9 but lesson 8 already needs it; lesson 8 (n5-g-044) carries a short "how to make it" summary. Plain forms of adjectives and nouns are explained inside n5-g-057–059 rather than in a point of their own.
- `README` says a checkpoint needs at least 12 paraphrase items and 3 passages; the schema only enforces 6 and 2.
- Kanji questions underline whole furigana groups, so a counter such as 〜人 can be asked inside `{三十人|さんじゅうにん}`.
- Conjugation: a Group 3 entry that is a noun (勉強, `vs`) is conjugated as 勉強する. 愛する and one-kanji する verbs are handled in `irregular()` (`src/lib/conjugate.ts`); 〜ずる verbs (信ずる) still need a rule when N2 arrives. The potential of できる, 分かる, 要る, 見える and 聞こえる is hidden (`NO_POTENTIAL`).
- Progress ids containing `#` are conjugation cards; the home-page "learned" counts skip them.
- Kanji-reading distractors: when a word has too few plausible wrong readings, the generator uses other readings of the same kanji in the level, then other one-kanji readings of the same length (`src/lib/checkpoint.ts`). Context questions skip words whose target is only part of a furigana group.
- Listening uses the Web Speech API; with no Japanese voice the player says so and the transcript is the fallback. Kana drills are not tracked as SRS cards (the skip test marks kana done).
- Possible later improvements: the main bundle includes zod (used for import validation) and the font CSS is large (~90 kB gzip); both are fine for now.

## Custom quiz (自訂測驗), batch 1

`/quiz` (from Learn and from every level page): the learner picks sources, options and a mode, and takes a quiz built from them. Code: `src/lib/customQuiz.ts` (sources, sampling, scoring, share links), `src/data/quizContent.ts` (loading), `src/pages/Quiz.tsx` (builder, run, results), `src/store/quizzes.ts` (presets and recent quizzes, key `jlpt.quizzes.v1`).

- **Sources**, any combination across levels: vocabulary, grammar and kanji lessons, topics, conjugation forms (the forms of each level's drill step), reading and listening formats, My mistakes and Due for review. Quick select: everything finished on the path (a skipped step is not finished), all of a level, my mistakes, skipped steps, due for review; each adds to the selection, and Clear empties it.
- **Options:** (sizes and timer changed later, see "Custom quizzes of any size") 10 / 20 / 30 / 50 / custom (1–200) questions, capped at what the selection has; the question types the selection can give; mixed or grouped by source; Practice (feedback after each question, Skip button and S key) or Test (results at the end, timer off or 5–60 min).
- **Results:** overall, per source and per question type; wrong answers go to Mistakes (skipped ones do not); Retry wrong ones (wrong and skipped); same questions again; new questions; share; save as a preset. Test mode also shows every question again with the answers. Recent quizzes keep the last 10 with their scores, and Same questions retakes one with its seed.
- **Share link:** `#/quiz/take/<seed>?src=…&types=…&n=…&order=…&mode=…&min=…&seed=…&fp=…`. The selection and seed give the same questions on any device. `fp` is a fingerprint of the questions: when the friend's app builds different ones (other content), the intro says so.

Decisions (made without asking):
- **One question per item** ("no repeated items"): a word, grammar point, kanji, topic question, conjugation of a word, reading question or listening item is asked at most once, even when two sources contain it. A grammar lesson therefore gives as many questions as it has points.
- **Taught before use, per source:** a word question's wrong options are words of lessons at or before its own (in path order); a grammar pattern question offers only patterns taught by then; kanji questions use only words and kanji taught by that kanji lesson (easier levels count as taught; a wrong option still may not form any real word); conjugation questions use the words of easier levels and of this level's lessons before its drill step. A mistake or due card is asked as at its own step. Unit tests check all three and fail when the limits are removed.
- **Even spread:** the sources take turns in a fixed order (level, kind, lesson), so the result does not depend on the order they were clicked; a source that runs out leaves its turns to the others. Each source also takes turns through the chosen types.
- **Typed answers are Practice only.** Test mode is multiple choice, as in the exam; those types are greyed out there.
- **Flash cards and the timed matching game are left out:** they are self-graded or timed, so scores could not be compared.
- **Without a Japanese voice** a "hear a word" question shows the word in kana; listening items show their transcript, as elsewhere.
- **My mistakes and Due for review in a link:** the link carries the item ids behind them, so a friend gets the same questions. In a preset they stay live (the lists at the time it is run).
- **Offline:** the app and N5 are in the precache and an opened level is saved whole (see "Smaller first visit"), so the builder and quizzes on those levels work offline; the e2e test finishes a quiz with the network off. The draft selection is kept on reload but not when leaving the page (use a preset to keep one).
- **Tests:** `tests/custom-quiz.test.ts` (sampling, spread, no repeats, cap, types, grouped order, taught before use, share-link round trip, a friend's identical questions, bad links, scoring), `e2e/custom-quiz.spec.ts` (build from Learn and a level page, keyboard and Skip, retry, Test mode with timer and Mistakes, share to a fresh device in Chinese, presets, offline, 375 px, desktop, dark mode, quick clicks).

## Clearing the N4–N1 word baseline (BUGS.md T-09)

Decisions (no questions were asked; the owner was away):
- **Strict vs natural.** Vocabulary, grammar, kanji, topic and checkpoint questions are strict at every level. N3–N1 reading and listening questions may use a not-yet-taught word when the passage `glossary` / the item's new `gloss` explains it. N5 and N4 stay strict, so the N5 reading questions that leaned on a glossary were rewritten too.
- **Extra vocabulary lesson.** Common words that are on no list are added to the level's vocabulary as one named lesson ("Extra everyday words"), placed first in the path. Words that are on a later list (e.g. 筆者, which is N2 lesson 45 but used in N3 reading) are not duplicated: they are glossed at N3.
- **Rewrites** are done by Sonnet subagents (two at a time) with a checker that applies the same word audit to a candidate sentence; the diffs are reviewed and `npm run validate` is the final judge.
- **Not changed:** passage and script texts are not checked (only questions and options), as before. Checkpoint passages have no glossary, so they are strict.

Status per level (updated as each level is deployed):
- N4: cleared (141 questions: grammar and topic items, 25 reading, listening and checkpoint items, N5 reading, and seven extra words). Pushed as 73c648c and deployed. Live tests: 53 passed, 12 failed in the parallel run (timeouts against the live site) and all 12 passed on the rerun with --last-failed --workers=1, so 65/65.
- N3: cleared (131 questions: grammar, topics, cloze, reading, listening with item gloss, checkpoint; six extra words). Pushed as 79c0b82 and deployed. Live tests: 65 of 65 passed.
- N2: cleared (185 questions: grammar, topics, reading with glossary entries, listening with item gloss, checkpoint; 14 extra words). Also 16 extra N1 words (体調, 新作, 若者, 終電…) added as an N1 lesson. Pushed as a8127c7 and deployed. Live tests: 65 of 65 passed.
- N1: cleared (the last 246 questions; 16 extra words; N1 reading uses passage glossaries and listening uses item glosses; strict for grammar, topics and checkpoint). The baseline file is now empty. Pushed as f170b1e and deployed. Live tests: 65 of 65 passed.

Known issue found during this work, since fixed: `npm run data:check -- grammar` failed on N4 grammar lessons 01 and 02 and N1 lesson 13, because `outline.json` still had three pattern spellings the content review had changed. The outline now has the reviewed spellings (BUGS.md T-10).

## Full path coverage (every level's path covers the whole level)

Audit before this work: every path already had every vocabulary, grammar and kanji lesson, topic, reading and listening set, the guide, the checkpoint and the mock exam, each once. Missing: review steps, conjugation as real lessons (one drill step per level), and the order (the mock came before the checkpoint). Step counts before: N5 90, N4 94, N3 188, N2 167, N1 300.

What was built:
- **`npm run coverage:path`** (scripts/coverage-path.ts, scripts/lib/pathCoverage.ts): per level, content the path does not reach, reaches twice, or that does not exist, plus the order rules. `npm run validate` fails on the same problems. Every path must have the conjugation lessons (N5, N4; one drill step of all forms at N3–N1), a review every 8–10 steps (each covering at least 3 steps, at least one quizzable), each conjugation lesson before the grammar lesson that first uses its forms (`LESSON_BEFORE_GRAMMAR`), and the checkpoint then the mock exam as the last two steps.
- **Conjugation lessons** (`/level/:level/conjugation/:lesson`, src/pages/ConjLesson.tsx, src/lib/conjLessons.ts, the `lessons` of content/conjugation/reference.json): a one-line rule, a table for the three groups (sound changes for て / た), examples with taught words only, and a 12-question drill that mixes typing the form, choosing it, spotting the wrong change and the odd one out (the groups lesson: which group, odd one out). Distractors are only forms taught by then. 80% finishes the step; Skip works on the path and per question; the page links to /conjugation. `?seed=` gives the same questions again. N5: groups, ます (ません, ました, ませんでした), adjectives, て, ない, dictionary form, た and なかった. N4: potential, volitional, ば (and たら), imperative and prohibitive, passive, causative, causative-passive. N3–N1 keep the one drill step of all forms.
- **Review steps** (`/level/:level/review/:n/:seed`, src/pages/PathReview.tsx): a custom quiz (Practice, mixed, every question type, 10–15 questions) on the steps since the previous review; 80% finishes the step. The seed is in the address, so a reload resumes the same questions. Reviews are placed by `npm run data:reviews -- <level>` (scripts/path-reviews.ts), which is idempotent.
- **Level progress on Home = path progress** ("x / y steps · z%").
- **Saved progress** (store and backup version 3): a finished or skipped old conjugation step finishes or skips each lesson that replaced it; reviews before the furthest step a learner had reached (not counting the new lessons) are marked done the first time the path is opened; a new or empty save gets nothing carried over.
- Fixed on the way: the lesson word list compared level ranks the wrong way round (an N4 lesson would have had no N5 words); a new `?seed=` on the drill address kept the old run.

Decisions:
- The verb-groups lesson comes after vocabulary 6 (20 verbs taught), before grammar 3 needs ます / ません. The Group 1 look-alikes (帰る, 入る, 走る, 知る, 切る) are named in the lesson's table although the words themselves come later (帰る and 入る in vocabulary 10); the drills use them once taught. The lesson rules also mention する and 来る before 来る is taught as a word.
- Reviews never sit in the exam stage; the last one comes right before it when at least three steps are left.

Status per level:
- N5: 107 steps (was 90): 7 conjugation lessons replace the drill step, 11 reviews, checkpoint then mock exam last. Pushed as f3fc3e6 and deployed. Live tests: 72 passed, 2 flaky (their trace files were removed by a local run at the same time; both passed on retry), so 74/74.
- N4: 111 steps (was 94): 7 conjugation lessons (potential before grammar 1, volitional before 2, ば before 3, imperative before 4, passive, causative and causative-passive before 8) replace the drill step, 11 reviews, checkpoint then mock exam last. Pushed as 40dcb76 and deployed. Live tests: 74 passed; the new N4 path test read the step list before the live page had drawn it (it now waits for the last step) and then passed, so 75/75.
- N3: 209 steps (was 188): 21 reviews, checkpoint then mock exam last; N3 keeps the one drill step of all verb forms (every form is taught by N4). Pushed as a14ce17 and deployed. Live tests: 75 of 75 passed.
- N2: 186 steps (was 167): 19 reviews, checkpoint then mock exam last; one drill step of all verb forms. Pushed as 3c674a6 and deployed. Live tests: 75 of 75 passed.
- N1: 333 steps (was 300): 33 reviews, checkpoint then mock exam last; one drill step of all verb forms. With every level converted, the rules apply to all paths (the `PATH_V2` gate is gone). Pushed as 8207acf and deployed. Live tests: 75 of 75 passed; the live Home cards show 107 / 111 / 209 / 186 / 333 steps.

Known flaky test, not touched by this work: `e2e/bughunt.spec.ts` "after flipping a flash card on a short phone…" failed twice in full local runs (74 of 75) and passes 10 of 10 on its own; it looks like a timing issue under load.

## Mixed question types, batch 1

Request: practice felt repetitive. Nine new kinds of question, mixed in every session.

What was built:
- **The kinds** (src/lib/practiceGen.ts; views in src/components/questions.tsx):
  - Dictation (聽寫): hear a word, or a short sentence (18 kana or fewer), and write it in kana. A particle は / へ / を may be written as it sounds (わ / え / お).
  - Sentence building: build the Japanese for the meaning by tapping the book's four pieces between the sentence's start and end. Every order the pieces allow is accepted (phrases marked by a case particle may swap).
  - Error spotting (找錯): a grammar exercise with one wrong choice in it; tap the wrong part, then see the fix and whether it was a particle, a form or a word. は, も and particles that can stand in for each other (に/へ, を/が …) are never the mistake.
  - Typed cloze: type the form in the blank, with the word to change, the grammar pattern and the meaning shown. Vocabulary lessons also blank a lesson word inside a sentence met earlier.
  - Odd one out (哪個不同類): three words share a category, word type or verb group. A set is rejected if any other trait sets a different word apart, or if a word has two dictionary entries.
  - Best reply (應答): the line of a quick-response listening item, read; choose the natural reply.
  - Transformation: rewrite the highlighted verb at the end of a sentence (polite ↔ plain, negative, past, potential at N4), typed. Only forms whose conjugation lesson is done. A sentence about tomorrow is not put in the past.
  - Numbers by ear: numbers, times, dates and prices; type the digits (3:15, 4/12).
  - Minimal pairs: which of two taught words (or て-forms) was said: long vowels, small っ, ゛, small ゃゅょ, ん.
  - Closest meaning (言い換え): one taught word with the same main meaning in both languages; pronouns, numbers and conjunctions are not asked.
- **Mixing** (src/lib/practiceTypes.ts, src/lib/practiceSession.ts): each question's kind is picked by weight; then never more than two of one kind in a row. Kinds the learner's current mistakes were made in weigh up to 3× (each mistake now saves its kind, `t`). Settings has a switch per kind; meaning and fill always stay on.
- **Taught before use**: words only from vocabulary lessons at or before the step; sentences only from grammar exercises at or before it (the strict checker covers them); forms only after their lesson.
- **Tests**: tests/fuzz-questions.test.ts runs every generator at steps along all five paths with several seeds, checking taught-before-use, one right answer and the mixing rules. tests/practice-types.test.ts has the answer checks and a regression test for each problem found while sampling; 11 mutations, all caught. e2e/question-types.spec.ts has one test per kind (phone light English, desktop dark Chinese), with a fake Japanese voice that records what is spoken.

Fixed on the way:
- A transformation took きます in 行きます for 来ます.
- そこ / あそこ and 千 / 一 came up as synonyms.
- Typed cloze without the word to change had more than one answer.
- Enter did not check a built sentence while a tapped tile had focus.

Not done:
- Passive and causative transformations: those sentences need their particles changed too (先生が私を褒めた → 私は先生に褒められた), which a one-word rewrite cannot ask fairly.
- N1 has no sentence dictation: all of its exercise sentences are longer than 18 kana. Its words are dictated instead.

Status: pushed as 4d582ee and deployed. The first live run failed 1 of 84: the review-step test drew a sentence-building question on its random seed, and its helper could not answer it (or tell dictation questions apart, since they all show the same text). The helpers now read each question's kind and items (ba93fc9). Live tests: 84 of 84 passed.

## Hands-on question types, batch 2

Request: handwriting, kanji building, memory pairs and the speed round (speaking left out on request: no code, no setting).

What was built:
- **Stroke data**: KanjiVG (r20260714, CC BY-SA 3.0) downloaded into the git-ignored raw/kanjivg/. `npm run data:strokes` already wrote the stroke paths per level; the new `npm run data:parts` (scripts/import-parts.ts, scripts/lib/kanjiParts.ts) writes src/data/kanjiParts.json: each kanji's first split into parts, kept only when every stroke sits in a named part and every part is a plain CJK character (a part split around another, 囗 in 国, counts once). Kanji with parts: N5 29 of 79, N4 105/166, N3 239/367, N2 281/367, N1 920/1232.
- **Handwriting** (src/lib/strokes.ts, WriteView in src/components/handsOn.tsx): trace a kanji (meaning and readings shown) or a kana (romaji shown) stroke by stroke on a canvas over its outline, with mouse, pen or touch. Each stroke is resampled and compared with the expected one: a stroke drawn backwards is a direction slip, a later stroke drawn first is an order slip, anything else a shape slip. After a slip the stroke turns amber with a red dot at its start; three slips draw it in. H (or the button) shows the next stroke, counted as a slip. Right only with no slips. Over every stroke of every kana and kanji: an exact trace is always accepted, every later stroke drawn first is flagged, and a reversed long stroke is caught except where a stroke is its own reverse.
- **Kanji building** (PartsView): the meaning (with the kanji hidden, ○) and readings, six tiles; pick the kanji's parts in any order, number keys 1–6 and Enter. Wrong tiles are parts of kanji taught by then (then common parts), never one of the answer's own parts.
- **Memory pairs** (MemoryView): turn two cards at a time to match word ↔ meaning (vocabulary practice) or kanji ↔ reading (kanji practice). No two words share a meaning, and no reading card fits two kanji. A pair is missed only when a card of it is turned wrongly after its partner was seen; missed pairs go to Mistakes. Arrow keys move between cards.
- **Speed round** (src/lib/speedRound.ts, src/pages/Speed.tsx; button on every vocabulary and kanji lesson page): 60 seconds of yes/no ("食べる: to eat?") or one-of-two meanings, keys 1/← and 2/→, S skips. A wrong meaning is never one the word shares. A short lesson is topped up with earlier lessons of the path. The best score of each lesson is kept (progress `speed`, in exports; older exports load with none). Every answer counts for review; wrong ones go to Mistakes.
- **Where they come up**: kanji practice (tracing or building for about half the lesson's kanji, mixed in, memory pairs last), vocabulary practice (ends with the matching game or memory pairs, by weight), the kana drill's new Write mode, Mistakes (a missed kanji can come back as building or tracing), custom quizzes with kanji sources (building and tracing in Practice mode only) and the path's review steps. Settings has a switch for each of the three kinds.
- **Tests**: tests/hands-on.test.ts (stroke matcher on every stroke, parts on every kanji lesson of every level, memory and speed-round answers on every lesson, the store and export, the custom quiz and Mistakes); 15 mutations, all caught (one more, keeping the game last, is equivalent: mixing already keeps it last). e2e/hands-on.spec.ts has one test per kind (phone light English, desktop dark Chinese), drawing with the mouse along the outline. The older e2e answer loops use the new e2e/handsOn.ts helper.

Fixed on the way:
- A short stroke drawn backwards counted as right; direction now goes by the better fit.
- A Chinese meaning gave the kanji away when building it (間 in 空間).
- The speed round's red ring stayed on the next question, and it had no way to quit.

Status: pushed as 964e566 and deployed. Live tests: 91 of 91 passed.

## Share link: compare scores

The audit after batch 2 found one gap: the results page said a friend could compare scores, but the link did not carry the score, so the friend never saw it. A link shared from the results now carries the sharer's score (`vs=7-10`). The friend sees it before starting ("Your friend got 7 of 10. Can you beat that?") and, at the end, both scores as percentages and who is ahead. Their own share link then carries their score. A score changed by hand into nonsense is dropped and the quiz still runs. Tests: tests/custom-quiz.test.ts (round trip, bad scores, the comparison; 4 mutations caught) and an e2e test in e2e/custom-quiz.spec.ts.

Status: pushed as 92b708e and deployed. Live tests: 92 of 92 passed.

## Handwriting on touch screens (WebKit, Firefox)

The batch 2 e2e tests (e2e/hands-on.spec.ts) pass in WebKit and Firefox at 375 and 1280 px (`E2E_BROWSERS=all`). The new e2e/hands-on-touch.spec.ts (iPhone SE in WebKit, and the default Android project) checks handwriting with touch:
- The pad fits 375 px with no sideways scroll, and its canvas has touch-action: none (no panning, pinching or double-tap zoom).
- The first touch counts: one real tap draws the dot that starts 高.
- A double tap on the pad neither zooms nor scrolls.
- Tracing with a finger draws every stroke without moving the page. Chromium uses real touch input (CDP); without touch-action: none that drag scrolls the page and the stroke is lost. WebKit and Firefox use touch pointer events, because Playwright can only tap there.
- The kana drill traces with a finger too.

Fixed: the pad captured the pointer before starting the stroke, and a capture the browser refuses (a pointer already cancelled) threw and lost the stroke. The stroke now starts first and the capture is best effort. Two mutations (this fix undone, touch-none removed) are both caught.

Limits: Playwright's WebKit on Windows does not do iOS double-tap zoom or Safari's scrolling, so on iPhone it is touch-action: none that is relied on (Safari honours it), not an observed zoom.

Status: pushed as 92a72e8 and deployed. Live tests: 97 of 97 passed; the two batch 2 specs also passed live in WebKit and Firefox at 375 px.

## Vocab lists with print, every type in Test mode, JLPT-only question types

Request: a full list of words, kanji and grammar with filters, self-test hiding and a print / PDF sheet; Test mode in the custom quiz open to every question type; every type tagged JLPT format or other, with a 題型範圍 choice.

What was built:
- **Lists** (src/lib/wordList.ts, src/pages/WordList.tsx, src/pages/wordList.css; `#/list/vocab|kanji|grammar?level=N5`, linked from Learn and every level page): every word with reading, meaning, part of speech, verb group or adjective type and lesson, ✓ for learned; kanji with on/kun, meaning, strokes and lesson; grammar with pattern, formation, meaning and lesson. Filters: level or all, lesson range, part of speech, learned / not learned / in Mistakes, search (word, kana, romaji, meaning). Sort by lesson, あいうえお reading or level. Hide the reading and/or meaning column to test yourself. 『列印 / 存成 PDF』 opens print options (columns, a compact two-column sheet, hide meanings for a test sheet) and the browser's print dialog: A4, title, level and date, black on white, the heading repeated on every page, no row split, no navigation. The iPhone tip: Share → Print → pinch out → Save. The screen shows 200 rows at a time; printing draws them all.
- **Tags** (src/lib/jlptFormat.ts): JLPT format is 漢字読み, 表記, 文脈規定, 言い換え類義, 文法形式の判断 (fill in the blank), ★ order, reading, listening and 即時応答 (best reply). Everything else is other practice.
- **New exam-format types** for words and kanji: 漢字読み, 表記 and 文脈規定 (the checkpoint's generators, with wrong choices from the words taught so far), in custom quizzes and lesson practice. 用法 is not among them: its data exists only per level (checkpoint, mock exam), not per lesson.
- **題型範圍**: in the custom quiz builder (JLPT types only / all types ticks the boxes, which are grouped 『JLPT 題型』 and 『其他練習題型』 and can still be changed) and in Settings for lesson practice and path reviews (default all; the switches are grouped the same way, and kinds without a switch, such as meaning cards, follow the choice). When JLPT types only leaves fewer questions than asked (an early N5 lesson has 11 of 20), the builder, the lesson and the review say so and suggest widening.
- **Test mode, every type**: typed answers, built sentences, kanji parts, error spotting and handwriting can be in a test; nothing is checked until the end, answers are kept when going back, and the review shows the answer given and the right one.
- Checkpoint tests and mock exams are unchanged. Mock exams are exam-format only. The checkpoint also has a conjugation section, which is not a JLPT section; it was left as it is.

Tests: tests/word-list.test.ts (filters, sort, print columns), tests/jlpt-format.test.ts (tags, scope on every level's lessons, reviews, quizzes, grading); e2e/word-list.spec.ts (print CSS under print emulation, options, the print call, 375 and 1280 px, light and dark, both languages) and e2e/jlpt-scope.spec.ts (a JLPT-only test quiz, the short-selection note, typed answers in a test, the Settings choice). Mutations caught: the meaning filler, the kanji filter, typed grading.

Also: the list page loads when opened (not part of the app shell). The page-weight test for an N1 grammar page counted only the script files that had arrived when it checked, so its total moved with the machine's load. It now waits for every file: the page is 1.78 MB (1.76 MB before this work), and the cap is 1.85 MB. Loading the whole N1 level, which the test guards against, would add 5 MB.
Also: the list page loaded every level's data even for one level; it now loads only the level shown (all levels only when asked), checked by an e2e test. Since 14 December it loads no lessons at all: see "Lists from the search index".

Status: pushed and deployed (last commit: the one-level loading). Live tests: 142 of 142 passed, one of them on its retry. The first full live run was cut short by GitHub Pages' rate limit ("Rate limit exceeded" pages, mostly the word-list tests, which each loaded every level before the fix). The 14 tests it hit passed when rerun ten minutes later with one worker.

## Checkpoints: the conjugation section

Conjugation is not a JLPT question type. Only the N5→N4 and N4→N3 checkpoints keep it (`CONJ_CHECKPOINT_LEVELS` in src/lib/checkpoint.ts), labelled 『動詞變化（非 JLPT 題型）』 / "Conjugation (not a JLPT question type)" and listed last. It is scored on its own: the headline score (and the best score kept) is the JLPT sections only, the conjugation score is shown beside it, and passing needs 70% in both. The N3→N2, N2→N1 and N1 checkpoints have no conjugation section: every form is taught by N4 and the grammar sections ask for them. Tests: tests/checkpoint.test.ts (which levels have it, the separate scores, both 70% marks; three mutations caught) and e2e/checkpoint-conj.spec.ts (N5 at 375 px dark in Chinese: JLPT 100% with conjugation 0% is not a pass, both right is; N4 has the section, N3, N2 and N1 do not; one mutation caught).

Status: pushed and deployed. Live tests: 144 of 144 passed. As before, the end of the full live run hit GitHub Pages' rate limit (15 tests showed "Rate limit exceeded"). Those 15 passed when rerun ten minutes later with one worker. One of them, the conjugation smoke test, needed its retry: the drill page was still loading every level's words after 5 s, so that wait now allows 15 s, like the Mistakes one.

## Pages load only the data they use; a live smoke suite

The conjugation drill, Mistakes and Review loaded every level and topic (14.9 MB of scripts; over 5 s on the live site). Now:

- The drill loads a per-level chunk of verbs and adjectives (`lessonData.conj`, scripts/vite-lesson-data.ts) for the levels ticked: 1.20 MB with N5. The chunks repeat the verbs and adjectives of the lesson chunks, about half of each level's words.
- Mistakes and Review load the levels and topics of their own items (`scopeOfIds`, src/lib/dataScope.ts; a kanji also brings the easier levels). The set is fixed when the page opens, so a running session never reloads. Empty, each is 1.09 MB.
- The quiz builder (and the quiz and conjugation-lesson pages) loads whole only the levels of the sources. For a conjugation form the easier levels come as verbs and adjectives only (`easierVocab`), and the easier levels' kanji words only when kanji are asked about. One N1 lesson: +3.93 MB (was +6.53 MB). The N3 て-form: +2.64 MB (was +4.41 MB). The builder's own 1.8 MB (the app shell and the five level outlines, for the finished/skipped counts) is unchanged.
- Tests: page-weight caps in e2e/batch4-load-storage.spec.ts (four mutations caught), unit tests in tests/data-scope.test.ts and tests/custom-quiz.test.ts (three mutations caught). The full run caught one bug on the way: the builder's content key ignored which levels were loaded whole, so a shared quiz could differ from the sharer's. The 15 s waits for the drill and Mistakes are back to the default.

Live tests are now two suites. `npm run e2e` is the full suite, run locally before pushing. `npm run e2e:live` (playwright.live.config.ts) runs the 23 tests tagged `@live`: every main page and flow, against the deployed site. The deploy workflow runs it after each deploy, once the site serves the new commit. Run whole against GitHub Pages, the full suite hit its rate limit. (Since 2026-12-24 the live tests share one browser and its cache, see "Lessons in packs".)

Live results, 10 December 2026: after the deploy, the CI smoke job passed 24 of 24 in 1.0 min, starting from a clean address. From this machine, already rate-limited by the day's full live runs, the same run hit the limit, mostly in the two tests that open Search. Search loads every lesson: 738 requests without a service worker. Only one smoke test opens it now (23 tests).

## Search: a compact index

Search loaded every lesson of every level (738 files, 15 MB) before it could answer. The data plugin now writes a search index per level (`lessonData.search`, built by `searchDocs` in src/lib/search.ts). It holds the id, type, lesson, the word, pattern, kanji or topic name, readings, romaji (as spelled and as said: konnichiha and konnichiwa), and the English and Chinese meanings. It covers vocabulary, grammar, kanji (new in Search) and topic pages and sections (new). It also holds what the lists show (below). All five files are 0.68 MB gzipped (2.78 MB raw). They load when the Search page or a list opens.

Results show at once from the index. A quarter of a second after the results settle, the lessons of the words and kanji shown load, and their full cards replace the index rows. A grammar row needs nothing more. A kanji searched for itself comes before the words written with it. Locally a search answers in 20–150 ms once the index is in. English matching compiles its word test once per search instead of once per gloss.

Tests: tests/search-index.test.ts covers the real generated files: their fields, under 1 MB gzipped (one level under 300 kB), every kind of search, and a timing bound. Two Search tests in e2e/batch4-load-storage.spec.ts check under 1 MB and fewer than 30 files after the app shell, results within 1 s of typing, the full cards, and kanji and topics. Five mutations were caught. The 30 s Search waits are back to the default, and the romaji search test is back in the live smoke suite, with the Search page-weight test: 25 tests.

## Lists from the search index (2026-12-14)

The word, kanji and grammar lists over every level fetched about 730 lesson files before the first row. They are now made from the search index: one file for a level, five for all levels, and switching between the three lists loads nothing. `searchDocs` (src/lib/search.ts) writes what was missing: part of speech, verb group and adjective type of a word; on and kun as written (た.べる), strokes and the Taiwan form (氣) of a kanji; the formation of a grammar point. A kanji's plain readings are no longer stored: `readingsOf` works them out from on and kun. `listRows` (src/lib/wordList.ts) makes the rows; `loadDocs` (src/data/index.ts) loads the files once for both Search and the lists.

| Index, gzipped | N5 | N4 | N3 | N2 | N1 | All |
|---|---|---|---|---|---|---|
| Before | 51.5 kB | 56.2 kB | 151.0 kB | 136.0 kB | 243.2 kB | 638.0 kB |
| After | 55.1 kB | 61.7 kB | 160.7 kB | 144.6 kB | 258.7 kB | 680.7 kB |

- **Same lists.** All 10,719 rows were compared with the old ones: every column and the order in all three sorts are the same. The list search also finds a word by its romaji as said (konnichiwa).
- **Offline.** The lists show the saved levels and name the ones that are not, as Search does; before, one missing level was an error page. The printed sheet names the levels on it. Opening a list over all levels once keeps it for offline use.
- **Tests.** tests/search-index.test.ts compares every row with the lesson files. e2e/batch4-load-storage.spec.ts allows a list only the index files of its levels, under 100 kB gzipped for N5 and under 15 files and 750 kB for all levels. e2e/word-list.spec.ts runs the filters, sorts, search, ✓ marks and the print call on the kanji and grammar lists over every level too, and e2e/offline.spec.ts opens the three lists without a connection.

## One right answer: every question judged

Wrong options are no longer drawn at random. Each question has a stored set of wrong options (`src/data/checked/`) and a mark that two judges passed it (`content/judged.json`: question id and content hash); the generators use nothing else, and `npm run validate` fails when a question or its options change without being judged again. Counts and the method are in BUGS.md, J-01.

To change or add a question: edit the content, run `npx tsx scripts/judge/rows.ts <set>` to write the batches, have two judges read them (`scripts/judge/PROMPT.md`), then `npx tsx scripts/judge/apply.ts <set>`. A question gets its mark only if the judges of that set read it as it is now, so applying one set never marks another edited question. Applying every set again takes about 6 minutes.

The batches and verdicts of the first audit are not on main. They are on the branch `no-debatable` in `.judge/`, with the order of the sets in `.judge/STATE.md`; `.judge/` is ignored here. To build on them: `git restore --source=origin/no-debatable -- .judge`.

## Smaller first visit; collapsible columns; names in one language

**Options apart.** A lesson's judged options are in a separate file (`assets/<level>/vocab-options-3-….js`). `loadOptions` (src/data/options.ts) loads the files of the items a page is going to ask about, which `src/lib/optionScope.ts` works out. `tests/option-scope.test.ts` runs every builder with only those options and with all of them: the questions must be the same. The page-size limits in e2e/batch4-load-storage.spec.ts are back to what they were before the options came. Pages that are opened now and then (quiz builder, mock exam, kana, conjugation, guide, placement, Settings, About) load their code when opened (`page` in src/App.tsx), which took 90 KB off every other page.

**Offline.** The service worker saves the app, the topic pages, N5 and every level's outline on the first visit: 190 files, 1.9 MB gzipped (it was 996 files, 9.9 MB). Opening a page of another level saves that level in the background, unless the browser asks to save data. Settings has "Download all levels for offline use" with the size. The files go into the cache `jlpt-levels` (src/lib/offline.ts, scripts/vite-offline.ts); after an update the new files of the saved levels are fetched slowly and the old ones removed at the end (see "Lessons in packs"). Without a connection, Search searches the saved levels and says which are missing. `node scripts/first-visit.mjs` measures the first visit on the live site.

**Columns.** The left sidebar and the right rail have a button at the top that collapses them to a strip; `[` does it for the sidebar. Kept per browser in `jlpt.layout.v1` (src/store/layout.ts), not in the exported file. Below 1024 px nothing changed. Home has no right rail: its stats row already shows the streak and the reviews due.

**One language.** "Show both languages" also doubled titles and menu entries: the sidebar, page headings, lesson and topic names, table headings. These now use `Name` (src/components/Loc.tsx), always in one language; `Loc` is for meanings and explanations. `e2e/side-columns.spec.ts` checks 21 pages with the setting off and on.

## Long topic pages split (2026-12-14)

A topic page was split when it had 6 or more sections, or 3 or more tables of 8+ rows: 27 pages became 55 (94 topic pages in all, 66 before), each with its own drill of at least 8 questions. *Numbers and counters* became **Numbers and time** (0–99, big numbers, prices, phone numbers, clock times, dates, lengths of time) and **Counters** (つ, 人, 本, 枚…, ages, sound changes) at N5, N4 and N3. The others:

| Old page | New topic beside it | Levels |
|---|---|---|
| Pronunciation | Pitch accent and whispered vowels | N5 |
| Particles | Particles of place and time (N5); Particles that link, list and limit | N5, N4, N3, N1 |
| こそあど words | ここ, こちら and そう | N5 |
| Question words | How, why, how many | N5 |
| Conjunctions | Conjunctions of contrast and reason | N4, N1 |
| Ending particles | Combined endings and tone of voice | N5, N3 |
| Keigo | Keigo for people, shops and formal occasions | N5, N1 |
| Casual speech | Who speaks casually, and when | N5, N2 |
| Onomatopoeia | Onomatopoeia: shapes, pairs and usage | N3, N2 |
| Idioms | Set phrases and word partners | N5, N2 |
| Proverbs | Proverbs: next to Chinese, and how to use them | N3, N2 |
| Easily confused words | Near-synonyms and look-alikes | N5, N3, N1 |

- **Path.** Each part has its own step, placed where `npm run audit:taught` finds every word of its drill taught: N5 Counters come after vocabulary lesson 11. Steps now: N5 119, N4 115, N3 216, N2 190, N1 338.
- **Saved progress** (store and backup version 4): `src/data/topicSplits.ts` lists which questions and sections moved. Who finished or skipped an old page has finished or skipped every part; mistakes and review cards follow their question to its new id; a saved custom quiz on an old topic asks all its parts; an old link to a moved section opens the new page; reviews before the furthest step are carried over again.
- **Questions.** 202 questions moved with their verdicts (same text). 69 are new or changed; two judges passed all of them, seven after a rewrite and one of those after three.
- **Tests.** `tests/topic-splits.test.ts` (12, among them a limit on page length, so a page cannot grow back) and `e2e/topic-splits.spec.ts` (also in the live smoke suite).

## Two profiles: readers of Chinese and everyone else (2026-12-19)

The first visit asks 「你看得懂中文（漢字）嗎？」; Settings can change it at any time (`reader` in `jlpt.settings.v1`, apart from the UI language). Progress is kept per kanji, word and lesson, never per profile, so switching loses nothing. Without Chinese, everything is as it was.

**Tags.** Every kanji says how it differs from Chinese (`tags` in `content/kanji/*/notes.json`), and can have more than one: `formDiffers` (b), `japanOnly` (c), `meaningDiffers` (d). No tag means the same as in Chinese (a). `npm run validate` checks (b) against the Taiwan form and OpenCC, and (c) against the list of kanji made in Japan (`KOKUJI` in scripts/lib/checks.ts). (d) is only for the kanji's own main meaning (走, 娘, 湯, 私), and only when both of two judges said so. A word that misleads does not tag its kanji: the word is a false friend, from the kanji notes (手紙, 勉強) or from `content/vocab/false-friends.json` (床, 株, 払う): its main meaning is another one than the same word has in Chinese today, and both of two judges said so. A longer word is judged as a whole, kana included (手ごろ has no badge for its 手), and a kanji judged together with its own word has the tag and the badge, or neither (町, 戻る; not 扱う, 堀, 机). The same rule holds for the words with an explanation in the kanji notes: 50 of 95 are left (N5 15, N4 12, N3 8, N2 4, N1 11), each for one reading (粋 read いき, not すい). No word is decided in advance because a prompt names it: judge prompts use other examples. Badges on words: N5 29, N4 30, N3 49, N2 13, N1 30.

| Level | Kanji | (a) no tag | (b) form | (c) Japan only | (d) meaning | (b) and (d) | No word uses it |
|---|---|---|---|---|---|---|---|
| N5 | 79 | 71 | 8 | 0 | 0 | 0 | 0 |
| N4 | 166 | 142 | 21 | 0 | 3 | 0 | 0 |
| N3 | 367 | 299 | 63 | 2 | 5 | 2 | 0 |
| N2 | 367 | 296 | 69 | 0 | 2 | 0 | 1 |
| N1 | 1232 | 1032 | 179 | 8 | 15 | 2 | 486 |

**Kanji no word uses** (`extra`, scripts/lib/kanjiLayout.ts): 隻 at N2 and 486 at N1, many for names. They come after the numbered lessons, in 49 optional lessons at N1 and one at N2: the section 其他漢字 under the path without Chinese, which no step or test needs. They are not on the path of readers of Chinese, only in the kanji list and the level page.

**Path.** For readers of Chinese only kanji with a tag have steps of their own, at most 12 in each (`content/path/reader.json`, written by `npm run data:reader-path`, which keeps taught-before-use). A kanji without a tag is in the vocabulary lesson where a word uses it first, with its readings and that word (`src/lib/foldedKanji.ts`). N5 has one step more, 音讀對應 (Mandarin sounds and on readings).

| Level | Steps, everyone else | Steps, readers of Chinese | Kanji steps |
|---|---|---|---|
| N5 | 119 | 113 | 8 → 1 |
| N4 | 115 | 101 | 17 → 3 |
| N3 | 216 | 186 | 37 → 7 |
| N2 | 190 | 160 | 37 → 7 |
| N1 | 284 | 221 | 75 → 12 |

N1 had 338 and 245 steps before: 48 kanji lessons and 6 reviews left its path. The other N1 and N2 kanji lessons were renumbered, so saves are converted (store and backup version 5, saved quizzes version 3; `src/data/kanjiLessonMoves.ts`): a new lesson or review is skipped or done when every old one it was made from was. Learned kanji are saved by kanji and keep everything.

**Practice.** A vocabulary session asks up to four typed readings of the lesson's kanji. A kanji of another level counts for its word, because a card of its own would make every review load that whole level. The vocabulary step is done by its words alone, as on the other path. Words that mean the same in Chinese are asked mostly by reading.

**Skips.** Skipping a step skips each of its lessons. A skip is forgotten only when the whole lesson is learned, or it would come back unfinished on the other path.

**Tests.** `tests/reader-profiles.test.ts` and `e2e/reader-profile.spec.ts`; switching profile and the optional kanji are also in the live smoke suite.

## Custom quizzes of any size (2026-12-20)

Request: no cap of 200 questions, an endless mode (since merged into "Go through all", see below), long quizzes that can be left and resumed, and a timer that suits a long test.

- **Size:** 10 / 20 / 50 / 100 / 200 / 500, any number up to what the sources have, or 全部做完 / Go through all. The number shown is exact: an item counts only when a question of a chosen type can really be made from it.
- **Go through all** (Practice and Test; 2026-12-23, it replaced "All" and endless mode): every available question exactly once, in random order, then the results.
- **Progress:** `123 / 4,567` with the number left. Practice has Stop, which asks first (the rest cannot be continued; "Save and leave" keeps the place) and shows the results of what was answered.
- **What endless mode left behind:** its first round is the same list as "all" for the same seed, so a quiz still in it goes on. One that is past it (items marked `~1`, `~2` …) is over, with the score of its first round (`endRounds` in `src/store/quizRuns.ts`). `n=endless` in links, presets, recent quizzes and unfinished ones reads as `n=all`.
- **Plan first, questions later** (`src/lib/quizDeck.ts`): the seed gives a list of items and types, and the questions are made 25 at a time when they are reached. Each question has its own random numbers (from the seed and its item), so it is the same whatever the size and whichever came before. Kinds are mixed 50 questions at a time, at most two of a kind in a row.
- **Links:** `v=2` marks the new plan, `n` can be `all`, `sec` is the time for each question, and `rd` is the sharer's reader profile (without it a friend with the other profile got other questions). Sources of one level are written together (`vocab:N5:1-12.14`). A link without `v` is from before and gives its old questions (`buildQuiz`, also used by the path reviews). `fp` covers every item and type, and the text of the first 25 questions.
- **Saved after every answer** (`src/store/quizRuns.ts`, key `jlpt.quizRuns.v1`, and `jlpt.quizRun:<id>` for the answers of each quiz): up to five unfinished quizzes on this device, with a card on Home for the latest and all of them on the quiz page. Only items, types and answers are saved. After an update of the lessons the answers whose question is still there are kept, and nothing answered is asked twice; a note says how many were lost. Leaving such a quiz does not ask first. They are not in the backup file, like the presets.
- **Timer** (Test mode): off, for each question (10–120 s; time up goes on, no going back), or for the whole quiz. The suggested time adds up a usual time for each question's type, so it grows with the size; it follows the size until the learner sets a time. The clock stops while the test is left.
- **Long lists:** the question numbers of a test are shown 50 at a time, the review of answers 25 at a time (also in the checkpoint and mock exam), and the score by source 25 at a time.
- **Tests:** `tests/quiz-deck.test.ts`, `tests/quiz-runs.test.ts` and `e2e/long-quiz.spec.ts` (resuming, going through all and the 1,000-question link are also in the live smoke suite).

## Questions worth asking a reader of Chinese (2026-12-23)

Request: no questions that a reader of Chinese can answer without any Japanese; fewer conjugation questions and no word read twice in a quiz, for everybody.

- **Free** (`scripts/lib/free.ts`): with the prompt and the options in Traditional (OpenCC), the right option alone shares the most characters with the prompt. `npm run data:free` stores the marks with the judged options (`free` in `src/data/checked/`), and `npm run validate` fails when a mark is out of date or when a sweep of the questions a reader of Chinese gets finds a free one.
- **The rules** are in `src/lib/readerRules.ts`. Meaning, closest meaning and pattern: not when free. False friends (151): always the meaning, always with what the word means in Chinese as a wrong option (`content/vocab/chinese-meanings.json`); where that is also a rare sense in Japanese, the word is asked in a sentence. Spelling: only where Japan writes it otherwise or real homophones compete. Odd one out: kana words only. Matching, memory and the speed round: word and reading, and the meaning for kana words. Mistakes and the placement test follow the reader too; checkpoints and mock exams keep the JLPT format.
- **At least three kinds of question for every word** (`scripts/lib/pool.ts`, checked by `npm run validate`). 68 affixes and short words had fewer: each has a question of its own in `content/vocab/affixes.json`.
- **Conjugation:** する, 来る, the exceptions and three verbs of each ending per form, the level's own verbs first. "All verbs" (off) brings the rest; `av=1` in links.
- **Single kanji:** wrong readings close to the right one. A word's reading is asked once in a quiz, whichever source it comes from.
- **Older quizzes:** `v=3` marks these rules. A quiz with `v=2` or no `v` is planned as it was, and then only the questions that are not asked any more are replaced by another kind or left out (`updatedDeck` in `src/lib/quizDeck.ts`); what was already answered stays as it was, and the total is counted again.
- **Judged** by two judges, with controls: 2,120 readings, 1,516 spellings, 106 odd-one-out words, 151 false friends and 68 new questions.
- **Questions per level** (N5 / N4 / N3 / N2 / N1): readers of Chinese 1,700 / 5,678 / 8,825 / 20,162 / 29,062 → 1,423 / 1,706 / 3,375 / 2,981 / 4,373; everybody else 1,700 / 5,678 / 8,825 / 20,163 / 29,548 → 1,423 / 1,706 / 3,375 / 2,982 / 4,859.
- **Tests:** `tests/reader-rules.test.ts` and `e2e/reader-questions.spec.ts`.

## Redesign: 原稿用紙 (started 2026-12-23)

The user chose direction A, manuscript paper, and asked for it in three parts. UI only: question logic, content, addresses, saved progress and the number of questions per level stay the same. Colours, type and spacing are tokens in `src/styles/tokens.css`; shared parts are in `src/components/ui.tsx` and `src/styles/`.

**How it is released.** Branch `redesign-genkoyoshi` (main folder) holds the newest work. Each piece is copied onto main in the worktree `.judge/live-wt`, checked there (`.judge/check.sh`: types, validate, coverage, unit tests, question counts, build, the whole browser suite with axe), the live commit is tagged, and main is pushed (fast-forward only), which deploys. The workflow then runs the live smoke suite; that run counts as the live check of a piece, so the site is not loaded twice (GitHub Pages answers 429 when it is). To go back: a commit that restores the tag's files, never a force-push.

| Piece | State | Tag of the version before it |
| --- | --- | --- |
| Part 1: practice and tests | live | |
| Part 2: Home, path, lessons, words | live (`8c12c1c`) | `before-part-2` |
| Practice fixes: a covered right option is named in the panel; spelling labels clear of the squares | live (`88850c9`) | `before-practice-fixes` |
| Previous / next along the study path | live (`7529bc8`) | `before-step-links` |
| Part 3.1 quiz builder and results; one column on every page | live | `before-quiz-builder` |
| 3.2 topic, kana, conjugation, kanji | live | `before-reference` |
| 3.3 reading, listening, and the page of a level | live | `before-reading` |
| 3.4 review, mistakes, search, learn, word lists | live | `before-lists` |
| 3.5 checkpoint, mock exam, placement test, exam guide | live | `before-tests` |
| 3.6 settings, about, first visit | live | `before-settings` |
| 3.7 empty, loading, error, offline and finished states | live | `before-states` |
| 4 final check on the live site, and what it turned up | live, two small releases | `before-final-fixes`, `before-one-main-button` |

**Decisions made while the user was asleep (2026-12-24)**

- Side columns: the level path on the left and "today" on the right repeated what Home and the path page show, so they go. Only a topic page, the one long page, keeps a sidebar on a computer: its contents, which the `[` key or a button folds away.
- Quiz builder: a new quiz starts with 20 questions on the last five lessons the learner finished, else on the first five word lessons. All sizes of before (10 to 500, any number, all) stay.
- Quiz builder: the kinds of lesson, the question types, the order and sharing are folded; each folded line says what is chosen. Lesson lists show the lesson's name, or its first three words.
- Jumps inside a page (contents of a topic, parts of the conjugation page) arrive at once. They used to glide for up to a second, also with "less motion" switched on.
- A topic whose Chinese name is written like the Japanese one (助詞, 敬語) shows only the reading under its title, not the same word twice.
- The page of a level shows the study path as two plain rows (the step to do now, the path) instead of repeating Home's large block, so its lessons are in sight at once.
- Word lists: on phones and tablets every entry is a short block (word and reading, meaning, the rest in small type) instead of a table of seven squeezed columns; from 1024 px on it is a table as before, and the printed sheet is unchanged. The closed row is called 更多篩選與自我測驗, since the self-test switches are in it.
- The dark theme now also tells the browser it is dark (`color-scheme`), so tick boxes, scroll bars and drop-down lists are dark too.
- Lists of words (the first words of a lesson, readings) end a line only between two words (`JaWords`).
- Checkpoint and mock exam: Start stands in the same bar at the bottom as in the quiz builder, so it is in sight on a phone; the question types are plain text instead of rows of small boxes; the percentage and the 70 % rule are each said once.
- The placement test says 從 N5 開始 when it recommends N5 (there is nothing to unlock).
- First visit: two screens with one question each (language, then 你看得懂中文（漢字）嗎？), nothing chosen beforehand, nothing saved until both are answered; it can be done with the keyboard alone and cannot be closed.
- Settings has a part for reported questions only when there are any. Only a main action is wider than its words.
- Every page with nothing to show has a heading, the reason and one main button that says where it leads (回到首頁, 再試一次, 重新載入).
- The boxes of before the redesign and 37 texts nothing used any more are gone; tests watch for raw colours and unused texts.
- After a practice with 80 % or more right, and after a passed review step, the main button goes on (完成, 回到學習路線); below that it repeats the practice. Before, it always repeated.
- An unfinished quiz has an outlined 繼續 on Home and in the quiz builder, where the next lesson and 開始 are the main buttons.
- Matching tiles and memory cards carry their check in the corner, so a word neither moves nor breaks into single characters when its pair is found.
- A failed checkpoint or kana test says 這次沒有通過 / "Not passed this time"; 還差一點 was shown even at 2 %.
- The live smoke suite failed on GitHub after part 2 and after the practice fixes, although both versions work: one test tapped the speaker button, which is not there on a machine without a Japanese voice, and two looked before a page had finished changing. The tests were corrected; nothing was rolled back.

## Better content: word list and new questions (started 2026-12-24)

Asked for: move outdated or sensitive words out of the lessons, add the modern words that are missing, drop the topic
questions that are free for a reader of Chinese, and add six kinds of questions (中文式日文, 搭配, 用法, 相似文法, 同字不同音,
生活日語). In the order N5, N4, N3, N2, N1: one level is finished, checked and deployed (tag `before-<level>-content`) before
the next begins, and gets its part in `CONTENT-REVIEW.md`. Work is on branch `content-questions`.

### Word list
- **舊詞.** `content/vocab/old.json` lists the words people no longer say, by level, with what they say now (`now`, `by` = the id
  of the word that replaces it) and why. `data:merge` takes them out of the lessons into `src/data/old/<level>.json` (lesson 0,
  id and content kept). They have a page `/level/<level>/old`, linked from the level's word tab, and a note on their word page
  and in Search. They are in no lesson, list, quiz, review or count; saved cards and mistakes of them are kept in storage but are
  not due and not asked (`oldWordIds` in `src/data/index.ts`). Moved: N5 背広 字引 テープレコーダー ラジカセ; N4 看護婦 汽車 家内 ワープロ 電報.
- **Kept on purpose** after two judges and a look at real use: オートバイ, 床屋, 飛行場, 電灯, 下宿 (still said, or needed for old texts of the exam).
- **New words.** N5 +30, N4 +53, in named lessons after the numbered ones, so no lesson anybody finished has changed
  (`content/vocab/pinned.json` is a list per level now: 日常生活, 商店與食物; 手機與網路, 購物與外食, 居家、交通與健康 …). Found by
  listing the words our own sentences use but never teach, and by the kinds of places a learner meets in Japan.
- Both judges read every new and moved word (6 planted bad entries, all caught) and the 330 questions made from the new words;
  15 kinds of question that failed for a word are not asked for it.
- `scripts/judge/apply.ts` no longer drops the verb forms a run did not read, and `update.ts` keeps minimal pairs with a verb
  form (`n5-v-0340#te`): both had silently shrunk `content/judged.json` when only a few new words were judged.

### Topics: nothing free for a reader of Chinese
- `src/lib/topicReader.ts`: a topic question marked `free: true` is not asked of a reader of Chinese, and a section with
  `for: 'chinese' | 'other'` is on the page of that reader only. In place of the look-alike kanji (N5) and the kanji families
  (N4), a reader of Chinese gets the same kanji read in two ways, and one kanji in two verbs. A question with `read` asks how
  that part is read and shows it without furigana. Sections for one reader are left out of Search.
- What a reader is not asked stands in the manifest (`notAsked`), so a saved card of it is kept but not due (`goneIds(reader)`).
- 25 questions were marked free at N5–N1 (look-alikes, proverbs and 四字熟語 that mean the same, numbers); 24 new ones were written
  for them (readings, Japanese usage, what differs from Chinese). Every topic still has at least 8 questions per level for both readers.

### The six new kinds: written questions of the lessons ("drills")
- **Data.** `content/drills/<level>.json`, one line each (`Drill` in `src/data/schema.ts`): kind, `step` (the word or grammar lesson
  after which everything in it has been taught, on both readers' paths; worked out by the tool, never by hand), `items` (a
  mistake or a card counts for the first one), the sentence, the options, the meaning and a one-line reason in both languages.
- **Writing.** Drafts are plain text (`scripts/lib/drills.ts`, `parseDraft`). `npx tsx scripts/drills.ts check|add <level> <file>`
  checks furigana, wording, length of the reason, words and grammar not taught yet, the free rule, doubles; `add` numbers them.
  Then `npm run data:merge -- <level>`. After moving path lessons: `scripts/drills.ts place <level>`.
- **Judging.** They are written questions like the others: `scripts/judge/rows.ts redo` lists the ones not judged, with 5 planted
  faulty ones per batch; the judges follow `scripts/judge/PROMPT-DRILL.md`; `apply.ts redo` drops options either judge argued
  for (at least 2 wrong ones must stay) and lists the rest in `.judge/fails.json`; `scripts/drills.ts fails <level> <file>` takes those
  out as a draft with the judges' notes, to be written again once. What fails twice is deleted.
- **In the app** (`src/lib/drills.ts`): up to 4 in every word and grammar practice, up to 6 in a review, also in Mistakes and in the
  custom quiz, where each is a unit of its own. A mistake is asked in two ways: find the wrong part, or put it right.
  Each kind has its switch in Settings and in the quiz builder; somebody who had chosen "JLPT types only" before keeps
  the five kinds that are not in the exam switched off. 用法 counts as an exam type and starts at N4.
- The questions of a lesson come with its options file, so no page loads more files than before.

### N5 (2026-12-24)
- 403 questions drafted by two writers, all read twice by two judges, with 5 planted faulty ones in every batch (52 of 52 caught by at
  least one judge). Batches hold at most about 60 questions: in larger ones a judge lost count, so every verdict line now
  repeats the start of the right answer and `apply.ts` refuses a batch in which it does not match.
- The first reading turned down 53, which were written again; the second 19, of which most were rewritten once more. What the
  judges find again and again stands in the writers' instructions (mistakes that natives do say, a sentence that can be put
  right in two places, scenes that do not force the answer, verbs whose kanji gives them away).
- を with 好き and ほしい is not asked as a mistake: many native speakers say it.
- The N5 path has 121 steps now (two more word lessons).

### Where it stands (2026-12-24)
- **All five levels are done and live.** No more questions are added; the new types may stay below a third in word lessons.
- **Last round, live (commit 68fa614, deployed 2026-12-24; live smoke suite passed, 53 at once and 1 at the second try, see the next
  point), the shape of the 用法 questions**: in 50 of them only a wrong option had a second short sentence, so "two
  sentences" always meant wrong, and in 16 the right option was clearly the longest. 69 用法 questions and one 相似文法 question were
  changed, n1-d-0276 (気に入る) was removed. New rule in the validator (`usageShapeProblems` in `scripts/lib/drills.ts`, also in
  `WRITER-PROMPT.md`): every option of a 用法 question is one sentence, the right one at most 4 characters longer than the longest wrong
  one. Two judges read all 70; what either of them doubted was dropped (12 options) or written again (9 questions, passed the second
  time). Both caught every planted question (9 of 9, 5 of 5, 3 of 3). Six planted 用法 questions are new, and a batch now only gets planted
  questions of the kinds it holds. The tag before it is `before-usage-shape` = 080dd29. Question ids are the same.
- **A custom quiz no longer loads every file of its level** (about 290 for N1, so GitHub Pages answered 429 after a few of them): see
  "Lessons in packs". Still true: never repeat a test many times against the live site.
- **N5 is live** (commit 281feee, deployed 2026-12-24; live smoke suite 52 of 52). The tag before it is `before-n5-content` = 5f1118e.
- **N4 is live** together with the N5 fixes, the new practice mix and the ★ questions cut again (commit 566ed91, deployed 2026-12-24;
  live smoke suite 54 of 54). The tag before it is `before-n4-content` = 5c3309a.
- **N3 is live** (commit 1da33ff, deployed 2026-12-24; live smoke suite 54 of 54): 85 new words in lessons 107–110, 5 words on the
  舊詞 list, 316 written questions (331 written, 30 failed the first round, 15 written again, 1 failed twice). The tag before it is
  `before-n3-content` = 566ed91.
- **N2 is live** (commit 1d36de8, deployed 2026-12-24; live smoke suite 54 of 54): 39 new words in lessons 88 and 89, 23 words on the 舊詞 list, 344 written questions
  (348 written, 15 failed the first round, 14 written again, 3 failed twice). Judges caught all planted questions (34 of 34, 13 of 13,
  4 of 4). The tag before it is `before-n2-content` = 1da33ff.
- **N1 is live** (commit 080dd29, deployed 2026-12-24; live smoke suite 54 of 54): 30 new words in lessons 136 and 137, 25 words on the 舊詞 list, 19 topic questions
  removed for readers of Chinese and 16 added, 338 written questions (344 written, 24 failed the first round, 19 written again, 1 failed
  twice, 5 not written again because their "wrong" uses are in the dictionary or no Japanese is needed: 把握, 無難, 見合わせる, 同調, 及び).
  Both judges caught every planted question (10 of 10, 37 of 37, 3 of 3, 6 of 6, 7 of 7). Judge B wrote its files for the first round with
  shell loops against the instructions, which cut the check marks (rewritten since). Its verdicts were kept, because all planted
  questions were caught at their places and every reason fits its question. The tag before it is `before-n1-content` = 1d36de8.
- **Old words must not shift lessons**: in N2 three old words had been replaced (`by` in `content/vocab/old.json`) by words that already had
  a lesson. That left a gap, and 212 words moved one lesson forward (live with 1d36de8, put right with the N1 deploy). `by` is only for a
  new word now (`tests/old-words.test.ts`); no word of N2 or N1 changes its lesson, and 18 N2 questions went back with their words.
- N1 has 29 reviews instead of 28; the table for saves from before 2026-12-19 (`REVIEW_MOVES`) was made again: for each review the old
  ones that covered its steps, kanji steps left out.
- Kanji lessons keep their numbers: a kanji whose only word went to 舊詞 (瀬) stays, and a kanji that a new word brings in (准, 紋) closes
  the last lesson of the path (`LATE` in `scripts/lib/kanjiLayout.ts`; add new ones there, then fill `src/data/kanjiLessonMoves.ts`).
- Words in Latin letters (SNS, ICカード) may carry furigana, so the app shows how they are read and can ask them in a sentence.
- **The sources of the new words of N3–N1** in `content/drafts/` (all applied): `words3.txt`, `words2.txt`, `words1.txt` (86, 39 and 30 new words with examples),
  `old321.py` (words that go to 舊詞, with what people say now; so far it only prints the matches), `topics321.py` with `topic.py`
  (marks the free topic questions and adds 45 new ones; tried on a copy, wording checks pass), `WRITER-PROMPT.md` (instructions for the writers).

### ★ questions (2026-12-24)
- **The boxes stood too high** (a 「。」 after them made the row taller): fixed in `practice.css` (`.slots`), test `e2e/star-boxes.spec.ts`.
  Live on its own since 5c3309a (tag before it: `before-star-boxes` = 281feee; live smoke 54 of 54).
- **Odd pieces**: a piece began with a particle stuck to the next word (の先生, に会社), or a verb was cut from its ending (行き／ます).
  204 of 622 questions were cut again (N5 90 of 125, N4 42, N3 32, N2 20, N1 20); 163 keep their sentence, 41 have a longer or another
  one with taught words. Ids go by point and place, so saved progress still fits. Two judges read all of them, with planted ones
  (4 of 4, 3 of 3, 3 of 3 caught by each); six that still had another good order were written again. No ★ question of any level
  has a second order now.
- The rule is `scripts/lib/starPieces.ts` (`npm run validate`, `tests/star-pieces.test.ts`): a particle goes with the word before it or
  stands alone, a word keeps its ending, お／ご and counters stay with their word. Grammar patterns that begin with a particle
  (に限ります, に足る, が最後) are allowed when they are the pattern of the point.

### Review of N5 and of the N4 drafts (2026-12-24): four parts, done in order
A reviewer read the live N5 questions and the N4 drafts. **Part 1, N5 fixes: done.**
- 找錯 shows the meaning first, in bold, above the sentence, and asks 要表達上面的意思，哪個地方錯了？: some sentences are good Japanese that
  says something else (n5-d-0062, 0263, 0264, 0280 …), so only the meaning makes them wrong.
- Changed under their old ids: 0043, 0093 (音楽をかける), 0098, 0126, 0129, 0137, 0188, 0457. Removed: 0130, 0132, 0151, 0152 (plain
  readings), 0128 (the visible ろ gives it away). The four waiting rewrites passed. N5 has 391 questions.
- `scripts/drills.ts`: a draft block with `id:` takes the place of that question. `whole <level>` lists mistakes whose correction leaves
  a word out of the sentence; `add` and `validate` refuse them unless the draft says `shorter: yes` (`content/drills/shorter.json`).
- `scripts/judge/rows.ts redo… --only=n5` makes a batch of one level while another is being written.

**Part 2, the mix of a lesson: done** (`lib/practiceMix.ts`, `lib/practiceSession.ts`, `tests/practice-mix.test.ts`).
- One single-kanji typing question at most in a lesson, in word lessons and in kanji lessons (there each kanji is still asked in a word).
- Everything that asks for a reading (also 同字不同音 and a game of words and readings) is at most a third of a word lesson.
- Written questions: up to 5 of 15, a third, where the lesson has them. The rest is words in sentences; two questions without a
  sentence (meaning, listening, flashcard …) at most, while there are sentences to ask. No question twice: grammar lessons could
  ask the same blank twice before, that is fixed too.
- Custom quiz and "Go through all" are built elsewhere (`lib/customQuiz.ts`) and keep every question.
- `npx tsx scripts/practice-mix.ts [n5 …] [--no-drills]` counts it. After, with the written questions of all levels:

```
level  lessons   reader   questions  typedKanji   reading   written  sentence      game     other   reading in all
N5     vocab     chinese       580           6%       16%       21%       33%        6%       18%          30%
N5     vocab     other         570           0%       20%       21%       36%        7%       17%          24%
N5     grammar   chinese       195           0%        0%       35%       58%        0%        7%           1%
N5     grammar   other         195           0%        0%       35%       58%        0%        7%           1%
N4     vocab     chinese       550           7%       18%       20%       36%        6%       14%          31%
N4     vocab     other         541           0%       21%       20%       39%        7%       14%          24%
N4     grammar   chinese       224           0%        0%       36%       60%        0%        4%           1%
N4     grammar   other         224           0%        0%       36%       60%        0%        5%           1%
N3     vocab     chinese      1610           7%       18%       11%       44%        6%       14%          31%
N3     vocab     other        1553           0%       24%       12%       43%        7%       14%          26%
N3     grammar   chinese       237           0%        0%       34%       63%        0%        3%           0%
N3     grammar   other         237           0%        0%       34%       62%        0%        4%           0%
N2     vocab     chinese      1294           5%       19%       12%       44%        6%       14%          31%
N2     vocab     other        1264           0%       24%       12%       43%        7%       14%          27%
N2     grammar   chinese       251           0%        0%       34%       64%        0%        2%           0%
N2     grammar   other         251           0%        0%       34%       64%        0%        2%           0%
N1     vocab     chinese      1962           5%       20%        8%       47%        6%       14%          31%
N1     vocab     other        1896           0%       26%        8%       45%        7%       14%          27%
N1     grammar   chinese       236           0%        0%       32%       65%        0%        3%           0%
N1     grammar   other         236           0%        0%       32%       65%        0%        3%           0%
```

  Written questions reach a third in grammar lessons, but only 8 to 12 % in the word lessons of N3 to N1: about 330 questions over 87 to
  137 lessons are one to three a lesson. Words in sentences fill the rest.

  Before (N4 to N1 without written questions, as they were live):

```
level  lessons   reader   questions  typedKanji   reading   written  sentence      game     other   reading in all
N5     vocab     chinese       584          24%       14%       15%        8%        6%       34%          44%
N5     vocab     other         570           0%       14%       19%       14%        7%       46%          19%
N5     grammar   chinese       195           0%        0%       28%       63%        0%        9%           1%
N5     grammar   other         195           0%        0%       28%       63%        0%        9%           1%
level  lessons   reader   questions  typedKanji   reading   written  sentence      game     other   reading in all
N4     vocab     chinese       551          25%       19%        0%       11%        5%       39%          47%
N4     vocab     other         481           0%       20%        0%       19%        8%       53%          20%
N4     grammar   chinese       192           0%        0%        0%       89%        0%       11%           0%
N4     grammar   other         192           0%        0%        0%       87%        0%       13%           0%
N3     vocab     chinese      1577          22%       22%        0%       13%        6%       37%          48%
N3     vocab     other        1378           0%       20%        0%       20%        8%       52%          20%
N3     grammar   chinese       204           0%        0%        0%       90%        0%       10%           0%
N3     grammar   other         204           0%        0%        0%       89%        0%       11%           0%
N2     vocab     chinese      1245          11%       25%        0%       15%        6%       42%          40%
N2     vocab     other        1131           0%       20%        0%       20%        8%       53%          20%
N2     grammar   chinese       216           0%        0%        0%       92%        0%        8%           0%
N2     grammar   other         216           0%        0%        0%       91%        0%        9%           0%
N1     vocab     chinese      1903          10%       25%        0%       15%        6%       44%          39%
N1     vocab     other        1755           0%       21%        0%       20%        8%       52%          21%
N1     grammar   chinese       204           0%        0%        0%       92%        0%        8%           0%
N1     grammar   other         204           0%        0%        0%       91%        0%        9%           0%
```

**Part 3, the N4 drafts repaired: done.** 476 drafts went to the judges: mistake 153, similar 195, 搭配 38, 用法 38, 同字不同音 30, 生活日語 22.
- About 120 mistakes were only broken verb forms. 49 went, 70 were written again as real confusions or as `similar` questions; about 50 are
  left, a third of the mistakes. All sentences the reviewer named are replaced.
- 用法 is new from the ground up: the wrong sentences use the word with its Chinese meaning, or in place of the word it is confused with.
- 同字不同音 keeps words with two readings and pairs that share a kanji (通う／通る, 下りる／下がる, 人形／人口); the plain readings went.
- 生活日語 may explain up to three words no lesson teaches (`gloss:`, shown under the text as in the exam questions), so an
  announcement keeps its real words: 混雑時には, 温めますか, まもなく.
- The rules stand in `content/drafts/WRITER-PROMPT.md`; the judges' instructions say the same in general words.

**Part 4, N4 finished.** Two judges read all 476 drafts; each found all 46 planted bad questions. 443 passed, 23 of the 33 others were written
again once, 21 of those passed: **464 questions** (12 dropped).
- Dropped for good: two sentences with 開いてある／開いておく (ひらく also takes を, so they are right Japanese), 休みなようです, 来ないで as a reason,
  電気を／ついたまま (two places can be changed), the plain intention form of 買う, four 同字不同音 whose other options were not real readings, 趣味 and 弟を…言いました.

## Lessons in packs: few files a page (2026-12-24)

**Live** since 2026-12-24 (commit ae74fe9; live smoke suite 54 of 54 at the first try, 3.3 min). Counted on the live site: placement test 38 files
(it draws its lessons at random: 36 to 38), practice of N1 vocab 5 7 files.

Every lesson was a file of its own, and so were its options and strokes. A page that asks questions loaded a whole level of them, and
GitHub Pages answers 429 ("too many requests") after several hundred files from one address.

**Packs.** `scripts/vite-lesson-data.ts` puts several lessons of one kind in one file: `assets/n1/vocab-1-11-<hash>.json`. The kinds are
vocab, grammar, kanji, strokes and the options of the first three. The number of lessons a file (`LESSONS_PER_FILE`) was measured, not
taken as 10 everywhere: about 10 for words, 3 or 4 for grammar (its lessons are long), 8 to 18 for kanji, about 20 for options. Bigger
files made a lesson page 0.1 to 0.4 s slower on slow 4G. Source files, ids and saved progress are the same.
- Pages read them with `loadLesson` (`src/data/packs.ts`). In the build they are fetched as JSON; in dev and in the unit tests they are
  virtual modules.
- `index.html` has a small script from the same plugin that asks for the lesson's file at once, before the app has started. It is why
  lesson pages stayed as fast as before.
- Only the lessons a quiz can ask about, or take a wrong option from, are loaded: `src/data/practiceContent.ts`, `quizContent.ts`,
  `src/lib/optionScope.ts`, `placementLessons` in `src/lib/checkpoint.ts`. `tests/option-scope.test.ts` compares the questions with those
  made from the full data.
- What a kanji's or a word's page needs from other lessons (words under a kanji, options shared between lessons) is written into its own
  file at build time (`words`, `others`).

**Files and size on a first visit** (local build, no service worker, after pressing the start button):

| Page | Before: files / kB | After: files / kB |
| --- | --- | --- |
| Home, a level | 6 / 411 | 6 / 394 |
| N1 lesson: words, grammar, kanji | 8 / 375, 9 / 439, 7 / 362 | 8 / 401, 9 / 453, 7 / 423 |
| A word, a kanji, a grammar point | 8 / 426, 18 / 524, 12 / 515 | 8 / 453, 8 / 595, 12 / 530 |
| Practice N1 vocab 5 (also the speed round) | 287 / 1,987 | 7 / 499 |
| Practice N1 kanji 100 | 528 / 3,152 | 9 / 550 |
| Custom quiz on one N1 word lesson | 289 / 1,997 | 9 / 509 |
| Custom quiz on all of N1 | 1,159 / 5,976 | 50 / 3,378 |
| Review step of the N1 path | 671 / 3,914 | 18 / 1,171 |
| Mistakes, 6 items of 4 levels | 763 / 4,773 | 28 / 1,517 |
| Checkpoint N1 | 441 / 2,805 | 33 / 1,995 |
| Mock exam N1 | 444 / 2,822 | 38 / 2,171 |
| Placement test | 902 / 6,076 | 37 / 2,217 |

A quiz over everything in all five levels still asks for more than 60. All of N1 for offline use: 51 files (was 688); N2 37 (339),
N3 41 (376), N4 23 (168). The first visit saves 99 files in the background (was 216), the same 2.1 MB.

**Time until a lesson can be read** (median, slow phone, before and after in turn):

| Page | Slow 4G, s | 3G, s |
| --- | --- | --- |
| N1 vocab 5 | 3.54 → 3.38 | 6.37 → 6.23 |
| N1 grammar 5 | 4.03 → 4.03 | |
| N1 kanji 50 | 3.26 → 3.33 | 6.14 → 6.19 |
| N5 vocab 9 | 3.40 → 3.22 | |
| N3 vocab 50 | 3.23 → 3.25 | |
| A word, a kanji, a grammar point | 3.96 → 4.05, 4.76 → 4.84, 3.71 → 3.77 | |

**When a file does not come** (`src/lib/loadFile.ts`): it is asked for again after 1, 3 and 8 s (a little more, at random), never before
Retry-After. While it waits the page says 『連線不穩，正在重新載入…』. After the fourth failure comes 「無法載入內容」, and its button asks for the
file again. When the server asks for more than 30 s the message comes at once. A 429 makes every other file wait too. The app's own script and
style have the same in `index.html`, because the app cannot retry itself.

**Offline copies** (`src/lib/offline.ts`): after a 429 saving waits as long as the server says, goes on one file at a time, and if it has to stop
it goes on by itself 5 minutes later (then 10, 20 … 60) or when the connection is back.

**After an update** the files a learner saved have old names. They stay and are read (`savedBefore` in `src/data/packs.ts` knows the old
per-lesson scripts too) until the new ones are saved, one every 2 s, about a minute and a half for N1. Only then are the old ones removed. A page with such a copy waits at most 3 s for the new file
(0.3 s without a connection), because a dead connection can take long to say so. Tried with the real
version before this one (68fa614) and this one: N1 saved, a quiz at question 4 of 20, update, no connection: the quiz went on with the same question and every
kind of N1 page worked, in Chromium, Firefox and WebKit. A page can lack only what was never saved, e.g. N3 words under an N1 kanji when N3 is not saved.

**The same questions?** 868 selections (quizzes, practice, speed rounds, mistakes) made with the live code and with this one: 45,862 quiz and
mistakes questions with no difference; in practice 8 result cards that used to be blank (items of an easier level) now show the item.

**Tests.** `e2e/packs.spec.ts` (also run in Firefox and WebKit): a limit of files for each page, 429 twice and then the file, 429 four times and the button, the app's own script, saving N1
(at most 80 files), a 429 while saving, and N1 offline after an update from the old version with a quiz in progress (`e2e/site.ts` is a server the
test can switch from the old version to the new one). `tests/load-file.test.ts`, `tests/packs.test.ts`, `tests/offline.test.ts`.

**The live suite** (`e2e/test.ts`, all specs import `test` from it) runs one test after the other in one browser profile, so its cache is used; what the
site saves in the browser is cleared before each test. Counted on a local server: 222 requests instead of 6,018. The tag before all this is
`before-packs` = 68fa614.

A bug found on the way: a practice of N3 lesson 29 also counted N5 words of *their* lesson 29 as its own, because the lesson number was compared
without the level (`withItems` in `src/data/index.ts`).

## Home follows the learner; the proposed quiz gives way (2026-12-24)

**Live** since 2026-12-24 (commit e6e7092; live smoke suite 56 of 56 at the first try).

**Home.** It showed the hardest open level, so 「解鎖所有級別」 sent a beginner to N1. Now it shows the level of the lesson or path step studied last
(`homeLevel` in `src/lib/homeLevel.ts`); before the first one, the highest level a checkpoint or the placement test opened, or N5. Only Home
and the level pages read the setting, and the level pages only ask it whether they are open.
- Studied means: a question answered in a lesson's practice, speed round, topic or conjugation lesson, a reading or listening item, a review of the
  path, a mock exam finished, the kana test passed. Not: looking at a page, Review, Mistakes and custom quizzes (they mix levels).
- A checkpoint or placement test that opens a harder level still moves Home there, as before. It never moves it back.
- It is saved as `last` in the progress (version 6, also in backups). For older saves it is worked out once from the days in the cards and finished
  steps (`studiedLast` in `src/lib/lastLevel.ts`): the level with the newest lesson, old words reviewed today do not count.

**Custom quiz.** The lessons the page proposes (the first five, or the last ones finished) are marked `proposed` in the draft. The first
choice replaces them; everything after is added, so levels can still be mixed. Taking one of them out is a choice too and keeps the others.
Size, mode, question types and looking at another level are not choices of lessons. Quizzes from a link, saved or recent ones never have the mark.

**Tests.** `tests/home-level.test.ts`, `e2e/home-level.spec.ts`, "the lessons proposed at first" in `e2e/custom-quiz.spec.ts`; run against the version
before, they fail with the two reported faults. The tag before it is `before-home-level` = ae74fe9.
