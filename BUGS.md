# Bug hunt, December 2026

Scope: the live app, tested as real learners trying to break it. Content was already reviewed, so it is out of scope here.

How it was tested:
- **e2e suite:** the whole suite ran in Playwright in six combinations: WebKit (iPhone Safari), Firefox and Chromium, each at 375 px and 1280 px. Run them with `$env:E2E_BROWSERS='all'; npx playwright test`.
- **Journeys:** three journeys in all six combinations:
  - a new visitor: pick a language, take the placement test, then 14 steps of the N5 path;
  - a returning learner with 30 words learned, who does a review and the mistakes session;
  - a learner who imports a backup made by an older version.
- **Break-it runs:** in all three engines:
  - rapid taps and double taps on every answer, Next, grade and start button;
  - Back/Forward in the middle of a session, and a reload on every route;
  - two tabs open at once, going offline, and switching language or theme in the middle of a test;
  - long, zero-width, IME and XSS input;
  - time-zone and clock jumps, a full or blocked storage, 45 hostile backup files, about 60 broken deep links, and random monkey clicking.
- **Fuzzing:** `npx tsx scripts/review/fuzz.ts` makes 15.6 million checks:
  - every question generator, the SRS, scoring, streaks in 15 time zones, the path, and the backup parser;
  - invariants: exactly one right answer, no NaN or undefined, scores 0–100, valid due dates, and a streak that is never negative.

Severity:
- **Critical:** lost progress, a blank page or crash on a normal path, or a wrong score.
- **Major:** a broken flow, or a wrong result that a learner can hit.
- **Minor:** everything else.

No critical bugs were found. All major bugs and most minor ones are fixed, each with a regression test that failed before the fix.

## Fixed

### B-01 Flash-card grade buttons hidden under the bottom bar on short phones — major
- **Browser and size:** Safari/WebKit 320×568; Chromium 320×568 and 375×600; Firefox 320×568 and 360×640. An iPhone SE in Safari, with its toolbars showing, is about 375×553.
- **Steps to reproduce:**
  1. Open `#/practice/N5/vocab/1` and answer until a flash card appears.
  2. Tap "Flip".
  3. The Again/Hard/Good/Easy buttons are under the fixed bottom bar, and nothing scrolls them up. Tapping where they show hits the bar and leaves the session.
- **Fix:** after the flip, the grade row scrolls into view, with a bottom margin that keeps it clear of the bar (`FlashView`, `src/components/questions.tsx`).
- **Test:** `e2e/bughunt.spec.ts`, which flips a card at 375×553.

### B-02 A saved session in an unreadable shape crashes the page until the tab is closed — major
- **Browser and size:** all engines, all sizes.
- **Steps to reproduce:**
  1. Start a practice session.
  2. Change the saved session `jlpt.resume:/practice/N5/vocab/1:session` in sessionStorage: set `index` to -1, or remove `options` or `itemIds` from the questions.
  3. Reload. The error page appears. "Reload" and "Back to home" then reopening the lesson show it again, until the tab is closed.
- **Real-world cause:** a release that changes the question shape while a tab still holds a session. "Reload to apply the update" resumes that session.
- **Fix:**
  - Session checks the saved shape before resuming it.
  - After a crash, the error boundary forgets every saved test and session in the tab and renders the page once more from scratch (`src/components/ErrorBoundary.tsx`, `src/lib/resume.ts`).
- **Test:** `e2e/bughunt.spec.ts`.

### B-03 Topic pages scroll sideways in Firefox on phones — major
- **Browser and size:** Firefox at 375 px.
- **Steps to reproduce:** open `#/topic/kosoado?level=N3` in Firefox at 375 px. The page is 151 px too wide. Other pages:

  | Page | Too wide by |
  |---|---|
  | sentence-basics N5 | 116 px |
  | conjunctions N3 | 76 px |
  | transitivity | 43 px |
  | particles N5 | 4 px |

- **Fix:**
  - Short Japanese phrases now keep their words together with `word-break: keep-all` instead of `white-space: nowrap`, which Firefox would not shrink (`src/components/Loc.tsx`).
  - The topic section grid has an explicit single column (`src/pages/Topic.tsx`).
- **Test:** `e2e/no-sideways-scroll.spec.ts`, which covers every topic at N5, N3 and N1, in all six browser and size combinations.

### B-04 A long or repetitive typed answer freezes the page — major
- **Browser and size:** all engines, all sizes.
- **Steps to reproduce:** in a typed-reading question, paste `おーおーおー…` (28 pairs). The check takes about a minute; more pairs run out of memory. Pasting 20 000 letters takes about 1 s.
- **Cause:** every ー after an お/え-row kana doubled the list of spellings checked.
- **Fix:**
  - Long-vowel spellings are compared position by position, in linear time.
  - An answer far longer than the reading is rejected before it is converted.
  - The answer box takes at most 60 characters (`src/lib/kana.ts`, `src/components/questions.tsx`).
- **Test:** `tests/bughunt.test.ts`. It ran out of memory before the fix.

### B-05 The kana of a different word was accepted as the reading — major
- **Browser and size:** all.
- **Steps to reproduce:** in a typed-reading question for 禁煙 (きんえん), type `kinen`. The box turns it into きねん (記念), and it was marked correct. The same happened for 単位 (たに), 安易 (あに), 信用, 金融, 勧誘 and ファン (ふあん).
- **Fix:** the shown romaji without the ' after ん is accepted only while it is still romaji, never as kana (`src/lib/kana.ts`).
- **Test:** `tests/bughunt.test.ts`. The fuzz check `typing.apostropheRomajiIsAnotherWord` also runs it over the whole vocabulary.

### B-06 Wrong romaji for loanwords with small kana — minor
- **Browser and size:** all, with romaji turned on.
- **Steps to reproduce:** look up ファン, パーティー or フォーク with romaji on. They showed `fuan`, `paateii` and `fuooku`; 21 words were affected.
- **Fix:** ファ/フィ/フェ/フォ, ティ/ディ, ウィ/ウェ/ウォ and ヴ are written as one sound (fan, paatii, fooku), including after ッ and before ー (`romaji()`, `src/lib/kana.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-07 A percentage rounded down one point too far — minor (not reachable today)
- **Where:** checkpoint and placement scores.
- **Steps to reproduce:** score 29 of 50. It showed 57 % instead of 58 %, because `0.58 * 100` is 57.999… The tests today have 38–43 or 10 questions, so it never showed.
- **Fix:** `Math.floor(100 * correct / total)` (`src/lib/checkpoint.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-08 A hand-edited ease factor turns a card into NaN — minor
- **Steps to reproduce:** import a backup with a card whose `ef` is 1e308, then review it. `ef` became Infinity, and the interval and due date became NaN. The card was then dropped on the next load.
- **Fix:** the ease is capped at 10 before scheduling (`src/lib/srs.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-09 The guide table is too wide on a 320 px phone — minor
- **Browser and size:** WebKit at 320 px, which is the original iPhone SE.
- **Steps to reproduce:** open `#/guide/N5`. The pass-mark column did not wrap, and the page scrolled sideways.
- **Fix:** the column may wrap (`src/pages/Guide.tsx`).
- **Test:** `e2e/no-sideways-scroll.spec.ts`.

### B-10 An answer of only zero-width characters counted as wrong — minor
- **Browser and size:** all.
- **Steps to reproduce:** in a typed question, paste U+200B U+200D U+FEFF and press Enter. It was recorded as a wrong answer and added to Mistakes; spaces alone are ignored.
- **Fix:** zero-width characters are removed before checking, so the answer is blank and ignored (`src/lib/kana.ts`, `src/components/questions.tsx`).
- **Test:** `tests/bughunt.test.ts`.

### B-11 "Progress imported." shown when storage refused the import — minor
- **Browser and size:** all.
- **Steps to reproduce:**
  1. Fill the browser storage.
  2. Import a backup in Settings. It said "Progress imported."
  3. Reload: the import is gone. The earlier progress stays intact.
- **Fix:** when the save fails, the message says the import is only in memory and asks the learner to free space and import again (`src/pages/Settings.tsx`).
- **Test:** `e2e/bughunt.spec.ts`.

### B-12 Thousands of letters in Search crash the page — minor
- **Browser:** Chromium at about 8 000 letters; Firefox and WebKit at about 20 000.
- **Steps to reproduce:** paste a very long Latin text into `#/search`. wanakana's recursive conversion overflows the stack, and the error page appears.
- **Fix:** the query is cut to 100 characters (`src/lib/search.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-13 A long query without spaces widens the Search page — minor
- **Browser:** Firefox at 60 characters; Chromium and WebKit at about 200 characters.
- **Steps to reproduce:** type `xxxx…` into Search at 375 px. The "No results for …" line ran off the screen.
- **Fix:** that line may break anywhere (`src/pages/Search.tsx`).
- **Test:** `e2e/bughunt.spec.ts`.

### B-14 iPhone Safari may delete progress after 7 days without a visit — major (data safety)
- **Browser:** Safari on iPhone and iPad, when the site is not on the home screen.
- **Fix:**
  - The app asks for persistent storage (`navigator.storage.persist()`) once there is progress.
  - When storage is not persistent, the home page shows a gentle tip: add the site to the home screen (Share → Add to Home Screen), plus an "Export backup" button. "Got it" hides the tip for 30 days.
  - Settings shows whether storage is persistent (`src/lib/persist.ts`, `src/components/PersistTip.tsx`).
- **Tests:** `tests/persist.test.ts` and `e2e/persist-tip.spec.ts`.

### B-18 Romaji of particle は / へ / を written as spelled — minor
- **Where:** the romaji under a word (Settings → Show romaji). The site shows no romaji for sentences.
- **Steps to reproduce:** turn romaji on and open こんにちは (`#/word/n5-v-0714`). It showed `konnichiha`; Hepburn writes `konnichiwa`. 11 words were affected: こんにちは, こんばんは, では, それでは, または, 実は, あるいは, もしくは, ひいては, それはいけませんね, 気を付ける.
- **Fix:**
  - `npm run data:particles` runs the tokenizer of the furigana checks (kuromoji, IPADIC) over every word. It records where a は / へ / を is a particle, or is said わ / え / お inside a set phrase, in `src/data/particles.json`. `npm run validate` fails when that file is stale.
  - The romaji under a word uses it: konnichiwa, jitsuwa, kiotsukeru.
  - Search finds the word by either spelling (konnichiwa or konnichiha).
  - Unchanged: the kana charts still write は as ha, and a typed answer must still be spelled こんにちは, not こんにちわ.
- **Tests:** `tests/particles.test.ts` and `e2e/particles-kana-drill.spec.ts`.

### B-19 The kana drill could start an empty session — minor
- **Steps to reproduce:** in `#/kana/drill`, choose Hiragana with only the extended group, or the extended group in Type mode. Start opened an empty session.
- **Fix:** the page builds the session for the current choices. When it is empty, Start is disabled and a message asks for another group, script or drill type (`src/pages/Kana.tsx`).
- **Tests:** `tests/particles.test.ts` and `e2e/particles-kana-drill.spec.ts`.

## Not fixed (minor)

### B-15 Editing the address bar by hand leaves a test without asking
- **Browser and size:** desktop browsers, all engines.
- **Steps to reproduce:**
  1. In `#/checkpoint/N5`, answer 3 questions.
  2. Type `#/learn` in the address bar. The test is left without the "leave?" prompt and its answers are lost.
- **Console:** react-router warns, "You are trying to use a blocker on a POP navigation to a location that was not created by @remix-run/router". This was the only console warning in the journeys, 54 times, all from the test scripts' own address changes.
- **Not affected:** the in-app links, the bottom bar and the Back button all ask correctly.
- **Possible fix:** a `hashchange` guard. Left as is, because react-router cannot block these navigations and phones have no such address-bar edit mid-test.

### B-16 Nav badges count ids that no longer exist
- **Steps to reproduce:** import a backup with cards or mistakes for ids that were later removed. The Review and Mistakes badges show a number, but those pages say nothing is due.
- **Possible fix:** filter the badge counts by known ids. That needs all content loaded in the layout, which every page would pay for. Moved ids are already migrated, so today only a hand-edited file gets here.

### B-17 Two tabs answering in the same millisecond lose answers
- **Steps to reproduce:** two tabs answer 12 questions each, both inside the same event-loop turn. Only 16–17 of the 24 answers are kept.
- **Not affected:** tabs 30 ms apart or more lost nothing, so a person cannot trigger this.

### B-20 Calendar edge cases
- **Day skipped by a zone:** zones that skipped a whole date (Kiritimati in 1994, Apia in 2011) can make a past streak count off by one.
- **Impossible dates in a backup:** a hand-edited backup can hold impossible day keys such as `2026-02-31`. They are counted as real dates.
- **Impact:** past dates or crafted files only.

## Console errors, warnings and failed requests

- **App runs:** none of the e2e suite, the journeys or the break-it runs logged a console error or an HTTP response of 400 or above.
- **Errors from the bugs above:** the only page errors came from B-02 (the TypeError) and B-12 (Maximum call stack size exceeded).
- **Warnings:**
  - The only warning was B-15's react-router warning.
  - React Router also warned about deep links with broken percent encoding, such as `#/kanji/%`. Those links show the friendly not-found page.
- **Failed requests:** all were chunk loads aborted by the test scripts' own navigation (`net::ERR_ABORTED`, `NS_BINDING_ABORTED`, `Load request cancelled`), or the deliberate offline runs before the service worker had installed. Those offline pages show "could not be loaded" with a Try again button.
- **Observation (not a bug):** without the service-worker cache, Search, Placement, Review, Mistakes and the conjugation drill fetch about 746 chunk files (2.8 MB) on each visit. The service worker precaches them on the first visit.

# Teaching order, December 2026

Scope: every step of the N5–N1 study paths. That covers topics, grammar lessons, vocabulary example sentences, kanji lessons, reading, listening, practice quizzes, conjugation drills and checkpoint tests. The question for each step: does it use a verb form, adjective form or grammar point that no earlier step has taught?

How it was checked:
- **The scanner:** `scripts/lib/taught.ts`. It runs as `npm run audit:taught` and is part of `npm run validate`.
- **Taught-by-step map:** it records which forms and grammar points each step introduces, in path order:
  - the polite style at Sentence basics;
  - the N5 verb forms in the order of みんなの日本語 and Genki: ましょう/たい, then て-form, then ない-form, then plain forms and た-form, and so on;
  - the N4 forms: potential, volitional, conditionals, imperative, 〜てみる/おく/しまう, giving and receiving, hearsay, passive and causative;
  - 112 grammar points from N4 to N1 that the scanner can find by their own patterns. These are the points whose shape is distinctive enough to spot in a sentence.
  - Topics that teach a point before its grammar lesson count as teaching it. For example, the N4 particles topic teaches によると and について.
- **Tokenizing:** kuromoji tokenizes the Japanese of each step, and every use before the teaching step is flagged.
- **What is not flagged:**
  - words that are explained right there, such as a reading glossary or the terms a topic lists;
  - set phrases learnt as words, such as greetings and ください.
- **Kanji and vocabulary:** not checked this way. Every sentence shows furigana, and every word links to the dictionary.
- **Conjugation drills:** the drill step must come after the lessons that teach every form it drills.

Results, as uses found before the step that teaches them:

| Level | Found | Fixed by the split | Fixed by moves, rewrites, glosses or scanner corrections | Left, each with a "Comes later" note |
|---|---|---|---|---|
| N5 | 218 | 33 | 94 | 91 |
| N4 | 159 | 0 | 99 | 60 |
| N3 | 108 | 0 | 85 | 23 |
| N2 | 30 | 0 | 12 | 18 |
| N1 | 18 | 0 | 5 | 13 |
| **Total** | **533** | **33** | **295** | **205** |

The third column also counts the scanner's own false positives, which are listed in T-06. These were removed by fixing the scanner, not the content, and the two kinds were not counted apart.

## T-01 Sentence basics showed plain forms before any verb was taught — major

- **Where:** N5 path step 3, the "Sentence basics" topic.
- **Problem:** its polite-vs-plain table and examples used 行かない, 行った, 安かった and 元気じゃなかった. At step 3 the learner has met no verbs and no conjugation rules.
- **Fix:** the topic is split in two.
  - **Sentence basics** stays at step 3. It covers word order, the idea of particles, the polite style and か questions:
    - N + です / じゃありません / でした;
    - V + ます / ません / ました / ませんでした;
    - い- and な-adjectives with です.
    - Its quiz tests only these.
  - **Polite and plain style** is a new topic at N5 step 45. It holds the polite-vs-plain table, the plain forms of verbs, adjectives and nouns, and when to use each style. It comes after grammar lessons 7–9 (て-form, ない-form, plain forms and た-form, the verb groups) and the conjugation drill.
- **Saved progress:** a learner who finished or skipped Sentence basics before the split also gets Polite and plain style. This applies to saves on the device (store version 2) and to backups made before the split (export version 1).
- **Tests:**
  - `tests/split-steps.test.ts`;
  - `tests/taught.test.ts`, which puts Polite and plain back at step 3 and expects the check to flag it;
  - `e2e/teaching-order.spec.ts`.

## T-02 Steps that came before what they use — moved

The keys of moved steps did not change, so finished steps stay finished.

| Level | Step | Was | Now | Why |
|---|---|---|---|---|
| N5 | Sentence-ending particles (topic) | step 28 | step 46, after Polite and plain style | Its examples are casual speech: 9 uses of plain forms and a volitional (行こう) |
| N4 | Conjugation drill | step 2 | step 38, after grammar lesson 8 | It drills potential, volitional, conditional, imperative, passive and causative forms, which grammar lessons 1–8 teach. The drill linked from a path step now picks that level's forms: the N5 forms for N5, every form from N4 on |
| N4 | Reading: short passages | step 18 | step 30, after grammar lesson 6 | The passages use 〜てほしい (5 uses) and 〜てしまう / 〜ておく (3 uses), which grammar lessons 5–6 teach |
| N4 | Listening: verbal expressions | step 38 | step 41, after grammar lesson 8 | An item answers with 〜させてください, a causative form |
| N4 | Listening: quick response | step 23 | step 78, after grammar lesson 14 | The replies use keigo (召し上がる, お〜になる: lesson 14), 〜てくれる / 〜てもらう, 〜ていただけませんか, the causative, hearsay and 〜ちゃう |
| N4 | Grammar point 〜させてください (n4-g-042) | grammar lesson 6 | grammar lesson 8, after the causative | It is built on the causative form |

## T-03 Quiz, drill and test items that tested later grammar — rewritten

A quiz may only test what earlier steps taught, so these items were rewritten with taught grammar, not explained with a note.

- **N5 particles topic:**
  - quizzes 09, 11, 16 and 24 now use polite forms;
  - the から (because) section, its table and its examples are now polite: 〜ですから.
- **Other N5 topics:**
  - こそあど quizzes 06 and 07;
  - question words quizzes 07 and 16;
  - conjunctions quiz 06, which is now polite けど vs しかし.
- **N5 reading and listening:**
  - cloze n5-cz-001 (にぎやかです);
  - listening n5-ls-017, its setup line.
- **N5 greetings lesson:** 11 example sentences rewritten in polite style (`content/vocab/n5/done/batch-13.json`).
- **N4 grammar:**
  - n4-g-010 fill-in 1;
  - n4-g-083 word order (窓を開けると…匂いがします).
- **N4 reading:** an n4-rd-004 option.
- **N4 topics:**
  - idioms quiz 05 (かどうか、わかりませんが);
  - particles quizzes:
    - 11: the wrong option uses も;
    - 12: now tests について;
    - 14: now ニュースによると….
- **N3 grammar:** word order for n3-g-042 and n3-g-058.
- **N3 reading options:**
  - べき → たほうがいい;
  - といい → のがいい;
  - つもり → と思っていた.
- **N3 listening:** n3-ls-026 and n3-ls-027 options and explanations.
- **N3 topics:**
  - conjunctions quiz 03 (予定の時間に);
  - transitivity quiz 06 (〜ように、手紙を書きました).
- **N2 grammar:** n2-g-051 fill-in (しかありません) and n2-g-096 fill-in (ことなので).
- **N2 reading:** an n2-rd-010 option (ではなく).
- **N1 grammar:** n1-g-001 fill-in (大きな歓声).

## T-04 Reading passages with later grammar — glossed

Each passage now has a glossary entry for the phrase:
- **N3:** n3-rd-007 思われる, n3-rd-010 言われたとおりに, n3-rd-011 退屈しないで済む;
- **N2:** n2-rd-016 につき;
- **N1:** n1-rd-011 信用するに足らない.

## T-05 Example sentences that use a later form — "Comes later" notes

These sentences are vocabulary or grammar examples, topic examples and tables, or listening lines. A natural sentence for the word often needs a form taught a few steps later, so they keep their wording. Under each one, the app now shows a note, for example:

> Comes later: 待って: て-form, N5 grammar lesson 7

- **Link:** the note links to the lesson or topic that teaches the form.
- **Source:** the notes are in `content/ahead.json`. `npm run audit:taught -- --add` writes them, and `npm run data:merge` builds them into `src/data/ahead.json`.
- **What validate checks:**
  - every use before its lesson has a note, or is in a place where notes are allowed;
  - no note is stale;
  - a quiz, a drill or a test is never covered by a note.

The 205 uses with notes, by level, with path step, words, form and the lesson that teaches it:


### N5 (91)

- Step 2 `topic:pronunciation`, topic pronunciation § long-vowels: 「おばあさんはビールを飲みます。」, 飲みます: polite ます / です forms (taught at N5 topic:sentence-basics)
- Step 2 `topic:pronunciation`, topic pronunciation § long-vowels: 「先生は東京にいます。」, います: polite ます / です forms (taught at N5 topic:sentence-basics)
- Step 2 `topic:pronunciation`, topic pronunciation § small-tsu: 「ちょっと待ってください。」, 待って: て-form (taught at N5 grammar:7)
- Step 2 `topic:pronunciation`, topic pronunciation § devoicing: 「行きます」, 行きます: polite ます / です forms (taught at N5 topic:sentence-basics)
- Step 6 `vocab:1`, n5-v-0216 example: 「すみませんが、もう少しゆっくり話してください。」, 話して: て-form (taught at N5 grammar:7)
- Step 6 `vocab:1`, n5-v-0250 example: 「ここでバスを待ちましょう。」, 待ちましょう: 〜ましょう (taught at N5 grammar:6)
- Step 7 `vocab:2`, n5-v-0365 example: 「すみません、それを見せてください。」, 見せて: て-form (taught at N5 grammar:7)
- Step 7 `vocab:2`, n5-v-0474 example: 「お金がないから、何も買いません。」, ないから: plain form (taught at N5 grammar:9)
- Step 7 `vocab:2`, n5-v-0474 example: 「お金がないから、何も買いません。」, ないから: 〜から (because) (taught at N5 topic:particles)
- Step 7 `vocab:2`, n5-v-0491 example: 「部屋がきれいになりました。」, きれいになりました: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 7 `vocab:2`, n5-v-0620 example: 「妹はまだ学校から帰っていません。」, 帰っていません: て-form (taught at N5 grammar:7)
- Step 7 `vocab:2`, n5-v-0652 example: 「もう十二時ですよ。寝ましょう。」, 寝ましょう: 〜ましょう (taught at N5 grammar:6)
- Step 7 `vocab:2`, n5-v-0445 example: 「どうぞ、こちらに座ってください。」, 座って: て-form (taught at N5 grammar:7)
- Step 7 `vocab:2`, n5-v-0463 example: 「どの辞書を使っていますか。」, 使っています: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § wa-topic: 「猫は好きですが、犬は好きじゃありません。」, 好きですが: 〜が / 〜けど (but) (taught at N5 topic:conjunctions)
- Step 10 `topic:particles`, topic particles § wo-object: 「この道をまっすぐ歩いてください。」, 歩いて: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § de-uses: 「ボールペンで名前を書いてください。」, 書いて: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § ni-vs-de: 「公園で子供が遊んでいます」, 遊んでいます: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § ni-vs-de: 「東京に住んでいます」, 住んでいます: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § ni-vs-de: 「東京で働いています」, 働いています: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § to-and-ya: 「先生は「明日テストがあります」と言いました。」, と言いました: 〜と言う (taught at N5 grammar:10)
- Step 10 `topic:particles`, topic particles § no-linking: 「駅の前の店で会いましょう。」, 会いましょう: 〜ましょう (taught at N5 grammar:6)
- Step 10 `topic:particles`, topic particles § kara-reason: 「時間がありませんから、タクシーで行きましょう。」, 行きましょう: 〜ましょう (taught at N5 grammar:6)
- Step 10 `topic:particles`, topic particles § ka-or: 「ペンか鉛筆で書いてください。」, 書いて: て-form (taught at N5 grammar:7)
- Step 10 `topic:particles`, topic particles § dake-kurai: 「駅まで歩いて十五分ぐらいです。」, 歩いて: て-form (taught at N5 grammar:7)
- Step 11 `vocab:3`, n5-v-0421 example: 「せっけんで手を洗いましょう。」, 洗いましょう: 〜ましょう (taught at N5 grammar:6)
- Step 11 `vocab:3`, n5-v-0649 example: 「本をたくさん読んで、目が疲れました。」, 読んで: て-form (taught at N5 grammar:7)
- Step 13 `topic:kosoado`, topic kosoado § koko-soko: 「そこに座ってください。」, 座って: て-form (taught at N5 grammar:7)
- Step 13 `topic:kosoado`, topic kosoado § sou-desu: 「そうですか。日本の冬は寒いでしょう？」, 寒いでしょう: 〜でしょう / 〜だろう (taught at N5 grammar:10)
- Step 14 `vocab:4`, n5-v-0566 example: 「熱があるので、病院へ行きます。」, あるので: plain form (taught at N5 grammar:9)
- Step 14 `vocab:4`, n5-v-0566 example: 「熱があるので、病院へ行きます。」, あるので: 〜ので (because) (taught at N5 grammar:11)
- Step 14 `vocab:4`, n5-v-0339 example: 「姉は今、大阪に住んでいます。」, 住んでいます: て-form (taught at N5 grammar:7)
- Step 15 `vocab:5`, n5-v-0208 example: 「明日のパーティーに何を着て行きますか。」, 着て行きます: て-form (taught at N5 grammar:7)
- Step 15 `vocab:5`, n5-v-0111 example: 「友達に日本語を教えています。」, 教えています: て-form (taught at N5 grammar:7)
- Step 15 `vocab:5`, n5-v-0154 example: 「ボールペンで名前を書いてください。」, 書いて: て-form (taught at N5 grammar:7)
- Step 15 `vocab:5`, n5-v-0369 example: 「兄は大学で英語を勉強しています。」, しています: て-form (taught at N5 grammar:7)
- Step 15 `vocab:5`, n5-v-0531 example: 「兄は東京のレストランで働いています。」, 働いています: て-form (taught at N5 grammar:7)
- Step 15 `vocab:5`, n5-v-0605 example: 「このホテルは部屋が広くてきれいです。」, 広くて: 〜くて / 〜で (taught at N5 grammar:8)
- Step 18 `topic:numbers`, topic numbers § counters-k-s: 「この薬は1日に3回飲んでください。」, 飲んで: て-form (taught at N5 grammar:7)
- Step 18 `topic:numbers`, topic numbers § lengths-of-time: 「駅まで歩いて10分ぐらいです。」, 歩いて: て-form (taught at N5 grammar:7)
- Step 18 `topic:numbers`, topic numbers § lengths-of-time: 「東京に三年住んでいます。」, 住んでいます: て-form (taught at N5 grammar:7)
- Step 19 `vocab:6`, n5-v-0512 example: 「ここからタクシーに乗りましょう。」, 乗りましょう: 〜ましょう (taught at N5 grammar:6)
- Step 19 `vocab:6`, n5-v-0221 example: 「いろいろな国の人と話したいです。」, 話したいです: 〜たい (taught at N5 grammar:6)
- Step 19 `vocab:6`, n5-v-0635 example: 「この道は車が多くて、危ないです。」, 多くて: 〜くて / 〜で (taught at N5 grammar:8)
- Step 19 `vocab:6`, n5-v-0435 example: 「天気がいいですから、散歩しましょう。」, しましょう: 〜ましょう (taught at N5 grammar:6)
- Step 19 `vocab:6`, n5-v-0064 example: 「うちの犬は白くて小さいです。」, 白くて: 〜くて / 〜で (taught at N5 grammar:8)
- Step 19 `vocab:6`, n5-v-0065 example: 「今、宿題をしています。」, しています: て-form (taught at N5 grammar:7)
- Step 22 `vocab:7`, n5-v-0202 example: 「今日は日曜日ですが、会社へ行きます。」, 日曜日ですが: 〜が / 〜けど (but) (taught at N5 topic:conjunctions)
- Step 22 `vocab:7`, n5-v-0325 example: 「毎週水曜日にピアノを習っています。」, 習っています: て-form (taught at N5 grammar:7)
- Step 22 `vocab:7`, n5-v-0539 example: 「今日は早く寝ましょう。」, 寝ましょう: 〜ましょう (taught at N5 grammar:6)
- Step 22 `vocab:7`, n5-v-0586 example: 「駅まで歩いて五分です。」, 歩いて: て-form (taught at N5 grammar:7)
- Step 23 `vocab:8`, n5-v-0685 example: 「夜は一人で歩かないでください。」, 歩かないで: ない-form (〜ないで, 〜なければ, 〜なくても) (taught at N5 grammar:8)
- Step 23 `vocab:8`, n5-v-0214 example: 「明日の朝、九時に駅で会いましょう。」, 会いましょう: 〜ましょう (taught at N5 grammar:6)
- Step 23 `vocab:8`, n5-v-0286 example: 「駅まで歩いて三分です。」, 歩いて: て-form (taught at N5 grammar:7)
- Step 23 `vocab:8`, n5-v-0297 example: 「金曜日の七時に駅で会いましょう。」, 会いましょう: 〜ましょう (taught at N5 grammar:6)
- Step 26 `vocab:9`, n5-v-0703 example: 「六番のバスに乗ってください。」, 乗って: て-form (taught at N5 grammar:7)
- Step 26 `vocab:9`, n5-v-0147 example: 「母は今、スーパーで買い物をしています。」, しています: て-form (taught at N5 grammar:7)
- Step 26 `vocab:9`, n5-v-0633 example: 「あの店は夜十時まで開いています。」, 開いています: て-form (taught at N5 grammar:7)
- Step 26 `vocab:9`, n5-v-0664 example: 「この時計は安かったですが、とてもいいです。」, 安かったですが: 〜が / 〜けど (but) (taught at N5 topic:conjunctions)
- Step 26 `vocab:9`, n5-v-0045 example: 「もう一度ゆっくり言ってください。」, 言って: て-form (taught at N5 grammar:7)
- Step 26 `vocab:9`, n5-v-0191 example: 「日本語の歌を聞いて、言葉を覚えます。」, 聞いて: て-form (taught at N5 grammar:7)
- Step 28 `vocab:10`, n5-v-0137 example: 「この仕事が終わってから、休みましょう。」, 終わって: て-form (taught at N5 grammar:7)
- Step 28 `vocab:10`, n5-v-0137 example: 「この仕事が終わってから、休みましょう。」, 終わって: 〜てから (taught at N5 grammar:8)
- Step 28 `vocab:10`, n5-v-0410 example: 「このペンを使ってもいいですか。」, 使って: て-form (taught at N5 grammar:7)
- Step 28 `vocab:10`, n5-v-0410 example: 「このペンを使ってもいいですか。」, 使って: 〜てもいい (taught at N5 grammar:7)
- Step 28 `vocab:10`, n5-v-0622 example: 「友達を一時間待ちましたが、来ませんでした。」, 待ちましたが: 〜が / 〜けど (but) (taught at N5 topic:conjunctions)
- Step 28 `vocab:10`, n5-v-0134 example: 「この本は面白くて、一日で読みました。」, 面白くて: 〜くて / 〜で (taught at N5 grammar:8)
- Step 29 `vocab:11`, n5-v-0585 example: 「父の車は古いですが、よく走ります。」, 古いですが: 〜が / 〜けど (but) (taught at N5 topic:conjunctions)
- Step 29 `vocab:11`, n5-v-0075 example: 「猫が車の上で寝ています。」, 寝ています: て-form (taught at N5 grammar:7)
- Step 29 `vocab:11`, n5-v-0296 example: 「猫が椅子の下で寝ています。」, 寝ています: て-form (taught at N5 grammar:7)
- Step 29 `vocab:11`, n5-v-0361 example: 「天気がいいから、外で遊びましょう。」, いいから: plain form (taught at N5 grammar:9)
- Step 29 `vocab:11`, n5-v-0559 example: 「次の角を左に曲がってください。」, 曲がって: て-form (taught at N5 grammar:7)
- Step 29 `vocab:11`, n5-v-0616 example: 「銀行の前にタクシーが止まっています。」, 止まっています: て-form (taught at N5 grammar:7)
- Step 32 `topic:conjunctions`, topic conjunctions § contrast: 「この町は小さい。しかし、店は多い。」, 小さい: plain form (taught at N5 grammar:9)
- Step 32 `topic:conjunctions`, topic conjunctions § contrast: 「高いけど、おいしいよ。」, 高いけど: plain form (taught at N5 grammar:9)
- Step 34 `vocab:13`, n5-v-0656 example: 「日本語がもっと上手になりたいです。」, 上手になりたいです: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 39 `vocab:15`, n5-v-0513 example: 「寝る前に歯をみがきます。」, 寝る: plain form (taught at N5 grammar:9)
- Step 39 `vocab:15`, n5-v-0535 example: 「寒くて、鼻が赤くなりました。」, 赤くなりました: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 40 `vocab:16`, n5-v-0181 example: 「母が作るカレーは少し甘いです。」, 作る: plain form (taught at N5 grammar:9)
- Step 41 `vocab:17`, n5-v-0129 example: 「毎晩、寝る前にお風呂に入ります。」, 寝る: plain form (taught at N5 grammar:9)
- Step 46 `topic:ending-particles`, topic ending-particles § heard-not-used: 「行こうぜ！」, 行こうぜ: volitional form (taught at N4 grammar:2)
- Step 52 `vocab:21`, n5-v-0333 example: 「朝と夜は涼しくなりました。」, 涼しくなりました: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 62 `topic:onomatopoeia`, topic onomatopoeia § first-manner: 「だんだん暖かくなりました。」, 暖かくなりました: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 62 `topic:onomatopoeia`, topic onomatopoeia § first-manner: 「子供はどんどん大きくなります。」, 大きくなります: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 65 `vocab:27`, n5-v-0170 example: 「かばんが古くなりましたから、新しいのが欲しいです。」, 古くなりましたから: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 71 `vocab:29`, n5-v-0224 example: 「冬は五時ごろ暗くなります。」, 暗くなります: 〜くなる / 〜になる (taught at N5 grammar:13)
- Step 73 `vocab:31`, n5-v-0690 example: 「ラジオを聞きながら、朝ご飯を食べます。」, 聞きながら: 〜ながら (taught at N4 grammar:9)
- Step 73 `vocab:31`, n5-v-0334 example: 「毎日、漢字を五つずつ覚えます。」, ずつ: 〜ずつ (n4-g-089, taught at N4 grammar:13)
- Step 78 `topic:proverbs`, topic proverbs § effort-and-patience: 「毎日漢字を三つ覚えます。塵も積もれば山となりますから。」, 積もれば: conditional (〜ば / 〜たら / 〜なら / 〜と) (taught at N4 grammar:3)
- Step 78 `topic:proverbs`, topic proverbs § old-grammar: 「急げば」, 急げば: conditional (〜ば / 〜たら / 〜なら / 〜と) (taught at N4 grammar:3)
- Step 78 `topic:proverbs`, topic proverbs § old-grammar: 「回れ」, 回れ: imperative (〜なさい, command form) (taught at N4 grammar:4)

### N4 (60)

- Step 2 `vocab:1`, n4-v-0032 example: 「もし時間があったら、一緒に映画を見ませんか。」, あったら: conditional (〜ば / 〜たら / 〜なら / 〜と) (taught at N4 grammar:3)
- Step 2 `vocab:1`, n4-v-0049 example: 「ここで写真を撮ってはだめですよ。」, 撮ってはだめですよ: 〜ちゃだめ／〜てはだめ (n4-g-105, taught at N4 grammar:15)
- Step 2 `vocab:1`, n4-v-0112 example: 「この部屋は広いし、それに駅にも近いです。」, 広いし: 〜のに / 〜し (taught at N4 grammar:10)
- Step 2 `vocab:1`, n4-v-0295 example: 「木村さんはもう家に着いているはずです。」, はずです: 〜はずだ／〜はずがない (n4-g-049, taught at N4 grammar:7)
- Step 2 `vocab:1`, n4-v-0383 example: 「このペンはとても書きやすいです。」, 書きやすいです: 〜やすい／〜にくい (n4-g-056, taught at N4 grammar:8)
- Step 2 `vocab:1`, n4-v-0405 example: 「日本の大学に入るために、毎日日本語を勉強しています。」, ために: 〜ために（目的） (n4-g-006, taught at N4 grammar:1)
- Step 2 `vocab:1`, n4-v-0419 example: 「家に帰ったら、まず手を洗います。」, 帰ったら: conditional (〜ば / 〜たら / 〜なら / 〜と) (taught at N4 grammar:3)
- Step 2 `vocab:1`, n4-v-0568 example: 「今年の夏は去年ほど暑くないです。」, ほど暑くないです: 〜ほど〜ない (n4-g-088, taught at N4 grammar:13)
- Step 5 `vocab:2`, n4-v-0302 example: 「初めまして、田中と申します。」, 申します: 謙譲語（特別な動詞） (n4-g-097, taught at N4 grammar:14)
- Step 5 `vocab:2`, n4-v-0606 example: 「誕生日に母がケーキを焼いてくれました。」, 焼いてくれました: 〜てあげる / 〜てくれる / 〜てもらう (taught at N4 grammar:6)
- Step 5 `vocab:2`, n4-v-0058 example: 「ごみは朝八時までに出してください。」, までに: 〜までに (n4-g-060, taught at N4 grammar:9)
- Step 6 `topic:particles`, topic particles § toka-demo: 「映画でも見に行こうか。」, 行こう: volitional form (taught at N4 grammar:2)
- Step 6 `topic:particles`, topic particles § about-according: 「天気予報によると、明日は雪だそうです。」, そうです: 〜そうだ / 〜らしい / 〜ようだ / 〜みたいだ (taught at N4 grammar:7)
- Step 7 `vocab:3`, n4-v-0528 example: 「先生に作文の間違いを直してもらいました。」, 直してもらいました: 〜てあげる / 〜てくれる / 〜てもらう (taught at N4 grammar:6)
- Step 10 `vocab:4`, n4-v-0447 example: 「天気予報によると、明日は雨が降るそうです。」, そうです: 〜そうだ / 〜らしい / 〜ようだ / 〜みたいだ (taught at N4 grammar:7)
- Step 10 `vocab:4`, n4-v-0137 example: 「さっき昼ご飯を食べたばかりです。」, 食べたばかりです: 〜たばかり (n4-g-059, taught at N4 grammar:9)
- Step 10 `vocab:4`, n4-v-0205 example: 「一度、富士山に登ってみたいです。」, 登ってみたいです: 〜てみる / 〜ておく / 〜てある / 〜てしまう (taught at N4 grammar:5)
- Step 12 `vocab:5`, n4-v-0463 example: 「昨日の試合で、私たちのチームは負けてしまいました。」, 負けてしまいました: 〜てみる / 〜ておく / 〜てある / 〜てしまう (taught at N4 grammar:5)
- Step 12 `vocab:5`, n4-v-0189 example: 「駅に着いたら、連絡してください。」, 着いたら: conditional (〜ば / 〜たら / 〜なら / 〜と) (taught at N4 grammar:3)
- Step 15 `vocab:6`, n4-v-0027 example: 「宿題を忘れて、先生に怒られました。」, 怒られました: passive form (taught at N4 grammar:8)
- Step 15 `vocab:6`, n4-v-0388 example: 「急に大きい音がして、びっくりしました。」, 音がして: 〜がする (n4-g-083, taught at N4 grammar:12)
- Step 16 `topic:kosoado`, topic kosoado § kou-sou-aa: 「雨が強いから、タクシーで行ったほうがいいですよ。」, 行ったほうがいいですよ: 〜たほうがいい／〜ないほうがいい (n4-g-022, taught at N4 grammar:4)
- Step 16 `topic:kosoado`, topic kosoado § sonnani-degree: 「あんなに練習したのに、試合に負けてしまいました。」, したのに: 〜のに / 〜し (taught at N4 grammar:10)
- Step 16 `topic:kosoado`, topic kosoado § sonnani-degree: 「あんなに練習したのに、試合に負けてしまいました。」, 負けてしまいました: 〜てみる / 〜ておく / 〜てある / 〜てしまう (taught at N4 grammar:5)
- Step 17 `vocab:7`, n4-v-0026 example: 「弟が私のカメラを壊してしまいました。」, 壊してしまいました: 〜てみる / 〜ておく / 〜てある / 〜てしまう (taught at N4 grammar:5)
- Step 17 `vocab:7`, n4-v-0159 example: 「電車を間違えて、違う駅に着いてしまいました。」, 着いてしまいました: 〜てみる / 〜ておく / 〜てある / 〜てしまう (taught at N4 grammar:5)
- Step 17 `vocab:7`, n4-v-0167 example: 「かばんに入れておいた鍵がなくなりました。」, 入れておいた: 〜てみる / 〜ておく / 〜てある / 〜てしまう (taught at N4 grammar:5)
- Step 20 `vocab:8`, n4-v-0493 example: 「この机を二階に運んでくれませんか。」, 運んでくれません: 〜てあげる / 〜てくれる / 〜てもらう (taught at N4 grammar:6)
- Step 20 `vocab:8`, n4-v-0207 example: 「駅の人がとても親切に道を教えてくれました。」, 教えてくれました: 〜てあげる / 〜てくれる / 〜てもらう (taught at N4 grammar:6)
- Step 20 `vocab:8`, n4-v-0252 example: 「田中さんは確か、来週国へ帰ると言っていました。」, と言っていました: 〜と言っていた／〜って (n4-g-076, taught at N4 grammar:11)
- Step 24 `vocab:10`, n4-v-0301 example: 「明日は一日中家におります。」, おります: 謙譲語（特別な動詞） (n4-g-097, taught at N4 grammar:14)
- Step 24 `vocab:10`, n4-v-0436 example: 「窓を開けたまま寝てしまいました。」, まま: 〜まま (n4-g-084, taught at N4 grammar:12)
- Step 25 `vocab:11`, n4-v-0635 example: 「この靴は少し歩きにくいです。」, 歩きにくいです: 〜やすい／〜にくい (n4-g-056, taught at N4 grammar:8)
- Step 25 `vocab:11`, n4-v-0530 example: 「会社の先輩にいろいろ教えてもらいました。」, 教えてもらいました: 〜てあげる / 〜てくれる / 〜てもらう (taught at N4 grammar:6)
- Step 25 `vocab:11`, n4-v-0111 example: 「大学のお金は親に払ってもらっています。」, 払ってもらっています: 〜てあげる / 〜てくれる / 〜てもらう (taught at N4 grammar:6)
- Step 28 `vocab:12`, n4-v-0478 example: 「私は母によく似ていると言われます。」, 言われます: passive form (taught at N4 grammar:8)
- Step 31 `vocab:13`, n4-v-0560 example: 「祖母が倒れて、病院に運ばれました。」, 運ばれました: passive form (taught at N4 grammar:8)
- Step 31 `vocab:13`, n4-v-0518 example: 「先生、コーヒーを召し上がりますか。」, 召し上がります: 尊敬語（特別な動詞） (n4-g-093, taught at N4 grammar:14)
- Step 31 `vocab:13`, n4-v-0540 example: 「パンがおいしそうに焼けました。」, おいしそう: 〜そうだ / 〜らしい / 〜ようだ / 〜みたいだ (taught at N4 grammar:7)
- Step 36 `vocab:15`, n4-v-0341 example: 「友達のノートを写させてもらいました。」, 写させてもらいました: causative form (taught at N4 grammar:8)
- Step 36 `vocab:15`, n4-v-0341 example: 「友達のノートを写させてもらいました。」, 写させてもらいました: 〜させてもらう／〜させていただく (n3-g-079, taught at N3 grammar:12)
- Step 43 `grammar:9`, n4-g-059 example 3: 「さっき食べたばかりなのに、もうおなかがすきました。」, ばかりなのに: 〜のに / 〜し (taught at N4 grammar:10)
- Step 52 `vocab:20`, n4-v-0305 example: 「この映画をもうご覧になりましたか。」, ご覧: 尊敬語（特別な動詞） (n4-g-093, taught at N4 grammar:14)
- Step 52 `vocab:20`, n4-v-0305 example: 「この映画をもうご覧になりましたか。」, ご覧になりました: お〜になる (n4-g-094, taught at N4 grammar:14)
- Step 52 `vocab:20`, n4-v-0368 example: 「明日の午後、先生の研究室に伺います。」, 伺います: 謙譲語（特別な動詞） (n4-g-097, taught at N4 grammar:14)
- Step 54 `listening:task`, n4-ls-001 line 1: 「林さん、明日の会議のことで、ちょっとお願いしてもいいかな。」, かな: 〜かな／〜かしら (n4-g-102, taught at N4 grammar:15)
- Step 54 `listening:task`, n4-ls-003 line 5: 「うーん、母は手が小さいので、合うかどうかわからないんです。」, かどうか: 〜かどうか (n4-g-073, taught at N4 grammar:11)
- Step 54 `listening:task`, n4-ls-004 line 4: 「そうですか。じゃ、それまで、ちょっと近くを散歩してこようかな。」, かな: 〜かな／〜かしら (n4-g-102, taught at N4 grammar:15)
- Step 54 `listening:task`, n4-ls-005 line 4: 「ううん、悪いから、いいよ。タクシーに乗ろうかな。」, かな: 〜かな／〜かしら (n4-g-102, taught at N4 grammar:15)
- Step 54 `listening:task`, n4-ls-006 line 7: 「そうか。じゃあ、二階の窓があいたままなんだ。雨が降るらしいから、閉めてきてくれる？」, ままな: 〜まま (n4-g-084, taught at N4 grammar:12)
- Step 54 `listening:task`, n4-ls-008 line 5: 「あったらいいですね。でも、なくてもかまいませんよ。」, もかまいませんよ: 〜てもかまわない (n4-g-104, taught at N4 grammar:15)
- Step 54 `listening:task`, n4-ls-009 line 1: 「明日、山下くんのお見舞いに行くんだけど、何を持っていったらいいかな。」, かな: 〜かな／〜かしら (n4-g-102, taught at N4 grammar:15)
- Step 55 `vocab:21`, n4-v-0499 example: 「この近くにいい病院があるか、ご存じですか。」, ご存じです: 尊敬語（特別な動詞） (n4-g-093, taught at N4 grammar:14)
- Step 55 `vocab:21`, n4-v-0546 example: 「窓を開けてもかまいませんか。」, もかまいません: 〜てもかまわない (n4-g-104, taught at N4 grammar:15)
- Step 55 `vocab:21`, n4-v-0550 example: 「写真を拝見してもよろしいですか。」, 拝見: 謙譲語（特別な動詞） (n4-g-097, taught at N4 grammar:14)
- Step 55 `vocab:21`, n4-v-0557 example: 「先生がおっしゃったことをノートに書きました。」, おっしゃった: 尊敬語（特別な動詞） (n4-g-093, taught at N4 grammar:14)
- Step 55 `vocab:21`, n4-v-0596 example: 「来週の月曜日に、また参ります。」, 参ります: 謙譲語（特別な動詞） (n4-g-097, taught at N4 grammar:14)
- Step 59 `vocab:22`, n4-v-0218 example: 「台所からいい匂いがします。」, 匂いがします: 〜がする (n4-g-083, taught at N4 grammar:12)
- Step 79 `listening:point`, n4-ls-010 line 4: 「電車はいつもどおりでした。実は、駅に着いてから、財布を家に忘れたことに気がついたんです。」, どおりでした: 〜とおり（に）／〜どおり（に） (n3-g-073, taught at N3 grammar:11)
- Step 79 `listening:point`, n4-ls-012 line 6: 「じゃ、おばあちゃんの分も買わなきゃ。」, 買わなきゃ: 〜なくちゃ／〜なきゃ (n4-g-103, taught at N4 grammar:15)

### N3 (23)

- Step 3 `vocab:1`, n3-v-0257 example: 「雨のせいで、試合が中止になりました。」, せいで: 〜せいで／〜せいか (n3-g-024, taught at N3 grammar:4)
- Step 3 `vocab:1`, n3-v-0401 example: 「兄はスポーツが得意な一方、弟は勉強が得意です。」, 一方: 〜一方だ (n3-g-011, taught at N3 grammar:2)
- Step 3 `vocab:1`, n3-v-0673 example: 「日本の文化に関する本を探しています。」, に関する: 〜について／〜に関して (n3-g-043, taught at N3 grammar:7)
- Step 3 `vocab:1`, n3-v-1361 example: 「先生に対して、そんな言い方をしてはいけません。」, に対して: 〜に対して (n3-g-044, taught at N3 grammar:7)
- Step 5 `vocab:3`, n3-v-1366 example: 「彼女は学校の代表として、スピーチ大会に出ました。」, として: 〜として (n3-g-046, taught at N3 grammar:7)
- Step 5 `vocab:3`, n3-v-1776 example: 「彼女は二人の子どもの母親として、毎日忙しく働いています。」, として: 〜として (n3-g-046, taught at N3 grammar:7)
- Step 11 `vocab:6`, n3-v-1978 example: 「留学して、言葉だけでなく文化も学びました。」, だけでなく: 〜ばかりでなく／〜だけでなく (n3-g-062, taught at N3 grammar:9)
- Step 12 `topic:particles`, topic particles § nado-nanka-nante: 「雨なんか降らなければいいのに。」, 降らなければいいのに: 〜ばいいのに／〜たらいいのに (n3-g-081, taught at N3 grammar:12)
- Step 34 `vocab:20`, n3-v-0891 example: 「考えるだけでなく、すぐに行動することが大切です。」, だけでなく: 〜ばかりでなく／〜だけでなく (n3-g-062, taught at N3 grammar:9)
- Step 40 `vocab:23`, n3-v-1404 example: 「「なんで遅れたの？」「だって、バスが来なかったんだもん。」」, んだもん: 〜もの／〜もん（理由） (n3-g-068, taught at N3 grammar:10)
- Step 43 `listening:quick`, n3-ls-030 line 1: 「そんなに急ぐことはないよ。映画は七時からだから。」, 急ぐことはないよ: 〜ことはない (n3-g-033, taught at N3 grammar:5)
- Step 43 `listening:quick`, n3-ls-032 line 1: 「あれ、今日の会議って何時からだっけ？」, からだっけ: 〜っけ (n3-g-070, taught at N3 grammar:10)
- Step 43 `listening:quick`, n3-ls-037 line 1: 「だから、傘を持っていけばよかったのに。」, 持っていけばよかったのに: 〜ばよかったのに (n3-g-116, taught at N3 grammar:17)
- Step 47 `grammar:5`, n3-g-033 example 3: 「メールで聞けばよかったのに、会社まで来ることはなかったんですよ。」, 聞けばよかったのに: 〜ばよかったのに (n3-g-116, taught at N3 grammar:17)
- Step 68 `vocab:40`, n3-v-2011 example: 「会議は予定どおりに進行しています。」, 予定どおり: 〜とおり（に）／〜どおり（に） (n3-g-073, taught at N3 grammar:11)
- Step 77 `vocab:44`, n3-v-1623 example: 「雨の中でサッカーをして、服が泥だらけになりました。」, 泥だらけ: 〜だらけ (n3-g-089, taught at N3 grammar:13)
- Step 83 `vocab:47`, n3-v-0463 example: 「楽しい時間が永遠に続けばいいのに。」, 続けばいいのに: 〜ばいいのに／〜たらいいのに (n3-g-081, taught at N3 grammar:12)
- Step 97 `vocab:56`, n3-v-2095 example: 「留学生との交流を通して、お互いの理解を深めました。」, を通して: 〜を通じて／〜を通して (n3-g-101, taught at N3 grammar:15)
- Step 99 `vocab:58`, n3-v-1421 example: 「今日は暑くてたまらないので、エアコンをつけました。」, 暑くてたまらないので: 〜てたまらない (n3-g-112, taught at N3 grammar:17)
- Step 111 `vocab:64`, n3-v-0124 example: 「工事は予定どおり順調に進んでいます。」, 予定どおり: 〜とおり（に）／〜どおり（に） (n3-g-073, taught at N3 grammar:11)
- Step 117 `vocab:67`, n3-v-1405 example: 「焼きたてのパンに、バターをたっぷり塗りました。」, 焼きたての: 〜たて (n2-g-113, taught at N2 grammar:15)
- Step 121 `vocab:70`, n3-v-2058 example: 「このグラフは、過去十年のデータをもとに作りました。」, をもとに: 〜をもとに (n3-g-102, taught at N3 grammar:15)
- Step 133 `vocab:76`, n3-v-0473 example: 「この仕事を通して、多くの経験を得ました。」, を通して: 〜を通じて／〜を通して (n3-g-101, taught at N3 grammar:15)

### N2 (18)

- Step 12 `vocab:6`, n2-v-0918 example: 「長い話し合いの末、ようやく契約が成立した。」, の末: 〜末（に） (n2-g-132, taught at N2 grammar:18)
- Step 17 `vocab:8`, n2-v-0416 example: 「明日は関東地方で大雪になるおそれがあります。」, おそれがあります: 〜おそれがある (n2-g-087, taught at N2 grammar:12)
- Step 26 `vocab:14`, n2-v-0079 example: 「上司の意見に反対するのは、なかなか言いづらいものです。」, 言いづらい: 〜づらい (n2-g-110, taught at N2 grammar:15)
- Step 28 `vocab:15`, n2-v-0661 example: 「さすがプロだけあって、彼の料理は見た目も味も最高だ。」, だけあって: 〜だけあって (n2-g-056, taught at N2 grammar:7)
- Step 36 `listening:quick`, n2-ls-022 line 1: 「申し訳ございませんが、セール品の返品はいたしかねます。」, いたしかねます: 〜かねる (n2-g-089, taught at N2 grammar:12)
- Step 36 `listening:quick`, n2-ls-024 line 1: 「こんなにたくさんの仕事、明日までに終わりっこないよ。」, 終わりっこないよ: 〜っこない (n2-g-111, taught at N2 grammar:15)
- Step 36 `listening:quick`, n2-ls-027 line 1: 「遅れてすみません。電車が事故で止まってしまったものですから。」, ものですから: 〜ものだから／〜もので (n2-g-053, taught at N2 grammar:7)
- Step 36 `listening:quick`, n2-ls-030 line 1: 「実際に見てみないことには、何とも言えませんね。」, 見てみないことには: 〜ないことには (n2-g-037, taught at N2 grammar:5)
- Step 36 `listening:quick`, n2-ls-031 line 1: 「旅行どころじゃないよ。来週までにレポートを三つも出さなきゃいけないんだ。」, どころじゃないよ: 〜どころではない (n2-g-047, taught at N2 grammar:6)
- Step 36 `listening:quick`, n2-ls-032 line 1: 「わざわざ持ってくるまでもないよ。メールで送ってくれればいいから。」, までもないよ: 〜までもない (n2-g-096, taught at N2 grammar:13)
- Step 36 `listening:quick`, n2-ls-033 line 1: 「そんなに無理してたら、体を壊しかねないよ。」, 壊しかねないよ: 〜かねない (n2-g-086, taught at N2 grammar:12)
- Step 44 `vocab:24`, n2-v-1355 example: 「食事中にテーブルに肘をつくのは、行儀が悪いとされています。」, とされています: 〜とされる／〜とされている (n2-g-123, taught at N2 grammar:17)
- Step 44 `vocab:24`, n2-v-1155 example: 「この病気は人から人へ伝染するおそれがあるので、注意が必要です。」, おそれがあるので: 〜おそれがある (n2-g-087, taught at N2 grammar:12)
- Step 46 `vocab:26`, n2-v-1654 example: 「できたてのスープから、白い湯気が上がっている。」, できたての: 〜たて (n2-g-113, taught at N2 grammar:15)
- Step 62 `listening:task`, n2-ls-004 line 9: 「五分か…。まあ、そのくらいならいいか。じゃあ、そっちにします。この申込書に書けばいいですか。」, くらいなら: 〜くらいなら (n2-g-121, taught at N2 grammar:16)
- Step 96 `vocab:51`, n2-v-0526 example: 「口を開けたまま音を立てて食べるのは、下品だと思われます。」, と思われます: 〜とみられる／〜と思われる (n2-g-124, taught at N2 grammar:17)
- Step 98 `vocab:53`, n2-v-1449 example: 「焼きたてのパンケーキは、ふわふわでとてもおいしかったです。」, 焼きたての: 〜たて (n2-g-113, taught at N2 grammar:15)
- Step 163 `vocab:86`, n2-v-1030 example: 「彼なら、リーダーとして信頼するに足る人物だと思う。」, するに足る: 〜に足る／〜に足りない (n1-g-081, taught at N1 grammar:11)

### N1 (13)

- Step 7 `grammar:1`, n1-g-004 example 3: 「注意されたそばから同じ間違いを繰り返すようでは、信頼はなかなか得られない。」, ようでは: 〜ようでは (n1-g-034, taught at N1 grammar:5)
- Step 69 `listening:quick`, n1-ls-024 line 1: 「まあ、条件次第では、引き受けないものでもないけどね。」, 引き受けないものでもないけどね: 〜ないものでもない／〜ないでもない (n1-g-094, taught at N1 grammar:12)
- Step 69 `listening:quick`, n1-ls-026 line 1: 「先方にあれだけ迷惑をかけたんだから、君が直接謝りに行かずにはすまないだろうね。」, 行かずにはすまないだろうね: 〜ずにはすまない／〜ないではすまない (n1-g-089, taught at N1 grammar:12)
- Step 69 `listening:quick`, n1-ls-028 line 1: 「君にばかり厳しいことを言うのも、期待していればこそなんだよ。」, していればこそ: 〜ばこそ (n1-g-052, taught at N1 grammar:7)
- Step 69 `listening:quick`, n1-ls-029 line 1: 「部長ったら、わたしの発表の間じゅう、今にも席を立たんばかりの顔をしてたのよ。」, 立たんばかり: 〜んばかりに／〜んばかりの (n1-g-059, taught at N1 grammar:8)
- Step 69 `listening:quick`, n1-ls-034 line 1: 「だめでもともとなんだから、思い切って社長に直接提案してみたら？」, だめでもともとな: 〜てもともとだ (n1-g-129, taught at N1 grammar:17)
- Step 70 `vocab:32`, n1-v-1511 example: 「この計画は、来年度の予算が確保されることを前提としている。」, を前提: 〜を前提として／〜を前提に (n1-g-122, taught at N1 grammar:16)
- Step 71 `vocab:33`, n1-v-2093 example: 「前回の反省を踏まえて、今年は準備を早めに始めた。」, を踏まえて: 〜を踏まえて (n1-g-066, taught at N1 grammar:9)
- Step 72 `vocab:34`, n1-v-1570 example: 「この地域は雨が少なく、それゆえ昔から水が大切にされてきた。」, それゆえ: 〜ゆえ（に）／〜がゆえに (n1-g-050, taught at N1 grammar:7)
- Step 73 `vocab:35`, n1-v-2479 example: 「若さゆえの過ちだと、彼は当時を振り返った。」, 若さゆえ: 〜ゆえ（に）／〜がゆえに (n1-g-050, taught at N1 grammar:7)
- Step 105 `listening:task`, n1-ls-001 line 15: 「部長も、そのへんを踏まえた話が聞きたいんだと思うよ。」, を踏まえた: 〜を踏まえて (n1-g-066, taught at N1 grammar:9)
- Step 105 `listening:task`, n1-ls-006 line 14: 「なるほど。載せられるかどうかは、そこにかかっているということですね。」, にかかっている: 〜にかかっている (n1-g-125, taught at N1 grammar:16)
- Step 156 `vocab:70`, n1-v-1616 example: 「その番組は、見るに堪えないほどひどい内容だった。」, に堪えない: 〜に堪える／〜に堪えない (n1-g-082, taught at N1 grammar:11)

## T-06 The scanner's own mistakes — fixed in the scanner

Each of these was a false finding:
- **〜てみたい:** read as みたい ("seems"). It is 〜てみる + 〜たい.
- **Lookalikes of grammar points:**
  - 叱らない was taken for 〜しか〜ない ("only");
  - としても was taken for として;
  - ちょっといい was taken for 〜といい (hope);
  - 目を通して was taken for 〜を通して;
  - 一つしかない was taken for 〜しかない ("have no choice but to");
  - 次第に ("gradually") and 〜次第 ("as soon as") were taken for 〜次第で ("depending on").
- **Reading glossary:** a glossary word inside a longer set phrase broke the phrase up into grammar. Phrases are now masked longest first.
- **Polite adjectives:** 静かじゃありません was read as plain style.
- **Grammar taught in a topic:** some points are taught in a topic before their grammar lesson, such as によると and について in the N4 particles topic. These now count as taught at the topic (`ALSO_TAUGHT`).

Tests: `tests/taught.test.ts`. Each case failed with the scanner as it was before its fix.

## T-07 The check is part of `npm run validate`

- **What validate fails on:**
  - a use before its lesson that is not rewritten and has no note;
  - a note that nothing needs any more;
  - a `src/data/ahead.json` that differs from `content/ahead.json`.
- **Script:** `npm run audit:taught` prints the findings per level, and `--add` writes notes for the new ones.

## T-08 Sentence basics still tested conjugation, and questions used words not taught yet — major

- **Where:** N5 path step 3 ("Sentence basics"), and questions all through the N5 path.
- **Problem:** the step 3 drill tested い-adjective negatives such as この部屋は広くないです. At step 3 a learner has not learned 部屋, 広い or any conjugation. The scanner only checked forms, and it counted every polite form (ません, ました, くないです, でした) as taught at step 3. Words were not checked at all, so a grammar 1 exercise could use 図書館 (vocab lesson 21) or かばん (lesson 27).
- **Fix:**
  - **Step 3 is concepts only:** the verb comes last, particles show each word's role (は, を, に, で), and です / ます make a sentence polite. It has no conjugation tables. Its 12 questions test these ideas only. Every Japanese word in them is a simple kana word, and a question lists its words with their meaning (`gloss`, shown as "Words in this question").
  - **Conjugation questions moved:** noun + じゃありません went to grammar 1 (n5-g-002). The い-adjective negative and past, noun + でした, and な + noun went to grammar 5 (n5-g-025, 027, 028). They were rewritten with words taught by then (広い → 大きい, because 広い is vocab lesson 30).
  - **Forms by lesson:** ます / です are step 3, noun + じゃありません grammar 1, 〜ません / 〜ました grammar 3, adjectives with です and でした grammar 5.
  - **Path order:** vocab lessons 4 and 5 (school words such as 学生 and 先生) now come before grammar 1. Vocab lessons 9–11 (most N5 adjectives) now come before grammar 5, which used to come before them. The particles topic moved after grammar 5, because its examples use adjectives and past forms.
  - **Words are checked:** a grammar exercise, a topic question, a reading or listening question, or a checkpoint item may only use words and kanji that earlier steps taught. These are earlier vocab lessons (and every lower level), earlier grammar patterns, earlier topic lists, and the item's own glossary or word list. Furigana alone does not count. 319 N5 items were rewritten, mostly by swapping a word for one taught earlier and updating the translations. A few listening items got new scenes because their key words (借りる, 見せる, 座る) come later.
  - **Example sentences:** 90 more example sentences now show a "Comes later" note, mostly early vocabulary examples that use 〜ました or an adjective before grammar 3 and 5.
- **N4–N1:** 796 questions break the word rule (N4 141, N3 166, N2 191, N1 298). Many use words that are on no vocabulary list, such as 筆者 or 陶芸. They are listed in `content/taught-words-baseline.json`. Validate fails on any question not on the list, and on any listed question that is fixed and not removed (`npm run audit:taught -- --shrink`), so the list can only get shorter.
- **Tools:** `npm run audit:taught` lists form and word findings. `npm run audit:taught -- --known N5 grammar:3` prints the words a learner knows right after that step.
- **Tests:**
  - `tests/taught-words.test.ts`: the old step 3 question is flagged for its form and its words, step 3 has no conjugation, N5 has no untaught words, and the baseline only shrinks;
  - `tests/taught.test.ts`;
  - `e2e/teaching-order.spec.ts`: path order, step 3 content, and the drill's word list.

## T-09 Clearing the N4–N1 baseline of questions that use untaught words — done

- **Rules** (set by the project owner):
  1. Vocabulary, grammar, conjugation, kanji, topic and checkpoint questions are strict: only words and forms taught at or before the step.
  2. A common word that is on no list (メール, アプリ, 社員…) is added to the level's vocabulary as an extra lesson instead of being rewritten out.
  3. N3–N1 reading and listening stay natural like the real test: a word of a question or option that is not taught yet is allowed when a gloss explains it (the reading passage `glossary`, or the new `gloss` of a listening item). N5 and N4 stay strict: a glossary excuses nothing there.
  4. The baseline shrinks to zero one level at a time; each level is deployed and the live tests run before the next.
- **Validator:**
  - Listening items have an optional `gloss` (`ja` and a meaning in both languages), allowed at N3–N1 only, shown above the choices as "Words in this question". `listeningProblems` checks it; the word must be in the item as written.
  - `GLOSSED_LEVELS` (`scripts/lib/taught.ts`): the glossary of a reading passage and the `gloss` of a listening item excuse the words of a question or an option at N3–N1 only. The form audit still uses the glossary at every level (`Text.wordPhrases` is the separate list for words).
  - An adverb counts as taught when its に form is (すぐに teaches すぐ).
  - This tightened N5 as well: 8 N5 reading questions had relied on a glossary (テニス, 日記, 店長, カメラ, 池, かもめ…) and were rewritten.
- **Extra lessons:** one named lesson per level (`content/vocab/pinned.json`, "Extra everyday words" / 補充常用單字), the first vocabulary step of the path. N4: メール, お知らせ, チケット, クラブ, トマト, 天ぷら, 毎回. N3: インターネット, ネット, スマホ, 店長, アニメ, サッカー.
- **Tests:** `tests/taught-words.test.ts` (glossary and gloss excuse a word at N3–N1 only; listening gloss checks), `tests/lesson-order.test.ts` (the extra lesson is the first vocabulary step).
- **Result:** `content/taught-words-baseline.json` is empty: N4 141, N3 131, N2 185 and N1 questions were rewritten (N1 with 16 extra words, N2 with 14, N3 with 6, N4 with 7). Reading questions use passage glossaries and listening questions use item glosses where the exam wording is natural at N3–N1. `src/data/index.ts` now casts the manifest through `unknown` because TypeScript cannot compare the five per-level `vocabNames` shapes. Per-level deploy and live-test results are in PROGRESS.md.

## T-10 The grammar outline kept three patterns the content review had respelled — done

- **Problem:** the content review respelled three patterns in the lesson files (n4-g-001 可能形（〜られる／〜え段＋る）, n4-g-008 意向形（〜よう／〜お段＋う）, n1-g-102 〜のなんのって, because の is required and って is the optional part) but not in `content/grammar/<level>/outline.json`. `npm run data:check -- grammar <lesson file>` compares the two and failed on N4 lessons 01 and 02 and N1 lesson 13; `npm run validate` does not run that check, so nothing visible was wrong.
- **Fix:** `outline.json` now has the reviewed spellings.
- **Test:** `tests/regress-content.test.ts`, "grammar outline matches the lesson files" (every level: each outline pattern equals the lesson file's pattern).

## T-11 The live test run needed a manual rerun every time — done

- **Problem:** against the deployed site, Playwright used its default workers (half the CPUs, 8 here) and no retry, so 11–12 of the 65 tests timed out on page loads in every run and had to be rerun with `--last-failed --workers=1`.
- **Fix:** `playwright.config.ts` uses 2 workers and retries a failed test once when `E2E_BASE_URL` is set. Local runs keep the defaults and no retry.
- **Test:** `tests/e2e-config.test.ts`.

## J-01 Questions with more than one defensible answer — major, fixed

- **Reported:** 「（　）は日本の車です」 marked あれ but これ fits too; 「（　）はお元気ですか」 marked お母さん but 友達 makes sense too.
- **Cause:** wrong options were drawn at random from the taught words, with nothing checking that they were wrong in that sentence.
- **Rule now:** exactly one answer is clearly right and every wrong option is clearly wrong. When in doubt, the option or the question goes.
- **How every question was judged:**
  - Two judges read each question separately, without seeing each other's verdict. An option stays only if neither flagged it. Control questions with a known fault were mixed in.
  - Word-in-a-sentence blanks, the weakest kind, got a third, stricter reading: every one of their 21,749 options has been read at least three times.
  - Conjugation questions are judged per verb class and form, not word by word, because the generator builds them from the same rule.
- **What is stored:** `src/data/checked/<level>.json` holds the wrong options of each question, and `content/judged.json` lists every question that passed: its id and a hash of its text, answer and options.
- **Guards:**
  - The generators only use the stored options. A question without a mark is not asked.
  - `npm run validate` fails when a mark is missing, or when a question, its answer or any option changed, was added or was removed after judging.
  - The fuzzer fails on any option outside the checked set (`tests/judged.ts`, `tests/judged.test.ts`, `tests/fuzz-questions.test.ts`).
  - これ/それ/あれ, people words and other interchangeable words are never options for the same blank.
- **Counts per level:**

  | | N5 | N4 | N3 | N2 | N1 | Total |
  |---|---|---|---|---|---|---|
  | Written questions judged | 723 | 710 | 671 | 730 | 656 | 3,490 |
  | … rewritten | 34 | 24 | 12 | 17 | 14 | 101 |
  | … deleted | 0 | 0 | 0 | 0 | 0 | 0 |
  | Generated questions kept, with a weak option removed or an answer added | 530 | 434 | 1,089 | 813 | 864 | 3,730 |
  | Generated questions deleted | 93 | 120 | 329 | 310 | 394 | 1,246 |

  Deleted, by kind (N5/N4/N3/N2/N1):
  - odd one out: 47/46/235/235/318
  - find the mistake: 20/26/23/11/4
  - rewrite the sentence: 3/27/23/28/11
  - kanji reading and writing: 11/5/21/20/26
  - closest meaning: 1/6/9/7/21
  - word in a sentence: 10/5/7/0/1
  - typed blank: 1/4/3/4/5
  - sounds alike: 0/1/7/5/3
  - build the kanji: 0/0/1/0/5
- **Found on the way and fixed in the code, each with a regression test:**
  - typed blanks could show the wrong word to change (かかる for 書かせました, 18 cases);
  - conjugation offered forms nobody says (食べらせる, なさります, 問って) and drilled nouns such as 原因;
  - kanji writing questions could have wrong spellings that never touched the drilled kanji.
- **Report this question:** every question has a "回報此題 / Report this question" button. It saves the question, its options, the chosen answer and an optional note; Settings has "Export reports" (JSON). Tests: `tests/reports.test.ts`, `e2e/report-question.spec.ts`.
- **Cost:** the options are files of their own, one per lesson, and load only when that lesson is practised or tested. Lists, lesson pages and Search load none (`src/lib/optionScope.ts`, `tests/option-scope.test.ts`, `e2e/offline.spec.ts`).
- **The judges' notes** (every batch, every verdict, the working log `STATE.md`) are on the branch `no-debatable`, in `.judge/`.
