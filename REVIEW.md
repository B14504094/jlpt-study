# Quality review: JLPT study site (N5–N1)

Pre-launch review of the whole site (N5–N1): content, exercises, interface and code, read as a Japanese teacher, a Taiwanese editor and a front-end engineer. Review only: nothing in `content/` or `src/` was changed. The one project-file change is `tsconfig.json`, which now excludes `scripts/review` from the app type-check: the review tooling had type errors that would otherwise have broken `npm run build`.

How it was done

- **Phase A, automated** (`scripts/review/`): furigana readings of all 125,517 ruby groups checked against JMdict, KANJIDIC2, kuromoji and a number-and-counter sound-change table (`readings.ts`, `counters.ts`); Chinese text checked against OpenCC and a list of mainland terms, plus terminology counts (`zh.ts`); interface keys, placeholders and hard-coded text (`i18n.ts`); vocabulary against JMdict, kanji stroke counts against KANJIDIC2 and KanjiVG, id links, duplicates and level fit (`data.ts`); `conjugate()` against an independent hand-written reference of 87 words in every form, plus every vocabulary verb and adjective (`conjugation.ts`); every question generator run over every item with four seeds, 445,488 questions in all, plus scoring, SRS, unlock, Mistakes, export/import and storage-failure traces (`questions.ts`, `logic.ts`).
- **Phase B, hand review**: one reviewer per level × module part, each with the checklist in `scripts/review/briefs/`. Grammar, topics, reading, listening, checkpoint and mock items, word formation, the guide and the study paths were read 100 %. Vocabulary and kanji: a seeded random 10 % sample per level plus every reading the automated check flagged. The main reviewer then checked every critical and major finding against the source, confirming, downgrading or rejecting each one.
- **Phase C, UI**: 2,532 full-page screenshots (211 screens × 375/768/1280 px × light/dark × zh-Hant/English) with layout measurements, axe-core, keyboard walk, TTS-without-voice, offline navigation, deployment-update test, bundle size and Lighthouse mobile.

Re-run: `npx tsx scripts/review/<script>.ts < /dev/null` (see each file's header); `npx tsx scripts/review/report.ts < /dev/null` rebuilds this file from `scripts/review/out/findings/` and `out/verified/`.

## Summary

**27 critical, 110 major, 518 minor findings.**

Fixed so far (ticked below): 27 critical, 110 major, 1 minor.

| Module | Level | Items checked | Issues found | Error rate | Verdict |
|---|---|---|---|---|---|
| Grammar points | N5 | 84 grammar points | 0 critical · 0 major · 7 minor | 0.0 % | Pass |
| Grammar points | N4 | 111 grammar points | 1 critical · 0 major · 16 minor | 0.9 % | Fix before launch |
| Grammar points | N3 | 116 grammar points | 1 critical · 4 major · 11 minor | 4.3 % | Fail (over 3 %) |
| Grammar points | N2 | 138 grammar points | 4 critical · 5 major · 25 minor | 6.5 % | Fail (over 3 %) |
| Grammar points | N1 | 132 grammar points | 0 critical · 5 major · 14 minor | 3.8 % | Fail (over 3 %) |
| Topic pages | N5 | 375 sections and quiz questions | 1 critical · 7 major · 16 minor | 1.9 % | Fix before launch |
| Topic pages | N4 | 274 sections and quiz questions | 1 critical · 4 major · 13 minor | 1.8 % | Fix before launch |
| Topic pages | N3 | 260 sections and quiz questions | 0 critical · 1 major · 16 minor | 0.4 % | Fix before launch (major only) |
| Topic pages | N2 | 188 sections and quiz questions | 0 critical · 0 major · 12 minor | 0.0 % | Pass |
| Topic pages | N1 | 173 sections and quiz questions | 1 critical · 1 major · 9 minor | 1.2 % | Fix before launch |
| Reading | N5 | 11 passages and cloze texts | 0 critical · 1 major · 1 minor | 9.1 % | Fail (over 3 %) |
| Reading | N4 | 12 passages and cloze texts | 0 critical · 0 major · 4 minor | 0.0 % | Pass |
| Reading | N3 | 16 passages and cloze texts | 0 critical · 0 major · 1 minor | 0.0 % | Pass |
| Reading | N2 | 18 passages and cloze texts | 0 critical · 0 major · 2 minor | 0.0 % | Pass |
| Reading | N1 | 20 passages and cloze texts | 0 critical · 0 major · 2 minor | 0.0 % | Pass |
| Listening | N5 | 29 scripts | 0 critical · 0 major · 2 minor | 0.0 % | Pass |
| Listening | N4 | 32 scripts | 0 critical · 0 major · 3 minor | 0.0 % | Pass |
| Listening | N3 | 39 scripts | 0 critical · 0 major · 3 minor | 0.0 % | Pass |
| Listening | N2 | 38 scripts | 0 critical · 1 major · 3 minor | 2.6 % | Fix before launch (major only) |
| Listening | N1 | 38 scripts | 0 critical · 0 major · 5 minor | 0.0 % | Pass |
| Checkpoint and mock-exam items | N5 | 18 test items | 0 critical · 0 major · 3 minor | 0.0 % | Pass |
| Checkpoint and mock-exam items | N4 | 32 test items | 0 critical · 0 major · 1 minor | 0.0 % | Pass |
| Checkpoint and mock-exam items | N3 | 36 test items | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Checkpoint and mock-exam items | N2 | 36 test items | 0 critical · 1 major · 0 minor | 2.8 % | Fix before launch (major only) |
| Checkpoint and mock-exam items | N1 | 36 test items | 0 critical · 1 major · 0 minor | 2.8 % | Fix before launch (major only) |
| Word formation | N2 | 53 items | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Vocabulary | N5 | 72 of 712 words (10 % sample) | 0 critical · 0 major · 1 minor | 0.0 % | Pass |
| Vocabulary | N4 | 66 of 659 words (10 % sample) | 0 critical · 0 major · 1 minor | 0.0 % | Pass |
| Vocabulary | N3 | 211 of 2107 words (10 % sample) | 0 critical · 3 major · 6 minor | 1.4 % | Fix before launch (major only) |
| Vocabulary | N2 | 173 of 1724 words (10 % sample) | 0 critical · 1 major · 2 minor | 0.6 % | Fix before launch (major only) |
| Vocabulary | N1 | 269 of 2682 words (10 % sample) | 0 critical · 0 major · 5 minor | 0.0 % | Pass |
| Vocabulary: readings flagged by script | N5 | 51 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Vocabulary: readings flagged by script | N4 | 17 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Vocabulary: readings flagged by script | N3 | 197 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Vocabulary: readings flagged by script | N2 | 107 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Vocabulary: readings flagged by script | N1 | 198 flagged places | 0 critical · 0 major · 1 minor | 0.0 % | Pass |
| Kanji and false friends | N5 | 32 of 79 kanji and notes (10 % sample) | 0 critical · 0 major · 2 minor | 0.0 % | Pass |
| Kanji and false friends | N4 | 32 of 166 kanji and notes (10 % sample) | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Kanji and false friends | N3 | all 367 kanji and notes (383 checks; whole level, after the sample failed) | 0 critical · 4 major · 16 minor | 1.0 % | Fix before launch (major only) |
| Kanji and false friends | N2 | 53 of 367 kanji and notes (10 % sample) | 0 critical · 1 major · 4 minor | 1.9 % | Fix before launch (major only) |
| Kanji and false friends | N1 | 148 of 1232 kanji and notes (10 % sample) | 0 critical · 0 major · 4 minor | 0.0 % | Pass |
| Kanji: readings flagged by script | N5 | 11 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Kanji: readings flagged by script | N4 | 37 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Kanji: readings flagged by script | N3 | 56 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Kanji: readings flagged by script | N2 | 88 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Kanji: readings flagged by script | N1 | 315 flagged places | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Automated content checks | all | 116830 strings | 2 critical · 2 major · 7 minor | – | Fix before launch |
| Conjugation engine and reference | all | 29385 forms | 7 critical · 7 major · 7 minor | – | Fix before launch |
| Exercises, tests, SRS, progress, backup | all | 445488 cases | 6 critical · 16 major · 9 minor | – | Fix before launch |
| JLPT guide, mock layout, kana | all | 180 facts | 0 critical · 0 major · 4 minor | 0.0 % | Pass |
| Study paths | all | 833 steps | 0 critical · 3 major · 13 minor | 0.4 % | Fix before launch (major only) |
| Interface text (zh-Hant, English) | all | 653 strings | 0 critical · 0 major · 4 minor | 0.0 % | Pass |
| Screens (screenshots) | all | 2500 images | 1 critical · 2 major · 157 minor | – | Fix before launch |
| UI measurements (axe, keyboard, links, Lighthouse, offline) | all | 2606 checks | 1 critical · 6 major · 6 minor | – | Fix before launch |
| Code | all | 69 files | 0 critical · 16 major · 41 minor | – | Fix before launch (major only) |
| Credits and licences | all | 24 sources | 0 critical · 0 major · 5 minor | 0.0 % | Pass |
| Originality spot check | all | 12 searches | 0 critical · 0 major · 0 minor | 0.0 % | Pass |
| Second review (REVIEW-antigravity.md), merged | all | 60 findings | 1 critical · 16 major · 35 minor | – | Fix before launch |
| Second review, part 2 (REVIEW-antigravity-2.md), merged | all | 30 findings | 0 critical · 2 major · 19 minor | – | Fix before launch (major only) |

Error rate = items with at least one confirmed critical or major finding ÷ items checked. Verdict: *Pass* = nothing critical or major; *Fix before launch* = critical or major findings, at most 3 % of items; *Fail* = more than 3 % of items have a critical or major finding. Severity: **critical** = wrong Japanese, a wrong answer key (or two correct options), or a broken feature; **major** = something a teacher, editor or engineer would insist on fixing; **minor** = polish.

## Measurements

| Check | Result |
|---|---|
| Lighthouse mobile (simulated 4G, language chosen) | Home: Performance 92, Accessibility 96, Best Practices 100, SEO 100 · Level N5: 75 / 96 / 100 / 100 · N1 vocabulary lesson: 74 / 96 / 100 / 100 · Grammar point: 75 / 100 / 100 / 100 · Kana chart: 71 / 100 / 100 / 100. LCP 11–21 s on content pages (1.2 s on home). |
| Bundle | Entry 293 KB gzip (3 files); 65 JS chunks, routes and level data lazy-loaded; CSS 86 KB gzip; fonts 229 subsets (9.5 MB, loaded on demand). |
| First visit | Home: 29 requests, 1.58 MB transferred (fonts 1.03 MB, N5 data 255 KB). |
| PWA / offline | Precache 71 files, 5.3 MB gzip, complete in about 1 s; 26 of 26 routes work offline, including every level's data, stroke order and search. |
| Deployment update | The page reloads by itself about 1.3 s after a new version is found: in-progress checkpoint and mock exams restart (critical finding). |
| axe-core (WCAG 2 A/AA, 211 screens × 2 themes) | 3 rules fail: progressbar without a name (110 screens), colour contrast (27 light / 11 dark), scrollable region without keyboard access (2). |
| Keyboard | 10 screens × 2 themes: every control reachable, visible focus outline, no trap. |
| TTS without a Japanese voice | Play buttons disabled with a message, transcripts available, vocabulary sessions drop listening questions; the mock exam does not warn on its start page. |
| Layout | Horizontal overflow on 16 routes at 375 px (lesson lists; 5 grammar lists also at 768 px); no clipped or truncated text found by measurement elsewhere. |
| Tests and types | `npm test`: 9 files, 225 tests pass. `tsc --noEmit` clean (after excluding the review tooling). No store test exists. |
| Chinese | No Simplified characters, no mainland vocabulary found by script in 116,830 strings; terminology varies (major finding). |
| Interface strings | 649 keys in both languages, same placeholders; 6 unused keys. |
| Kanji data | All 2,211 stroke counts match KANJIDIC2 and the KanjiVG path count. |
| Links | No broken `similar`, `refs`, usage-word, stem or compound id. |

## Critical findings (27)

### Grammar points · N4

- [x] **C-001** `content/grammar/n4/lesson-13.json › n4-g-087 › order[0]`
  - Problem: The order exercise (prefix 兄は休みの日、/ suffix います。) has a second correct order: 音楽 / ばかり / を / 聞いて gives 兄は休みの日、音楽ばかりを聞いています。, which is grammatical and natural (ばかり + を is fine; only をばかり is wrong). Because を is a separate piece, the learner can place ばかり before it.
  - Fix: Replace pieces ["{音楽|おんがく}", "を", "{聞|き}いて", "ばかり"] with ["{音楽|おんがく}を", "{聞|き}いて", "ばかり", "い"] and set suffix to "ます。" (the sentence stays 兄は休みの日、音楽を聞いてばかりいます。 and only this order works).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Grammar points · N3

- [x] **C-002** `content/grammar/n3/lesson-07.json › n3-g-046 › order[0]`
  - Problem: The order exercise (prefix この古い建物は、 / suffix 使われています。) has a second correct order: 町の → 図書館 → として → 今は gives この古い建物は、町の図書館として今は使われています。, which is fully natural Japanese. 今は is a freely movable time word, so the exercise does not have a single answer.
  - Fix: Fix 今は into the prefix and make the four pieces non-movable, e.g. prefix "この{古|ふる}い{建物|たてもの}は、{今|いま}は", pieces ["{町|まち}の", "{図書館|としょかん}", "として", "{使|つか}われて"], suffix "います。" (en and zhHant unchanged).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Grammar points · N2

- [x] **C-003** `content/grammar/n2/lesson-02.json › n2-g-015 › order[0]`
  - Problem: The order exercise has two correct orders. Besides the stored 「五十年｜に｜わたって｜小説を」 (この作家は、五十年にわたって小説を書き続けてきました。), the order 「小説を｜五十年｜に｜わたって」 (この作家は、小説を五十年にわたって書き続けてきました。) is equally natural Japanese, because 小説を and 五十年にわたって are freely movable phrases.
  - Fix: Change prefix to "この{作家|さっか}は、{小説|しょうせつ}を", pieces to ["{五十年|ごじゅうねん}", "に", "わたって", "{書|か}き"], and suffix to "{続|つづ}けてきました。" (en and zhHant stay the same).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
- [x] **C-004** `content/grammar/n2/lesson-03.json › n2-g-019 › order[0]`
  - Problem: The order exercise (prefix 本人の, pieces 許可が／ない／限り／個人情報は, suffix ほかの人に教えません。) accepts a second order: 個人情報は／許可が／ない／限り gives 本人の個人情報は許可がない限りほかの人に教えません。, which is natural Japanese ('the person's personal information is not shared with others unless there is permission').
  - Fix: Make the pieces unambiguous, e.g. prefix {個人|こじん}{情報|じょうほう}は、 and pieces ["{本人|ほんにん}の", "{許可|きょか}が", "ない", "{限|かぎ}り"] with suffix ほかの{人|ひと}に{教|おし}えません。 (the only order is then 本人の許可がない限り, since 許可が cannot precede 本人の).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
- [x] **C-005** `content/grammar/n2/lesson-06.json › n2-g-040 › order[0]`
  - Problem: A second order is also correct Japanese: 緊張して｜手を｜挙げた｜ものの gives 「会議で意見を言おうと緊張して手を挙げたものの、何も言えなかった。」 (raised his hand nervously, but could not say anything). 緊張して is a freely movable chunk, so the stored order is not the only valid one.
  - Fix: Fix the position of 緊張して by changing the fields to prefix "{会議|かいぎ}で{意見|いけん}を{言|い}おうと{手|て}を", pieces ["{挙|あ}げた", "ものの", "{緊張|きんちょう}して", "{何|なに}も"], suffix "{言|い}えなかった。".
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
- [x] **C-006** `content/grammar/n2/lesson-18.json › n2-g-131 › order[0]`
  - Problem: A second order is also correct Japanese: 結論を｜出さず｜話した｜あげく + に帰ってしまった gives 部長は会議で一時間も結論を出さず話したあげくに帰ってしまった。 (あげくに with the suffix に帰ってしまった), so the answer is not unique.
  - Fix: Change prefix to {部長|ぶちょう}は{会議|かいぎ}で{一時間|いちじかん}も{話|はな}した, pieces to [あげく, {結論|けつろん}を, {出|だ}さず, に], suffix to {帰|かえ}ってしまった。
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Topic pages · N5

- [x] **C-007** `content/topics/confusables/n5.json › lookalike-kanji › sections[1].blocks[1].rows[1][0] and rows[1][1].en / rows[1][1].zhHant`
  - Problem: The word 入る (to enter) is given the reading い: {入|い}る. The word is read はいる; い is only the bare kanji/okurigana-less reading used in other words (気に入る), so a learner is taught a wrong reading.
  - Fix: In rows[1][0] change {入|い}る to {入|はい}る (full cell: {人|ひと}／{入|はい}る／{八|はち}); in rows[1][1].en and rows[1][1].zhHant change every {入|い}る to {入|はい}る.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Topic pages · N4

- [x] **C-008** `content/topics/numbers/n4.json › n4-q-numbers-06 › options[1], explain`
  - Problem: The question marks いちてんご as wrong for 1.5, but いちてんご is the standard, dictionary-style reading of 1.5 and is widely used (いってんご is the other common reading). The quiz therefore has two acceptable options, and the explanation 'Before 点, 1 becomes いっ' presents the doubling as obligatory.
  - Fix: Replace the distractor "いちてんご" with "ごてんいち" so options become ["いってんご", "ごてんいち", "いってんいつ", "いちぶんのご"]. In explain.en change 'Before {点|てん}, 1 becomes いっ, as with 〜{点|てん} for points: いってん.' to 'Before {点|てん}, 1 usually becomes いっ, as with 〜{点|てん} for points: いってん (いちてんご is also heard).' and in explain.zhHant change '在「{点|てん}」前面，1 變成「いっ」，和量詞「〜{点|てん}」一樣：「いってん」。' to '在「{点|てん}」前面，1 通常變成「いっ」，和量詞「〜{点|てん}」一樣：「いってん」（也有人說「いちてんご」）。'. Then the answer key (index 0) stays valid.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Topic pages · N1

- [x] **C-009** `content/topics/confusables/n1.json › n1-q-confusables-09 › ja`
  - Problem: 歩む is read あゆむ, so the ます-stem of 歩み始めた is あゆみ, but the sentence has {歩|ある}み始めた (あるみ), which is not a word.
  - Fix: Change {歩|ある}み{始|はじ}めた to {歩|あゆ}み{始|はじ}めた.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Automated content checks

- [x] **C-010** `content/reading/n1/passages-02.json › n1-rd-018 (4 places)`
  - Problem: 他大学 is given the reading たいがく; the word is read ただいがく.
  - Fix: Change every {他大学|たいがく} to {他大学|ただいがく}.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
- [x] **C-011** `content/vocab/n4/done › n4-v-0060 › ex.furigana`
  - Problem: 九十点 is written {九十|きゅうじゅう}{点|てん}; before 点 the reading of 十 changes (きゅうじってん／きゅうじゅってん).
  - Fix: Change {九十|きゅうじゅう}{点|てん} to {九十|きゅうじゅっ}{点|てん}.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 3.
### Conjugation engine and reference

- [x] **C-012** `src/lib/conjugate.ts › ichidan() / godan() / isUsedForm; vocabulary n5-v-0427 できる, n5-v-0071 要る, n4-v-0415 見える, n4-v-0023 聞こえる, n4-v-0227 くれる, n4-v-0067 いらっしゃる, n4-v-0195 なさる, n4-v-0488 くださる, n4-v-0557 おっしゃる`
  - Problem: Forms that do not exist are built by rule, shown in the tables and keyed as the right answer in drills for stative and giving verbs. Engine output: できる → passive できられる, causative できさせる, causative-passive できさせられる, imperative できろ／できよ, prohibitive できるな; 要る → passive 要られる, causative 要らせる, imperative 要れ, volitional 要ろう; 見える → 見えられる, 見えさせる; 聞こえる → 聞こえられる, 聞こえさせる; くれる → potential and passive くれられる, causative くれさせる; いらっしゃる → いらっしゃられる, いらっしゃらせる; くださる → くださられる; なさる → なさられる; おっしゃる → おっしゃられる (a double honorific that style guides mark as an error). Drill evidence (npx tsx scripts/review/conj-ask.ts n5-v-0427 passive): prompt できる, keyed answer できられる, explanation 「できる → できられる」. The reference text itself already says ある 'has no potential, passive or causative form' (irregular.aru) and the engine returns null there, so the same treatment is simply missing for these words. (In the reviewer's reference these cells are null — 34 engine results over 9 words, including ござる, which is not a vocabulary entry; the comparison lists them as 'form given where the reference says the form is not in real use'.)
  - Fix: Generalise the 'not used' table from potential-only to any form. In src/lib/conjugate.ts replace NO_POTENTIAL's use in isUsedForm with: const P = ['passive', 'causative', 'causativePassive'] as const; export const UNUSED_FORMS: Readonly<Record<string, readonly VerbForm[]>> = { できる: ['potential', 'imperative', 'prohibitive', ...P], 出来る: ['potential', 'imperative', 'prohibitive', ...P], わかる: ['potential', 'passive'], 分かる: ['potential', 'passive'], 要る: ['potential', 'volitional', 'imperative', 'prohibitive', ...P], 見える: ['potential', 'imperative', 'prohibitive', ...P], 聞こえる: ['potential', 'imperative', 'prohibitive', ...P], くれる: ['potential', ...P], いらっしゃる: [...P], くださる: [...P], なさる: [...P], おっしゃる: [...P] }; and in isUsedForm: if (isVerbForm(form) && UNUSED_FORMS[word]?.includes(form)) return false. ConjTable and drillAnswer already call isUsedForm, so the cells show the dash and the questions disappear.
  - Second check: できられる, 要られる, 見えられる, 聞こえられる do not exist and are keyed as answers.
  - Fixed: Batch 2.
- [x] **C-013** `src/lib/conjugate.ts › irregular() (one kanji + する branch); vocabulary n3-v-1761 罰する, n3-v-1402 達する, n1-v-0195 察する, n2-v-1264 熱する, n1-v-1637 脱する, n2-v-0924 接する, n1-v-1454 制する, n1-v-1319 称する, n1-v-0761 害する, n1-v-2467 有する, n1-v-2498 要する, n1-v-1591 題する, n3-v-1536 適する, n2-v-0967 属する, n1-v-1548 即する, n1-v-2621 反する`
  - Problem: Correct answers are rejected for the 一字漢語 + する verbs (JMdict class vs-s). (a) Passive: the engine gives only 〜される (罰される, 達される, 察される, 熱される). The standard form of these verbs is 〜せられる (法律で罰せられる, 目的が達せられる, 察せられる, 熱せられる); 〜される is the newer variant. The typed drill accepts only ばっされる / 罰される (npx tsx scripts/review/conj-ask.ts n3-v-1761 passive: accept list 「罰される」), so 罰せられる is marked wrong and the learner never sees it. (b) Negative: the engine gives only 〜しない (適しない, 属しない, 有しない, 要しない). In current Japanese the usual negative of these verbs is 〜さない (目的に適さない, どこにも属さない, 資格を有さない, 時間を要さない); the typed drill accepts only てきしない / 適しない, so 適さない is marked wrong. The engine already knows this pattern for 愛する only (AISU).
  - Fix: In irregular(), inside the `if (compound && /^\p{Script=Han}$/u.test(base.word))` block, after the 愛する lines add: if (form === 'passive' && SERARERU.has(p.word)) return done(add(base, 'される'), [add(base, 'せられる')]); if ((form === 'nai' || form === 'nakatta') && SANAI.has(p.word)) return done(add(base, SURU[form]), [add(base, form === 'nai' ? 'さない' : 'さなかった')]); with const SERARERU = new Set(['罰する', '達する', '察する', '熱する', '脱する', '接する', '制する', '称する', '害する', '有する', '要する', '題する']) and const SANAI = new Set(['適する', '属する', '即する', '反する', '害する', '有する', '要する', '称する', '制する']). The alternatives then appear in the answer line (罰される／罰せられる) and are accepted by the typed drill. Add one sentence to exceptions.kanjiSuru in content/conjugation/reference.json — en: 'Their passive also has the older form in せられる ({罰|ばっ}せられる), and several have a negative in さない ({適|てき}さない, {属|ぞく}さない).' zhHant: 「這類動詞的受身形還有較傳統的「せられる」（「{罰|ばっ}せられる」），有些的否定形常用「さない」（「{適|てき}さない、{属|ぞく}さない」）。」
  - Second check: 罰せられる / 達せられる are the standard passives (JMdict vs-s); rejecting them rejects correct answers.
  - Fixed: Batch 2.
- [x] **C-014** `content/vocab/n1/base.json › n1-v-0956 来る(きたる) (built into src/data/vocab/n1.json)`
  - Problem: 来る(きたる) is stored as a Group 1 verb (pos v5, vi; verbGroup 1), so the site conjugates and drills it: 来ります, 来らない, 来って, 来った, 来れる, 来ろう, 来られる(きたられる), 来らせる. None of these is used in modern Japanese: きたる survives as the pre-noun word 来る + date (the entry's own example is 来る十二月十日 and its Chinese gloss is 「（用於日期前）即將到來的」) and in the fixed phrases 来るべき / 来たりて. Drill evidence (npx tsx scripts/review/conj-ask.ts n1-v-0956 masu): prompt 来る, options 来ます | 来る | 来ろます | 来ります, keyed answer 来ります — the real polite form 来ます is marked wrong; the 'which group' question shows 来る and keys Group 1, although 来る is the model Group 3 verb of the same page. The batch note of this entry already warns that learners will read it くる.
  - Fix: In content/vocab/n1/base.json change n1-v-0956 to "pos": ["adj-pn"], delete "verbGroup", and set "en": ["coming (before a date)", "next", "forthcoming"]; then rebuild the data (npm run data:merge). With no verbGroup the entry no longer gets a conjugation table or drill questions.
  - Second check: Modern きたる is only the pre-noun 来る + date; conjugating it as a verb shows unused forms and marks 来ます wrong.
  - Fixed: Batch 2.
- [x] **C-015** `src/lib/conjDrill.ts › drillAnswer / drillPrompt / wrongForms (form 'dict'); vocabulary n2-v-1030 足る, the 12 〜ずる verbs (n2-v-0841 信ずる, n2-v-0408 感ずる, n2-v-0245 応ずる, n2-v-1094 通ずる, n2-v-1584 命ずる, n2-v-1720 論ずる, n2-v-0804 生ずる, n2-v-0987 存ずる, n1-v-2176 報ずる, n1-v-0653 演ずる, n1-v-0726 重んずる, n1-v-1115 転ずる), n5-v-0584 降る / n5-v-0136 降りる, n3-v-0781 下る / n4-v-0472 下りる`
  - Problem: The 'dictionary form' question shows the ます-form and asks for the dictionary form, but some ます-forms belong to two vocabulary verbs, and only one is accepted (output of npx tsx scripts/review/conj-dict-prompt.ts). (a) 〜ずる verbs: prompt 信じます, expected answer しんずる; typing しんじる / 信じる — the normal dictionary form of 信じます, itself entry n3-v-0193 — is REJECTED. The same for all 12 pairs (感じます, 応じます, 通じます, 命じます, 論じます, 生じます, 存じます, 報じます, 演じます, 重んじます, 転じます). The explanation shown afterwards even states a wrong rule for this case: 'Group 2: From the ます-form: replace ます with る. 信じます → 信ずる'. (b) 足る: prompt 足ります, expected たる; typing たりる (n4-v-0164, the everyday verb with the same ます-form and meaning) is REJECTED, and the multiple-choice version offers it as a wrong choice: options 足ろる | 足ります | 足りる | 足る, keyed 足る. (c) With furigana set to 'hidden' or 'tap' in Settings the same happens for 降ります (降る ふる / 降りる おりる) and 下ります (下る くだる / 下りる おりる): the multiple choice for 降る lists 降りる as a wrong answer.
  - Fix: In src/lib/conjDrill.ts drillAnswer(), do not ask the dictionary form when the prompt is not unique: add before the conjugate() call — const AMBIGUOUS_MASU: ReadonlySet<string> = new Set(['足る', '足りる', '降る', '降りる', '下る', '下りる']) (module level) and `if (form === 'dict' && (c.reading.endsWith('ずる') || AMBIGUOUS_MASU.has(c.word))) return undefined`. isConjItem, conjTypeQuestion and conjMcQuestion all go through drillAnswer, so both question kinds and the review queue drop these 18 items for the 'dict' form only; every other form of the words stays.
  - Second check: 信じます → 信じる is a correct answer and is rejected; same for 足ります → 足りる.
  - Fixed: Batch 2.
- [x] **C-016** `content/vocab/n3/base.json › n3-v-0532 下す(おろす) (built into src/data/vocab/n3.json)`
  - Problem: The headword is spelled 下す with the reading おろす. 下す is the spelling of くだす (to hand down, to pass judgement); おろす is written 下ろす (常用漢字表; JMdict tags 下す for おろす as 'io', irregular okurigana). The entry's own example writes 下ろして. Because the forms are generated from the headword, the table and the drills show 下します, 下して, 下した and 下さない for おろす — strings a reader takes for くだします / くだして / くださない — and the typed drill rejects the correct spelling: answer 下して, typed 下ろして → REJECTED (output of npx tsx scripts/review/conj-okurigana.ts).
  - Fix: In content/vocab/n3/base.json change the word of n3-v-0532 from "下す" to "下ろす" (reading おろす, example and furigana already use 下ろして), then npm run data:merge. No other entry is spelled 下ろす, so no duplicate is created.
  - Second check: おろす is written 下ろす; 下して / 下さない read as くだす.
  - Fixed: Batch 2.
- [x] **C-017** `src/lib/conjDrill.ts › wrongForms / conjTypeQuestion; vocabulary n1-v-1154 湿気る(しける)`
  - Problem: 湿気る conjugates in both classes: JMdict lists it as v1 and v5r, the dictionaries give しける (下一段: 湿気たせんべい, 湿気ている) as the older verb and しける (五段: 湿気った) beside it. The vocabulary stores it as Group 1, so the drill offers the equally correct ichidan forms as mistakes and rejects them when typed. Evidence (npx tsx scripts/review/conj-collisions.ts): た-form options 湿気らなかった | 湿気た | 湿気った | 湿気んだ, keyed 湿気った (湿気た marked wrong); て-form 湿気て marked wrong; ない-form 湿気ない marked wrong; ます-form 湿気ます marked wrong. Typed: only しけった / 湿気った is accepted.
  - Fix: Leave the verb out of the conjugation questions, because a single-class drill cannot be right for it: in src/lib/conjDrill.ts add `const DUAL_CLASS: ReadonlySet<string> = new Set(['湿気る'])` and at the top of drillable(): `if (DUAL_CLASS.has(v.word)) return undefined`. (The word page keeps its Group 1 table; optionally add the note 'also conjugates as Group 2: 湿気た, 湿気て' to the entry.)
  - Second check: JMdict lists 湿気る as v1 and v5r; the ichidan forms are correct and marked wrong.
  - Fixed: Batch 2.
- [x] **C-018** `src/lib/conjDrill.ts › conjMcQuestion / conjGroupQuestion (no `hint`), wrongForms (Group 2 'treated as Group 1'); vocabulary n5-v-0070 いる, n1-v-1209 あせる, n1-v-2060 ふける`
  - Problem: Multiple-choice and 'which group' conjugation questions show only the word, without its meaning (0 of 73,449 multiple-choice and 0 of 1,416 group questions built in the audit carry a hint; the typed question does show the meaning). For verbs written in kana that have a homophone in the other group the question then has two right answers and one of them is marked wrong. いる (n5-v-0070, to be, Group 2; first lesson of N5): the group question shows いる and keys Group 2, but 要る / 入る(いる) / 炒る are Group 1 — the site's own look-alike table contrasts 要る (Group 1) with いる (Group 2). The form questions offer the correct forms of 要る as mistakes: ます-form options います | いります | いた | いるます; ない-form いない | いらない; て-form いて | いって (101 such questions found for いる, あせる, ふける and かける). あせる (n1-v-1209, 褪せる, Group 2) is asked as あせる while 焦る (Group 1) is in the look-alike list: options あせて | あせって. ふける (n1-v-2060, 耽る, Group 1) versus 更ける / 老ける (Group 2): options ふけります | ふけます.
  - Fix: Give both question kinds the meaning as a hint (McView already renders q.hint under the prompt). In conjMcQuestion and conjGroupQuestion add the property `hint: { en: v.meanings.en.join('; '), zhHant: v.meanings.zhHant.join('；') }` (the same text as meaningText(); it is written inline because src/lib/questions.ts imports conjDrill.ts). In addition, in wrongForms() do not offer the other group's rule for a kana-only verb, where it can be a real verb: wrap the two lines `out.push(byRule(c, form, 2, 'る'))` (Group 1) and `if (form !== 'potential') out.push(conjugate(c.word, c.reading, 1, form))` (Group 2) in `if (/\p{Script=Han}/u.test(c.word)) { … }`.
  - Second check: Kana-only いる, あせる, ふける without a meaning hint have two correct answers.
  - Fixed: Batch 2.
### Exercises, tests, SRS, progress, backup

- [x] **C-019** `src/lib/checkpoint.ts kanjiReadingQuestion() and contextQuestion(); data n3-v-1415, n3-v-1238, n2-v-0098, n2-v-0065, n1-v-0085, n1-v-0170, n1-v-0149`
  - Problem: Seven words are listed with one reading, but their example sentence uses the voiced (rendaku) reading, and the kanji-reading question takes its key from the sentence. For six of them a generated question shows the word's own listed reading as a WRONG option: n3-v-1415 玉 (listed たま; 「百円玉」 key だま, option たま marked wrong), n3-v-1238 狩り (かり; 「紅葉狩り」 key がり), n2-v-0098 〜歩 (ほ; 「1万歩」 key ぽ), n2-v-0065 〜沿い (そい; 「川沿い」 key ぞい), n1-v-0085 心地 (ここち; 「座り心地」 key ごこち), n1-v-0170 竿 (さお; 「物干し竿」 key ざお). n1-v-0149 細工 (さいく; 「ガラス細工」 ざいく) has the same mismatch. For 玉, 狩り, 心地, 竿 and 細工 the word-in-context question shows the option with the listed reading although the sentence needs the voiced one. Flashcards, typed-reading and listening teach たま; the checkpoint and mock exam then mark たま wrong. (out/questions.json: kanjiRead.exampleReadingDiffers, kanjiRead.distractorIsListedReading, context.readingDiffersFromExample.)
  - Fix: Data: give each of the seven words an example in which it is read as listed (the word on its own, e.g. 玉 as たま), or change the entry to the compound that is actually taught (百円玉 ひゃくえんだま). Code: in kanjiReadingQuestion() never add a candidate equal to the item's listed reading (hiragana of v.reading without 〜), and add a content test: for a word whose example target equals the word, the reading of the target in example.furigana must equal v.reading.
  - Second check: The listed reading appears as a wrong option; key comes from the rendaku reading in the sentence.
  - Fixed: Batch 2.
- [x] **C-020** `src/lib/checkpoint.ts kanjiReadingQuestion() / mutateReading() (also used by the mock exam, checkpoint, placement and kanji drill)`
  - Problem: Wrong options are made by changing voicing / vowel length of the right reading, or by taking "the same kanji read another way elsewhere in the level". Nothing checks that the result is not a second accepted reading of the same word in that sentence. 244 word/option pairs are readings JMdict lists for the same written form (73 in the same dictionary entry); about 25 are right in the sentence shown, so the question has two correct options and marks one wrong: n5-v-0342 背 「妹は母より背が高いです」 key せい, wrong option せ (the usual reading of 背が高い); n3-v-1941 本当 key ほんと, wrong option ほんとう; n3-v-0362 / n3-v-0363 行き (いき ↔ ゆき, each offered as wrong for the other); n3-v-0574 描く 「絵を描いている」 key かいて, wrong えがいて; n3-v-1195 悪口 わるくち / わるぐち; n3-v-0474 得る 「起こり得る」 うる / える; n3-v-1745 端 はし / はじ; n3-v-1647 何か なにか / なんか; n2-v-1496 放る 「放っておく」 ほうって / ほって; n2-v-0425 着替える きがえ / きかえ; n2-v-1325 早口 はやくち / はやぐち; n2-v-1091 ちり紙 ちりがみ / ちりし; n1-v-1185 愛想 「愛想が悪い」 key あいそう, wrong あいそ (the standard reading); n1-v-2515 避ける 「水たまりを避けながら」 よけ / さけ; n1-v-1497 先 「先に一度話した」 key せん, wrong さき; n1-v-1286 依存 いぞん / いそん; n1-v-1018 共存 きょうぞん / きょうそん; n1-v-2282 免れる まぬがれた / まぬかれた; n1-v-1272 行き違い いき / ゆき; n1-v-0597 埋める 「顔を埋めて」 うずめて / うめて; n1-v-2513 欲深い よくふかい / よくぶかい; n1-v-0950 寄贈 きぞう / きそう; n1-v-0889 換算 かんさん / かんざん; n1-v-1154 湿気る しける / しっける; n1-v-2623 万人 ばんにん / まんにん. Most were produced with all four seeds. Full list: out/questions.json → issues["kanjiRead.distractorValidReading"].
  - Fix: Add an optional `readings` array (other accepted readings) to the vocabulary schema and fill it for the words above; in kanjiReadingQuestion() drop every candidate whose reading of the whole target is in `readings`, and in the fallback (`same`) drop readings that come from another vocabulary item with the same `word` unless the two items are in a hand-made "sentence decides" list. Add a build-time check (scripts/review/questions.ts auditKanjiRead does it with JMdict) that fails when a wrong option is a dictionary reading of the same written form in the same entry.
  - Second check: JMdict lists the distractor as a reading of the same written form.
  - Fixed: Batch 2.
- [x] **C-021** `src/lib/checkpoint.ts kanjiWritingQuestion() (homophone kanji from homophoneKanji()); also the mock exam and checkpoint`
  - Problem: For a word written with one kanji plus kana the wrong options are kanji with the same reading, which often gives another correct spelling of the same word; `alt` is not consulted. 88 word/option pairs are spellings of the same JMdict entry that are not marked rare (N5 5, N4 3, N3 56, N2 7, N1 17); about 30 are acceptable in the sentence shown, so two options are right: n5-v-0525 初め → 始め offered as wrong with every seed although 始め is the item's own `alt`; n4-v-0593 取り替えて / 取り換えて; n3-v-1970 街 / 町 「友達と街へ買い物に」; n3-v-0647 河 / 川; n3-v-1735 「熱を測って」 / 計って; n3-v-1733 「タイムを計りました」 / 測りました; n3-v-1734 「砂糖を量ります」 / 計ります; n3-v-1219 産みました / 生みました; n3-v-0562 「電池を…替えた」 / 換えた; n3-v-0563 「空気を換えましょう」 / 替えましょう; n3-v-0344 「努力の現れ」 key 現れ, wrong 表れ (表れ is the usual spelling here); n3-v-0533 降ろして / 下ろして; n3-v-1715 「太陽が昇る」 / 上る; n3-v-1962 「雪が混じって」 / 交じって; n2-v-1300 始めに ↔ n2-v-1301 初めに (each offered as wrong for the other; 「始めに、今日の会議の目的を説明します」 is normally 初めに); n2-v-0188 煎る ↔ n2-v-0189 炒る; n2-v-0644 捜した / 探した; n1-v-2521 善し悪し / 良し悪し (良し悪し is the more common spelling); n1-v-2335 身の回り / 身の周り; n1-v-0297 尊い ↔ n1-v-0298 貴い; n1-v-0301 尊ぶ / 貴ぶ; n1-v-0703 お使い / お遣い; n1-v-0684 「本棚に収まった」 / 納まった; n1-v-2520 良し / 善し. Full list: out/questions.json → issues["kanjiWrite.distractorValidSpelling"] (sameEntry: true, rareForm: false) and issues["kanjiWrite.distractorIsAlt"].
  - Fix: In kanjiWritingQuestion(): (1) skip a candidate that equals one of `v.alt` (in the inflected form shown); (2) skip a candidate when the dictionary form with that kanji is another vocabulary word of any level with the same reading (pass a Set of "word|reading" built once from all levels) — this removes the 異字同訓 pairs unless they are put on a reviewed allow-list of pairs the sentence really separates (早い/速い, 暖かい/温かい, 乗せる/載せる …); (3) add the missing spellings to `alt` (取り換える, 身の周り, 良し悪し, お遣い, 始め …). Change the example of n3-v-0344 to one where 現れ is the only spelling, or key 表れ.
  - Second check: Distractor is an accepted spelling of the same word.
  - Fixed: Batch 2.
- [x] **C-022** `src/lib/questions.ts vocabTypeQuestion() (no `accept` list) + src/components/Session.tsx line 194 `checkReading(input, q.reading, q.accept ?? [q.word])``
  - Problem: The typed-reading question shows the word in kanji with its meaning and accepts only the one reading stored on the item (or the word itself). A second standard reading with the same meaning is marked wrong, and the wrong answer resets the card and puts the word on the Mistakes list. 188 words have another common reading in JMdict; clear cases: 明日 (n5 あした: あす and みょうにち rejected; the N4 item 明日 あす rejects あした), 何 (stored なん: なに rejected), 四 (よん / し), 七 (しち / なな), 毎月 (stored まいげつ: まいつき rejected), 毎年 (まいねん / まいとし), 日本 (にほん / にっぽん), 工場 (こうじょう / こうば), 寂しい (さびしい / さみしい), 頬 (ほお / ほほ), 悪口 (わるくち / わるぐち), 梅雨 (つゆ / ばいう), 白髪 (しらが / はくはつ), 牧場 (ぼくじょう / まきば), 一昨日 (stored いっさくじつ: おととい rejected), 一昨年 (いっさくねん / おととし), 愛想 (stored あいそう: あいそ rejected), 尊い (とうとい / たっとい), 本文 (ほんぶん / ほんもん), 情緒 (じょうちょ / じょうしょ), 面目 (めんぼく / めんもく). 42 words are in a level twice with two readings (N5 8, N4 1, N3 22, N2 3, N1 8), so the same kanji is asked twice and each time only one reading counts, with the same or nearly the same meaning shown: 九 きゅう / く (both "nine"), 十 じゅう / とお, 私 わたし / わたくし, 抱く だく / いだく, 行き いき / ゆき, 世論 よろん / せろん, 出生 しゅっしょう / しゅっせい, 重複 じゅうふく / ちょうふく, 早急 そうきゅう / さっきゅう, 獣 けもの / けだもの, 手数 てすう / てかず. Typing an `alt` spelling with a Japanese keyboard is also rejected for 129 words (足 → 脚, 人混み → 人込み, 乱用 → 濫用). Lists: out/questions.json → issues["typed.vocab.rejectsCommonAltReading"], ["typed.vocab.rejectsAltSpelling"], typedAnswers.
  - Fix: vocabTypeQuestion(item, pool) should set `accept` to: item.word, item.alt, the new `readings` field of the item (other accepted readings — fill it for the words above), and the readings of every other vocabulary item with the same `word` (all levels). Keep showing the stored reading as the model answer, and when a different accepted reading was typed say so in the feedback ("also read …").
  - Second check: A standard second reading is rejected and the card is reset.
  - Fixed: Batch 2.
- [x] **C-023** `src/lib/questions.ts grammarPatternQuestion() line 220; data: `similar` of the grammar points below`
  - Problem: Wrong options are other points whose English meaning string differs and that are not in `point.similar`. The check is one-way: a point that lists the target as similar, but is not listed back, is still used (286 of the 506 generated hits), and several pairs with practically the same meaning are not cross-listed at all. 301 different pairs of points with a shared gloss were drawn together; these make two right options: N2 n2-g-019 〜ない限り "unless" ↔ n2-g-037 〜ないことには "unless (you first) …"; n2-g-023 〜のみならず ↔ n2-g-025 〜上（に） (both "not only … but also"); n2-g-009 〜つつ／〜つつも ↔ n2-g-040 〜ものの ("although", 雖然…但是…); n2-g-049 〜以上（は）, n2-g-050 〜からには, n2-g-051 〜上は ↔ n2-g-105 〜ことだし ("since", 既然…); n2-g-027 〜すら ↔ n2-g-129 〜に至るまで ("even", 甚至連…); n2-g-061 〜にかけては ↔ n2-g-065 〜ときたら ("when it comes to"); n2-g-036 〜を抜きにして ↔ n2-g-067 〜はさておき ("setting aside"); N3 n3-g-019 〜としても ↔ n3-g-021 〜たって／〜だって ("even if"); n3-g-081 〜ばいいのに, n3-g-082 〜といい ↔ n3-g-114 〜ないかな ("I wish / I hope", 要是…就好了); N1 n1-g-024 〜とて ↔ n1-g-045 〜（よ）うが／〜（よ）うと ↔ n1-g-126 〜ったって ("even if"); n1-g-028 〜の至り ↔ n1-g-128 〜もいいところだ ("the height of"); n1-g-076 〜であれ〜であれ ↔ n1-g-078 〜かれ〜かれ ("whether A or B"); n1-g-066 〜を踏まえて ↔ n1-g-118 〜に照らして ("in light of"); N4 n4-g-028 禁止形 ↔ n4-g-105 〜ちゃだめ (不准…); n4-g-058 〜ところだ ↔ n4-g-010 〜（よ）うとする ("be about to"); n4-g-017 〜たら ↔ n4-g-107 〜場合は (如果…的話); N5 n5-g-041 〜てもいい ↔ n5-g-055 〜ことができる (both 可以… in Chinese). Full list: out/questions.json → issues["grammarPattern.overlap"].
  - Fix: In grammarPatternQuestion() also exclude `p.similar.includes(point.id)`, and exclude a point when a normalised gloss (split on ";" / "；", brackets removed) is shared in either language. Add each pair above to `similar` on both points (a content test should require `similar` to be symmetric).
  - Second check: One-way similar check lets near-synonymous patterns appear as wrong options.
  - Fixed: Batch 2.
- [x] **C-024** `src/lib/kanjiDrill.ts kanjiMeaningQuestion() line 21 (`o.meanings.en[0] !== k.meanings.en[0]`)`
  - Problem: Wrong options are any other kanji whose FIRST English meaning differs. 1,170 pairs of kanji in the same level share an English or Chinese meaning (N5 2, N4 27, N3 175, N2 97, N1 869; 129 share one in both languages). Four N1 pairs have exactly the same Chinese text, so the Chinese interface can show two identical options and mark one wrong: 崎 / 岬 「岬角、海角」, 飢 / 餓 「飢餓、挨餓」, 絃 / 弦 「弦、琴弦」, 袈 / 裟 「袈裟」. Other examples: 夕 "evening" with 夜 "night, evening"; 妻 "wife, spouse" with 婦 "woman, lady, wife"; 決 "decide, fix, agree upon" with 定 "determine, fix, decide"; 働 "work" with 職 "post, employment, work"; 加 / 増 (both "add, increase"). The expected share of kanji-meaning questions with two right options is 0.2–0.8% per level (out/questions.json → stats["kanjiMeaning.<level>"], issues["kanjiMeaning.overlap"]).
  - Fix: In kanjiMeaningQuestion() exclude a kanji when ANY meaning is shared in either language: `!o.meanings.en.some((m) => k.meanings.en.includes(m)) && !o.meanings.zhHant.some((m) => k.meanings.zhHant.includes(m))`, and also when the joined Chinese strings are equal. Give the four identical pairs different Chinese glosses.
  - Second check: Identical Chinese meanings can appear as two options.
  - Fixed: Batch 2.
### Screens (screenshots)

- [x] **C-025** `#/kana/drill (after Start, modes read, pick, listen, type) › all 12 variants (also 088-kana-drill-answered, 089-kana-drill-type, 090-kana-drill-listen) › scripts/review/out/shots/en-light-375/087-kana-drill-question.png`
  - Problem: Pressing Start in any kana drill mode crashes the page: the screen goes completely blank (no header, no question, no navigation) and the console shows "TypeError: Cannot read properties of undefined (reading 'indexOf')". Kana questions have itemIds: [] so q.itemIds[0] is undefined and Session calls baseItemId(undefined), which runs id.indexOf('#'). The kana drill is unusable and the answered state (088) can never be reached.
  - Fix: In src/components/Session.tsx around line 147 guard the lookups: `const firstId = q.itemIds[0] as string | undefined; const v = firstId ? vocab.get(baseItemId(firstId)) : undefined; const g = firstId ? grammar.get(firstId) : undefined`. Also make baseItemId in src/lib/conjDrill.ts (line 53) tolerate an empty id. Add an e2e test that starts a kana drill and sees data-testid="question". The kana quick test (buildKanaSkipTest, also itemIds: []) uses the same session code and needs the same check.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 1.
### UI measurements (axe, keyboard, links, Lighthouse, offline)

- [x] **C-026** `src/main.tsx (service-worker registration) › #/checkpoint/N5, #/mock/N5, #/practice/…`
  - Problem: When a new version is deployed, the open page reloads by itself about 1.3 s after the update is found, with no prompt. A checkpoint test with 4 answers and a mock exam with 4 answers both restarted from the start page (answered 4 → 0); a practice session restarted at question 1 (scripts/review/out/perf/update.json).
  - Fix: Register the service worker with registerType 'prompt' (vite.config.ts VitePWA) and show an 'Update available, reload' banner via useRegisterSW's needRefresh; never reload automatically while a test or session route is open (or save the in-progress test to sessionStorage and restore it after reload).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 1.
### Second review (REVIEW-antigravity.md), merged

- [x] **C-027** `content/listening/n2/task-01.json › n2-ls-001 › script[4]`
  - Problem: 遅らせる is given the furigana おそらせる; the word is read おくらせる (the TTS reads it correctly, so the text and the audio disagree).
  - Fix: Change {遅|おそ}らせる to {遅|おく}らせる.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 3.

## Major findings (110)

### Grammar points · N3

- [x] **M-001** `content/grammar/n3/lesson-02.json › n3-g-008 › order[0]`
  - Problem: The order exercise (prefix ちょうど晩ご飯を, pieces 食べて／いる／ところへ／父が, suffix 帰ってきました。) has a second correct order: 父が／食べて／いる／ところへ gives ちょうど晩ご飯を父が食べているところへ帰ってきました。, which is grammatical Japanese ('I came home just as Father was eating dinner'). The movable phrase 父が is not locked in place.
  - Fix: Make the last piece unmovable: prefix "ちょうど{晩|ばん}ご{飯|はん}を", pieces ["{食|た}べて", "いる", "ところ", "へ"], suffix "{父|ちち}が{帰|かえ}ってきました。" (en and zhHant unchanged).
  - Second check (was critical): The alternative is grammatical but changes who eats; the translation contradicts it.
  - Fixed: Batch 4.
- [x] **M-002** `content/grammar/n3/lesson-04.json › n3-g-026 › order[0]`
  - Problem: Two orders are correct. With prefix 「一人では無理でも、」 and suffix 「できることがあります。」, the order 協力する／から／こそ／みんなで gives 「一人では無理でも、協力するからこそみんなでできることがあります。」, which is natural Japanese with the same meaning as the stored order みんなで／協力する／から／こそ.
  - Fix: Move みんなで into the prefix so the order is fixed: prefix "{一人|ひとり}では{無理|むり}でも、みんなで", pieces ["{協力|きょうりょく}する", "から", "こそ", "できること"], suffix "があります。".
  - Second check (was critical): The alternative is grammatical but less natural.
  - Fixed: Batch 4.
- [x] **M-003** `content/grammar/n3/lesson-05.json › n3-g-032 › formation`
  - Problem: The formation says 「Vない形 + ないわけにはいかない」. Vない形 already ends in ない (行かない), so this builds 行かないない. The correct rule is Vない形 + わけにはいかない (行かないわけにはいかない), as the explanation and example 4 show.
  - Fix: Change the formation to 「V辞書形 + わけにはいかない／Vない形 + わけにはいかない」.
  - Second check (was critical): Formation typo; the explanation and examples are correct.
  - Fixed: Batch 4.
- [x] **M-004** `content/grammar/n3/lesson-10.json › n3-g-067 › formation`
  - Problem: The formation "V辞書形／い形容詞／な形容詞 + な + ものだ（当然）" reads as if な attaches after verbs and い-adjectives too (e.g. 食べるなものだ, which looks like the prohibition 食べるな). Only な-adjectives take な before ものだ.
  - Fix: Change "V辞書形／い形容詞／な形容詞 + な + ものだ（当然）" to "V辞書形／い形容詞 + ものだ；な形容詞 + な + ものだ（当然）".
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Grammar points · N2

- [x] **M-005** `content/grammar/n2/lesson-04.json › n2-g-031 › fill[1].options`
  - Problem: Fill 2 (応援していたチームが…負けてしまい、（　）限りだ。) has two correct options: 残念な (answer) and 残念の. 残念の限りだ is a real, common phrase (like 遺憾の限り) and the point's own formation line allows 'N + の + 限りだ'.
  - Fix: Replace the distractor {残念|ざんねん}の with {残念|ざんねん}で, so options become ["{残念|ざんねん}だ", "{残念|ざんねん}で", "{残念|ざんねん}に", "{残念|ざんねん}な"] (answer stays 3).
  - Second check (was critical): 残念の限り is uncommon but attested and the formation line allows Nの限り; the distractor should be changed.
  - Fixed: Batch 4.
- [x] **M-006** `content/grammar/n2/lesson-06.json › n2-g-044 › order[0]`
  - Problem: A second order is also correct Japanese: 決定は｜文句を｜言った｜ところで gives 「会議が終わってから決定は文句を言ったところで変わらない。」, which is grammatical and natural (決定 as topic, then 文句を言ったところで変わらない). The stored order is therefore not the only possible one.
  - Fix: Move 決定は into the fixed text so only one order remains: prefix "{会議|かいぎ}が{終|お}わってから{文句|もんく}を", pieces ["{言|い}った", "ところで", "{決定|けってい}は", "{変|か}わらない"], suffix "。".
  - Second check (was critical): The alternative order is grammatical but awkward.
  - Fixed: Batch 4.
- [x] **M-007** `content/grammar/n2/lesson-08.json › n2-g-063 › order[0]`
  - Problem: A second order is also acceptable Japanese: 彼は + やる気が + 返事の + 仕方 + からして + 感じられません。 (彼はやる気が返事の仕方からして感じられません。) has the same meaning as the stored order 彼は返事の仕方からしてやる気が感じられません。, so the 'only one order' rule is broken and a correct answer could be marked wrong.
  - Fix: Keep the sentence but change the last piece and suffix so やる気 cannot move: pieces ["{返事|へんじ}の", "{仕方|しかた}", "からして", "やる{気|き}"], suffix "が{感|かん}じられません。" (prefix, en and zhHant unchanged).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-008** `content/grammar/n2/lesson-09.json › n2-g-064 › fill[1]`
  - Problem: The sentence 「給料の引き上げを（　）話し合いは、結局まとまらなかった。」 has no comma after the blank, so めぐって (and also めぐり) gives a grammatical, sensible sentence (「給料の引き上げをめぐって話し合いは、結局まとまらなかった」), not only the keyed めぐる. The question therefore has more than one correct option.
  - Fix: Make the blank a noun modifier only, e.g. change ja to 「これは給料の引き上げを（　）話し合いの記録です。」 (furigana 「これは{給料|きゅうりょう}の{引|ひ}き{上|あ}げを（　）{話|はな}し{合|あ}いの{記録|きろく}です。」, en 'This is a record of the talks over the pay raise.', zhHant 「這是關於調漲薪水的協商紀錄。」), keeping options めぐって／めぐる／めぐり／めぐれ and answer 1.
  - Second check (was critical): めぐって without a comma reads awkwardly; still a second plausible option.
  - Fixed: Batch 4.
- [x] **M-009** `content/grammar/n2/lesson-17.json › n2-g-128 › fill[1].options`
  - Problem: In 参加費は、一人（　）千円です。 two options are correct: につき (answer) and について. JMdict lists について with the sense 'per; for every', and 一人について千円 is grammatical and sensible, so the question has two correct answers. The lesson notes even teach について only as 'about'.
  - Fix: Replace the option について (index 2) with a clearly wrong one: options ["によって", "にとって", "にわたって", "につき"], answer stays 3. Optionally add to notes that について can also mean 'per' in some contexts.
  - Second check (was critical): について for 'per' is dated and rare; still a defensible second answer.
  - Fixed: Batch 4.
### Grammar points · N1

- [x] **M-010** `content/grammar/n1/lesson-01.json › n1-g-004 › order[0]`
  - Problem: The order exercise has a second correct order. With prefix うちの新人は、 and suffix してくる。, the order 同じ / 質問を / 説明した / そばから gives 「うちの新人は、同じ質問を説明したそばからしてくる。」, which is grammatical and means the same thing (the new hire asks the same question right after being given the explanation), because 同じ質問を can be the object of してくる. The stored order is 説明した / そばから / 同じ / 質問を.
  - Fix: Make the pieces non-movable by putting the object in the prefix and splitting inside the verb phrase. Set prefix to 「うちの{新人|しんじん}は、{同|おな}じ{質問|しつもん}を」, pieces to ["{説明|せつめい}した", "そばから", "何度も", "し"] and suffix to 「てくる。」, or otherwise remove the freely movable 「同じ質問を」 piece.
  - Second check (was critical): The alternative order needs a comma to read naturally; less likely to be picked.
  - Fixed: Batch 4.
- [x] **M-011** `content/grammar/n1/lesson-02.json › n1-g-013 › explanation.en / explanation.zhHant`
  - Problem: The explanation reverses the roles of A and B. It says 'you do B and use the occasion to accomplish A', but its own example (買い物がてら、新しくできた公園を見てきた, glossed 'I went shopping and took a look at the new park while I was at it') and every example translation treat A (散歩, 出張, 送り, 買い物) as the main outing and B as the extra thing done on the way. The Chinese has the same reversal (「表示做B的時候，順便也達成A這個目的」).
  - Fix: In en change 'says that you do B and use the occasion to accomplish A at the same time, typically on an outing' to 'says that while doing A (an outing or errand), you also take the chance to do B'. In zhHant change 「表示做B的時候，順便也達成A這個目的，多半是出門的場合」 to 「表示在做A（出門、辦事）的同時，順便也做B」.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-012** `content/grammar/n1/lesson-05.json › n1-g-035 › formation`
  - Problem: The formation says 「Vない形 + ないとも限らない」. Across the site 「Vない形」 means the complete ない-form (e.g. 起こらない), so this rule would build 起こらないないとも限らない, with ない twice.
  - Fix: Change 「Vない形 + ないとも限らない（N + でないとも限らない）」 to 「Vない形 + とも限らない（N + でないとも限らない）」.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-013** `content/grammar/n1/lesson-14.json › n1-g-110 › order[0]`
  - Problem: The order item has two correct orders. Besides [少し, なりとも, お役に, 立てれば], the order [お役に, 少し, なりとも, 立てれば] gives 皆様の研究にお役に少しなりとも立てれば幸いです, which is just as grammatical, because 少しなりとも can stand before 立てれば. The prefix 研究に followed by お役に also reads awkwardly; 研究のお役に立てれば is the natural collocation.
  - Fix: Change prefix to "{皆様|みなさま}の{研究|けんきゅう}の", pieces to ["{少|すこ}し", "なりとも", "お{役|やく}に{立|た}て", "れば"], and keep suffix "{幸|さいわ}いです。". Splitting 立て｜れば leaves only one valid order.
  - Second check (was critical): The alternative order is grammatical but less natural than the keyed one.
  - Fixed: Batch 4.
- [x] **M-014** `content/grammar/n1/lesson-14.json › n1-g-107 › explanation (en, zhHant) and formation`
  - Problem: The explanation says the forms 'follow Nの or a verb, often with が', but both examples given (前述のごとく, 見てきたかのごとく) contain no verb + が. The real patterns are Nの, dictionary-form verb + が (言うがごとく), and plain form + かの (見てきたかのごとく). The formation 'V普通形（が）' also wrongly suggests a past plain form can take が.
  - Fix: en: replace "They follow Nの or a verb, often with が: 前述のごとく ('as stated above'), 見てきたかのごとく ('as if one had seen it')." with "They follow Nの (前述のごとく, 'as stated above'), a dictionary-form verb + が (言うがごとく, 'as one says'), or a plain form + かの for 'as if' (見てきたかのごとく)." zhHant: replace "前面接「Nの」或動詞，動詞常加「が」：「前述のごとく」（如前所述）、「見てきたかのごとく」（彷彿親眼見過似的）。" with "前面接「Nの」、動詞辭書形加「が」（「言うがごとく」，如所說），或接「か＋の」表示『彷彿』（「見てきたかのごとく」，彷彿親眼見過似的）；「前述のごとく」則是「Nの」的例子（如前所述）。" formation: replace "Nの／V普通形（が）+ ごとく" with "Nの／V辞書形+が／普通形+かの + ごとく".
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Topic pages · N5

- [x] **M-015** `content/topics/confusables/n5.json › lookalike-kanji › sections[1].blocks[0].text.zhHant`
  - Problem: The Chinese ends with 「只要注意「万」就是台灣的『萬』」, which the English does not say (English: the same small details matter in Japanese), and which reads as an unexplained, confusing instruction.
  - Fix: Replace 「懂中文的人對這些字都很熟悉，只要注意「{万|まん}」就是台灣的『萬』。」 with 「懂中文的人對這些字都很熟悉，但同樣的小細節在日語裡也很重要。」
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-016** `content/topics/pronunciation/n5.json › n › blocks[2].rows[0][3].en`
  - Problem: きねん is glossed "anniversary" in English, but 記念（きねん） means commemoration / remembrance (JMdict and the site's own entry n3-v-0712: "commemoration, celebration, remembrance"); "anniversary" is 記念日. The Chinese cell correctly says 紀念, so the two languages also disagree.
  - Fix: Change the en cell "anniversary" to "commemoration" (zhHant "紀念" stays).
  - Second check: JMdict 記念 = commemoration; anniversary is 記念日. en/zh disagree.
  - Fixed: Batch 4.
- [x] **M-017** `content/topics/pronunciation/n5.json › n5-q-pronunciation-08 › explain.en`
  - Problem: The explanation glosses きねん as "anniversary": "With three beats it would be きねん, \"anniversary\"." 記念（きねん） means commemoration; "anniversary" is 記念日. The Chinese explanation correctly says 紀念.
  - Fix: Change "With three beats it would be きねん, \"anniversary\"." to "With three beats it would be きねん, \"commemoration\"."
  - Second check: Same error in the quiz explanation.
  - Fixed: Batch 4.
- [x] **M-018** `content/topics/transitivity/n5.json › n5-q-transitivity-03 › options[1]`
  - Problem: The distractor {開|あ}きましょう is wrong only while its furigana is visible. With the furigana setting on 'hidden' or 'tap' the learner sees 窓を開きましょう, which a reader takes as ひらきましょう; 開く（ひらく） is transitive (JMdict vt; the site's own n4-v-0130 'to open / 打開'), so 暑いですから、窓を開きましょう。 is a correct sentence and the question has two right options, while the explanation says 開く cannot take を.
  - Fix: Write this distractor in kana so that it can only be あく: change options[1] "{開|あ}きましょう" to "あきましょう".
  - Second check: With furigana hidden 開きましょう reads as ひらきましょう (vt), a correct answer; kana fixes it.
  - Fixed: Batch 4.
- [x] **M-019** `content/topics/transitivity/n5.json › choosing › blocks[2].text`
  - Problem: "A request always needs the transitive verb" (請別人做事時一定用他動詞) is false as a rule: requests with intransitive verbs from this page's own table are normal Japanese (入ってください, 並んでください, 止まってください, 出てください). The rule only holds when you ask someone to do something to a thing.
  - Fix: text.en: change "A request always needs the transitive verb, because you are asking someone to act: {窓|まど}を{開|あ}けてください, never {窓|まど}が{開|あ}いてください." to "When you ask someone to do something to a thing, use the transitive verb, because you are asking that person to act: {窓|まど}を{開|あ}けてください, never {窓|まど}が{開|あ}いてください. (Asking a person to move is different: {入|はい}ってください, \"please come in\", uses the intransitive verb.)" text.zhHant: change "請別人做事時一定用他動詞，因為是要對方動手：「{窓|まど}を{開|あ}けてください」，不能說「{窓|まど}が{開|あ}いてください」。" to "請別人對某個東西做動作時，要用他動詞，因為是要對方動手：「{窓|まど}を{開|あ}けてください」，不能說「{窓|まど}が{開|あ}いてください」。（請對方自己移動時則用自動詞：「{入|はい}ってください」，意思是『請進』。）"
  - Second check: 入ってください／止まってください are normal requests; the rule as stated is false.
  - Fixed: Batch 4.
- [x] **M-020** `content/topics/transitivity/n5.json › n5-q-transitivity-09 › explain`
  - Problem: The explanation says "The last two mix up the verbs and the particles" (後面兩句把動詞和助詞搭配錯了), but the app shuffles the options (src/lib/topicDrill.ts quizQuestion), and the review list (QuizRow in src/components/study.tsx) shows the explanation with no options at all. "The last two" then points at other sentences, including the right answer whenever it is shown third or fourth.
  - Fix: explain.en: change "The last two mix up the verbs and the particles." to "テレビを{消|き}えました and テレビが{消|け}しました mix up the verbs and the particles." explain.zhHant: change "後面兩句把動詞和助詞搭配錯了。" to "「テレビを{消|き}えました」和「テレビが{消|け}しました」把動詞和助詞搭配錯了。"
  - Second check: Options are shuffled in topicDrill.quizQuestion, so positional wording points at the wrong sentences.
  - Fixed: Batch 4.
- [x] **M-021** `content/topics/transitivity/n5.json › state-teimasu › blocks[0].text`
  - Problem: "An intransitive verb + ています describes the state that a change has left behind" (自動詞加「ています」，表示變化之後留下的狀態) is stated as a rule for all intransitive verbs, and the next sentence sets it against transitive verbs. It is true only of verbs of change such as the ones in the table: N5 intransitive verbs like 降る, 歩く and 泳ぐ give an action in progress (雨が降っています = it is raining). A learner would carry the wrong rule to those verbs.
  - Fix: text.en: change "An intransitive verb + ています describes the state that a change has left behind:" to "With the intransitive verbs above, which all describe a change, ています describes the state that the change has left behind:" text.zhHant: change "自動詞加「ています」，表示變化之後留下的狀態：" to "上面這些表示變化的自動詞加「ています」，表示變化之後留下的狀態："
  - Second check: Only verbs of change give a resulting state; 降っています is ongoing action.
  - Fixed: Batch 4.
### Topic pages · N4

- [x] **M-022** `content/topics/kosoado/n4.json › n4-q-kosoado-02 › explain`
  - Problem: The explanation gives a false reason for rejecting どんな: 'どんな cannot be followed by は in a question' (zhHant 「どんな」在問句裡後面不能接「は」). The blank is followed by 形, not は, and the real reason is that どんな asks 'what kind of' while the speaker is showing a photo.
  - Fix: en: replace 'and どんな cannot be followed by は in a question.' with 'and どんな asks "what kind of", which does not fit when you are showing the shape yourself.' zhHant: replace '；「どんな」在問句裡後面不能接「は」。' with '；「どんな」是問『什麼樣的』，不適合用在自己拿照片給對方看的時候。'
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-023** `content/topics/numbers/n4.json › decimals-fractions › blocks[0].text and blocks[2] table row 1.5`
  - Problem: The text says the number before 点 changes 'just as it does with 〜点' and gives 1.5 only as いってんご, which would make learners think いちてんご is wrong. For a decimal point the doubling is common but not obligatory (いちてんご is standard).
  - Fix: In blocks[0].text.en change 'The number before {点|てん} changes just as it does with 〜{点|てん} for points: 1.5 is いってんご' to 'The number before {点|てん} often changes just as it does with 〜{点|てん} for points: 1.5 is いってんご (いちてんご is also fine)'. In text.zhHant change '「{点|てん}」前面的數字和量詞「〜{点|てん}」一樣會變音：1.5 是「いってんご」' to '「{点|てん}」前面的數字常和量詞「〜{点|てん}」一樣變音：1.5 是「いってんご」（說「いちてんご」也可以）'.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-024** `content/topics/transitivity/n4.json › eru-verbs › sections[2].blocks[0].text (en, zhHant)`
  - Problem: The rule "when the partner is a short -u verb such as 割る or 焼く, the -eru verb is the intransitive one" is contradicted two blocks later: 付く／付ける, 届く／届ける, 続く／続ける also have a short -u partner, but there the -eru verb is transitive. What matters is that the -u partner (割る, 折る, 焼く) is itself transitive, not that it is short, so the rule misleads a learner.
  - Fix: en: replace "when the partner is a short -u verb such as {割|わ}る or {焼|や}く, the -eru verb is the intransitive one." with "when the -u partner is a transitive verb such as {割|わ}る or {焼|や}く, the -eru verb is the intransitive one (the thing breaks or burns by itself)." zhHant: replace "如果另一個動詞是「{割|わ}る」「{焼|や}く」這種短的 -u 動詞，-eru 那一個就是自動詞。" with "如果另一個 -u 動詞本身是他動詞，例如「{割|わ}る」「{焼|や}く」，-eru 那一個就是自動詞（東西自己破掉、烤好）。"
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-025** `content/topics/transitivity/n4.json › n4-q-transitivity-06 › explain (en, zhHant)`
  - Problem: The explanation says 割れる is intransitive "with the short partner 割る". Being a short -u partner does not decide transitivity (届く, 育つ are short -u verbs whose -eru partners are transitive), so the stated reason is wrong.
  - Fix: en: replace "is a -reru verb with the short partner {割|わ}る, so it is intransitive" with "is a -reru verb whose partner {割|わ}る is transitive, so {割|わ}れる is intransitive". zhHant: replace "是 -reru 動詞，另一個是短的「{割|わ}る」，所以是自動詞" with "是 -reru 動詞，它的另一個動詞「{割|わ}る」是他動詞，所以「{割|わ}れる」是自動詞".
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Topic pages · N3

- [x] **M-026** `content/topics/giving-receiving/n3.json › favour-or-nuisance › blocks[2].text.en / zhHant`
  - Problem: The text says that with intransitive verbs "there is no favour version at all" (根本沒有『幫忙』的說法), but the table just above contrasts 友だちに来てもらって with 友だちに急に来られて, and 来る is intransitive. Many intransitive verbs do have a favour form (来てくれる, 泣いてくれる in a different sense).
  - Fix: en: replace "and then there is no favour version at all:" with "and then there is often no matching favour version:". zhHant: replace「而且這時根本沒有『幫忙』的說法」with「而且這時往往沒有對應的『幫忙』說法」.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Topic pages · N1

- [x] **M-027** `content/topics/confusables/n1.json › tsuikyuu-and-hoshou › sections[0].blocks[0].text`
  - Problem: Says 'In each set the first kanji is the same', but 保障/保証/補償 do not share the first kanji (補償 starts with 補). Only the ついきゅう set does.
  - Fix: en: replace 'In each set the first kanji is the same, so the second kanji decides the meaning.' with 'In the ついきゅう set the first kanji is the same, and in the ほしょう set the sound is the same, so the second kanji decides the meaning.' zhHant: replace '每組的第一個字都相同，所以由第二個字決定意思。' with '「ついきゅう」這組的第一個字相同，「ほしょう」這組的讀音相同，所以由第二個字決定意思。'
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Reading · N5

- [x] **M-028** `content/reading/n5/passages-01.json › n5-rd-009 › questions[0].q`
  - Problem: 「10時の前に、かもめ公園に着きたいです」 is unnatural: after a clock time 前 attaches directly (10時前に), and の is used only after ordinary nouns (テストの前に). A teacher would correct 「10時の前に」; the site's own N5 numbers topic also writes 「9時前」 without の.
  - Fix: In the question change "10{時|じ}の{前|まえ}に、かもめ{公園|こうえん}に{着|つ}きたいです。" to "10{時|じ}{前|まえ}に、かもめ{公園|こうえん}に{着|つ}きたいです。" (the answer key and both explanations stay as they are).
  - Second check: Checked: after a clock time 前 attaches directly (10時前); 10時の前に is marked usage a teacher would correct.
  - Fixed: Batch 4.
### Listening · N2

- [x] **M-029** `content/listening/n2/point-01.json › n2-ls-008 › translation.zhHant`
  - Problem: The last line 「這樣啊。真像你中村的作風。」 is not grammatical Chinese: 「你中村」 puts the pronoun in front of the name, and 「真像…的作風」 does not read as natural Taiwan Mandarin for 「中村さんらしいね」.
  - Fix: Change 「女：這樣啊。真像你中村的作風。」 to 「女：這樣啊。真是很有中村先生的風格呢。」
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Checkpoint and mock-exam items · N2

- [x] **M-030** `content/checkpoint/n2.json › usage › n2-u-004 › explain.zhHant`
  - Problem: A missing comma makes the sentence read as 'the bag is very important': 「包包以大小來說很重要說「ずいぶん重い」」 (the intended meaning is 'very heavy, so say ずいぶん重い').
  - Fix: Change 「包包以大小來說很重要說「ずいぶん重い」」 to 「包包以大小來說很重，要說「ずいぶん重い」」.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Checkpoint and mock-exam items · N1

- [x] **M-031** `content/checkpoint/n1.json › n1-u-012 › options[2]`
  - Problem: In 「三十分ほどで{五品|ごしな}も作ってしまった」 the counter 五品 (dishes) is read ごしな; as a counter for dishes it is read ごひん (一品 is いっぴん/ひとしな, but 五品 as 'five dishes' is ごひん). JMdict has no entry for 五品 with ごしな.
  - Fix: Change {五品|ごしな} to {五品|ごひん}.
  - Second check (was critical): 五品 as a counter for dishes is normally ごひん; ごしな is a non-standard mixed reading rather than an impossible one.
  - Fixed: Batch 4.
### Vocabulary · N3

- [x] **M-032** `content/vocab/n3/done/batch-11.json › n3-v-0635 › example.furigana`
  - Problem: In 「上は90歳から下は3歳まで」 (ages, 'from 90 down to 3') 上 and 下 are read うえ and した, not かみ and しも. The furigana {上|かみ}は90{歳|さい}から{下|しも}は3{歳|さい} teaches a wrong reading, and the sentence does not use 上 in the sense 'upper reaches / upper part' that the entry teaches.
  - Fix: Replace the example with one that really uses 上(かみ): ja 「川の上に行くほど、水がきれいになる。」, furigana 「{川|かわ}の{上|かみ}に{行|い}くほど、{水|みず}がきれいになる。」, en "The farther upstream you go, the cleaner the water gets.", zhHant 「越往上游走，水就越乾淨。」, target 「上」.
  - Second check (was critical): うえ／した is the usual reading in this age phrase; かみ／しも is formal but attested. The example does not show the sense the entry teaches.
  - Fixed: Batch 4.
- [x] **M-033** `content/vocab/n3/done/batch-06.json › n3-v-0326 › meanings.en`
  - Problem: The English glosses ("to be successful", "to go well", "to be a hit") do not match the Chinese meanings (打中、碰上 / 中（獎）、猜中 / （日光）照射) or the example (自転車が当たりました = won a bicycle in a lottery). The sense actually taught, 'to win a prize', is missing in English.
  - Fix: Change meanings.en from ["to be successful","to go well","to be a hit"] to ["to hit","to win (a prize)","to be exposed to (sunlight)"].
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-034** `content/vocab/n3/done/batch-07.json › n3-v-0404 › meanings.en`
  - Problem: meanings.en is "cousin (male)" (taken from the 従兄弟 entry), but the word いとこ is gender-neutral and the example 「いとこの家」 does not specify gender. This contradicts the Chinese meaning (堂表兄弟姊妹) and the English example ("my cousin's house").
  - Fix: Change meanings.en from ["cousin (male)"] to ["cousin"].
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Vocabulary · N2

- [x] **M-035** `content/vocab/n2/done (entry n2-v-1323 歯磨き) › meanings.en`
  - Problem: meanings.en only gives 'dentifrice; toothpaste; tooth powder', but the example 食後の歯磨き and the zhHant meaning 刷牙 use the sense 'tooth brushing'. The English gloss does not match the sentence or the Chinese.
  - Fix: Change meanings.en to 'tooth brushing; toothpaste' (en list: ["tooth brushing", "toothpaste"]).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Kanji and false friends · N3

- [x] **M-036** `content/kanji/n3/notes.json › n3-k-123 (割) › on`
  - Problem: 割 has no on reading (on is []), although KANJIDIC2/base.json give カツ and the entry's own meaning list uses 分割 (ぶんかつ), a カツ word.
  - Fix: Change "on": [] to "on": ["カツ"].
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-037** `content/kanji/n3/notes.json › n3-k-240 (亡) › note`
  - Problem: The note says 亡 'does not mean to flee as in Chinese' / 沒有中文『逃亡』的意思, but Japanese has 逃亡 (とうぼう) and 亡命 (ぼうめい), where 亡 carries exactly that sense; the denial is misleading.
  - Fix: en: replace "It does not mean 'to flee' as in Chinese." with "On its own it is mostly about death or perishing; the idea of fleeing appears only in words such as {逃亡|とうぼう} and {亡命|ぼうめい}." zhHant: replace "沒有中文『逃亡』的意思。" with "單獨使用時主要是死亡、滅亡的意思；逃亡的意思只出現在「{逃亡|とうぼう}」「{亡命|ぼうめい}」等詞裡。"
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-038** `content/kanji/n3/notes.json › n3-k-078 › on, kun`
  - Problem: 側 has on: [] and kun: がわ/かわ only. The on-reading ソク (側面, 両側) and the common kun-reading そば (側, in KANJIDIC2 and JMdict) are missing, although the meaning list itself gives 側面.
  - Fix: Set on to ["ソク"] and kun to ["がわ","かわ","そば"].
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-039** `content/kanji/n3/notes.json › n3-k-166 › note`
  - Problem: The note says 好 'never means good' or 'very', but 好 does carry 'good' in common N3-level words such as 良好, 好調, 好評, 好転 (and 好む means to like).
  - Fix: en: replace "Unlike Chinese, the character never means 'good' or 'very'; 'good' is いい." with "Unlike Chinese, it is not used on its own as the word for 'good' or 'very'; the everyday word for 'good' is いい (好 means 'good' only inside words such as {良好|りょうこう})." zhHant: replace "和中文不同，這個字沒有『好、很』的意思，『好』要說「いい」。" with "和中文不同，單獨說『好』『很好』時不用這個字，要說「いい」（「好」只出現在「{良好|りょうこう}」等詞裡）。"
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Kanji and false friends · N2

- [x] **M-040** `content/kanji/n2/notes.json › 香 › note`
  - Problem: The note says 香り is "not used for food that smells good", but 香り is used normally for food and drink (コーヒーの香り, カレーの香り, お茶の香り). The real difference is that Chinese 香 is also an adjective meaning 'tastes/smells good' (好香), which Japanese does not do.
  - Fix: en: replace "Unlike Chinese, it is not used for food that smells good: say いい{匂|にお}いがする; tasty is おいしい." with "Unlike Chinese, it is a noun and not an adjective: you cannot say 'it is 香い'. Say いい{匂|にお}いがする for a good smell; tasty is おいしい." zhHant: replace "中文說食物『好香』，日文要說「いい{匂|にお}いがする」；好吃是「おいしい」。" with "中文可以說『好香』，日文的「{香|かお}り」是名詞，不能當形容詞用，要說「いい{匂|にお}いがする」；好吃是「おいしい」。"
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Automated content checks

- [x] **M-041** `content/vocab/n3/done › n3-v-0121 › ex.furigana`
  - Problem: 三十種類 is written {三十|さんじゅう}{種類|しゅるい}; before 種類 the reading is さんじゅっしゅるい／さんじっしゅるい.
  - Fix: Change {三十|さんじゅう}{種類|しゅるい} to {三十|さんじゅっ}{種類|しゅるい}.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-042** `content/ (grammar, topics, conjugation) and src/i18n/zh-Hant.json`
  - Problem: The same grammar terms are written in several ways in Chinese: 第一類動詞 ×18 / 第Ⅰ類動詞 ×15 / 第Ⅰ類 ×8 / 五段動詞 ×5 / 第一組 ×2 / 一類動詞 ×1 (same for groups 2 and 3); 辭書形 113 / 原形 5 / 字典形 2; 普通體 50 / 常體 9; 禮貌體 59 / 禮貌形 21 / 丁寧形 1; 被動形 13 / 受身形 5; 使役被動 5 / 使役受身 1; 「て」形 81 / て形 24 (also た形, ない形, ます形); 他動詞 96 / 及物動詞 4; 閱讀 54 / 讀解 10; 聽力 22 / 聽解 4; 單字 151 / 詞彙 14.
  - Fix: Use one term each: 第Ⅰ類動詞／第Ⅱ類動詞／第Ⅲ類動詞, 辭書形, 普通體, 禮貌體, 被動形, 使役被動形, 「て」形 (with brackets), 他動詞／自動詞, 閱讀, 聽力, 單字. The full list of places is in scripts/review/out/zh.json.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Conjugation engine and reference

- [x] **M-043** `src/lib/conjugate.ts › NO_POTENTIAL / isUsedForm (used by src/components/conj.tsx ConjTable and src/lib/conjDrill.ts drillAnswer); 293 vocabulary verbs listed in scripts/review/out/conjugation-no-potential.txt`
  - Problem: A potential form is built, shown in the word tables and asked in the drills for verbs that describe something that happens by itself, for which no potential form exists in real Japanese. NO_POTENTIAL holds only 7 words (できる, 出来る, わかる, 分かる, 要る, 見える, 聞こえる). Examples the site shows today: N5 降る → 降れる, 咲く → 咲ける, 曇る → 曇れる, 晴れる → 晴れられる, 疲れる → 疲れられる, 困る → 困れる, 始まる → 始まれる, 閉まる → 閉まれる, 消える → 消えられる, 生まれる → 生まれられる, かかる (to take time) → かかれる; N4 壊れる → 壊れられる, 足りる → 足りられる, 見つかる → 見つかれる, 似る → 似られる, 故障する → 故障できる. Many of the built forms are in fact a different verb, the transitive partner, so the learner is taught a false equation: 開く(あく) → 開ける, 続く → 続ける, 込む → 込める, つく → つける, 育つ → 育てる, 届く → 届ける, 片付く → 片付ける, 建つ → 建てる, 揃う → 揃える, 止む → 止める, 空く → 空ける, 傷つく → 傷つける, 叶う → 叶える. Drill evidence (npx tsx scripts/review/conj-ask.ts n5-v-0584 potential): prompt 降る, keyed answer 降れる, explanation 「降る → 降れる」.
  - Fix: 1) NO_POTENTIAL is keyed by the written form only, which cannot tell 開く(あく, no potential) from 開く(ひらく, n4-v-0130, potential 開ける is fine). Add a second set keyed by word and reading and pass the reading in: export function isUsedForm(word: string, form: ConjForm, reading?: string): boolean { return !(form === 'potential' && (NO_POTENTIAL.has(word) || (reading !== undefined && NO_POTENTIAL_BY_READING.has(`${word}|${reading}`)))) } and call it with the reading in ConjTable (src/components/conj.tsx) and drillAnswer (src/lib/conjDrill.ts: isUsedForm(c.word, form, c.reading)). 2) Fill NO_POTENTIAL_BY_READING with the 293 reviewed entries of scripts/review/out/conjugation-no-potential.txt (columns word, reading; 251 verbs + 42 する nouns, each validated against the vocabulary by scripts/review/conj-no-potential.ts). N5 (13): 降る|ふる 生まれる 疲れる 晴れる かかる 困る 開く|あく 閉まる 始まる 違う 咲く 曇る 消える. N4 (33): つく 込む 続く 間に合う 壊れる 足りる なくなる 見つかる 合う 亡くなる 似る 治る 焼ける 割れる 汚れる 止む 冷える 濡れる 過ぎる 増える 驚く 鳴る 乾く 空く|あく 空く|すく 済む 折れる 直る 決まる 沸く 揺れる 暮れる 故障する. N3, N2 and N1: the remaining 247 lines of the file. Verbs whose potential is in real use for people (倒れる, 変わる, 慣れる, 眠る, 負ける, 死ぬ, 終わる …) were deliberately left out of the list.
  - Second check (was critical): The forms are built by the regular rule and exist morphologically (降れる), but are not used for verbs of spontaneous events; shown as drill answers this misleads, yet it is not ungrammatical. The 293-entry list is one teacher's judgement: apply it with a review.
  - Fixed: Batch 4.
- [x] **M-044** `src/lib/conjugate.ts › irregular(); src/data/schema.ts › POS; src/lib/wordClass.ts › verbGroupOf; content/vocab/n2/base.json and n1/base.json › the 12 〜ずる verbs (n2-v-0841 信ずる, n2-v-0408 感ずる, n2-v-0245 応ずる, n2-v-1094 通ずる, n2-v-1584 命ずる, n2-v-1720 論ずる, n2-v-0804 生ずる, n2-v-0987 存ずる, n1-v-2176 報ずる, n1-v-0653 演ずる, n1-v-0726 重んずる, n1-v-1115 転ずる)`
  - Problem: 〜ずる verbs are サ行変格 verbs (JMdict class vz; IPADIC サ変・−ズル), but the vocabulary stores them as pos v1 / verbGroup 2 because the POS list has no code for them. Effects: (1) the word page labels 信ずる 'Group 2' although groups[1].about says a Group 2 verb 'Always ends in る, with an い-row or え-row kana before it', and conjGroupQuestion has to skip them ('Group 2 in their own way'); (2) the engine handles ずる only inside ichidan(): asked as Group 3 — the class every dictionary gives — it produces garbage: conjugate('信ずる', 'しんずる', 3, 'masu') → 信ずるします, potential 信ずるできる, passive 信ずるされる (32 hard mismatches in the reference comparison, all from this). As Group 2 the forms are correct (信じます, 信じない, 信ずれば／信じれば, 信じろ／信ぜよ).
  - Fix: Engine guard (required): at the top of irregular() add `if (p.word.endsWith('ずる') && p.reading.endsWith('ずる')) return zuru(p, form)`. Data (to store the true class): add 'vz' to POS in src/data/schema.ts (after 'vs'); in src/lib/wordClass.ts add 'vz' to VERB_POS, change verbGroupOf to `if (pos.includes('vk') || pos.includes('vs') || pos.includes('vz')) return 3` and the `need` map to `3: ['vk', 'vs', 'vz']`; change "v1" to "vz" and verbGroup 2 to 3 in the 12 entries; in conjGroupQuestion replace the skip condition by `if (c.reading.endsWith('ずる')) return undefined`; add the interface label for pos vz ('〜ずる verb (する class)' / 「ずる動詞（サ變）」). Append to identify.group3 — en: ' Written-style verbs in 〜ずる ({信|しん}ずる) also belong here; they conjugate like their 〜じる twins.' zhHant: 「書面語的「〜ずる」動詞（「{信|しん}ずる」）也屬於這一類，變化和對應的「〜じる」動詞相同。」
  - Second check: Checked against JMdict and the entry's own example; real and correctly rated.
  - Fixed: Batch 4.
- [x] **M-045** `content/conjugation/reference.json › honorific.intro (en, zhHant)`
  - Problem: The text says: 'Five honorific Group 1 verbs ending in る take い instead of り before ます. In every other form they are regular: いらっしゃって, くださらない.' That is false for the imperative, which is also irregular for four of the five (いらっしゃい, ください, なさい, おっしゃい — not いらっしゃれ, くだされ). It contradicts exceptions.honorific in the same file ('their imperative also ends in い (ください, なさい)') and the engine, which shows いらっしゃい as an exception on the same page. The Chinese text has the same error (「其他形態則照規則變化」).
  - Fix: en: "Five honorific Group 1 verbs ending in る take い instead of り before ます. Four of them (all except ござる) also end in い in the imperative: いらっしゃい, ください, なさい, おっしゃい. In every other form they are regular: いらっしゃって, くださらない." zhHant: "有五個以「る」結尾的第Ⅰ類敬語動詞，接「ます」時用「い」而不是「り」。除了「ござる」以外，命令形也以「い」結尾：「いらっしゃい、ください、なさい、おっしゃい」。其他形態則照規則變化：「いらっしゃって、くださらない」。"
  - Second check: Checked against JMdict and the entry's own example; real and correctly rated.
  - Fixed: Batch 2.
- [x] **M-046** `content/vocab/n4/base.json › n4-v-0301 おる (built into src/data/vocab/n4.json)`
  - Problem: おる 'to be; to exist (humble)' is tagged pos ["v5", "vt"] (transitive). It is intransitive (JMdict 居る【おる】: v5r, vi), and the entry's example 明日は一日中家におります has no object. This is the only verb in the 2,749 compared whose transitivity is the opposite of JMdict's and wrong (the other 'opposite' case, 割り込む vi, is right in the vocabulary).
  - Fix: Change "pos" of n4-v-0301 to ["v5", "vi"] and rebuild (npm run data:merge).
  - Second check: Checked against JMdict and the entry's own example; real and correctly rated.
  - Fixed: Batch 4.
- [x] **M-047** `content/vocab › n3-v-1029 蒸す, n1-v-0154 再現, n1-v-1718 中和, n1-v-1643 奉る (base.json of n3 / n1)`
  - Problem: Transitive verbs tagged intransitive-only or not tagged at all, against their own meaning and example. 蒸す: pos [v5, vi], first meaning 'to steam (food)', example さつまいもを蒸して (takes を) — the intransitive sense is only the second meaning 'to be hot and humid'. 再現: pos [n, vs, vi], example 町並みを…忠実に再現している (takes を). 中和: pos [n, vs, vi], example 酸が中和される (a passive, which needs a transitive verb). 奉る: pos [v5, aux] with neither vi nor vt, example 米を神に奉る (takes を). JMdict has vt for all four (蒸す v5s,vt,vi; 再現 vs,vi,vt; 中和 vs,vi,vt; 奉る v5r,vt). Because 蒸す is 'intransitive only' it also lands in the automatic list of intransitive verbs.
  - Fix: pos: n3-v-1029 蒸す → ["v5", "vt", "vi"]; n1-v-0154 再現 → ["n", "vs", "vt", "vi"]; n1-v-1718 中和 → ["n", "vs", "vt", "vi"]; n1-v-1643 奉る → ["v5", "vt", "aux"]. Rebuild with npm run data:merge.
  - Second check: Checked against JMdict and the entry's own example; real and correctly rated.
  - Fixed: Batch 4.
- [x] **M-048** `content/vocab › n5-v-0137 終る, n5-v-0617 曲る (n5/base.json), n3-v-0654 代る (n3/base.json)`
  - Problem: Three headwords use the reduced okurigana that the official rules only tolerate (許容), while the standard spellings are 終わる, 曲がる, 代わる (JMdict lists 終わる and 曲がる first) and each entry's own example uses the standard one (終わって, 曲がりました, 代わって; the batch note of n5-v-0137 already says so). All generated forms inherit the reduced spelling — tables and drill choices show 終ります, 終って, 曲ります, 曲って, 代って next to an example sentence that writes 終わって — and the typed drill accepts the reduced spelling but rejects the standard one: 終る て-form: typed 終わって → REJECTED; 曲る ます-form: typed 曲がります → REJECTED; 代る て-form: typed 代わって → REJECTED (output of npx tsx scripts/review/conj-okurigana.ts; the kana answers are accepted).
  - Fix: Change "word": n5-v-0137 終る → 終わる, n5-v-0617 曲る → 曲がる, n3-v-0654 代る → 代わる (readings unchanged; no entry with these spellings exists yet), then npm run data:merge.
  - Second check: Checked against JMdict and the entry's own example; real and correctly rated.
  - Fixed: Batch 4.
- [x] **M-049** `content/vocab › n5-v-0564 暇, n4-v-0291 下宿, n3-v-0051 失業, n2-v-0491 工夫, n3-v-0007 左右, n3-v-0895 公平, n3-v-1118 陽気, n3-v-0851 健康, n3-v-0761 禁煙, n1-v-2075 負担, n1-v-1316 詳細`
  - Problem: Words that are used as a な-adjective or a する verb at their level are tagged as plain nouns (or 'exp'), so they have no adjType / verbGroup, the part of speech shown is incomplete and they never appear in conjugation tables or drills. Self-evidence in the entries: 下宿 [n] with example 下宿しています; 失業 [n] with 失業しました; 工夫 [n] with 工夫すれば; 左右 [n] whose English gloss says 'influence, control (as a する verb)'; 公平 [n] with 公平に分けました; 陽気 [n] with gloss 'cheerful, lively' and example 陽気な性格. Also 暇 [n] (taught in N5 as the な-adjective 暇な; JMdict n, adj-na), 健康 [n] (健康な), 禁煙 [exp] (禁煙する; JMdict n, vs, vi), 負担 [n] (負担する), 詳細 [n] (詳細な). The JMdict cross-check found 83 words of this kind in total (list: scripts/review/out/conjugation.json › jmdict.missingClass); most of the rest are marginal uses (お茶する, 骨な) and need no change.
  - Fix: pos: n5-v-0564 暇 → ["n", "adj-na"]; n4-v-0291 下宿 → ["n", "vs", "vi"]; n3-v-0051 失業 → ["n", "vs", "vi"]; n2-v-0491 工夫 → ["n", "vs", "vt"]; n3-v-0007 左右 → ["n", "vs", "vt"]; n3-v-0895 公平 → ["n", "adj-na"]; n3-v-1118 陽気 → ["n", "adj-na"]; n3-v-0851 健康 → ["n", "adj-na"]; n3-v-0761 禁煙 → ["n", "vs", "vi"]; n1-v-2075 負担 → ["n", "vs", "vt"]; n1-v-1316 詳細 → ["n", "adj-na"]. Then npm run data:merge (verbGroup / adjType are derived from pos by scripts/set-word-class.ts).
  - Second check: Checked against JMdict and the entry's own example; real and correctly rated.
  - Fixed: Batch 4.
### Exercises, tests, SRS, progress, backup

- [x] **M-050** `src/lib/questions.ts pickDistractors() / sharesMeaning() (word → meaning, meaning → word, listening, mistakes practice, placement); data: the pairs below`
  - Problem: sharesMeaning() only removes a wrong option when one gloss string is exactly the same ("wife" vs "(my) wife" is not). N4 has 197 ordered word pairs in the same part-of-speech group whose glosses overlap after normalising (48 with a strong overlap; 21 drawn together in the generated questions); most are harmless ("to wear" above / below the waist), but for these 11 a teacher would accept either word for the meaning shown, or either meaning for the word shown, so the question has two right answers when the pair is drawn (for one word the chance is about 3 in the size of its part-of-speech pool per question, so each is rare, but there are many): n4-v-0439 妻（つま） "wife" ↔ n4-v-0655 家内（かない） "(my) wife"; n4-v-0629 娘（むすめ） "daughter" ↔ n4-v-0269 お嬢さん（おじょうさん） "(another's) daughter"; n4-v-0182 夫（おっと） "husband" ↔ n4-v-0265 ご主人（ごしゅじん） "your husband; her husband"; n4-v-0456 あげる（あげる） "to give" ↔ n4-v-0333 差し上げる（さしあげる） "to give (humble); to do for someone (humble)"; n4-v-0333 差し上げる（さしあげる） "to give (humble); to do for someone (humble)" ↔ n4-v-0488 くださる（くださる） "to give; to confer; to bestow"; n4-v-0212 もらう（もらう） "to receive; to take; to accept" ↔ n4-v-0231 いただく（いただく） "to receive (humble); to eat; to drink (humble)"; n4-v-0406 おいでになる（おいでになる） "(honorific) to be; (honorific) to come; (honorific) to go" ↔ n4-v-0067 いらっしゃる（いらっしゃる） "to come; to go; to be (somewhere)"; n4-v-0085 やめる（やめる） "to stop (an activity); to cease; to discontinue" ↔ n4-v-0148 止める（とめる） "to stop; to turn off; to stop (someone from doing something)"; n4-v-0326 引っ越す（ひっこす） "to move (house); to change residence" ↔ n4-v-0572 移る（うつる） "to move (to another place or state); to change (e.g. of state, affiliation, scenery, etc.); to be transferred"; n4-v-0103 アルバイト（アルバイト） "part-time job; side job" ↔ n4-v-0115 パート（パート） "part-time (work)"; n4-v-0459 放送（ほうそう） "broadcasting; broadcast; program" ↔ n4-v-0640 番組（ばんぐみ） "program (e.g. TV); programme".
  - Fix: Add these id pairs to an exclusion list that pickDistractors() and matchQuestion() check in both directions (for example content/n4/confusable.json → [[idA, idB], …]; "never pair these"). General guard to add as well: in sharesMeaning() compare normalised glosses (lower case, text in brackets removed, leading "to " removed) and treat an equal first gloss in English or in Chinese as shared — that rule alone separates 18 N4 pairs (node scripts/review/pairs.mjs N4 first). Candidates for review: out/questions.json → vocabPossiblyAlsoCorrectPairs.N4.
  - Second check (was critical): Real, but only a small share of the overlapping pairs are true synonyms and few are drawn together (21-63 per level in the generated sets); same rating as the N5 version. The exclusion list needs a human pass.
  - Fixed: Batch 4.
- [x] **M-051** `src/lib/questions.ts pickDistractors() / sharesMeaning() (word → meaning, meaning → word, listening, mistakes practice, placement); data: the pairs below`
  - Problem: sharesMeaning() only removes a wrong option when one gloss string is exactly the same ("wife" vs "(my) wife" is not). N3 has 1774 ordered word pairs in the same part-of-speech group whose glosses overlap after normalising (421 with a strong overlap; 63 drawn together in the generated questions); most are harmless ("to wear" above / below the waist), but for these 30 a teacher would accept either word for the meaning shown, or either meaning for the word shown, so the question has two right answers when the pair is drawn (for one word the chance is about 3 in the size of its part-of-speech pool per question, so each is rare, but there are many): n3-v-1501 つぐ（つぐ） "to pour (into a vessel); to fill (a cup, bowl, etc.) with; to dish out (food or drink)" ↔ n3-v-1320 注ぐ（そそぐ） "to pour (into)"; n3-v-0117 首都（しゅと） "(national) capital (city); metropolis" ↔ n3-v-1012 都（みやこ） "capital (city); city, metropolis"; n3-v-0538 温度（おんど） "temperature" ↔ n3-v-0685 気温（きおん） "(air) temperature"; n3-v-0116 出版（しゅっぱん） "publication" ↔ n3-v-1758 発行（はっこう） "publication (of a newspaper, magazine, book, etc.); issue"; n3-v-1333 それでも（それでも） "but (still); and yet; nevertheless" ↔ n3-v-1378 だが（だが） "but; however; (and) yet"; n3-v-1333 それでも（それでも） "but (still); and yet; nevertheless" ↔ n3-v-1386 だけど（だけど） "but; however; although"; n3-v-1830 広がる（ひろがる） "to spread (out); to extend; to stretch" ↔ n3-v-2094 広まる（ひろまる） "to spread; to be propagated"; n3-v-1111 茹でる（ゆでる） "to boil (something in hot water)" ↔ n3-v-1672 煮る（にる） "to boil; to simmer; to stew"; n3-v-0166 食物（しょくもつ） "food; foodstuff" ↔ n3-v-0169 食糧（しょくりょう） "food (esp. staple food such as rice or wheat); provisions; rations"; n3-v-0295 愛（あい） "love; affection; care" ↔ n3-v-0867 恋（こい） "(romantic) love"; n3-v-0297 愛情（あいじょう） "love; affection" ↔ n3-v-0867 恋（こい） "(romantic) love"; n3-v-1385 抱く（だく） "to hold in one's arms (e.g. a baby); to embrace; to hug" ↔ n3-v-0567 抱える（かかえる） "to hold in one's arms; to carry in one's arms; to carry under one's arm"; n3-v-0567 抱える（かかえる） "to hold in one's arms; to carry in one's arms; to carry under one's arm" ↔ n3-v-0380 抱く（いだく） "to hold in one's arms (e.g. a baby); to embrace; to hug"; n3-v-0003 冷ます（さます） "to cool (e.g. from a high temperature to room temperature); to let cool" ↔ n3-v-1820 冷やす（ひやす） "to cool; to chill; to refrigerate"; n3-v-1707 のち（のち） "later; afterwards" ↔ n3-v-0865 後（ご） "after"; n3-v-0440 失う（うしなう） "to lose; to lose (a loved one); to be bereaved of" ↔ n3-v-1641 亡くす（なくす） "to lose (through death; e.g. a wife, child)"; n3-v-1696 能力（のうりょく） "ability; faculty" ↔ n3-v-0063 実力（じつりょく） "(real) ability; true strength; merit"; n3-v-2005 上司（じょうし） "(one's) superior; (one's) boss; the higher-ups" ↔ n3-v-1043 目上（めうえ） "superior; superiors; senior"; n3-v-0801 グループ（グループ） "group (usu. of people)" ↔ n3-v-1260 群（ぐん） "group; bunch; crowd"; n3-v-1188 分ける（わける） "to divide (into); to split (into); to part" ↔ n3-v-1194 割る（わる） "to divide; to break; to crack"; n3-v-1509 つなぐ（つなぐ） "to tie, to fasten; to connect, to link; to hold (hands)" ↔ n3-v-1030 結ぶ（むすぶ） "to tie; to bind; to link"; n3-v-0243 済ませる（すませる） "to finish, to get (something) done; to settle (e.g. a payment); to make do (with)" ↔ n3-v-0490 終える（おえる） "to finish; to get through with; to complete"; n3-v-0141 少々（しょうしょう） "a little while; a short time; a moment" ↔ n3-v-1389 多少（たしょう） "a little; some; somewhat"; n3-v-1480 散らす（ちらす） "to disperse; to distribute; to spread" ↔ n3-v-1954 撒く（まく） "to scatter; to sprinkle; to strew"; n3-v-0816 計（けい） "plan; (in) total; total (of)" ↔ n3-v-0880 合計（ごうけい） "sum total; total amount"; n3-v-0919 越す（こす） "to cross; to go over; to spend (a winter, etc.)" ↔ n3-v-0898 越える（こえる） "to cross over; to cross; to pass through"; n3-v-0453 生まれ（うまれ） "birth; birthplace" ↔ n3-v-1434 誕生（たんじょう） "birth (of a person); nativity; creation"; n3-v-0923 国境（こっきょう） "border (between countries); national border" ↔ n3-v-0963 境（さかい） "border; boundary; psychological state"; n3-v-1332 それぞれ（それぞれ） "each; respectively" ↔ n3-v-1814 一人一人（ひとりひとり） "each (person); individually; one by one"; n3-v-0194 人生（じんせい） "(one's) life" ↔ n3-v-0283 生命（せいめい） "life; existence; (one's) working life".
  - Fix: Add these id pairs to an exclusion list that pickDistractors() and matchQuestion() check in both directions (for example content/n3/confusable.json → [[idA, idB], …]; "never pair these"). General guard to add as well: in sharesMeaning() compare normalised glosses (lower case, text in brackets removed, leading "to " removed) and treat an equal first gloss in English or in Chinese as shared — that rule alone separates 116 N3 pairs (node scripts/review/pairs.mjs N3 first). Candidates for review: out/questions.json → vocabPossiblyAlsoCorrectPairs.N3.
  - Second check (was critical): Real, but only a small share of the overlapping pairs are true synonyms and few are drawn together (21-63 per level in the generated sets); same rating as the N5 version. The exclusion list needs a human pass.
  - Fixed: Batch 4.
- [x] **M-052** `src/lib/questions.ts pickDistractors() / sharesMeaning() (word → meaning, meaning → word, listening, mistakes practice, placement); data: the pairs below`
  - Problem: sharesMeaning() only removes a wrong option when one gloss string is exactly the same ("wife" vs "(my) wife" is not). N2 has 652 ordered word pairs in the same part-of-speech group whose glosses overlap after normalising (176 with a strong overlap; 38 drawn together in the generated questions); most are harmless ("to wear" above / below the waist), but for these 14 a teacher would accept either word for the meaning shown, or either meaning for the word shown, so the question has two right answers when the pair is drawn (for one word the chance is about 3 in the size of its part-of-speech pool per question, so each is rare, but there are many): n2-v-0398 枯れる（かれる） "to wither (of a plant); to be blasted; to die" ↔ n2-v-0728 しぼむ（しぼむ） "to wither (of flowers, dreams, etc.); to wilt; to droop"; n2-v-0765 終了（しゅうりょう） "end; close; conclusion" ↔ n2-v-0004 〜おしまい（おしまい） "the end; closing; being done for"; n2-v-0703 時速（じそく） "speed (per hour)" ↔ n2-v-0972 速力（そくりょく） "speed"; n2-v-0133 あてはまる（あてはまる） "to apply (of a rule); to be applicable (of standards, lessons, ideas, etc.); to hold true (e.g. of a description)" ↔ n2-v-0134 当てはめる（あてはめる） "to apply; to adapt"; n2-v-0211 裏返す（うらがえす） "to turn inside out; to turn the other way; to turn (something) over" ↔ n2-v-1361 ひっくり返す（ひっくりかえす） "to turn over; to turn upside down; to turn up"; n2-v-0333 限り（かぎり） "limit, bounds; as long as …, as far as …; as much as (possible)" ↔ n2-v-0539 限度（げんど） "limit; bounds"; n2-v-1393 広さ（ひろさ） "area; extent; dimensions" ↔ n2-v-1601 面積（めんせき） "area (measurement); square measure; size (of land)"; n2-v-0448 休養（きゅうよう） "rest; relaxation; recreation" ↔ n2-v-1372 一休み（ひとやすみ） "(short) rest; breather; break"; n2-v-1111 詰まる（つまる） "to be packed (with); to be filled; to be full (e.g. of a schedule)" ↔ n2-v-1415 ふさがる（ふさがる） "to be closed; to be blocked; to be healed (e.g. wound)"; n2-v-1130 手入れ（ていれ） "care; looking after; repair" ↔ n2-v-0913 整備（せいび） "maintenance; servicing"; n2-v-0713 実習（じっしゅう） "practice (in the field); training (esp. practical and hands-on); practical exercise" ↔ n2-v-0499 稽古（けいこ） "practice; practising; training"; n2-v-0187 いよいよ（いよいよ） "at last, finally (about to happen); more and more, increasingly" ↔ n2-v-1671 ようやく（ようやく） "finally; at last"; n2-v-0145 荒い（あらい） "rough; wild; violent" ↔ n2-v-1690 乱暴（らんぼう） "rough (handling, language, etc.); reckless; careless"; n2-v-0049 〜集（しゅう） "collection; compilation" ↔ n2-v-0619 コレクション（コレクション） "collection (of art, stamps, etc.); collecting; collection (i.e. a range of new clothes)".
  - Fix: Add these id pairs to an exclusion list that pickDistractors() and matchQuestion() check in both directions (for example content/n2/confusable.json → [[idA, idB], …]; "never pair these"). General guard to add as well: in sharesMeaning() compare normalised glosses (lower case, text in brackets removed, leading "to " removed) and treat an equal first gloss in English or in Chinese as shared — that rule alone separates 54 N2 pairs (node scripts/review/pairs.mjs N2 first). Candidates for review: out/questions.json → vocabPossiblyAlsoCorrectPairs.N2.
  - Second check (was critical): Real, but only a small share of the overlapping pairs are true synonyms and few are drawn together (21-63 per level in the generated sets); same rating as the N5 version. The exclusion list needs a human pass.
  - Fixed: Batch 4.
- [x] **M-053** `src/lib/questions.ts pickDistractors() / sharesMeaning() (word → meaning, meaning → word, listening, mistakes practice, placement); data: the pairs below`
  - Problem: sharesMeaning() only removes a wrong option when one gloss string is exactly the same ("wife" vs "(my) wife" is not). N1 has 1762 ordered word pairs in the same part-of-speech group whose glosses overlap after normalising (474 with a strong overlap; 59 drawn together in the generated questions); most are harmless ("to wear" above / below the waist), but for these 30 a teacher would accept either word for the meaning shown, or either meaning for the word shown, so the question has two right answers when the pair is drawn (for one word the chance is about 3 in the size of its part-of-speech pool per question, so each is rare, but there are many): n1-v-0509 逃れる（のがれる） "to escape" ↔ n1-v-2282 免れる（まぬがれる） "to escape (disaster, death, etc.); to be saved from; to be rescued from"; n1-v-1859 浪費（ろうひ） "waste; extravagance" ↔ n1-v-2359 無駄遣い（むだづかい） "waste (of money, time, etc.); squandering; frittering away"; n1-v-1472 セール（セール） "sale" ↔ n1-v-0620 売り出し（うりだし） "(bargain) sale"; n1-v-1747 沈黙（ちんもく） "silence; being silent; quiet" ↔ n1-v-2351 無言（むごん） "silence (not speaking); muteness"; n1-v-1379 迅速（じんそく） "(very) quick; rapid; swift" ↔ n1-v-1428 速やか（すみやか） "quick; speedy; prompt"; n1-v-0537 配分（はいぶん） "distribution; allotment" ↔ n1-v-0523 配給（はいきゅう） "distribution (e.g. films, rice)"; n1-v-0536 配布（はいふ） "distribution" ↔ n1-v-0523 配給（はいきゅう） "distribution (e.g. films, rice)"; n1-v-1556 育ち（そだち） "growth; breeding" ↔ n1-v-1437 成育（せいいく） "growth (to maturity); being brought up; growing up"; n1-v-1556 育ち（そだち） "growth; breeding" ↔ n1-v-1913 発育（はついく） "(physical) growth; development"; n1-v-0078 告白（こくはく） "confession (to a crime, wrongdoing, etc.); admission" ↔ n1-v-1889 白状（はくじょう） "confession"; n1-v-0793 書き取る（かきとる） "to write down (what someone says); to take down dictation; to take notes (e.g. of a lecture)" ↔ n1-v-1359 記す（しるす） "to write down; to note down; to jot down"; n1-v-0707 脅す（おどす） "to threaten; to menace; to frighten (into doing)" ↔ n1-v-0715 脅かす（おびやかす） "to threaten (e.g. peace); to jeopardize; to endanger"; n1-v-1177 子息（しそく） "(another's) son" ↔ n1-v-1474 せがれ（せがれ） "son"; n1-v-0299 同等（どうとう） "equality; equal; same rights" ↔ n1-v-1595 対等（たいとう） "equality (esp. of status); equal footing; equal terms"; n1-v-2489 緩む（ゆるむ） "to become loose; to slacken (e.g. rope)" ↔ n1-v-1661 たるむ（たるむ） "to slacken; to loosen; to relax"; n1-v-2596 華やか（はなやか） "bright and beautiful; gorgeous; showy" ↔ n1-v-2594 華々しい（はなばなしい） "brilliant; splendid; glorious"; n1-v-0121 ごまかす（ごまかす） "to falsify; to misrepresent; to lie about" ↔ n1-v-1203 欺く（あざむく） "to deceive; to delude; to trick"; n1-v-0318 とがめる（とがめる） "to blame; to reproach; to censure" ↔ n1-v-0419 なじる（なじる） "to rebuke; to scold; to tell off"; n1-v-0412 投げ出す（なげだす） "to throw down; to throw out; to stretch out (one's legs)" ↔ n1-v-2189 放り出す（ほうりだす） "to abandon; to neglect; to leave behind"; n1-v-1260 案じる（あんじる） "to be anxious (about); to be concerned (about); to worry (about)" ↔ n1-v-1235 危ぶむ（あやぶむ） "to fear; to doubt; to have misgivings about"; n1-v-0433 滑らか（なめらか） "smooth (of a surface); glassy; velvety" ↔ n1-v-0646 円滑（えんかつ） "smooth; undisturbed; uninterrupted"; n1-v-2334 見逃す（みのがす） "to miss; to overlook; to fail to notice" ↔ n1-v-0508 逃す（のがす） "to miss (a chance); to let escape; to set free"; n1-v-1302 準じる（じゅんじる） "to follow (a rule, precedent, etc.); to conform to (the law, standards, etc.); to be based on" ↔ n1-v-1548 即する（そくする） "to conform to; to agree with; to be adapted to"; n1-v-1622 巧み（たくみ） "craft; craftsmanship; skill" ↔ n1-v-0067 巧妙（こうみょう） "ingenious; skillful; clever"; n1-v-0415 名残（なごり） "remains; traces; vestiges" ↔ n1-v-1285 遺跡（いせき） "(archeological) remains; ruins; relics"; n1-v-1698 着手（ちゃくしゅ） "starting work (on); setting to work (on); setting about (doing)" ↔ n1-v-1703 着工（ちゃっこう） "starting (construction) work"; n1-v-0687 お産（おさん） "(giving) birth; childbirth; delivery" ↔ n1-v-2021 出生（しゅっしょう） "birth"; n1-v-0756 回収（かいしゅう） "collection; recovery; withdrawal" ↔ n1-v-1727 徴収（ちょうしゅう） "collection (of fees, taxes, etc.); levy"; n1-v-2456 やりとげる（やりとげる） "to accomplish; to finish; to carry through" ↔ n1-v-0231 仕上げる（しあげる） "to finish up; to complete; to finish off"; n1-v-1753 墜落（ついらく） "fall; crash (of an aircraft)" ↔ n1-v-1123 転落（てんらく） "fall (in position, standing, etc.); downfall; descent".
  - Fix: Add these id pairs to an exclusion list that pickDistractors() and matchQuestion() check in both directions (for example content/n1/confusable.json → [[idA, idB], …]; "never pair these"). General guard to add as well: in sharesMeaning() compare normalised glosses (lower case, text in brackets removed, leading "to " removed) and treat an equal first gloss in English or in Chinese as shared — that rule alone separates 128 N1 pairs (node scripts/review/pairs.mjs N1 first). Candidates for review: out/questions.json → vocabPossiblyAlsoCorrectPairs.N1.
  - Second check (was critical): Real, but only a small share of the overlapping pairs are true synonyms and few are drawn together (21-63 per level in the generated sets); same rating as the N5 version. The exclusion list needs a human pass.
  - Fixed: Batch 4.
- [x] **M-054** `src/lib/questions.ts pickDistractors() / sharesMeaning(); data: the pairs below`
  - Problem: N5 has 249 ordered pairs with overlapping glosses; nearly all are fine because the brackets separate them (着る / はく, 寒い / 冷たい). For these 3 the meanings shown do not tell the words apart, so a meaning question that draws both is ambiguous: n5-v-0009 開く（あく） "to open (e.g. doors); to open (e.g. business, etc.)" ↔ n5-v-0010 開ける（あける） "to open (a door, etc.); to unwrap (e.g. parcel, package); to unlock"; n5-v-0042 あれ（あれ） "that (over there); that one; that thing" ↔ n5-v-0365 それ（それ） "that; it"; n5-v-0343 生徒（せいと） "pupil; student; schoolchild" ↔ n5-v-0155 学生（がくせい） "student (esp. a university student)". (開く / 開ける: the glosses do not say intransitive / transitive.)
  - Fix: Add the pairs to the same exclusion list as for the other levels (never options of the same question), and say "(something opens)" / "(open something)" in the glosses of 開く / 開ける and similar verb pairs (閉まる / 閉める, 始まる / 始める …).
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-055** `src/store/progress.ts answer() → src/lib/srs.ts review()`
  - Problem: answer() calls review() for every tracked answer, whether or not the card is due. Verified with scripts/review/logic.ts: five correct answers to one word on the same day give intervals 1 → 6 → 15 → 38 → 95 days (card due in 95 days, reps 5). This happens in normal use: a grammar session asks one point up to 4 times (1.6–2.0 answers per point on average; the most-asked point of a session gets 2.2–3.0), so a point met for the first time today is next due in 6, 15 or 38 days instead of tomorrow; a vocabulary session asks about a fifth of its words twice, counting the matching exercise (N5 115 of 497 asked words, N1 408 of 1,870; scripts/review/samples.ts), which sends them 6 days out after the first meeting; repeating a lesson, the conjugation drill or Mistakes practice the same evening multiplies again. The review queue then stays empty while the learner has seen the item only on one day. tests/srs.test.ts covers review() only with one answer per day.
  - Fix: In answer(): for a correct answer (grade >= 3) on a card that exists and is not due (`card.due > today`), do not call review(): keep the card as it is (still count the day and clear the mistake when asked). Apply review() only when the card is new or due; a wrong answer should always apply. Add a store test: three correct answers on day 0 leave iv 1, due day 1.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-056** `src/lib/checkpoint.ts mutateReading() (long vowel added, small っ added)`
  - Problem: mutateReading() adds う after any o/u-row kana and っ before any k/s/t/p kana, without knowing where one kanji's reading ends. Judged against the per-kanji readings in src/data/kanji: of the long-vowel additions only 9–16% give a possible reading (N5 102 of 1,082; N1 660 of 4,089) and of the っ additions 7–16% (N5 46 of 656; N1 439 of 2,728). Impossible Sino-Japanese shapes are 4.7% (N5), 6.2% (N4), 8.4% (N3), 10.0% (N2), 10.7% (N1) of all wrong options, and 11%, 14%, 20%, 24%, 26% of the kanji-reading questions contain at least one; another 11–20% of the options are native words with a stray long vowel or っ. Examples: 月 がつ → がつう, 音楽 → おんがくう, 外国人 → がいこうくじん, 宿題 → しゅっくだい, 歴史 → れきっし, 文化 → ぶうんか, 手術 → しゅじゅっつ, 電力 → でんりょうく, 子供 → こどうも, 机 → つうくえ, 猫 → ねっこ. A learner can cross these out without knowing the word, so the question tests less than it seems (279 questions had three implausible options). The existing test "makes plausible wrong readings" passes anyway. Lists: out/questions.json → issues["kanjiRead.implausible.impossible"] (3,092), ["kanjiRead.implausible.native-odd"] (2,880), stats.kanjiReadDistractors.
  - Fix: Restrict mutateReading(): keep voicing changes, long-vowel removal, っ removal and the look-alike swaps; add う only directly after ゃ/ゅ/ょ or to a one-kana reading (しゅ → しゅう, きょ → きょう, こ → こう), and never add っ. For compounds, prefer real wrong readings: split the reading per kanji with the on/kun readings in src/data/kanji (scripts/review/lib/seg.ts chunk() does this) and replace one kanji's part by another on-reading of that kanji or by the reading of a similar kanji. Add the plausibility check of scripts/review/lib/seg.ts judge() to the unit tests.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-057** `src/lib/checkpoint.ts kanjiWritingQuestion() (`readingAt` only knows one-kanji ruby groups) and homophoneKanji()`
  - Problem: Same-reading kanji are offered only when the kanji has its own furigana group; examples write compounds as one group ({宿題|しゅくだい}), so for compounds the generator falls back to a random kanji of the level. Random kanji are 86–92% of all wrong options (N5 5,745 of 6,408; N1 24,520 of 26,640) and 95–98% for compound words. Real questions (seed 42): 宿題 → 夏題 / 汚題 / 六題; 高校 → 昼校 / 高婦 / 高遊; 場所 → 過所 / 軒所 / 席所; 環境 → 戦境 / 環導 / 環磁; 介護 → 貨護 / 仏護 / 験護. JLPT kanji-writing items use kanji with the same reading or a similar shape; these can be answered by recognising one kanji. In the kanji drill, kanjiInWordWritingQuestion() has the related problem that the drilled kanji is the same in all four options in N5 13 of 79, N4 20 of 106, N3 76 of 318, N2 63 of 213, N1 142 of 501 questions, so the question does not test that kanji.
  - Fix: Split the reading of a compound per kanji (per-kanji ruby in the example data, or the on/kun table in src/data/kanji as scripts/review/lib/seg.ts chunk() does) and build candidates per kanji: kanji of this and easier levels with the same on-reading first, then kanji sharing a component; use a random kanji only when fewer than three such candidates exist. In kanjiInWordWritingQuestion() always replace the drilled kanji in at least two of the three wrong options.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-058** `src/lib/checkpoint.ts contextQuestion() → pickDistractors(…, { differentTopic: true }); posGroup() in src/lib/questions.ts`
  - Problem: The blank is cut out of the word's ordinary example sentence and the wrong options are words of the same broad group from other topics. (1) The group mixes word classes, so many options are ruled out by grammar alone: measured with scripts/review/context.ts, 30.9% of N5 wrong options are another word class than the answer (51% of N5 questions have at least one, 325 of 2,072 have three), N4 9.9%, N3 5.5%, N2 7.7%, N1 4.5%: い-adjective answer with な-adjective or pre-noun options (「日本語の新聞はまだ（　）です」 難しい / どんな; 「（　）なことを言われて」 生意気 / すまない), noun answer with pronouns, numbers and counters (「（　）は二十歳になります」 来年 / 万; 「（　）の高いアルコール」 濃度 / 〜滴), adverb answer with nouns (万一 / 骨 / 地). Affix entries are shown as options with the wave dash (〜滴, 〜着, 〜がち, あくる〜, 〜通). (2) The sentences were not written as test items, so in short N5 sentences another option often fits: in a hand check of 40 N5 questions 6 had a second acceptable option — 「私は歌がとても（　）です」 下手 / 大好き; 「冬の夜は（　）です」 長い / 大好き; 「好きな（　）は何ですか」 食べ物 / かばん; 「すみません、私の（　）を知りませんか」 めがね / レコード; 「今日の（　）は自分で作りました」 お弁当 / かばん; 「（　）は何がいいですか」 飲み物 / かばん (N4 about 2 of 40; N3–N1 none found in 70). Nine words also have the answer printed elsewhere in the sentence (see the minor finding on repeated words). Samples: out/questions.json → contextSamplesForHandReview.
  - Fix: In contextQuestion(): never use an entry containing 〜 as an option; require the same fine word class as the answer (い-adjective / な-adjective / pre-noun adjectival / する-noun when the blank is followed by する・し・さ / plain noun / counter or number / pronoun / adverb) before falling back; prefer options from the SAME topic tag when they are not on the synonym exclusion list, so that they are plausible. For N5 and N4 do not cut blanks from arbitrary examples: mark the examples that are safe as cloze items (a `cloze: true` flag after review) or write dedicated context items in content/<level>/checkpoint as was done for paraphrase and usage, and draw only from those in the checkpoint and mock exam.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-059** `src/lib/kana.ts checkReading() / normalizeKana() (wanakana toHiragana); typed vocabulary and conjugation questions`
  - Problem: With "show romaji" on, the site prints Hepburn romaji made by wanakana toRomaji(), but typing that romaji back does not give the stored kana. づ / ぢ: 片付ける is shown as "katazukeru", which converts to かたずける and is marked wrong (46 typed vocabulary words: 小包, 三日月, 縮む, 力強い, 金槌 …; 気付く "kizuku", 基づく, 缶詰, 言葉遣い). Small っ before ち: 熱中 "netchuu" → ねtちゅう, 合致 "gatchi" → がtち. Together 442 typed conjugation questions reject the site's own romaji and 256 reject Hepburn zu / ji. 41 words need an apostrophe the learner is never told about (金曜日 "kinyoubi" → きにょうび, 範囲 "hani" → はに, 権威, 田園, 単一), and ローマ字 needs "ro-maji" ("roomaji" is rejected). The answer is counted as a miss (SRS lapse and Mistakes list) although the learner knows the reading. Lists: out/questions.json → issues["typed.vocab.rejectsSiteRomaji"], ["typed.conj.rejectsSiteRomaji"], ["typed.vocab.rejectsHepburnZuJi"], ["typed.conj.rejectsHepburnZuJi"], ["typed.vocab.needsApostrophe"].
  - Fix: In checkReading() also accept the round trip of the site's own romaji: `const viaRomaji = normalizeKana(toRomaji(reading)); if (typed === viaRomaji || typed === normalizeKana(toRomaji(reading).replace(/'/g, ""))) return true` (covers zu / ji for づ / ぢ, "tch", and ん before a vowel or y without the apostrophe), and for katakana words accept a doubled vowel for ー. Show the correct kana in the feedback when the match came through this path, and mention the apostrophe and "du / di" in the typing hint (q.type.hint).
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-060** `src/pages/Mistakes.tsx MistakesList (row renderer: `id.includes("#") ? ConjItemRow : v ? VocabCard : g ? GrammarRow : null`); Session summary of missed items in Review / Mistakes sessions`
  - Problem: Wrong answers in the kanji drill and in topic quizzes are recorded under the kanji id / quiz-question id, and the list keeps them (isKnownItem() accepts kanji and quiz ids) and counts them on the "Practise" button, but the row renderer only knows conjugation, vocabulary and grammar ids. Such a mistake appears as a row with only "missed n×" and "Remove" and no content, so the learner cannot see what was missed. The practice session itself works (buildMistakesSession uses lookup.other), and a correct answer there removes the entry.
  - Fix: Render a KanjiRow (character, readings, meaning) when all.kanji has the id and a QuizRow (question prompt with its answer) when all.quiz has it; pass the same renderer as `renderMissed` to the Review and Mistakes sessions. Add a component test with one id of each kind.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-061** `src/lib/path.ts stepProgress() case "conjugation" (`conj:<level>` in done) and stepHref() ("/conjugation"); src/pages/ConjDrill.tsx line 292; src/store/drill.ts DEFAULT_DRILL.levels = ["N5"]`
  - Problem: Every level's path has one conjugation step (at N1 it is the second step of the first stage). The step is complete only when `conj:<level>` is in `done`, and the drill marks `conj:<l>` for the levels ticked in the drill options, which default to N5 only. The step links to the reference page /conjugation with no level. An N4–N1 learner who follows the step and passes the drill with the default options gets `conj:N5`; the path step stays open, and because nextStep() returns the first incomplete step, the "next step" on the home page stays on it until the learner works out that the level must be ticked in the drill options. Nothing on the page says so.
  - Fix: Link the step to the drill with the level (`/conjugation/drill?level=N4`), preselect that level in the drill for this run, and call markDone(doneKey.conj(level)) for the level of the link when the 80% mark is reached; or simpler: in stepProgress() treat the step as complete when any `conj:*` key at this level or a harder one is in `done`. Add a test in tests/modules.test.ts for an N4 path with default drill settings.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-062** `src/store/progress.ts (zustand persist, default localStorage); src/components/Session.tsx record(); src/pages/Settings.tsx importFile()`
  - Problem: persist calls localStorage.setItem inside every `set`. When the browser refuses the write (quota full, storage disabled or blocked) the exception leaves the action. Verified with scripts/review/logic.ts quota: useProgress.getState().answer() throws QuotaExceededError (the answer is in memory, nothing is saved). In Session.record() answer() runs before setResults / setFeedback, so no feedback appears and the question stays on screen; each further click schedules the card again in memory (two more clicks: interval 6 days). replace() throws the same way, so importFile() ends in an unhandled promise rejection with no message and nothing saved. The learner is never told that progress is not being saved. The progress JSON grows with every word, grammar point, kanji and conjugation form studied and shares the localStorage quota of the origin with anything else served from the same origin.
  - Fix: Give persist a storage wrapper: `storage: createJSONStorage(() => safeStorage)` where safeStorage.setItem catches the error, sets a "not saved" flag in a small store and returns; show a banner ("Progress cannot be saved on this device — export a backup") while the flag is set. In Session.record() call setResults / setFeedback before answer(), and wrap importFile() in try / catch with an error message. Add tests with a localStorage whose setItem throws.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-063** `src/store/progress.ts persist options ({ name, version: 1 }: no `migrate`, no `merge`, no validation); src/App.tsx (no error boundary)`
  - Problem: Verified with scripts/review/logic.ts: (1) corrupt — a truncated JSON string under jlpt.progress.v1 is ignored without notice, the app starts empty and the first answer overwrites the old text, so nothing can be recovered; (2) shape — valid JSON of the wrong shape is loaded as is ({ cards: null, unlocked: "N5" }), and dueIds(cards) in the layout then throws "Cannot convert undefined or null to object"; with no error boundary every page is blank and the Settings page (export / reset) cannot be reached; (3) version — a save with another persist version is discarded ("couldn't be migrated since no migrate function was provided") and overwritten by the next write, so the first release that raises `version` wipes every learner's progress unless a migrate function is added at the same time. The settings store has a `merge`; the progress store has none.
  - Fix: Add `merge: (saved, current) => …` that validates the saved state with the zod schema already used for import (ExportSchema.shape.progress) and falls back field by field to EMPTY_PROGRESS; before discarding or replacing an unreadable or other-version save, copy the raw text to `jlpt.progress.v1.backup-<date>` and offer it on the Settings page; add a `migrate` function now (identity for version 1) so that a later version bump cannot silently drop data; wrap the routes in an error boundary whose fallback offers "export raw data" and "reset". Add tests for the three cases.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-064** `src/store/progress.ts (persist writes the whole state; no `storage` event listener)`
  - Problem: Each tab keeps its own copy of the progress from the moment it was opened and writes the whole object on every answer. Verified with scripts/review/logic.ts: after another tab saved a new card and an unlocked level, the next answer in this tab saved a state without them (saved cards: a, c; unlocked: N5). A learner who leaves the site open in a second tab or in an installed copy and studies in both loses whatever the other one recorded, including a passed checkpoint.
  - Fix: Listen for the `storage` event on PROGRESS_KEY and call `useProgress.persist.rehydrate()` (zustand's documented pattern), and also rehydrate on `visibilitychange` when the tab becomes visible; optionally merge per card (keep the card with the later due date / higher reps) instead of replacing.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
- [x] **M-065** `tests/ (9 files, 225 tests, all passing)`
  - Problem: No test imports the progress store, so answer(), the Mistakes actions, recordCheckpoint() (unlock and badge), markDone() (best score), replace() and reset(), and all persistence behaviour are untested; the same-day scheduling fault, the storage faults and the two-tab overwrite above were found by scripts/review/logic.ts, not by the suite. Also untested: contextQuestion(), kanjiWritingQuestion(), vocabTypeQuestion() / the accept list, matchQuestion(), the conjugation path step, checkReading() against the romaji the site prints, the Session and Test components (order of recording and feedback, timer), and import validation limits (ease 1.0, fractional intervals and a due date 9e15 days away are accepted). The test "makes plausible wrong readings" passes although 11–26% of kanji-reading questions contain an impossible reading, and no test checks that a wrong option is not another correct reading or spelling.
  - Fix: Add tests/store.test.ts (the flows of scripts/review/logic.ts: new card → answers → schedule; wrong → Mistakes → practise → cleared; checkpoint 70% → unlock; placement → unlock; export → reset → import; storage that throws; corrupt, wrong-shape and other-version saves) and a content test that runs the key and uniqueness checks of scripts/review/questions.ts (answer key re-derived from the source; no wrong option that is the listed reading, an `alt` spelling or a `readings` entry) over every item of every level.
  - Second check: Reproduced by scripts/review/logic.ts or the generator audit; correctly rated.
  - Fixed: Batch 4.
### Study paths

- [x] **M-066** `content/path/n5.json › stage daily-life › step reading:short`
  - Problem: The N5 short passages n5-rd-001..004 are placed after grammar lesson 6 but use grammar taught later: 「テストのあとで」 (lesson 9), 「行くことができません」 (10), 「風邪で…痛いんです」 (14), 「降ったので」 (11), 「辛すぎた」 (12), 「持ってきてください」/「出かけないで」 (7, 8). A beginner at this point cannot read them.
  - Fix: Remove {"kind":"reading","format":"short"} from stage daily-life and put it in stage natural, directly after {"kind":"grammar","lesson":12} (before the cloze step). In the daily-life about text delete 'read your first short notes' / 讀第一篇短文, e.g. en: 'Verbs and adjectives change their form: practise the forms and choose what to say in everyday situations.' zhHant: '動詞和形容詞會變化：練習各種變化形，並練習在日常情境中選擇該說的話。'
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-067** `content/path/n5.json › stage numbers-questions › step listening:quick`
  - Problem: listening:quick comes after grammar lesson 4, but the N5 quick items n5-ls-022..029 need later grammar: 「持ちましょうか」 and 「食べませんか」 (lesson 6), 「閉めてください」 and 「撮ってもいいですか」 (7), 「寒いですから」 (11). The stage text promises 'short lines by ear' for a learner who has met only lessons 1-4.
  - Fix: Remove {"kind":"listening","format":"quick"} from stage numbers-questions and add it to stage natural after {"kind":"grammar","lesson":11}. Change the numbers-questions about to en: 'Count things, tell the time and ask questions.' zhHant: '學會數東西、說時間和提問。'
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-068** `content/path/n5.json › stage linking › step listening:task; stage people › listening:point, reading:medium`
  - Problem: The N5 task conversations are placed after grammar lesson 8 but use 「〜んです」 (lesson 14: n5-ls-004, 006, 007), 「〜あとで」 (9), 「ことができる」 (10), 「でしょう」 (10). The key-point items (after lesson 10) use 「んです」 (14) and 「から」 (11); the medium passages (after lesson 10) use 「と思う」 (10), 「とき」 (11), 「一番」 (12), 「つもり」 (10).
  - Fix: Move {"kind":"listening","format":"task"} out of stage linking and {"kind":"listening","format":"point"} out of stage people, and put both in stage wrap-up directly after {"kind":"grammar","lesson":14}; move {"kind":"reading","format":"medium"} out of stage people to stage natural after {"kind":"grammar","lesson":12}. Update the three about texts to drop the mentions of listening/'longer texts' accordingly (linking: remove ', and listen to conversations to decide what someone should do next' / 並練習聽完對話後判斷接下來該做什麼; people: remove 'longer texts about everyday life. Listen for one key point in a conversation.' / 閱讀較長的日常生活短文，並練習在對話中聽出重點).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Screens (screenshots)

- [x] **M-069** `#/topic/keigo?level=N1 (tables in sections 1 and 2) › zh-Hant-light-375, zh-Hant-dark-375 (same for 101-topic-particles-N1 at 375 in zh-Hant and en, and the narrow 用/Use column at 768) › scripts/review/out/shots/zh-Hant-light-375/099-topic-keigo-N1.png`
  - Problem: Wide 4-column tables are squeezed into the 343 px column instead of scrolling. The 用於 / 助詞 / 用 columns and the 翻譯 column collapse to one character per line (對/方, 自/己, こ/そ, こ/と, 承蒙各/位鼎力...), example sentences break mid-word and the rows become 6-10 lines tall. In English at 375 the same table is cut off at the right edge (Whose side, Translation columns show only 'their', 'Thanks to your') with no sign that it scrolls.
  - Fix: In src/components/study.tsx (case 'table', ~line 159) give the table a minimum width and keep short columns on one line, e.g. `<table className="w-full min-w-[34rem] ...">` plus `whitespace-nowrap` on header/short cells (first and last narrow columns), so the wrapper's overflow-x-auto scrolls; add a right-edge fade or shadow so the scroll is visible.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-070** `#/mock/N5 (information-retrieval question, notice with table) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/176-mock-N5-s2-info.png`
  - Problem: At 375px the notice table is squeezed into the narrow nested box: the header cell クラス breaks into クラ/ス, the cells 海クラス / 空クラス / 山クラス / 川クラス break into two lines (海ク/ラス), the times and ages wrap (午後3時～ / 4時, 7～12 / 歳) and the notice title breaks as プ/ール. The table is hard to read and the information-retrieval task becomes harder than the real exam.
  - Fix: In the notice/table renderer (the component that draws the mock/question notice table, e.g. in src/components/questions.tsx or its notice sub-component) wrap the table in `overflow-x-auto`, give cells `whitespace-nowrap`, and reduce the notice box padding at small widths (`p-2 sm:p-4`) so the table can scroll horizontally inside its own box; also add `text-balance`/`break-keep` to the notice title.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### UI measurements (axe, keyboard, links, Lighthouse, offline)

- [x] **M-071** `src/pages/Level.tsx:141, 158, 175 (lesson lists) › #/level/N5…N1 vocab, grammar, kanji tabs, #/learn, #/path/N5, #/path/N1 › scripts/review/out/shots/zh-Hant-light-375/006-level-N5-vocab.png`
  - Problem: On a 375 px phone the lesson cards are 445 px wide: the page scrolls sideways and the progress counter (0/20) and chevron are cut off. The lists are `grid gap-2` without a column template, so the implicit auto column grows to the width of the non-wrapping `truncate` subtitle. 16 routes overflow at 375 px; the grammar lists overflow at 768 px too.
  - Fix: Change `grid gap-2` to `grid grid-cols-1 gap-2` on the three lesson lists in Level.tsx (and the same pattern in Learn.tsx and Path.tsx), so the column is minmax(0,1fr) and `truncate` can shorten the text.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-072** `src/components/ui.tsx (ProgressBar) › 110 screens, 1,322 elements`
  - Problem: axe (serious): ProgressBar renders role="progressbar" without an accessible name, so screen readers announce an unnamed progress bar on every lesson row.
  - Fix: Add an `aria-label` prop to ProgressBar and pass a translated label (e.g. t('level.lessonProgress', { n, m })); or render it aria-hidden when the same numbers are shown as text next to it.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-073** `furigana rt and secondary text (text-slate-500 #62748e on white/indigo-50: 4.26–4.34:1); bottom-nav review badge (white on the badge colour: 3.75:1); `.opacity-70` text (4.18:1) › 27 screens light, 11 dark`
  - Problem: axe (serious): text below the WCAG AA 4.5:1 ratio. Most nodes are furigana (<rt>) and grey secondary lines; the due-count badge in the bottom navigation is 3.75:1.
  - Fix: Use text-slate-600 (light) for rt and secondary text on tinted backgrounds; darken the badge background one step (e.g. bg-rose-600 → bg-rose-700) or use a dark text colour; replace opacity-70 with a solid colour that meets 4.5:1.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-074** `src/components/Layout.tsx (header About link h-10 w-10, language button h-10, back link h-10 w-10), src/components/ui.tsx Segmented (min-h-9), speaker buttons (h-9 w-9), 'End'/'結束' and 'Submit'/'交卷' text buttons (20 px high), kana-test option buttons (h-9 w-9)`
  - Problem: Primary controls under 44 px at 375 px: header About and back (40×40) on 159–207 screens, module tabs 36 px, speaker buttons 36×36, the End and Submit text buttons 28×20 in drills and tests, kana-test answer buttons 36×36.
  - Fix: Use h-11 w-11 (44 px) for header icon buttons and the speaker button, min-h-11 for Segmented options, and give the End/Submit text buttons `inline-flex min-h-11 items-center px-2`; kana-test buttons h-11 w-11.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-075** `src/pages/Topic.tsx table wrappers (overflow-x-auto) › #/topic/numbers, 096-topic-numbers, 097-topic-numbers-table`
  - Problem: axe (serious): a horizontally scrollable table wrapper cannot be reached or scrolled with the keyboard.
  - Fix: Give the overflow-x-auto wrapper tabIndex={0}, role="region" and an aria-label (the table caption).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-076** `level data loading (level, lesson, grammar, kana routes) › scripts/review/out/lighthouse/*.report.json`
  - Problem: Lighthouse mobile performance 71-75 on every content page: Largest Contentful Paint 11.3-20.7 s (good is under 2.5 s). Content waits for the whole level data chunk (N5 data 255 KB gzip on the home page; 3.3 MB total weight on the N1 vocabulary lesson) plus about 1 MB of Noto Sans JP/TC subsets.
  - Fix: Split level data so a route loads only what it shows (per-lesson vocab chunks; grammar index separate from point bodies), render the shell and headings before data arrives, and preload the font subsets the shell uses. Re-run perf.ts lighthouse; target LCP under 4 s.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Code

- [x] **M-077** `src/store/progress.ts:129 (same in src/store/settings.ts:52, src/store/drill.ts:48)`
  - Problem: The stores use zustand persist with its default window.localStorage storage. In zustand 5.1.0 a failing write (QuotaExceededError, storage disabled by the browser) is not caught: persist's setItem runs inside every action, so the exception escapes from answer(), markDone(), recordCheckpoint() and the others after the in-memory state was already changed. The calling click handler then stops half way (for example Session.tsx never reaches setResults after answer(), so a practice session stalls) and the progress is not saved. When localStorage cannot even be read, persist only logs console.warn and the learner gets no notice that nothing is being saved.
  - Fix: Give every store a storage that cannot throw. In a new file src/store/safeStorage.ts: `import { createJSONStorage, type StateStorage } from 'zustand/middleware'; const memory = new Map<string, string>(); const safe: StateStorage = { getItem: (n) => { try { return localStorage.getItem(n) } catch { return memory.get(n) ?? null } }, setItem: (n, v) => { try { localStorage.setItem(n, v) } catch { memory.set(n, v) } }, removeItem: (n) => { try { localStorage.removeItem(n) } catch { memory.delete(n) } } }; export const safeJsonStorage = createJSONStorage(() => safe)`. Then change `{ name: PROGRESS_KEY, version: 1 }` to `{ name: PROGRESS_KEY, version: 1, storage: safeJsonStorage }`, and do the same in settings.ts and drill.ts.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-078** `src/store/progress.ts:71-130 and src/store/settings.ts:46-54`
  - Problem: Nothing listens to the browser 'storage' event, so two tabs (or the installed PWA and a browser tab) each keep their own in-memory copy and each write the whole state. The tab that was open longer overwrites the other tab's answers, SRS cards, mistakes, done flags and unlocked levels with its stale copy, without notice.
  - Fix: Add at the end of src/store/progress.ts: `if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === PROGRESS_KEY) void useProgress.persist.rehydrate() })`, and the same in src/store/settings.ts with SETTINGS_KEY and useSettings (and DRILL_KEY / useDrill in drill.ts). Rehydrating makes the tab take over what the other tab saved before it writes.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-079** `src/lib/backup.ts:9 (ef: z.number().min(1).max(5))`
  - Problem: The import schema limits the ease factor to 5, but srs.ts never caps it: grade 5 (the Easy button of the flashcards) adds 0.1 each time, so a card rated Easy about 26 times passes 5.0. The learner's own export then fails ExportSchema, parseExport returns undefined and the whole backup is refused with the 'not a valid export' message, so the progress cannot be restored.
  - Fix: In src/lib/backup.ts change `ef: z.number().min(1).max(5),` to `ef: z.number().min(1),`. Also cap the value where it is produced, in src/lib/srs.ts review(): `const ef = Math.min(5, Math.max(MIN_EASE, round2(...)))`, so exported values stay bounded.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-080** `src/lib/kana.ts:12`
  - Problem: normalizeKana deletes the typographic apostrophe ’ together with punctuation, before the conversion to kana. A learner who types the n-apostrophe with a phone keyboard (smart punctuation turns ' into ’) gets kin’en -> きねん instead of きんえん, so a correct romaji answer is marked wrong (checked: normalizeKana("kin’en") returns きねん, while "kin'en" returns きんえん). The apostrophe is exactly the character the comment on line 13 says must survive.
  - Fix: Replace `.replace(/[\s　〜~・。、.,!?！？’]/g, '')` with `.replace(/[’‘ʼ]/g, "'").replace(/[\s　〜~・。、.,!?！？]/g, '')` (turn the typographic apostrophes into ' first, then drop the punctuation).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-081** `src/App.tsx:29`
  - Problem: There is no error boundary anywhere in src (grep for ErrorBoundary finds nothing). Any exception thrown while rendering a page (for example grammar.examples[0] undefined in FlashView, or a missing key in conjReference) unmounts the whole tree and leaves a blank white page with no way back.
  - Fix: Add a class component ErrorBoundary (getDerivedStateFromError + componentDidCatch) that renders a Card with t('common.error') and a Link to '/' plus a reload Button, and wrap it around <Outlet /> in Layout (`<ErrorBoundary key={location.pathname}><Outlet /></ErrorBoundary>`) so navigating away resets it.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-082** `src/components/Test.tsx:54`
  - Problem: A window-level keydown listener calls preventDefault() and advances the question on every Enter key, wherever the focus is. Pressing Enter on a focused option button, the previous button, a question-number button, the Finish button or Quit is swallowed (the native click is cancelled) and moves to the next question instead. A keyboard user cannot select an option, go back, jump or hand in the test with Enter; Finish on the last question never fires with Enter.
  - Fix: Ignore Enter when the event comes from an interactive element: `if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button, a, input, textarea, select, [role=button]')) { e.preventDefault(); setIndex(...) }`.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-083** `src/components/Session.tsx:78`
  - Problem: While the feedback is shown, a window keydown listener preventDefault()s every Enter and calls next(). Enter on any link or button inside the feedback (the 'Details' link in GrammarBrief, the conjugation-table link and the speak buttons in VocabCard, the Quit link) is cancelled and skips the question instead. Links only activate with Enter, so keyboard users can never follow them.
  - Fix: Guard the listener: `if (e.key === 'Enter' && !(e.target as HTMLElement).closest('a, button, input, textarea, select')) { e.preventDefault(); next() }` (the autoFocused Next button still advances through its own click).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-084** `src/components/questions.tsx:318`
  - Problem: Before the card is flipped, a window keydown listener preventDefault()s Space and Enter globally and flips the card. Focus on the Quit link, the header navigation, the language toggle or a speak button therefore cannot be activated with Enter or Space while a flash session is open; the card flips instead.
  - Fix: Only react when no interactive element has focus: `if ((e.key === ' ' || e.key === 'Enter') && !(e.target as HTMLElement).closest('a, button, input, textarea, select')) { e.preventDefault(); setFlipped(true) }` (the visible 'Flip' button already handles Enter and Space natively).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-085** `src/pages/Skills.tsx:189`
  - Problem: ReadingRun renders one McView per question, and each McView registers its own window keydown handler through useNumberKeys (questions.tsx:104). Pressing 1-4 selects that option in every unlocked question on the page at once, silently overwriting the learner's earlier answers (passages and cloze sets have 2-5 questions).
  - Fix: Add a prop `numberKeys?: boolean` (default true) to McView and call `useNumberKeys(numberKeys && !revealed && !locked, ...)`; pass `numberKeys={false}` to the McView in ReadingRun (Skills.tsx:189).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-086** `src/components/questions.tsx:154`
  - Problem: After an answer the right and wrong options are marked only by border/background colour (emerald vs rose vs dim). The option buttons carry no icon, no text and no accessible state for correct/wrong (only a data-correct attribute), so colour is the only signal (WCAG 1.4.1) and screen-reader users cannot tell which option was right. The same applies to OrderView (line 218) and to every review in AnswerReview.
  - Fix: Inside each option button, when revealed, add `{revealed && i === q.answer && (<><CheckIcon aria-hidden /><span className="sr-only">{t('practice.correct')}</span></>)}` and `{revealed && i === choice.selected && i !== q.answer && (<><CrossIcon aria-hidden /><span className="sr-only">{t('practice.wrong')}</span></>)}`; do the same in OrderView.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-087** `src/components/questions.tsx:469`
  - Problem: In the matching game the selected cell (indigo border) and the wrong pair (rose border) are shown by colour only, and the buttons have no aria-pressed or other state, so screen-reader users cannot know which item is selected and colour-blind users cannot see a wrong pair.
  - Fix: Add `aria-pressed={isSelected}` to both button lists (pass it from cell()) and, for a wrong pair, add a visible CrossIcon and `<span className="sr-only">{t('practice.wrong')}</span>` inside the button while wrongPair is set.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-088** `src/components/Ja.tsx:84`
  - Problem: In the 'tap' furigana mode the readings are revealed by an onClick on a plain span/p with no tabIndex, role or key handler, and the readings are hidden with visibility:hidden. Keyboard and screen-reader users have no way to reveal the furigana, so a setting offered to everyone is unusable without a mouse or touch.
  - Fix: When canTap, render the element with `role="button" tabIndex={0} aria-pressed={revealed} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRevealed((r) => !r) } }}` in addition to onClick (and nothing else changed when tappable is false).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-089** `src/pages/Skills.tsx:280`
  - Problem: After the learner picks an option the feedback block (right/wrong, explanation, next link) is inserted with no aria-live, no role=status and no focus move, and the clicked option button becomes disabled so focus falls to the body. Screen-reader users get no announcement of the result. ReadingRun has the same problem for its score card (line 214) after 'Check'.
  - Fix: Add `role="status"` to an always-mounted wrapper `<div aria-live="polite">` around the feedback block (and around the reading score card), or move focus to the feedback heading with tabIndex={-1} and ref.focus() in an effect when revealed becomes true.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-090** `src/pages/Kana.tsx:189`
  - Problem: The kana detail modal (role=dialog aria-modal) does not move focus into the dialog, does not trap focus and does not return focus to the tapped kana button when closed. Keyboard users keep tabbing through the chart behind the overlay and Escape returns them to the top of the document.
  - Fix: On mount focus the dialog (`ref.current?.focus()` with tabIndex={-1}) or its close button, trap Tab inside it, set `inert` on the page behind while it is open, and on close restore focus to the button that opened it (store document.activeElement before opening).
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-091** `src/components/LanguagePicker.tsx:37`
  - Problem: The first-visit language dialog (role=dialog aria-modal) does not receive focus, does not trap it and leaves the whole app behind it tabbable. Every new visitor who uses a keyboard lands on the header links behind the overlay, and the dialog has a second h1 in the page.
  - Fix: Focus the dialog heading or the selected radio on mount (`useEffect(() => ref.current?.focus(), [])` with tabIndex={-1}), trap Tab inside it, and mark the rest of the layout `inert` while chosen === null (in Layout: `<div inert={chosen === null}>` around header, main and nav); change the dialog's h1 to h2.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
- [x] **M-092** `src/pages/Kanji.tsx:128`
  - Problem: The page heading is built as t('kanji.title', { char: k.char }) ("Kanji 直" / "漢字 直") and rendered as plain text in the UI-language context, so the kanji has no lang="ja". In the zh-Hant UI the Chinese glyph forms are used for the very characters whose Japanese form differs (直, 骨, 海, 今, 令 and others), which defeats the purpose of the page.
  - Fix: Split the string: render `<PageHeader title={<>{t('kanji.title.prefix')} <span lang="ja">{k.char}</span></>} .../>`, or post-process the title with LangText, whose withJapanese wraps the kanji only inside 「」; simplest: change the i18n values to "Kanji 「{char}」" / "漢字「{char}」" and render the heading with <LangText lang={lang}>.
  - Second check: Checked by the main reviewer.
  - Fixed: Batch 4.
### Second review (REVIEW-antigravity.md), merged

- [x] **M-093** `content/listening/n1/point-01.json › n1-ls-014 › script[12]`
  - Problem: 先生の顔色が変わってね is used for a professor who becomes excited about unused records; 顔色が変わる means turning pale or angry, not eager interest.
  - Fix: Use 先生の目の色が変わってね and update zhHant to 老師的眼神馬上就變了 (en likewise).
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-094** `content/reading/n4/passages-01.json › n4-rd-009`
  - Problem: A club poster says 毎週木曜日の午後4時半から6時まで会います; 会う is for meeting people, a club session is 集まります or 活動します.
  - Fix: Change {会|あ}います to {集|あつ}まります (or 活動します) and keep the translations.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-095** `src/data/conjugation.json (content/conjugation) › honorific.intro`
  - Problem: The intro says いらっしゃる, くださる, なさる, おっしゃる are regular in every form except before ます, but their imperative is irregular too (いらっしゃい, ください, なさい, おっしゃい), as the table below it shows.
  - Fix: Rewrite en and zhHant: they take い instead of り before ます and in the imperative (いらっしゃい, ください); every other form is regular.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 2.
- [x] **M-096** `content/reading/n2/cloze-01.json (all 10 blanks answer 0) › src/pages/Skills.tsx ReadingRun (shuffle off)`
  - Problem: Every blank of both N2 cloze texts has the right answer first, and the reading page shows options unshuffled, so option 1 is always right (n4-cz-002: 4 of 5).
  - Fix: Shuffle options in ReadingRun with a per-run seed (passageQuestions/clozeQuestions with shuffle on) and rebalance the stored answer positions.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 2.
- [x] **M-097** `src/lib/srs.ts review() › src/components/Session.tsx record()`
  - Problem: Every answer advances the card, even several times on the same day: a new word answered in 3 questions and a matching game in one session jumps to reps 3–4 and a 15–38 day interval.
  - Fix: Advance reps and interval at most once per card per day (later answers that day only count lapses); add a test.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-098** `src/pages/Mistakes.tsx (list and MistakesRun) › src/pages/Review.tsx`
  - Problem: Kanji (n*-k-*) and topic-quiz ids are kept in Mistakes and Review, but the list renders nothing for them (an empty row under 錯 1 次) and the session summary shows empty missed cards.
  - Fix: Render a kanji row and a topic-question row for those ids in the Mistakes list, and pass renderMissed to Session in MistakesRun and ReviewBody.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-099** `src/components/questions.tsx (hideOptions) › src/pages/Mock.tsx listening section`
  - Problem: Without a Japanese voice the mock exam listening items whose choices are only spoken show numbers with no text, play is disabled and the transcript is hidden: those questions cannot be answered (upgrades the ui-auto minor tts-mock-warning).
  - Fix: When no voice is available, show the options and the transcript in the mock exam (and warn on the start page).
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-100** `scripts/merge.ts:182 (compounds from the same level only) › src/pages/Kanji.tsx, src/lib/kanjiDrill.ts`
  - Problem: Kanji compounds are taken only from the same level vocabulary: 994 kanji have none (N4 60, N3 49, N2 154, N1 731), so their pages show no example words and the kanji drill asks only the meaning.
  - Fix: Take compounds from the vocabulary of that level and the levels below (merge.ts), and resolve them across loaded levels on the kanji page and in the drill.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-101** `src/data/vocab/n3.json, n2.json (17 greetings: おはよう n2-v-0284, こんにちは n3-v-0947, ありがとう n3-v-0346, すみません n3-v-0246 …)`
  - Problem: The everyday greetings and set phrases (おはよう, こんにちは, こんばんは, さようなら, ありがとう, すみません, ごめんなさい, はじめまして, よろしく, いただきます, ごちそうさま, いってきます, いってらっしゃい, ただいま, おかえり, どういたしまして) are N3/N2 vocabulary, so an N5 learner never drills them.
  - Fix: Add them to N5 vocabulary (a greetings lesson early in the N5 path) and drop them from N3/N2, keeping progress by mapping the old ids.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-102** `src/data/path/n4.json … n1.json (content/path)`
  - Problem: In the N4–N1 study paths, reading starts only around lesson 8–9 and listening only at lesson 14+, and listening runs from long items (task, point, summary) to the short ones (quick, utterance) at the end.
  - Fix: Spread reading and listening from early stages and order listening from short to long.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-103** `content/vocab/n4 › n4-v-0111 親 › meanings.en`
  - Problem: The English meanings end with "key" (a card-game sense from JMdict) beside parent.
  - Fix: Remove "key".
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-104** `content/vocab/n2 › n2-v-0471 区切る, n2-v-0933 せりふ › meanings.en`
  - Problem: 区切る lists only "to punctuate; to mark off (with a comma)" while the Chinese and the example use "divide"; せりふ lists "comment; remark; phrase" while the Chinese and the example use "lines (in a play)".
  - Fix: 区切る: ["to divide", "to partition", "to punctuate"]; せりふ: ["lines (in a play or film)", "remark", "phrase"].
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-105** `content/vocab/n5 › n5-v-0599 外(ほか) and n5-v-0361 外(そと)`
  - Problem: Two N5 words are both written 外; the ほか entry is written with kanji while its example uses kana (ほかに質問は…), so kanji-only questions show 外 and accept only one of two right readings.
  - Fix: Write n5-v-0599 as ほか (alt 他, 外) and drop it from the 外 kanji compounds; see also the second-reading fix for typed answers.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 2.
- [x] **M-106** `content/checkpoint/n5.json › explain (25 of 26 items) › scripts/lib/checks.ts checkpointProblems()`
  - Problem: N5 checkpoint explanations quote Japanese words with kanji but no furigana (面白くない, 両親, 冷蔵庫, 誕生日 …), unlike every other explanation on the site; the validator does not check checkpoint explanations.
  - Fix: Add {base|rt} furigana to the Japanese in those explanations and run the prose check on checkpoint explain fields.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-107** `src/data and content: 網絡 (4), 信號 (16), 工資 (14), 複印 (6)`
  - Problem: Mainland terms in Chinese meanings and translations: 網絡, 信號, 工資, 複印 (Taiwan: 網路, 訊號, 薪水／薪資, 影印).
  - Fix: Replace with 網路, 訊號, 薪水／薪資, 影印 (check each context).
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-108** `src/components/Loc.tsx withJapanese() › about 420 zhHant strings (N5 grammar 121, N3 grammar 55, N1 grammar 36, N1 kanji 34 …)`
  - Problem: In Chinese text every 「…」 is tagged lang="ja", but about 420 quoted segments are Chinese (「是」, 「明天會去」, 「無法回答」), so screen readers read them as Japanese and the Japanese glyph forms are used. The site convention is 『』 for Chinese.
  - Fix: Change the Chinese 「…」 to 『…』 in content (scripted, list reviewed by hand) and add a validator check: a 「」 segment in zhHant with no kana and Chinese-only function characters fails.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
### Second review, part 2 (REVIEW-antigravity-2.md), merged

- [x] **M-109** `content/grammar/n1/lesson-12.json › n1-g-088, n1-g-089, n1-g-094 › formation (also n2/lesson-12.json › n2-g-085)`
  - Problem: The formulas first write Vない形（ないを取る）, then "Vない形 + ないではおかない / ないではすまない / ないものでもない / ないでもない", which doubles ない (*感動させないないではおかない). n2-g-085 writes "Vない形 + まい" for Group 2 in the same way.
  - Fix: Write Vない形（ないを取る）+ ないではおかない / ないではすまない / ないものでもない / ないでもない, and Vない形（ないを取る）+ まい in n2-g-085.
  - Second check: Checked by the main reviewer against the source.
  - Fixed: Batch 4.
- [x] **M-110** `content/grammar › n3-g-070 (來著); n3-g-006, n3-g-104, n2-g-068, n2-g-137 (做飯) › zhHant`
  - Problem: Mainland wording in the Traditional Chinese text: 來著 (n3-g-070, in the meaning, explanation, notes, examples and exercises) and 做飯 (four examples). Taiwan learners say …的啊？／…對吧？ and 煮飯.
  - Fix: Rewrite 來著 with Taiwan phrasing (…的啊？／…對吧？, and notes.en accordingly) and change 做飯 to 煮飯. The 一次性 part of ZH2-001 is not taken: it is normal Taiwan usage for "one-time".
  - Second check: Checked by the main reviewer against the source; the 一次性 part was rejected.
  - Fixed: Batch 4.

## Minor findings (518)

To-do list: these stay open after the critical and major fixes.

### Grammar points · N5

- [ ] **m-001** `content/grammar/n5/lesson-06.json › n5-g-033 › fill[1]`
  - Problem: Second opinion: お{皿|さら} uses 皿, which the site's word list puts at N3, with no gloss in an N5 exercise; everything else in the sentence is N5.
  - Fix: Replace with an N5 object: ja "{車|くるま}はわたしが（　）ましょうか。" (furigana the same), en "Shall I wash the car?", zhHant "車子要不要我來洗？". Options and answer (3) stay the same.
- [ ] **m-002** `content/grammar/n5/lesson-10.json › n5-g-058 › notes.en`
  - Problem: Second opinion: the note says "Neither English nor Chinese has a word like this と", but English 'that' in reported speech ("said that he would come") does the same job as と; the real difference is that 'that' can be left out and と cannot. The Chinese note makes no such claim about English.
  - Fix: Change "Neither English nor Chinese has a word like this と, so it is often dropped: ✗ 田中さんは来る言いました." to "English can leave out 'that' and Chinese has no such word, so と is often dropped: ✗ 田中さんは来る言いました."
- [ ] **m-003** `content/grammar/n5/lesson-13.json › n5-g-078 › notes.zhHant`
  - Problem: The Chinese note adds a warning that the English note does not have, and its second half is confusing: 「日文的「本」不是用來數書的（書用「冊」），「枚」也不只用來數硬幣」. 枚 is taught here for flat objects, and coins are never mentioned.
  - Fix: Replace 「要特別注意：日文的「本」不是用來數書的（書用「冊」），「枚」也不只用來數硬幣；語順是…」 with 「要特別注意：書要用「冊」數，不能用「本」；語順是…」, or add the same point about 本 and 冊 to the English note.
- [ ] **m-004** `content/grammar/n5/lesson-13.json › n5-g-074 › fill[0].en`
  - Problem: The Japanese この お菓子 is singular ("this snack"), and the Chinese says 「這個點心」, but the English says "these sweets" (plural).
  - Fix: Change "Excuse me, I'd like these sweets, please." to "Excuse me, I'd like this snack, please."
- [ ] **m-005** `content/grammar/n5/lesson-12.json › n5-g-068 › fill[0].options[0]`
  - Problem: Second opinion: in 「肉と魚と、（どれ）が好きですか。」 the distractor どれ gives a grammatical sentence. It is unusual with exactly two items, but it is not clearly wrong, so the item is not strictly one-answer.
  - Fix: Replace the option どれ with a clearly wrong one, for example change options to ["いくつ", "だれ", "どちら", "どこ"] (answer stays 2).
- [ ] **m-006** `content/grammar/n5/lesson-14.json › n5-g-082 › notes.zhHant`
  - Problem: The English notes give a usage rule that the Chinese notes do not have: "For a destination, use までの: 駅までの行き方 (how to get to the station)." The Chinese notes go from 「使う方」是錯的 straight to the 寫法、用法、做法 remark, so the Chinese reader never learns how to say the way to a place.
  - Fix: In notes.zhHant, after "所以「使う方」是錯的。" insert the sentence "表示目的地時要用「までの」，例如「駅までの行き方」（到車站的走法）。"
- [ ] **m-007** `content/grammar/n5/lesson-14.json › n5-g-081 › examples[2].zhHant`
  - Problem: 月に一回 (once a month) is translated as "每個月寫一封信" (one letter every month): the counter 回 (次) is turned into 封, so the Chinese no longer shows the pattern being taught, unlike the English "Once a month" and the other examples of this point, which all use 次.
  - Fix: Change "我每個月寫一封信給在家鄉的媽媽。" to "我一個月寫一次信給在家鄉的媽媽。"
### Grammar points · N4

- [ ] **m-008** `content/grammar/n4/lesson-01.json › n4-g-006 › fill[2].options[0]`
  - Problem: Second opinion: the distractor 入れるために in 大学に（入れるために）、毎晩遅くまで勉強しています is not strictly ungrammatical (potential + ために is occasionally used), so the 'all others clearly wrong' rule is only weakly met; the key 入るために is the natural form for a deliberate goal.
  - Fix: Change options[0] from "{入|はい}れるために" to "{入|はい}ろうために" (and keep answer 3).
- [ ] **m-009** `content/grammar/n4/lesson-03.json › n4-g-019 › examples[3]`
  - Problem: Second opinion: 「パソコンを買うなら、どこの店が安いですか。」 as a bare question sounds odd, because なら normally picks up what the other person said or a known situation, while here the speaker asks about their own plan; the English 'If I'm going to buy a computer' also differs from the Chinese, which has no subject.
  - Fix: Change the English to "If you're buying a computer, which shop is cheap?" and keep the Japanese.
- [ ] **m-010** `content/grammar/n4/lesson-05.json › n4-g-030 › order[0]`
  - Problem: Second opinion: the pieces 荷物を / 準備して / おく / つもり can also be read as 準備して荷物をおくつもりです ('plan to get ready and put the luggage down'), which is grammatical Japanese, so the order is not strictly unique.
  - Fix: Make おく unambiguous as an auxiliary, e.g. change the pieces to ["{荷物|にもつ}を", "{準備|じゅんび}して", "おく", "つもり"] with prefix "{明日|あした}は{早|はや}く{出|で}かけるので、{前|まえ}の{晩|ばん}に" or use pieces "{準備|じゅんび}し", "ておく" so that 荷物を置く cannot be read.
- [ ] **m-011** `content/grammar/n4/lesson-06.json › n4-g-040 › order[0]`
  - Problem: Second opinion: placing 今でも right after the prefix gives 先生に今でも教えていただいた歌をよく歌います, which is grammatical (if odd), so the intended order 教えて／いただいた／歌を／今でも is not the only possible one.
  - Fix: Move 今でも into the prefix and keep it fixed: prefix "{今|いま}でも{先生|せんせい}に", pieces ["{教|おし}えて", "いただいた", "{歌|うた}を", "よく"], suffix "{歌|うた}います。".
- [ ] **m-012** `content/grammar/n4/lesson-06.json › n4-g-040 › fill[2].zhHant`
  - Problem: The Chinese 「我寫了一封信送給老師」 adds 寫 (writing) that the Japanese 手紙をさしあげました and the English 'I gave my teacher a letter' do not say.
  - Fix: Change 「畢業典禮那天，我寫了一封信送給老師。」 to 「畢業典禮那天，我送了一封信給老師。」
- [ ] **m-013** `content/grammar/n4/lesson-04.json › n4-g-028 › examples[1].zhHant`
  - Problem: The Chinese 「學長對我說」 adds 'to me', which neither the Japanese 先輩が「負けるな」と言いました nor the English says.
  - Fix: Change 「比賽前，學長對我說：「不准輸！」」 to 「比賽前，學長說：「不准輸！」」
- [ ] **m-014** `content/grammar/n4/lesson-06.json › n4-g-038 › fill[0].zhHant`
  - Problem: 「姊姊幫我做了功課」 reads as the sister did the homework for the speaker, but 手伝って means she helped with it.
  - Fix: Change 「姊姊幫我做了功課。」 to 「姊姊幫我一起做了功課。」
- [ ] **m-015** `content/grammar/n4/lesson-04.json › n4-g-026 › formation`
  - Problem: 「Vます形（ますを取る）+ なさい」 is awkward: the form is the ます-stem, and the parenthesis is unclear Japanese (and the English/Chinese text says 'ます-stem only').
  - Fix: Change 「Vます形（ますを取る）+ なさい」 to 「Vます形のます抜き（連用形）+ なさい」.
- [ ] **m-016** `content/grammar/n4/lesson-07.json › n4-g-045 › examples[2]`
  - Problem: Second opinion: 「あの二人は兄弟らしいです。顔がよく似ていますね。」 bases the guess on the speaker's own observation (the faces look alike), which the lesson's own notes assign to ようだ, while らしい is described as leaning on outside information.
  - Fix: Replace the example with one based on hearsay, e.g. ja 「あの二人は兄弟らしいです。山田さんが言っていました。」 / furigana 「あの{二人|ふたり}は{兄弟|きょうだい}らしいです。{山田|やまだ}さんが{言|い}っていました。」 / en 「Those two seem to be brothers. Mr. Yamada said so.」 / zhHant 「那兩個人好像是兄弟，山田先生這樣說過。」
- [ ] **m-017** `content/grammar/n4/lesson-10.json › n4-g-066 › examples[3].en`
  - Problem: The English "You promised, so why didn't you come?" uses "so", which turns the contrast of のに into a cause. のに says 'even though you promised'.
  - Fix: Change "You promised, so why didn't you come?" to "You promised, so why didn't you come?" -> "You promised, yet you didn't come. Why?"
- [ ] **m-018** `content/grammar/n4/lesson-09.json › n4-g-064 › fill[1]`
  - Problem: Second opinion: 日本に来るとき、空港まで友達が迎えに来てくれました is also grammatical (the friend met me when I was coming to Japan), so option 0 来る is not clearly wrong next to 来た.
  - Fix: Make the context unambiguous, e.g. change ja to 日本に（　）とき、空港に着くと友達が待っていてくれました。 (answer 来た kept) or change the sentence to 日本に（　）とき、最初に食べたのはラーメンでした。
- [ ] **m-019** `content/grammar/n4/lesson-09.json › n4-g-057 › fill[1].en`
  - Problem: The English "My older sister works, and at night she studies at university." loses ながら (two actions over the same period) that the zh translation keeps (一邊…一邊).
  - Fix: Change en to "My older sister studies at university at night while working."
- [ ] **m-020** `content/grammar/n4/lesson-12.json › n4-g-085 › order[0]`
  - Problem: Second opinion: the pieces 相談 / せずに / 会社を / やめて can also be ordered 会社を / 相談 / せずに / やめて, giving 兄はだれにも会社を相談せずにやめてしまいました。 It is awkward (会社を first reads as the object of 相談) but can be parsed as grammatical scrambling.
  - Fix: Move the ずに phrase into the prefix: prefix "{兄|あに}はだれにも{相談|そうだん}せずに", pieces ["{会社|かいしゃ}を", "やめ", "て", "しまい"], suffix "ました。" (this exercises ずに less; only apply if the second order is judged a real problem).
- [ ] **m-021** `content/grammar/n4/lesson-12.json › n4-g-079 › examples[3].zhHant`
  - Problem: 「可以幫我搬搬家的行李嗎？」 reads oddly (搬搬家 looks like a verb 搬家 doubled); the Japanese means help carry the luggage for the move.
  - Fix: Change 「可以幫我搬搬家的行李嗎？」 to 「可以幫我搬搬家用的行李嗎？」 or, more clearly, 「搬家的行李可以請你幫我一起搬嗎？」.
- [ ] **m-022** `content/grammar/n4/lesson-15.json › n4-g-102 › formation`
  - Problem: The note in the formation field reads "N・な形容詞 は だ を付けない": the stray spaces and the bare だ make it read like a broken sentence.
  - Fix: Change "（N・な形容詞 は だ を付けない：雨かな、静かかな）" to "（N・な形容詞は「だ」を付けない：雨かな、静かかな）".
- [ ] **m-023** `content/grammar/n4/lesson-16.json › n4-g-110 › examples[3].en`
  - Problem: The Japanese addresses 先生 and the Chinese says 老師, but the English says "Excuse me, sir,", which loses the teacher relationship.
  - Fix: Change "Excuse me, sir, I have a small favour to ask. Is now a good time?" to "Excuse me, teacher, I have a small favour to ask. Is now a good time?".
### Grammar points · N3

- [ ] **m-024** `content/grammar/n3/lesson-03.json › n3-g-021 › examples[3]`
  - Problem: Second opinion: 明日雨だって、行くんでしょ？ is ambiguous. Read naturally it is also the hearsay 'they say it will rain tomorrow, you're still going, right?'. The 'even if' reading the translations give is not forced, and this is the very point learners confuse (the notes themselves warn about だって).
  - Fix: Change ja to 「たとえ明日雨だって、行くんでしょ？」 and furigana to 「たとえ{明日|あした}{雨|あめ}だって、{行|い}くんでしょ？」; en and zhHant stay as they are.
- [ ] **m-025** `content/grammar/n3/lesson-01.json › n3-g-007 › examples[2].zhHant`
  - Problem: 「自己的國家」 is translated as 「祖國」 and the sentence is stiff: 「去留學之後，我才發現自己對祖國其實不太了解。」. 祖國 is heavy and patriotic in tone, and the Japanese is a neutral 自分の国.
  - Fix: Replace with 「去留學之後，我才發現自己其實不太了解自己的國家。」
- [ ] **m-026** `content/grammar/n3/lesson-04.json › n3-g-028 › examples[0].zhHant`
  - Problem: 「我趁著上大學，開始一個人生活。」 uses 趁著, which means taking advantage of an opportunity. The Japanese says university entrance was the trigger that started a new life, with no sense of seizing a chance.
  - Fix: Change to 「我從上大學開始，過起了一個人的生活。」
- [ ] **m-027** `content/grammar/n3/lesson-06.json › n3-g-039 › examples[3].ja / furigana`
  - Problem: 「晴れの天気が続いています」 is redundant, because 晴れ already means the weather. A native speaker would say 晴れが続いています.
  - Fix: ja: change 「大阪では晴れの天気が続いています」 to 「大阪では晴れが続いています」. furigana: change 「{晴|は}れの{天気|てんき}が{続|つづ}いています」 to 「{晴|は}れが{続|つづ}いています」. Update zhHant to 「東京正在下雨；另一方面，大阪則持續晴天。」 and en to "Meanwhile, in Osaka it stays sunny."
- [ ] **m-028** `content/grammar/n3/lesson-06.json › n3-g-041 › order[0]`
  - Problem: Second opinion: the order 成績が／よく／勉強する／わりには gives 「弟は成績がよく勉強するわりには上がらない。」, which can pass as correct Japanese, because 成績が may precede the わりには clause. Read without a comma, it also invites the misreading 成績が良く.
  - Fix: Fix 成績が in the prefix: prefix "{弟|おとうと}は{成績|せいせき}が、", pieces ["よく", "{勉強|べんきょう}する", "わりには", "{上|あ}がらない"], suffix "。".
- [ ] **m-029** `content/grammar/n3/lesson-08.json › n3-g-052 › fill[0].en`
  - Problem: "Kyoto means temples, right?" reads like a definition (the とは use), but the pattern is 'speaking of'; it also does not match 説到京都 in the Chinese.
  - Fix: Change "Kyoto means temples, right? Did you visit any?" to "Speaking of Kyoto, it's temples, isn't it? Did you visit any?"
- [ ] **m-030** `content/grammar/n3/lesson-08.json › n3-g-055 › explanation`
  - Problem: The explanation says that other particles "stay in front" of など／なんか (私になんか), but the point's own notes (私などにはできません), example order exercise (私などには) and fill (私なんかに) put the particle after it. With に, で, と, etc. both orders occur, so the rule is stated too narrowly.
  - Fix: In en change "other particles stay in front (私になんかできない)" to "other particles can come before or after it (私になんかできない, 私などにはできません)"; in zhHant change 「其他助詞則留在前面（「私になんかできない」）」 to 「其他助詞可以放在前面或後面（「私になんかできない」「私などにはできません」）」.
- [ ] **m-031** `content/grammar/n3/lesson-13.json › n3-g-085 › fill[0].options[0]`
  - Problem: Second opinion: the distractor 計算して直しました gives 計算が間違っていたので、計算して直しました, which can be read as 'I calculated and corrected it', a grammatical and half-sensible sentence, so the item is not as clear-cut as the other distractors.
  - Fix: Replace the option {計算|けいさん}して with a clearly wrong form, for example {計算|けいさん}できて (answer index stays 2).
- [ ] **m-032** `content/grammar/n3/lesson-14.json › n3-g-092 › formation`
  - Problem: Second opinion: the formation 'い形容詞（〜い）／な形容詞（〜な）+ げ' can be read as attaching げ to the full adjective form, but the stem is used (寂しい → 寂しげ, 不安な → 不安げ); the explanation says to drop い/な.
  - Fix: Change the formation to 'い形容詞（いを取る）／な形容詞（なを取る）+ げ（だ／な N／に V）'.
- [ ] **m-033** `content/grammar/n3/lesson-14.json › n3-g-096 › formation`
  - Problem: Second opinion: 'い形容詞（〜い）+ っぽい' suggests the full い-adjective is kept, but the い is dropped (安い → 安っぽい, 黒い → 黒っぽい).
  - Fix: Change 'い形容詞（〜い）+ っぽい' to 'い形容詞（いを取る）+ っぽい'.
- [ ] **m-034** `content/grammar/n3/lesson-17.json › n3-g-113 › order[0]`
  - Problem: Second opinion: the pieces 「{心配|しんぱい}で」 and 「{仕事|しごと}{中|ちゅう}も」 might be swapped: 子どもが熱を出して、心配で仕事中も仕方がありませんでした. This is understandable, but it splits the tight unit 心配で仕方がありません, so it is at most a weaker, unnatural second order.
  - Fix: Optional: make the first piece unambiguous by moving 仕事中も into the prefix, e.g. prefix 「{子|こ}どもが{熱|ねつ}を{出|だ}して、{仕事|しごと}{中|ちゅう}も」 with pieces ["{心配|しんぱい}で", "{仕方|しかた}が", "あり", "ませんでした"]; otherwise leave as is.
### Grammar points · N2

- [ ] **m-035** `content/grammar/n2/lesson-01.json › n2-g-006 › examples[2].furigana`
  - Problem: In 電車のドアが開くか開かないかのうちに the verb is intransitive ドアが開く (the doors open), read あく／あかない, but the furigana gives {開|ひら}くか{開|ひら}かない (ひらく), which is the wrong reading for a door opening.
  - Fix: Change {電車|でんしゃ}のドアが{開|ひら}くか{開|ひら}かないかのうちに to {電車|でんしゃ}のドアが{開|あ}くか{開|あ}かないかのうちに.
- [ ] **m-036** `content/grammar/n2/lesson-03.json › n2-g-019 › examples[3]`
  - Problem: Second opinion: 雨が降らない限り、明日のバーベキューは予定どおりですか。 asks a question whose condition is already the obvious answer, so the 'Unless it rains, is it going ahead?' question sounds unnatural for ない限り.
  - Fix: Change ja to 雨が降らない限り、明日のバーベキューは予定どおりですよね。 (furigana: {雨|あめ}が{降|ふ}らない{限|かぎ}り、{明日|あした}のバーベキューは{予定|よてい}どおりですよね。), en to "Unless it rains, tomorrow's barbecue is going ahead as planned, right?", zhHant to "只要不下雨，明天的烤肉就照原定計畫進行，對吧？"
- [ ] **m-037** `content/grammar/n2/lesson-03.json › n2-g-022 › examples[2].zhHant`
  - Problem: "遇到不愉快的事的日子" stacks two 的 and reads clumsily.
  - Fix: Change zhHant to "不愉快的事發生的日子，聽喜歡的音樂最好了。"
- [ ] **m-038** `content/grammar/n2/lesson-03.json › n2-g-024 › examples[0].zhHant`
  - Problem: "他不但約好的時間遲到" is ungrammatical word order in Chinese (missing 在 / awkward noun phrase).
  - Fix: Change zhHant to "他不但約會遲到，甚至連道歉都沒有。"
- [ ] **m-039** `content/grammar/n2/lesson-05.json › n2-g-039 › order[0]`
  - Problem: Second opinion: the order 一人で｜やる｜となると｜全部｜不安に (全部 moved after となると) also gives a grammatical sentence, 「いよいよ明日から一人でやるとなると全部不安になってきた。」 (everything feels worrying), although it does not match the translation. 全部 is a freely movable chunk.
  - Fix: Put 全部 in the fixed text: prefix "いよいよ{明日|あした}から{一人|ひとり}で{全部|ぜんぶ}", pieces ["やる", "となると", "{不安|ふあん}に", "なって"], suffix "きた。".
- [ ] **m-040** `content/grammar/n2/lesson-07.json › n2-g-048 › order[0]`
  - Problem: Second opinion: moving 家族との in front of 仕事に gives 父は家族との仕事に熱心なあまり、時間を大切にしませんでした, which is grammatical (devoted to work done with family), so the order is not strictly unique.
  - Fix: Change prefix "{父|ちち}は" to "{父|ちち}は{仕事|しごと}に", pieces to ["{熱心|ねっしん}な", "あまり", "{家族|かぞく}との", "{時間|じかん}を"], and suffix to "{大切|たいせつ}にしませんでした。" (en and zhHant unchanged).
- [ ] **m-041** `content/grammar/n2/lesson-07.json › n2-g-052 › fill[0].zhHant`
  - Problem: 「就因為只看價格便宜就買了舊車」 repeats 就 and reads clumsily.
  - Fix: Change 就因為只看價格便宜就買了舊車，結果修理花了好幾十萬日圓。 to 就因為只看價格便宜而買了舊車，結果修理花了好幾十萬日圓。
- [ ] **m-042** `content/grammar/n2/lesson-07.json › n2-g-055 › examples[2].zhHant`
  - Problem: 「他到底在美國住了十年」 reads like a question in Taiwan Mandarin; the nuance 'after all, having lived there ten years' is not conveyed.
  - Fix: Change 他到底在美國住了十年，英文發音非常漂亮。 to 他畢竟在美國住了十年，英文發音非常漂亮。
- [ ] **m-043** `content/grammar/n2/lesson-09.json › n2-g-070 › order[0]`
  - Problem: Second opinion: the adverbial piece 「昼まで」 can also be put first, giving 「兄弟はみんな朝が苦手で、昼まで一番下の弟に至っては寝ています。」, which is grammatical although slightly awkward, so the order may not be unique.
  - Fix: Make 「昼まで」 part of the fixed text so it cannot move: prefix 「{兄弟|きょうだい}はみんな{朝|あさ}が{苦手|にがて}で、」 and suffix 「{昼|ひる}まで{寝|ね}ています。」, with pieces 「{一番|いちばん}」「{下|した}の」「{弟|おとうと}」「に{至|いた}っては」.
- [ ] **m-044** `content/grammar/n2/lesson-09.json › n2-g-065 › fill[1].zhHant`
  - Problem: 「部下」 is a Japanese word form; in Taiwan Mandarin the usual word is 下屬／部屬. The translation 「從來沒有把部下的話聽完過」 would be reworded by an editor.
  - Fix: Change 「說到我們課長啊，從來沒有把部下的話聽完過。」 to 「說到我們課長啊，從來沒有把下屬的話聽完過。」
- [ ] **m-045** `content/grammar/n2/lesson-10.json › n2-g-071 › examples[3].zhHant`
  - Problem: The Japanese 「何かデータに基づいているんですか」 is a yes/no question ('is it based on some data?'), but 「是根據什麼數據提出的嗎？」 reads as a wh-question and mixes 什麼 with 嗎.
  - Fix: Change 「那個意見是根據什麼數據提出的嗎？」 to 「那個意見有根據任何數據嗎？」
- [ ] **m-046** `content/grammar/n2/lesson-10.json › n2-g-078 › fill[1].zhHant`
  - Problem: 「不能出賽下一場比賽」 is redundant (出賽 and 比賽) and clumsy.
  - Fix: Change 「做出違反規則行為的選手，不能出賽下一場比賽。」 to 「做出違反規則行為的選手，不能參加下一場比賽。」
- [ ] **m-047** `content/grammar/n2/lesson-10.json › n2-g-078 › order[0]`
  - Problem: 「多くの予想に反するものだった」 means 'many predictions', but the translation says 'most people's predictions'; a teacher would say 多くの人の予想.
  - Fix: Change the first piece 「{多|おお}くの」 to 「{多|おお}くの{人|ひと}の」.
- [ ] **m-048** `content/grammar/n2/lesson-11.json › n2-g-079 › fill[1]`
  - Problem: Second opinion: the distractor 「天候にもかかわらず予定どおり行います」 is read by some speakers as 'despite the weather' and is grammatical, though 天候 alone is not a specific bad situation, so it is unnatural (normally 悪天候にもかかわらず).
  - Fix: Make the fixed situation explicit so that にもかかわらず is clearly wrong or clearly right, e.g. change ja to 「明日の説明会は、雨が降る降らない（　）予定どおり行います。」 with options にかかわらず／にもかかわらず／に反して／をこめて, or keep as is if the owner accepts the risk.
- [ ] **m-049** `content/grammar/n2/lesson-11.json › n2-g-081 › formation`
  - Problem: The formation lists only N and V普通形 + の, but the order exercise uses 「夜中なのもかまわず」 (noun/な-adjective + なの), which the formation does not show.
  - Fix: Change 「N + もかまわず；V普通形 + の + もかまわず」 to 「N + もかまわず；V普通形／い形容詞 + の + もかまわず；N／な形容詞 + なの + もかまわず」.
- [ ] **m-050** `content/grammar/n2/lesson-11.json › n2-g-083 › examples[0].en`
  - Problem: 'Answering the fans' support' is not natural English; you respond to or live up to support.
  - Fix: Change 'Answering the fans' support, the players gave everything they had right to the end.' to 'In response to the fans' support, the players gave everything they had right to the end.'
- [ ] **m-051** `content/grammar/n2/lesson-12.json › n2-g-085 › formation`
  - Problem: Second opinion: the formation says 「グループ2はVない形 + まい も可」, but a Group 2 verb with the ない-form would be 食べない + まい, which is wrong. The explanation correctly says the る is dropped (食べまい), so the label is misleading.
  - Fix: Change 「グループ2はVない形 + まい も可」 to 「グループ2はV語幹（る を取る）+ まい も可」.
- [ ] **m-052** `content/grammar/n2/lesson-13.json › n2-g-090 › formation`
  - Problem: The formation lists only 「N + にほかならない；〜から + にほかならない」, but example 3 uses 捨てることにほかならない (a verb + こと), a very common pattern that the formation does not show.
  - Fix: Change the formation to 「N + にほかならない；V普通形 + ことにほかならない；〜から + にほかならない」.
- [ ] **m-053** `content/grammar/n2/lesson-14.json › n2-g-101 › order[0]`
  - Problem: Second opinion: the adverb 何度 is movable, so the order 恋しく｜何度｜思った｜ことか (…母の料理を恋しく何度思ったことか) is also grammatical, though less natural.
  - Fix: Move 何度 into the prefix so it cannot be reordered: prefix "{一人|ひとり}{暮|ぐ}らしを{始|はじ}めてから、{母|はは}の{料理|りょうり}を{何度|なんど}", pieces ["{恋|こい}しく", "{思|おも}った", "こと", "か"] with suffix "。" (or accept the weak ambiguity).
- [ ] **m-054** `content/grammar/n2/lesson-14.json › n2-g-099 › examples[1].zhHant`
  - Problem: 「擠滿員電車」is a calque of 満員電車 and is not natural Taiwan Mandarin.
  - Fix: Change 「每天花一個小時擠滿員電車通勤」to「每天花一個小時擠客滿的電車通勤」or better「每天花一個小時擠在滿載的電車裡通勤」.
- [ ] **m-055** `content/grammar/n2/lesson-16.json › n2-g-116 › formation`
  - Problem: "Vます形（ますを取る）+ たいものだ" is an odd, unclear way to say the ます-stem.
  - Fix: Change "Vます形（ますを取る）+ たいものだ／…" to "Vます形（ます）+ たいものだ／…" or simply "Vます形 + たいものだ／Vて形・Vないで + ほしいものだ".
- [ ] **m-056** `content/grammar/n2/lesson-17.json › n2-g-124 › examples[0].zhHant`
  - Problem: "火災原因推測是香菸的火" is word-for-word translationese (たばこの火); a Taiwanese editor would write 菸蒂 as the explanation text does.
  - Fix: Change "根據警方的說法，火災原因推測是香菸的火。" to "根據警方的說法，火災原因研判是菸蒂引起的。"
- [ ] **m-057** `content/grammar/n2/lesson-17.json › n2-g-127 › fill[0].en`
  - Problem: "Please send any inquiries by email or telephone." - one does not send an inquiry by telephone.
  - Fix: Change to "Please make any inquiries by email or telephone."
- [ ] **m-058** `content/grammar/n2/lesson-18.json › n2-g-131 › explanation.en / explanation.zhHant`
  - Problem: あげくの果てに is glossed 'and on top of all that', which is not its meaning; it means 'in the end, finally' (with a bad outcome), a stronger あげく. The Chinese 到最後甚至還… is closer but also adds 'even'.
  - Fix: Change 'あげくの果てに ('and on top of all that')' to 'あげくの果てに ('in the very end, finally (and worse)')'; in zhHant change （到最後甚至還…） to （到最後落得…）.
- [ ] **m-059** `content/grammar/n2/lesson-18.json › n2-g-136 › order[0]`
  - Problem: Second opinion: むしろ｜才能｜より｜努力の｜結果だと言える is also acceptable Japanese (彼の成功は、むしろ才能より努力の結果だと言える), so the order may not be unique.
  - Fix: Change prefix to {彼|かれ}の{成功|せいこう}は、{才能|さいのう}, pieces to [より, むしろ, {努力|どりょく}の, {結果|けっか}], suffix to だと{言|い}える。
### Grammar points · N1

- [ ] **m-060** `content/grammar/n1/lesson-01.json › n1-g-007 › order[0]`
  - Problem: Second opinion: the adverb piece 何時間でも is freely movable. The order 何時間でも / ゲームを / 始めた / が最後 gives 「彼は何時間でもゲームを始めたが最後、画面から離れない。」, which some native speakers would accept, although 何時間でも then sits next to 始めた and reads less naturally.
  - Fix: Remove the movable piece, for example put 何時間でも into the prefix: prefix 「{彼|かれ}は{何時間|なんじかん}でも」, pieces ["ゲームを", "{始|はじ}めた", "が{最後|さいご}", "{画面|がめん}から"], suffix 「{離|はな}れない。」.
- [ ] **m-061** `content/grammar/n1/lesson-01.json › n1-g-003 › examples[1].zhHant`
  - Problem: The quoted speech uses 『 』 as the outer quotation marks (『發生什麼事了？』). Taiwan Mandarin uses 「 」 for ordinary quotations, and 『 』 only for a quote inside a quote.
  - Fix: Change 「媽媽一看到我的臉，就擔心地問：『發生什麼事了？』」 to 「媽媽一看到我的臉，就擔心地問：「發生什麼事了？」」.
- [ ] **m-062** `content/grammar/n1/lesson-03.json › n1-g-024 › fill[1].options[3]`
  - Problem: Second opinion: the distractor 走ろう (走ろうとて) is an older literary form (〜(よ)うとて, 'even if one tried to …') that some native readers accept in 今から駅まで走ろうとて、…間に合わないだろう, so it may be read as a second correct answer next to 走ったとて.
  - Fix: Replace the option {走|はし}ろう with a clearly wrong one, e.g. "{走|はし}らない".
- [ ] **m-063** `content/grammar/n1/lesson-04.json › n1-g-031 › fill[1].options[0]`
  - Problem: Second opinion: とどまらなく is the ない-form's 連用形, so 環境保護にとどまらなく、地域経済の活性化にもつながっている is not strictly ungrammatical as a clause link; a few readers may judge it acceptable next to とどまらず.
  - Fix: Replace the option とどまらなく with a clearly wrong form, e.g. change とどまらなく to "とどまった".
- [ ] **m-064** `content/grammar/n1/lesson-03.json › n1-g-018 › notes.en and notes.zhHant`
  - Problem: The note says はおろか and どころか both 'escalate a negative point'. どころか does not: n1-g-017 itself correctly says どころか can flip an expectation (安いどころか高い) and it also works with positive sentences (喜ぶどころか怒った is negative, but 嬉しいどころか大喜びだ is positive).
  - Fix: In notes.en change 'Unlike はおろか and どころか, which escalate a negative point,' to 'Unlike はおろか, which escalates a negative point, and どころか, which denies or reverses an expectation,'. In notes.zhHant change '和用來加強負面情況的「はおろか」「どころか」不同' to '和用來加強負面情況的「はおろか」、以及用來推翻預期的「どころか」不同'.
- [ ] **m-065** `content/grammar/n1/lesson-03.json › n1-g-020 › examples[3].zhHant`
  - Problem: 「此處以後」is unnatural Taiwan Mandarin for ここから先は (a spatial 'beyond this point').
  - Fix: Change 「此處以後，任何人一律禁止進入。」 to 「從此處起，任何人一律禁止進入。」
- [ ] **m-066** `content/grammar/n1/lesson-05.json › n1-g-033 › notes.en / notes.zhHant`
  - Problem: The notes say とあって is in the 'next lesson' / 「下一課」, but とあって (n1-g-049) is in lesson 7, while the next lesson after lesson 5 is lesson 6.
  - Fix: In notes.en change 'with とあって (next lesson)' to 'with とあって (a later lesson)'; in notes.zhHant change 「不要和下一課的「とあって」混淆」 to 「不要和之後會學的「とあって」混淆」.
- [ ] **m-067** `content/grammar/n1/lesson-06.json › n1-g-046 › fill[0].options[3]`
  - Problem: Second opinion: the distractor 「{来|き}まいと」 shows the reading きまい, but the lesson's own formation gives the まい forms of 来る as 来るまい・こまい, so きまい is shown to learners as a form the lesson does not teach.
  - Fix: Change 「{来|き}まいと」 to 「{来|こ}まいと」 (the option stays wrong because the sentence needs が, not と).
- [ ] **m-068** `content/grammar/n1/lesson-08.json › n1-g-062 › examples[1].zhHant`
  - Problem: 十分とは言えない means 'cannot be called sufficient', but 「還稱不上完美」 turns it into 'perfect', which is stronger than the Japanese.
  - Fix: Change 「也許還稱不上完美，但我自認已經盡了自己最大的努力。」 to 「也許還不夠充分，但我自認已經盡了自己最大的努力。」
- [ ] **m-069** `content/grammar/n1/lesson-09.json › n1-g-071 › order[0]`
  - Problem: Second opinion: 相手を is a freely movable phrase, so the order 相手を / 言い / よう / によっては (同じ内容でも相手を言いようによっては怒らせてしまう) is also grammatical by scrambling, although 相手を言い… is a garden-path reading.
  - Fix: Move 相手を into the prefix and use 怒らせて as the fourth piece: prefix "{同|おな}じ{内容|ないよう}でも{相手|あいて}を", pieces ["{言|い}い", "よう", "によっては", "{怒|おこ}らせて"], suffix "しまう。".
- [ ] **m-070** `content/grammar/n1/lesson-14.json › n1-g-105 › examples[3].zhHant`
  - Problem: "放不下得很難看" is ungrammatical, word-by-word Chinese for 未練がましい; an editor would rewrite it.
  - Fix: Change "每天都忍不住偷看前任的社群網站，連我自己都覺得放不下得很難看。" to "每天都忍不住偷看前任的社群網站，連我自己都覺得這樣依依不捨、拖泥帶水的很難看。"
- [ ] **m-071** `content/grammar/n1/lesson-13.json › n1-g-101 › examples[0].zhHant`
  - Problem: "大聲說話" renders 声を荒らげる (raise one's voice in anger) as merely speaking loudly, losing the anger that makes the sentence work (よほど腹に据えかねた).
  - Fix: Change "竟然會在會議上大聲說話" to "竟然會在會議上厲聲斥責".
- [ ] **m-072** `content/grammar/n1/lesson-14.json › n1-g-109 › fill[0].options[3]`
  - Problem: Second opinion: the distractor なる gives 弁護士ともなる人が, which is marginally attested (the ともなる of ともなると/ともなれば, 'someone who reaches the rank of lawyer') and might be read as sensible by a strong learner.
  - Fix: Replace the option "なる" with "なり" (弁護士ともなり人が is clearly ungrammatical).
- [ ] **m-073** `content/grammar/n1/lesson-16.json › n1-g-124 › order[0]`
  - Problem: The order exercise allows a second grammatical order. With prefix 専門家による調査 and pieces 結果を / 受けて / 工事の / 計画が, the order 工事の / 結果を / 受けて / 計画が gives 「専門家による調査工事の結果を受けて計画が見直されることになった。」 (調査工事 read as a compound), which is also parseable Japanese. A learner who picks it is marked wrong.
  - Fix: Replace the piece {工事|こうじ}の with {現行|げんこう}の, so the pieces are ["{結果|けっか}を", "{受|う}けて", "{現行|げんこう}の", "{計画|けいかく}が"]. Change en to "Following the results of an expert survey, the current plan is to be reviewed." and zhHant to "因應專家的調查結果，現行計畫將重新檢討。"
### Topic pages · N5

- [ ] **m-074** `content/topics/ending-particles/n5.json › n5-q-ending-particles-07 › options[3]`
  - Problem: Second opinion: the distractor わ gives 月曜日は休みですわ, which is a possible (if dated, feminine) sentence, so a learner who knows ですわ from dramas could consider it acceptable next to よ.
  - Fix: Change the options ["よ", "ね", "か", "わ"] to ["よ", "ね", "か", "ぞ"].
- [ ] **m-075** `content/topics/keigo/n5.json › family-words › blocks[3].items[1]`
  - Problem: The Japanese 鈴木さんのお姉さんは学生ですか。 asks about Suzuki-san's older sister (someone else's family, spoken about to a third person), but the English and Chinese turn it into a question addressed to Suzuki-san: "Is your older sister a student, Suzuki-san?" / 「鈴木小姐，你姊姊是學生嗎？」. The translation changes the meaning.
  - Fix: Change en to "Is Suzuki-san's older sister a student?" and zhHant to "鈴木小姐的姊姊是學生嗎？".
- [ ] **m-076** `content/topics/kosoado/n5.json › kochira-kocchi › blocks[3].items[0]`
  - Problem: The English translates 山田先生 as "Professor Yamada", while the zhHant says 山田老師 and the keigo page teaches 先生 as teacher or doctor, not Professor.
  - Fix: Change en "This is Professor Yamada." to "This is Yamada-sensei.".
- [ ] **m-077** `content/topics/kosoado/n5.json › kochira-kocchi › blocks[3].items[2]`
  - Problem: Second opinion: お国はどちらですか can mean country or hometown (JMdict: your native country; your hometown), but the translation fixes it to country only: "Which country are you from?" / 「請問您是哪一國人？」.
  - Fix: Change en to "Where are you from?" and zhHant to "請問您是哪裡人？".
- [ ] **m-078** `content/topics/kosoado/n5.json › sou-desu › quiz › n5-q-kosoado-12 › explain`
  - Problem: Second opinion: the explanation says そうです "only answers noun + ですか questions" and the section says it does not work after a verb. In real speech はい、そうです is also heard after a verb question that confirms something, so the claim is too absolute (the answer key itself is right).
  - Fix: Change en "そうです only answers noun + ですか questions." to "そうです is for noun + ですか questions; after a verb question, repeating the verb is the natural answer." and zhHant "「そうです」只能回答『名詞＋「ですか」』的問句。" to "「そうです」用來回答『名詞＋「ですか」』的問句；動詞的問句，自然的回答是重複那個動詞。".
- [ ] **m-079** `content/topics/particles/n5.json › ni-uses › blocks[2].text`
  - Problem: {毎日|まいにち} is listed among the "words that count from today" (zhHant: 以今天為基準的詞). 毎日 is a frequency word and does not count from today; with this wording a learner cannot tell why 毎日, 毎週 or 毎朝 take no に.
  - Fix: en: change "Words that count from today, such as {今日|きょう}, {明日|あした}, {来週|らいしゅう}, {毎日|まいにち} and {今|いま}, do not take に." to "Words that count from today, such as {今日|きょう}, {明日|あした}, {来週|らいしゅう} and {今|いま}, and words for \"every …\" such as {毎日|まいにち}, do not take に." zhHant: change "以今天為基準的詞，例如「{今日|きょう}」「{明日|あした}」「{来週|らいしゅう}」「{毎日|まいにち}」「{今|いま}」，後面不加「に」。" to "以今天為基準的詞，例如「{今日|きょう}」「{明日|あした}」「{来週|らいしゅう}」「{今|いま}」，以及「{毎日|まいにち}」這類表示『每……』的詞，後面不加「に」。"
- [ ] **m-080** `content/topics/pronunciation/n5.json › pitch-accent › blocks[1].rows[3][1]`
  - Problem: The shape of the 尾高 pattern is given as "high to the end; the particle is low" (一直高到最後一拍，後面的助詞變低), which leaves out the low first beat: {花|はな}が is low-high-low. Next to the flat row ("low, then high; …") it reads as if a tail-accent word started high.
  - Fix: en: change "high to the end; the particle is low" to "rises and stays high to the end; the particle is low". zhHant: change "一直高到最後一拍，後面的助詞變低" to "先升高，一直高到最後一拍，後面的助詞變低".
- [ ] **m-081** `content/topics/particles/n5.json › ka-or › blocks[1].items[1].zhHant`
  - Problem: ペンか{鉛筆|えんぴつ}で{書|か}いてください is translated "請用筆或鉛筆寫。" In Chinese 筆 already includes 鉛筆, so "筆或鉛筆" is not a real choice between two things and reads oddly.
  - Fix: Change "請用筆或鉛筆寫。" to "請用原子筆或鉛筆寫。"
- [ ] **m-082** `content/topics/pronunciation/n5.json › small-tsu › blocks[0].text.zhHant`
  - Problem: English says "in Japanese words" as opposed to loanwords, but the Chinese says "在日語固有的詞裡". 日語固有的詞 means native words (和語) only, which leaves out the Sino-Japanese words used as examples on this very page (がっこう, ざっし, さっか).
  - Fix: Change "在日語固有的詞裡，它出現在 k、s、t、p 的音前面" to "在外來語以外的詞裡，它出現在 k、s、t、p 的音前面".
- [ ] **m-083** `content/topics/particles/n5.json › wo-object › title.en`
  - Problem: The English title "を: the object, and the place you move through" leaves out the place you leave, which the section teaches ({家|いえ}を{出|で}ます, {電車|でんしゃ}を{降|お}ります) and the Chinese title includes (經過或離開的地方).
  - Fix: Change the en title "を: the object, and the place you move through" to "を: the object, and the place you move through or leave".
- [ ] **m-084** `content/topics/proverbs/n5.json › time-sayings › blocks[2].items[0].ja`
  - Problem: The example 時は金なりです adds です after なり, but the page itself teaches that なり means です, so the sentence says です twice.
  - Fix: Change {時|とき}は{金|かね}なりです。{早|はや}く{始|はじ}めましょう。 to {時|とき}は{金|かね}なりと{言|い}います。{早|はや}く{始|はじ}めましょう。 (en: "As the saying goes, time is money. Let's get started."; zhHant: "俗話說時間就是金錢。我們快點開始吧。")
- [ ] **m-085** `content/topics/transitivity/n5.json › n5-q-transitivity-08 › explain`
  - Problem: The explanation repeats the over-general rule "A request asks someone to act, so it needs the transitive verb with を" (請別人做事，要用他動詞加「を」). Requests with intransitive verbs exist (入ってください); here the transitive verb is needed because the request is about the window, 窓を.
  - Fix: explain.en: change "A request asks someone to act, so it needs the transitive verb with を: {閉|し}めてください." to "You are asking someone to do something to the window ({窓|まど}を), so the verb must be transitive: {閉|し}めてください." explain.zhHant: change "請別人做事，要用他動詞加「を」：「{閉|し}めてください」。" to "這是請對方對窗戶做動作（「{窓|まど}を」），所以要用他動詞：「{閉|し}めてください」。"
- [ ] **m-086** `content/topics/transitivity/n5.json › n5-q-transitivity-14 › options[2], options[3]`
  - Problem: Same cause as n5-q-transitivity-03: with furigana hidden, the distractors 窓を開いています。 and 窓を開きます。 read as ひらいています／ひらきます and are grammatical sentences (transitive 開く), although the explanation calls them impossible ("{開|あ}く cannot take を"). The keyed answer is still the only one that describes the state, so this is not a second right answer.
  - Fix: Write the two あく distractors in kana: change options[2] "{窓|まど}を{開|あ}いています。" to "{窓|まど}をあいています。" and options[3] "{窓|まど}を{開|あ}きます。" to "{窓|まど}をあきます。"
- [ ] **m-087** `content/topics/transitivity/n5.json › two-kinds › blocks[0].text.zhHant and blocks[2].rows[3][2].zhHant`
  - Problem: The non-past ドアが開きます (English: "The door opens.") is translated 門開了, which is a completed change and is also the translation given for the past ドアが開きました in n5-q-transitivity-02. The page shows the same Chinese for 開きます and 開きました.
  - Fix: blocks[0].text.zhHant: change "「ドアが{開|あ}きます」（門開了）" to "「ドアが{開|あ}きます」（門會打開）". blocks[2].rows[3][2].zhHant: change "門開了。" to "門會打開。"
- [ ] **m-088** `content/topics/transitivity/n5.json › n5-pairs › blocks[1].rows[2][1].zhHant`
  - Problem: つく is glossed （燈、電視）亮起來、開著. 開著 is the continuing state, which the page itself teaches as ついています (電気がついています = 燈開著); つく alone is the change, and the English gloss has only "comes on".
  - Fix: Change "（燈、電視）亮起來、開著" to "（燈、電視）亮起來".
- [ ] **m-089** `content/topics/transitivity/n5.json › n5-pairs › blocks[0].text`
  - Problem: "These pairs are made of N5 words" (下面是由 N5 單字組成的成對動詞) does not match the site's own word lists: つく (n4-v-0543), 始める (n4-v-0211) and 止める (n4-v-0148) are N4 words and are not in src/data/vocab/n5.json. Teaching them here is fine, but the statement is not accurate.
  - Fix: text.en: change "These pairs are made of N5 words." to "These pairs are made of N5 words, plus three partners from the N4 list (つく, {始|はじ}める and {止|と}める)." text.zhHant: change "下面是由 N5 單字組成的成對動詞。" to "下面的成對動詞大多由 N5 單字組成，只有「つく」「{始|はじ}める」「{止|と}める」是 N4 單字。"
### Topic pages · N4

- [ ] **m-090** `content/topics/confusables/n4.json › n4-q-confusables-13 › sections[4].quiz[1]`
  - Problem: Second opinion: option 間 in 母が買い物に行っている（　）、部屋を掃除しておきました can read as acceptable (cleaning lasting while she was out), so the item is not strictly one-answer; only the 〜ておく (done in advance) nuance favours 間に.
  - Fix: Make the action unmistakably a single completed one, e.g. change the sentence to {母|はは}が{買|か}い{物|もの}に{行|い}っている（　）、{手紙|てがみ}を{一通|いっつう}{書|か}いてしまいました。 (translation: While my mother was out shopping, I wrote a letter.) and adjust explain accordingly.
- [ ] **m-091** `content/topics/confusables/n4.json › n4-q-confusables-14 › sections[4].quiz[2].explain.en`
  - Problem: "Read ちゅう, {中|ちゅう} means ..." is a comma splice and reads awkwardly (same wording in the section text time-limits › blocks[2].text.en).
  - Fix: Replace "Read ちゅう, {中|ちゅう} means an activity is going on now" with "When {中|ちゅう} is read ちゅう, it means an activity is going on now"; in blocks[2].text.en replace "Read ちゅう, it means" with "Read as ちゅう, it means" and "Read じゅう, it means" with "Read as じゅう, it means".
- [ ] **m-092** `content/topics/conjunctions/n4.json › reasons-in-speech › sections[3].blocks[0].text`
  - Problem: The model sentence {電車|でんしゃ}が{遅|おく}れたので、{遅|おく}れてしまいました repeats 遅れる with two different subjects and sounds clumsy; a teacher would say 私も.
  - Fix: Change to {電車|でんしゃ}が{遅|おく}れたので、{私|わたし}も{遅|おく}れてしまいました (in both en and zhHant).
- [ ] **m-093** `content/topics/conjunctions/n4.json › n4-q-conjunctions-12 › sections[5].quiz[0].translation.zhHant`
  - Problem: "山田先生" assumes Yamada-san is a man; the Japanese (山田さん) and the English (Yamada-san) do not.
  - Fix: Change 「對了，山田先生搬家搬完了嗎？」 to 「對了，山田搬家搬完了嗎？」.
- [ ] **m-094** `content/topics/confusables/n4.json › meet-see-think › sections[2].blocks[3].items[1].en`
  - Problem: "I saw my grandmother" uses 'see', which is exactly the meaning the lesson assigns to 見る, not 会う.
  - Fix: Change "At the weekend I saw my grandmother for the first time in a while." to "At the weekend I met up with my grandmother for the first time in a while."
- [ ] **m-095** `content/topics/kosoado/n4.json › kou-sou-aa › blocks[0].text.zhHant`
  - Problem: 「そう{思|おも}います」is glossed 『我也這麼想』 but the English says 'I think so' and the Japanese has no 'also' (that is in 私もそう思います).
  - Fix: Change （我也這麼想） to （我這麼想）.
- [ ] **m-096** `content/topics/kosoado/n4.json › n4-q-kosoado-08 › ask`
  - Problem: The friend 'asks how the exam was', but the reply starts with いいえ, which only answers a yes/no question such as 'was it difficult?'.
  - Fix: en: change 'Your friend asks how the exam was.' to 'Your friend asks whether the exam was difficult.' zhHant: change '朋友問你考試考得怎麼樣。' to '朋友問你考試是不是很難。'
- [ ] **m-097** `content/topics/loanwords/n4.json › other-languages › blocks[3].items[1].ja`
  - Problem: The N4 example contains 背負う (N2) with no gloss; the sentence is there to teach ランドセル.
  - Fix: Change {小学生|しょうがくせい}はみんなランドセルを{背負|せお}って{学校|がっこう}へ{行|い}きます。 to {小学生|しょうがくせい}はみんなランドセルを{使|つか}っています。 with en 'Primary school children all use a randoseru.' and zhHant '小學生都使用硬皮書包。'
- [ ] **m-098** `content/topics/onomatopoeia/n4.json › body-and-states › blocks[4].items[5].ja`
  - Problem: Second opinion: 平日 is listed at N2 and is not glossed in this N4 example sentence.
  - Fix: Change {平日|へいじつ}の{昼間|ひるま}は、{電車|でんしゃ}ががらがらです。 to {昼間|ひるま}の{電車|でんしゃ}は、いつもがらがらです。 and the translations to 'In the daytime, the trains are always almost empty.' / '白天的電車總是空蕩蕩的。'
- [ ] **m-099** `content/topics/proverbs/n4.json › animal-sayings › blocks[2].items[0] and n4-q-proverbs-08 (ja, en, zhHant, translation)`
  - Problem: 包丁 (N2 word) appears in an N4 example and quiz sentence with no gloss in the Japanese; only the English/Chinese translation explains it.
  - Fix: Replace {包丁|ほうちょう} with フライパン in the example ({料理|りょうり}をしない{私|わたし}に{高|たか}いフライパンをくれても、…) and in n4-q-proverbs-08 ({高|たか}いフライパンをあげても、…); change 'kitchen knife' to 'frying pan' in en and 菜刀 to 平底鍋 in zhHant of both.
- [ ] **m-100** `content/topics/particles/n4.json › made-madeni › blocks[1].text.zhHant`
  - Problem: English lists 'wait, sleep, study, be closed' but the Chinese says （等、睡、念書、休息）; 'be closed' is not 休息 (to rest), so the two languages differ.
  - Fix: Change （等、睡、念書、休息） to （等、睡、念書、休業）, or change the English '(wait, sleep, study, be closed)' to '(wait, sleep, study, rest)'.
- [ ] **m-101** `content/topics/proverbs/n4.json › shared-with-chinese › blocks[2].items[3].ja`
  - Problem: Second opinion: {地震|じしん}のために reads as 'because of the earthquake' rather than 'in preparation for an earthquake' (en 'in case of an earthquake').
  - Fix: Change {地震|じしん}のために、 to {地震|じしん}が{来|き}たときのために、
- [ ] **m-102** `content/topics/transitivity/n4.json › aru-eru-pairs › sections[0].blocks[2].items[3].zhHant`
  - Problem: Second opinion: "電車票價" is Japanese-flavoured; in Taiwan 電車 is not the usual word for a train or metro fare.
  - Fix: Change "下個月起電車票價要漲了。" to "下個月起車票要漲價了。".
### Topic pages · N3

- [ ] **m-103** `content/topics/confusables/n3.json › n3-q-confusables-06 › explain`
  - Problem: The explanation says わざわざ, せっかく and きっと 'cannot be followed by じゃない like this', but わざわざじゃない is a real phrase (e.g. わざわざじゃないよ、ついでだから). The options fail because of meaning, not grammar.
  - Fix: Replace 'cannot be followed by じゃない like this' with 'do not fit the meaning here (a fall is not a deliberate effort, a chance or a guess)', and the zhHant '都不能這樣接「じゃない」' with '在這裡意思都不合（跌倒不是特地花的工夫、難得的機會或推測）'.
- [ ] **m-104** `content/topics/confusables/n3.json › finally-words › sections[3].blocks[2].text.en`
  - Problem: The Japanese question ends with a half-width '?' ({結局|けっきょく}、どうするんですか?), while the zhHant version uses '？'.
  - Fix: Change 'どうするんですか?' to 'どうするんですか？' in the en text.
- [ ] **m-105** `content/topics/giving-receiving/n3.json › request-ladder › blocks[2] (second table) rows[0] and rows[1], column Politeness zhHant`
  - Problem: 「隨便」for casual register reads as 'careless / anything goes' in Taiwan Mandarin, not as the casual speech style.
  - Fix: Change { "zhHant": "隨便" } to "口語" and "隨便，語氣較委婉" to "口語，語氣較委婉".
- [ ] **m-106** `content/topics/giving-receiving/n3.json › n3-q-giving-receiving-04 › options[2].zhHant`
  - Problem: English "I made the manager go home early" is translated 「我要求店長提早回家」, which means 'I asked', not 'I made/ordered', so it does not match the causative the option stands for.
  - Fix: Change 「我要求店長提早回家。」 to 「我叫店長提早回家。」
- [ ] **m-107** `content/topics/giving-receiving/n3.json › n3-q-giving-receiving-01 › explain`
  - Problem: The explanation says 〜ていただきませんか is not a request because "いただく has to be in the potential", which is too absolute: いただく is used in non-potential forms elsewhere (〜ていただきたい, taught on the same page).
  - Fix: en: replace "〜ていただきませんか is not a request: いただく has to be in the potential, いただけ-." with "〜ていただきませんか is not the standard way to ask a favour; the request form uses the potential, いただけ-." zhHant: replace「「〜ていただきませんか」則不是請求的說法：「いただく」必須用可能形「いただけ-」」with「「〜ていただきませんか」則不是請求的標準說法：請求要用可能形「いただけ-」」.
- [ ] **m-108** `content/topics/giving-receiving/n3.json › n3-q-giving-receiving-14 › explain`
  - Problem: "もらわれて is not a real form" is inaccurate: もらわれる is the regular passive of もらう (e.g. 犬がもらわれていく); it just does not mean receiving a favour.
  - Fix: en: replace "もらわれて is not a real form" with "もらわれて is a passive and does not express receiving a favour". zhHant: replace「「もらわれて」則不是正確的說法」with「「もらわれて」是被動形，不能表示接受別人的幫忙」.
- [ ] **m-109** `content/topics/keigo/n3.json › sasete-itadaku › blocks[3].text`
  - Problem: The rule says "Only {一段|いちだん} verbs and する take させて", but 来る also takes させて ({来|こ}させていただく), so the list is incomplete.
  - Fix: In en change "Only {一段|いちだん} verbs and する take させて." to "Only {一段|いちだん} verbs, する and {来|く}る take させて."; in zhHant change "只有一段動詞和「する」才接「させて」。" to "只有一段動詞、「する」和「{来|く}る」才接「させて」。"
- [ ] **m-110** `content/topics/keigo/n3.json › sasete-itadaku › blocks[1].items[2].zhHant`
  - Problem: "我使用了貴方的這份資料。" 貴方 is not natural written Taiwan Mandarin (it reads like a Japanese 貴方) and the sentence is stiff.
  - Fix: Change "我使用了貴方的這份資料。" to "我使用了您這邊的這份資料。"
- [ ] **m-111** `content/topics/keigo/n3.json › phone-email › blocks[2].lines[2].en`
  - Problem: "Thank you for yours, too." is awkward: "yours" has no clear referent in English for こちらこそ、お世話になっております.
  - Fix: Change "Thank you for yours, too." to "Likewise, thank you for your continued support."
- [ ] **m-112** `content/topics/loanwords/n3.json › more-wasei-eigo › sections[0].blocks[2].items[3].ja`
  - Problem: 優先 is an N1 word used without a gloss in an N3 example sentence (ベビーカー example).
  - Fix: Replace the sentence with {駅|えき}のエレベーターは、ベビーカーを{押|お}している{人|ひと}が{先|さき}に{使|つか}えます。 (en: At the station, people pushing strollers can use the lift first.; zhHant: 在車站，推嬰兒車的人可以先使用電梯。), or keep 優先 and add a gloss in the note.
- [ ] **m-113** `content/topics/loanwords/n3.json › n3-q-loanwords-11 › ask`
  - Problem: Second opinion: the question 'What are you comparing?' is awkward: the learner is not asked about the object of comparison but which pair of words names good and bad points, so the stem does not match the answer options.
  - Fix: Change ask.en to 'You are comparing two apartments and listing the good and bad points of each. Which pair of words do you use for these?' and ask.zhHant to '你在比較兩間公寓，列出各自的好處和壞處。這兩種項目該用哪一組詞來說？'
- [ ] **m-114** `content/topics/onomatopoeia/n3.json › n3-q-onomatopoeia-08 › translation.zhHant`
  - Problem: いとこ has no gender, but the Chinese translation says 表弟 (male younger cousin), which adds information the Japanese does not give; the English 'cousin' is neutral.
  - Fix: Change 「三年沒見的表弟，已經完全長成大人了。」 to 「三年沒見的表親，已經完全長成大人了。」
- [ ] **m-115** `content/topics/particles/n3.json › nado-nanka-nante › sections[2].blocks[3].text`
  - Problem: The closing paragraph says "do not use なんか or なんて for someone else's achievement you want to praise" and in the same sentence gives 一人で行くなんてすごい as a usable praise. Quiz n3-q-particles-07 then teaches なんて + すごい as admiration, so the page contradicts itself and the learner cannot tell what is allowed.
  - Fix: Replace the English with: "Be careful about other people's things. {先生|せんせい}の{意見|いけん}なんか{聞|き}きたくない is openly rude. And when you praise someone else's achievement, なんて can sound as if you had not expected it: say {一人|ひとり}で{行|い}くなんてすごい only when you really are surprised." Replace the zhHant with: "用在別人的事情上要小心。「{先生|せんせい}の{意見|いけん}なんか{聞|き}きたくない」是明顯的不禮貌。稱讚別人的成就時，「なんて」可能讓人覺得你本來沒期待他做得到，所以「{一人|ひとり}で{行|い}くなんてすごい」只在真的很驚訝時才說。"
- [ ] **m-116** `content/topics/proverbs/n3.json › different-picture › sections[1].blocks[1].rows[5][1].zhHant`
  - Problem: ぼたもち is a sweet rice ball coated with red bean paste, but "年糕" in Taiwan means the steamed New Year rice cake (nian gao), so the picture is misleading for a Taiwanese reader.
  - Fix: Change "年糕從架子上掉下來：不勞而獲的好運" to "紅豆麻糬從架子上掉下來：不勞而獲的好運". The English "a rice cake falls off the shelf" may become "a sweet red-bean rice cake falls off the shelf".
- [ ] **m-117** `content/topics/proverbs/n3.json › n3-q-proverbs-13 › sections[5].quiz[0].translation.zhHant`
  - Problem: "正如俗話說的雨後地更堅，吵架之後…" has the quoted proverb run into the sentence with no marks and no pause, so a Taiwanese reader has to re-parse it; the proverb itself is also not explained anywhere on the page.
  - Fix: Change the zhHant translation to "正如俗話所說的『雨後地更堅』（經過風波，關係反而更穩固），吵架之後我們的感情反而比以前更好了。"
- [ ] **m-118** `content/topics/transitivity/n3.json › ending-patterns › blocks[0].text`
  - Problem: "Two rules never fail ... the -aru verb is intransitive" is contradicted a few blocks later by 預かる and 教わる, which end in -aru and take を (transitive).
  - Fix: en: change "Two rules never fail." to "Two rules never fail for true pairs."; zhHant: change "有兩條規則從來不會錯：" to "在真正的自他動詞對中，有兩條規則從來不會錯：".
### Topic pages · N2

- [ ] **m-119** `content/topics/confusables/n2.json › n2-q-confusables-11 › ja / options`
  - Problem: Second opinion: 回答用紙 is also used in real life for exam answer sheets (esp. mark sheets), so the distractor 回答 may be accepted by some learners and teachers; the page itself says only the meaning decides.
  - Fix: Change the stem ja to {数学|すうがく}の{問題集|もんだいしゅう}の（　）を{見|み}て、{答|こた}え{合|あ}わせをした。 and adjust translation to 'I checked my answers against the solutions in the maths workbook.' / 「我對照數學習題本的解答來核對答案。」; keep 解答 as the answer.
- [ ] **m-120** `content/topics/casual/n2.json › n2-q-casual-13 › options`
  - Problem: Second opinion: あとで before 参ります is grammatical and many speakers would accept it, so the item rests on 'fits best' only; the explanation admits it means the same.
  - Fix: Keep the key, but make the ask explicit: change ask.en to 'You are speaking to a customer. Which word is the formal work word?' and ask.zhHant to '你正在跟客人說話。哪個是職場上使用的正式說法？'
- [ ] **m-121** `content/topics/conjunctions/n2.json › side-notes › blocks[0].text.en`
  - Problem: それはそうと is glossed as ("anyway"), but "anyway" suggests returning to a previous topic; それはそうと means "by the way / come to think of it" and starts a new topic, as the text itself says (the same as ところで).
  - Fix: Change ("anyway") to ("by the way") in "それはそうと (\"anyway\") does the same as ところで".
- [ ] **m-122** `content/topics/conjunctions/n2.json › genre-connectives › blocks[4].items[1].ja`
  - Problem: Second opinion: {電気代|でんきだい}の{補助|ほじょ}を{終|お}える sounds unnatural in a news sentence; a subsidy is normally ended with 打ち切る or 終了する.
  - Fix: Change {補助|ほじょ}を{終|お}えると to {補助|ほじょ}を{打|う}ち{切|き}ると.
- [ ] **m-123** `content/topics/loanwords/n2.json › n2-q-loanwords-06 › translation.zhHant`
  - Problem: The zhHant translation does not translate the sentence; it explains the answer ('口語有專門的說法，意思是『最後一刻取消』') and differs from the English translation, which keeps the sentence structure.
  - Fix: Replace with: 在約定前一刻才突然取消，用口語說就叫「ドタキャン」。 (or, with no Japanese in a translation: 在約定前一刻才突然取消，口語有個專門的說法來稱呼這種行為。)
- [ ] **m-124** `content/topics/keigo/n2.json › business-special-verbs › blocks[2].text`
  - Problem: Second opinion: the text says 'For facts and things, use 存じておる' but the verb to use is 存じる and the example itself is 存じております; 存じておる is just the plain ておる form and is not the contrast with 存じ上げる.
  - Fix: Change 'use {存|ぞん}じておる: その{件|けん}は{存|ぞん}じております' to 'use {存|ぞん}じる: その{件|けん}は{存|ぞん}じております' (and 「{存|ぞん}じておる」 to 「{存|ぞん}じる」 in zhHant).
- [ ] **m-125** `content/topics/particles/n2.json › formal-notice-particles › sections[0].blocks[3].text.en`
  - Problem: The text says にて and において do not replace 'the で of a tool', but the table row just above lists にて as 'the medium used (e-mail, a website)' (メールにて), which is a means de. A learner may see a contradiction.
  - Fix: In en change 'not the で of a tool in everyday sentences: write 箸で食べる' to 'not the で of an everyday tool or means such as 箸 (write 箸で食べる; にて is used only for a medium in notices, like メールにて)'; make the zhHant match: 「不是日常句子裡表示工具的「で」」 -> 「不是日常句子裡表示一般工具的「で」（公告裡只有電子郵件、網站這類媒介才用「にて」）」.
- [ ] **m-126** `content/topics/particles/n2.json › particle-before-noun › sections[1].blocks[2].rows[2][3].zhHant`
  - Problem: 「公司來的聯絡」 is translationese; a Taiwanese editor would write the 'from' phrase differently.
  - Fix: Change 「公司來的聯絡」 to 「公司的聯絡」 or 「來自公司的聯絡」.
- [ ] **m-127** `content/topics/particles/n2.json › to-or-ni-partner › sections[3].blocks[3].items[2].zhHant`
  - Problem: 進路 is rendered as 「升學方向」, which narrows it; the English says 'what to do after school' and 進路 also covers jobs after graduation.
  - Fix: Change 「我為了升學方向的事」 to 「我為了畢業後出路的事」.
- [ ] **m-128** `content/topics/proverbs/n2.json › n2-q-proverbs-03 › translation.zhHant`
  - Problem: 先輩 at a company is translated 學長, a campus term in Taiwan; for a workplace senior colleague Taiwanese editors write 前輩.
  - Fix: Change 「今天是學長在公司的最後一天」 to 「今天是前輩在公司的最後一天」.
- [ ] **m-129** `content/topics/proverbs/n2.json › people-and-worth › examples[2].zhHant`
  - Problem: 社長 is left as 社長 in the Taiwan Chinese translation; the usual Taiwan term for a company head is 董事長 or 老闆.
  - Fix: Change 「看到他當上社長後」 to 「看到他當上董事長後」.
- [ ] **m-130** `content/topics/proverbs/n2.json › half-a-proverb › examples[1].zhHant`
  - Problem: Second opinion: 後悔先に立たず (regret never comes first) is rendered 『早知如此，何必當初』, which is a different saying (a lament, 'if I had known') and the sentence introduces the proverb itself with ということわざがあるように.
  - Fix: Change 「俗話說『早知如此，何必當初』，」 to 「俗話說『後悔莫及』，」.
### Topic pages · N1

- [ ] **m-131** `content/topics/confusables/n1.json › systems-and-readiness › sections[2].blocks[2].text.zhHant`
  - Problem: The last sentence is circular: '「捕」就是「捕らえる」（抓住）的「捕」' says nothing, and the second 「捕」 even carries the reading ほ, as if it were the same word.
  - Fix: Replace '「{捕|ほ}」就是「{捕|と}らえる」（抓住）的「{捕|ほ}」。' with '「{捕|ほ}」就是「{捕|と}らえる」（抓住）的漢字。'
- [ ] **m-132** `content/topics/onomatopoeia/n1.json › tone-in-writing › sections[4].blocks[3].text.en`
  - Problem: The English sentence has no verb for its third item: "... and water that wells up without end こんこんと湧く (written 滾々)." It does not parallel the two clauses before it.
  - Fix: Replace "and water that wells up without end こんこんと{湧|わ}く (written {滾々|こんこん})." with "and for water that wells up without end it is こんこんと{湧|わ}く (written {滾々|こんこん})."
- [ ] **m-133** `content/topics/loanwords/n1.json › n1-q-loanwords-01 › translation.zhHant`
  - Problem: "因為違反法令遵循而受到嚴厲批評" is stiff. 法令遵循 is the name of the principle, so "違反法令遵循" reads like translationese for コンプライアンス違反.
  - Fix: Change "那家公司因為違反法令遵循而受到嚴厲批評" to "那家公司因為違反法令遵循規範而受到嚴厲批評".
- [ ] **m-134** `content/topics/loanwords/n1.json › office-wasei-eigo › sections[3].blocks[0].text.en`
  - Problem: Second opinion: "An English speaker would not understand them" is too strong for ホームページ and アフターサービス, which an English speaker does understand. The terms list itself says only that the usage differs.
  - Fix: Change "An English speaker would not understand them" to "An English speaker might not understand them, or would take them differently" (zhHant: "說英語的人可能聽不懂，或會理解成別的意思").
- [ ] **m-135** `content/topics/proverbs/n1.json › kanbun-classics › blocks[1].rows[1]`
  - Problem: Second opinion: the Modern Japanese column gives 「{直|なお}さない」 for 「{正|ただ}さず」, but the saying uses 正す (ただす), and the Chinese gloss 「不整理」 reads oddly for 'not straighten (the hat)'.
  - Fix: Change the modern form to {得|え}られない、{正|ただ}さない and the zhHant meaning '得不到、不整理' to '得不到、不去整理（帽子）'.
- [ ] **m-136** `content/topics/particles/n1.json › classical-survivals › blocks[1].rows[0][2].zhHant and blocks[3].items[0].zhHant`
  - Problem: Second opinion: 「よくぞ」 expresses praise (well done to have managed), but 「竟然能…」 and 「你們竟然還做出了成績」 convey surprise and can sound sarcastic.
  - Fix: In the table change 『竟然能…』 to 『真虧你能…』; in the example change 「在這麼艱困的情況下，你們竟然還做出了成績。」 to 「在這麼艱困的情況下，你們還能做出成績，真是了不起。」
- [ ] **m-137** `content/topics/yojijukugo/n1.json › yoji-chinese-differences › blocks[1].rows[2]`
  - Problem: Second opinion: the table presents 公明正大 as a Japanese variant of the Chinese 『光明正大』, but 公明正大 is also a standard Chinese idiom (same meaning), so "Chinese has 'bright'" overstates the difference.
  - Fix: In rows[2][2] say that Chinese uses both 『光明正大』 and 『公明正大』 and the meaning is the same, or move 公明正大 out of the "different" list.
- [ ] **m-138** `content/topics/yojijukugo/n1.json › yoji-criticism › blocks[2].items[4].zhHant`
  - Problem: 「部下」 is a Japanese word; Taiwan Mandarin says 部屬 or 下屬 ("不管提醒部下多少次").
  - Fix: Change "不管提醒部下多少次" to "不管提醒部屬多少次".
- [ ] **m-139** `content/topics/yojijukugo/n1.json › yoji-writing-traps › blocks[4].items[2].zhHant`
  - Problem: 「部下」 is a Japanese word; Taiwan Mandarin says 部屬 or 下屬 ("怪到部下頭上").
  - Fix: Change "把失敗怪到部下頭上" to "把失敗怪到部屬頭上".
### Reading · N5

- [ ] **m-140** `content/reading/n5/cloze-01.json › n5-cz-001 › text[1] (and translation.en, translation.zhHant)`
  - Problem: The text says 「町はいつも静かで」 (the town is always quiet) and two sentences later 「夏は海に人がたくさん来て、町がにぎやかになります」 (in summer the town becomes lively), so 「いつも」 contradicts the rest of the paragraph.
  - Fix: In text[1] change "{町|まち}はいつも{静|しず}かで、" to "{町|まち}は{静|しず}かで、"; in translation.en change "The town is always quiet" to "The town is quiet"; in translation.zhHant change "小鎮總是很安靜" to "小鎮很安靜".
### Reading · N4

- [ ] **m-141** `content/reading/n4/cloze-01.json › n4-cz-001 › translation.en`
  - Problem: 「何を言っているのか、よくわからなかったからです」 means the writer could not understand well what the customers said; the English "I often didn't understand" turns よく (degree) into a frequency.
  - Fix: Change "and I often didn't understand what they were saying" to "and I couldn't understand well what they were saying".
- [ ] **m-142** `content/reading/n4/passages-01.json › n4-rd-007 › translation.zhHant`
  - Problem: 「結衣畫給我的圖」 renders 絵 as 圖, which sounds like a diagram; a child's drawing is 畫 in Taiwan Mandarin.
  - Fix: Change "結衣畫給我的圖，我貼在書桌前面的牆上了" to "結衣畫給我的畫，我貼在書桌前面的牆上了".
- [ ] **m-143** `content/reading/n4/passages-01.json › n4-rd-006 › glossary[4].meaning.zhHant`
  - Problem: The Chinese gloss for {土|つち} is the single character 「土」, which is not a helpful meaning in this gardening context.
  - Fix: Change the zhHant meaning "土" to "土壤、泥土".
- [ ] **m-144** `content/reading/n4/passages-01.json › n4-rd-010 › translation.zhHant`
  - Problem: 「南市民活動中心」 can be misread as 南市民 (people of the south) plus 活動中心; みなみ市民センター is the citizens' centre of Minami City.
  - Fix: Change "南市民活動中心的秋季課程" to "南市市民中心的秋季課程" (in translation.zhHant and in title.zhHant if it repeats the name).
### Reading · N3

- [ ] **m-145** `content/reading/n3/passages-02.json › n3-rd-014 › translation.zhHant`
  - Problem: 「請在使用日的一週前以前聯絡」 is clumsy (「前」 and 「以前」 are doubled) for 「使用日の1週間前までに」.
  - Fix: Change 「請在使用日的一週前以前聯絡」 to 「請最晚在使用日的一週前聯絡」.
### Reading · N2

- [ ] **m-146** `content/reading/n2/cloze-01.json › n2-cz-002 › blanks[1] (blank 2)`
  - Problem: Second opinion: the distractor しかも can be partly defended in 「必ずしもたくさん話しているわけではない。（２）、自分の話は短めにして…」, since keeping one's own talk short and listening is an added point in the same direction as 'not talking a lot'. The explanation says しかも 'adds a further point in the same direction' without saying why that does not fit here.
  - Fix: In explain.en and explain.zhHant of blank 2, add that the second sentence is not an extra point but the opposite of what people expect (they listen instead of talking), so むしろ is needed. For example, replace 'しかも adds a further point in the same direction' with 'しかも adds a further point in the same direction, but here the sentence contrasts talking with listening'.
- [ ] **m-147** `content/reading/n2/passages-02.json › n2-rd-014 › translation.zhHant`
  - Problem: Second opinion: 物差し is rendered as 「判斷別人的尺」, which reads stiffly in Taiwan Mandarin; 尺 alone is not used for a standard of judgement.
  - Fix: Change 「問題在於把它當成判斷別人的尺。」 to 「問題在於把它當成判斷別人的標準。」
### Reading · N1

- [ ] **m-148** `content/reading/n1/cloze-01.json › n1-cz-001 › translation.zhHant (last sentence)`
  - Problem: The Chinese drops the comparison in 手紙のようなもの (something like a letter) and the 'あ' sense of 宛てた; 「也不是不能說是寫給未來自己的信」 states the books are letters and reads awkwardly.
  - Fix: Change 「排在書架上的未讀之書，也不是不能說是寫給未來自己的信。」 to 「排在書架上的未讀之書，說它們像是寫給未來自己的信，也不為過。」
- [ ] **m-149** `content/reading/n1/passages-02.json › n1-rd-012 › translation.en`
  - Problem: Subject-verb disagreement: 'the first thing my master taught me were the words'.
  - Fix: Change 'the first thing my master taught me were the words' to 'the first thing my master taught me was the words' or, better, 'the first thing my master taught me was this sentence:'.
### Listening · N5

- [ ] **m-150** `content/listening/n5/point-01.json › n5-ls-014 › explain.en`
  - Problem: "{姉|あね} is how you call your own older sister" is not natural English: "how you call" is a learner's calque; English says "what you call".
  - Fix: Change "{姉|あね} is how you call your own older sister" to "{姉|あね} is what you call your own older sister".
- [ ] **m-151** `content/listening/n5/point-01.json › n5-ls-009 › explain.zhHant`
  - Problem: The gloss in 「{重|おも}い」（太重） adds a meaning the word does not have: 重い is "heavy", not "too heavy", and the woman only says ちょっと重いです (translated in the same item as 有點重). Every other gloss in these explanations is a literal translation of the quoted Japanese.
  - Fix: Change "「{重|おも}い」（太重）" to "「{重|おも}い」（重）".
### Listening · N4

- [ ] **m-152** `content/listening/n4/quick-01.json › n4-ls-027 › translation.zhHant / translation.en (option 2)`
  - Problem: Second opinion: option 2 うん、来られそうだね is translated 嗯，看起來他們能來呢 / 'it looks like they can come', but the Japanese has no 'they'. The invented subject makes the distractor look like a different sentence from the Japanese, and the explanation's 'someone else coming' rests on it.
  - Fix: Change the zh line '嗯，看起來他們能來呢。' to '嗯，我看起來能來呢。' and the English '2. Yeah, it looks like they can come.' to '2. Yeah, it looks like I can come.' (the real flaw is that だね sounds like an outside remark and 来る echoes the question instead of 行く).
- [ ] **m-153** `content/listening/n4/utterance-01.json › n4-ls-018 › setup`
  - Problem: 「田中さんから、あとで電話がほしいです。」 is clumsy: 電話がほしい with から is not how a speaker says they want someone to call them back.
  - Fix: Change {田中|たなか}さんから、あとで{電話|でんわ}がほしいです。 to {田中|たなか}さんに、あとで{電話|でんわ}してほしいです。 (ja and furigana).
- [ ] **m-154** `content/listening/n4/utterance-01.json › n4-ls-023 › translation.zhHant (option 2)`
  - Problem: お元気で is translated 祝你一切順利, which means 'good luck' and not 'stay well'; option 1 お大事に is translated 請多保重身體, which is the closer match for お元気で and makes the two options blur.
  - Fix: Change '1. 請多保重身體。' to '1. 請好好休養，早日康復。' and '2. 祝你一切順利。（很久不會見面時說的話）' to '2. 請保重。（很久不會見面時說的話）'.
### Listening · N3

- [ ] **m-155** `content/listening/n3/point-01.json › n3-ls-012 › script[7].ja`
  - Problem: 「部屋の電気が切れたから」: for a burnt-out bulb Japanese speakers say 電球が切れた; 電気が切れる sounds like a power cut.
  - Fix: Change {部屋|へや}の{電気|でんき}が{切|き}れたから to {部屋|へや}の{電球|でんきゅう}が{切|き}れたから.
- [ ] **m-156** `content/listening/n3/summary-01.json › n3-ls-018 › script[7].ja and translation.zhHant`
  - Problem: A teacher at a 日本語学校 tells students to come to the 研究室; 研究室 is a university professor's room, a language-school teacher would say 職員室.
  - Fix: Change {研究室|けんきゅうしつ} to {職員室|しょくいんしつ}, and in zhHant change 「來研究室找我」 to 「來辦公室找我」.
- [ ] **m-157** `content/listening/n3/task-01.json › n3-ls-003 › translation.zhHant`
  - Problem: The topic title is quoted with 『』 (學生：…我想訂為『便利商店的歷史』), but Taiwan Mandarin uses 「」 for ordinary quotation; 『』 is only for a quote inside a quote.
  - Fix: Change 『便利商店的歷史』 to 「便利商店的歷史」.
### Listening · N2

- [ ] **m-158** `content/listening/n2/point-01.json › n2-ls-012 › translation.zhHant`
  - Problem: 「你以為是長度不夠嗎？」 translates 「長さが足りなかったと思ったんですか」 with 「以為」, which suggests a mistaken belief and is stronger than the teacher's neutral question.
  - Fix: Change 「你以為是長度不夠嗎？」 to 「你是覺得長度不夠嗎？」
- [ ] **m-159** `content/listening/n2/quick-01.json › n2-ls-025 › translation.en`
  - Problem: 「Sorry, since you were kind enough to invite me, but I have an exam tomorrow…」 is an incomplete, awkward sentence in English (「since…, but」), and 「really」 is not in the Japanese.
  - Fix: Change 「Man: Sorry, since you were kind enough to invite me, but I have an exam tomorrow, so I really can't go out drinking.」 to 「Man: It was kind of you to invite me, and I'm sorry, but I have an exam tomorrow, so I can't go out drinking.」
- [ ] **m-160** `content/listening/n2/task-01.json › n2-ls-001 › script[6].ja`
  - Problem: A manager talking casually to a subordinate says 「減らさざるを得ない」, a stiff N1 pattern that is rare in this relaxed spoken register.
  - Fix: Change {内容|ないよう}を{減|へ}らさざるを{得|え}ないから to {内容|ないよう}を{減|へ}らすしかないから (ja: 内容を減らさざるを得ないから to 内容を減らすしかないから).
### Listening · N1

- [ ] **m-161** `content/listening/n1/integrated-01.json › n1-ls-035 › translation.zhHant`
  - Problem: 「租個人包廂的話」: 個室 in a shared office is rendered as 包廂, which in Taiwan suggests a restaurant or KTV room, not an office.
  - Fix: Change 「租個人包廂的話」 to 「租獨立辦公室的話」, and 「而且包廂的話，反正印表機也放不進去」 to 「而且獨立辦公室的話，反正印表機也放不進去」.
- [ ] **m-162** `content/listening/n1/integrated-01.json › n1-ls-037 › translation.zhHant`
  - Problem: 「後半週可以在海外分公司接受培訓」: 後半週 is awkward Chinese for 後半の一週間 (the second of the two weeks).
  - Fix: Change 「後半週可以在海外分公司接受培訓」 to 「後半的一個星期可以在海外分公司接受培訓」.
- [ ] **m-163** `content/listening/n1/summary-01.json › n1-ls-017 › translation.en`
  - Problem: "stop going unstaffed" and "go unstaffed even faster" are not natural English for 無人化をやめる／無人化を急ぐ.
  - Fix: Change "I don't mean that we should stop going unstaffed." to "I don't mean that we should stop removing staff."; option 1 "We should go unstaffed even faster to solve the labor shortage." to "We should remove staff even faster to solve the labor shortage."; option 3 "We should stop going unstaffed and bring people back to stations and shops." to "We should stop removing staff and bring people back to stations and shops."
- [ ] **m-164** `content/listening/n1/task-01.json › n1-ls-003 › translation`
  - Problem: The script never says whether the customer (お客さま) is a man or a woman, but the English and zh-Hant translations add 'she/her' and 「她」 throughout.
  - Fix: In en use 'they/their' (e.g. 'They were quite angry that they were kept waiting twenty minutes', 'calling them to apologize', 'Calling them now would be like pouring oil on the fire'); in zhHant use 「對方」 instead of 「她」 (e.g. 「對方說打電話詢問的時候被晾了二十分鐘」, 「想先打電話直接向對方道歉」, 「對方寫說白天要上班不能接電話」, 「反而會讓對方更失望」).
- [ ] **m-165** `content/listening/n1/task-01.json › n1-ls-007 › script[0].ja`
  - Problem: Second opinion: for knee surgery a doctor would normally name the arthroscope (関節鏡), not the general 内視鏡; 内視鏡 sounds like digestive-tract scopes.
  - Fix: Change {内視鏡|ないしきょう} to {関節鏡|かんせつきょう} (furigana and ja), and 'endoscope'/「內視鏡」 in the translations to 'arthroscope'/「關節鏡」.
### Checkpoint and mock-exam items · N5

- [ ] **m-166** `content/checkpoint/n5.json › n5-p-011 › options[1]`
  - Problem: お皿 (皿 is listed at N3 on the site) appears in an N5 distractor with no gloss. It is a very common beginner word, so this is only a remark.
  - Fix: Optional: replace {昨日|きのう}、お{皿|さら}を{洗|あら}いました。 with {昨日|きのう}、{手|て}を{洗|あら}いました。 (also change the matching furigana).
- [ ] **m-167** `content/checkpoint/n5.json › n5-r-002 › paragraphs[0] and questions[1].options[1]`
  - Problem: お弁当 (弁当 is listed at N3 on the site) is used twice in an N5 passage without a gloss. It is a very common beginner word, so this is only a remark.
  - Fix: Optional: replace お{弁当|べんとう} with {昼|ひる}ご{飯|はん} in both places and in the translations (packed lunch -> lunch / 便當 -> 午餐).
- [ ] **m-168** `content/checkpoint/n5.json › n5-r-001 › questions[2].q`
  - Problem: Second opinion: the question asks 何をしなければなりませんか (must), but the note only says 買ってください (a request), so 'must' slightly overstates it.
  - Fix: Change {何|なに}をしなければなりませんか to {何|なに}を{頼|たの}まれましたか is not N5-safe, so use: マリアさんは{午後|ごご}、{何|なに}をしますか。
### Checkpoint and mock-exam items · N4

- [ ] **m-169** `content/checkpoint/n4.json › n4-u-013 › options[2]`
  - Problem: Second opinion: 毎朝、子どもを学校まで車で届けています is used colloquially by some native speakers (normally 送り届ける), so a strict reader might defend it as a second acceptable sentence.
  - Fix: Make the distractor clearly wrong, e.g. replace options[2] with {毎朝|まいあさ}、{友達|ともだち}の{家|いえ}に{電話|でんわ}を{届|とど}けています。 (explain would then need to match), or keep as is if the owner accepts the risk.
### Vocabulary · N5

- [ ] **m-170** `content/vocab/n5/done/batch-11.json › n5-v-0617 › word`
  - Problem: Second opinion: the headword 曲る is the deprecated spelling (JMdict marks it as irregular); the standard spelling is 曲がる, which is also the form used in the example (曲がりました).
  - Fix: Show 曲がる as the headword (word: 曲る -> 曲がる, keep reading まがる) or add 曲がる to alt.
### Vocabulary · N4

- [ ] **m-171** `content/vocab/n4/done/batch-01.json › n4-v-0038 › en`
  - Problem: Second opinion: the English glosses (distinction, difference, discrimination, separate) are the noun senses, but the example and the zhHant glosses (別的, 另外) use the 'another / different' sense (別のを見せてください). No English gloss matches the sense taught.
  - Fix: Replace the en glosses with ["another", "different", "separate", "distinction"].
### Vocabulary · N3

- [ ] **m-172** `content/vocab/n3/done/batch-07.json › n3-v-0404 › example.zhHant`
  - Problem: The Chinese 「表哥」 adds an older male cousin on the mother's side that the Japanese 「いとこの家」 and the English "my cousin's house" do not say.
  - Fix: Change 「暑假時我去了表哥家玩。」 to 「暑假時我去了堂表兄弟姊妹家玩。」.
- [ ] **m-173** `content/vocab/n3/done/batch-05.json › n3-v-0249 › example.zhHant`
  - Problem: Second opinion: 文化祭 is the school culture festival, but 「校慶」 in Taiwan means the school's anniversary celebration, so the Chinese shifts the meaning (the English says "school festival").
  - Fix: Change 「我們印了一百張校慶的海報。」 to 「我們印了一百張學校文化祭的海報。」.
- [ ] **m-174** `content/vocab/n3/done/batch-15.json › n3-v-0884 › meanings.en`
  - Problem: The English glosses "company; friendship; association" do not include the sense used in the example (dating / going out together, 交往).
  - Fix: Change meanings.en to ["association", "dating", "going out with"].
- [ ] **m-175** `content/vocab/n3/done/batch-17.json › n3-v-1011 › example.target`
  - Problem: Second opinion: the sentence uses the compound 手土産 (てみやげ), not 土産 on its own; target 土産 is only a substring of it.
  - Fix: Use an example with plain 土産, e.g. 旅行のお土産を買いました, or accept the compound as the target.
- [ ] **m-176** `content/vocab/n3/done/batch-16.json › n3-v-0936 › example.zhHant`
  - Problem: "對不起我遲到了，電車停駛了。" lacks a comma after 對不起.
  - Fix: Change to "對不起，我遲到了，電車停駛了。"
- [ ] **m-177** `content/vocab/n3/done/batch-26.json › n3-v-1545 › meanings.en`
  - Problem: Second opinion: the English glosses are only "helper", "assistant", but the example 両親の店の手伝いをしています uses 手伝い as the act of helping ("help"), which the Chinese 「幫忙」 covers but the English does not.
  - Fix: Change meanings.en to ["help", "assistance", "helper"].
### Vocabulary · N2

- [ ] **m-178** `content/vocab/n2/done/batch-01.json › n2-v-0043 › meanings.en`
  - Problem: The gloss "nth day (of the month)" does not match the example 後日 (ごじつ, 'a later date'), where 日 is read じつ and means 'day/date' in a compound.
  - Fix: Change the English gloss to "day, date (as in 後日, 翌日)".
- [ ] **m-179** `content/vocab/n2/done/batch-16.json › n2-v-0904 › example.ja`
  - Problem: Second opinion: 自動車の部品を製作している describes factory mass production, for which 製造 is the usual word; 製作 normally means making an individual work or item.
  - Fix: Optionally change the example to use a work-like object, e.g. 「この工房では、木の家具を製作している。」 with matching furigana, en and zhHant, or keep as is.
### Vocabulary · N1

- [ ] **m-180** `content/vocab/n1/done/batch-14.json › n1-v-0832 › zh`
  - Problem: The second Chinese meaning "過疏" is just the kanji copied; it is not a Chinese word a Taiwanese reader would know and it does not explain 過疎.
  - Fix: Replace the zh meanings ["人口稀少、人口外流", "過疏"] with ["人口過少、人口稀少", "人口外流"].
- [ ] **m-181** `content/vocab/n1/done/batch-12.json › n1-v-0691 › en`
  - Problem: The English glosses "to advance on", "to close in", "to march on" give only the military sense, while the example and the Chinese (湧來、蜂擁而至) use the 'surge in / flock' sense (tourists flock to the town).
  - Fix: Add an en override: ["to surge in", "to flock to", "to advance on"].
- [ ] **m-182** `content/vocab/n1/done/batch-01.json › n1-v-0019 › example.zhHant`
  - Problem: "歌詠戀愛心情的歌曲" is stiff and not natural Taiwan Mandarin (歌詠 is unusual here).
  - Fix: Change "歌詠戀愛心情的歌曲，不論在哪個時代都能打動人心。" to "歌頌戀愛心情的歌曲，不論在哪個時代都能打動人心。"
- [ ] **m-183** `content/vocab/n1/done/batch-31.json › n1-v-1813 › example.furigana`
  - Problem: Second opinion: the example uses 手数がかかる (trouble/effort) but reads 手数 as てかず; てすう is the usual reading for this sense, and てかず is mainly 'number of moves'. A separate entry n1-v-1823 already covers 手数（てすう）.
  - Fix: Keep the entry as the 'number of moves' reading, or change the example furigana {手数|てかず} to {手数|てすう}.
- [ ] **m-184** `content/vocab/n1/done/batch-16.json › n1-v-0926 › meanings.en`
  - Problem: The glosses 'carefree; buoyant; lighthearted' do not match the sense used in the example (気軽に声をかける = without hesitation, casually); 'buoyant' is misleading.
  - Fix: Change meanings.en to ["casual", "easygoing", "without hesitation"].
### Vocabulary: readings flagged by script · N1

- [ ] **m-185** `content/vocab/n1/done/batch-14.json › n1-v-0824 › ex.ja / ex.furigana`
  - Problem: Second opinion: 「長男の十歳を頭に」 is stiff; the age normally modifies 長男 (「十歳の長男を頭に」).
  - Fix: Change ja to 十歳の長男を頭に、彼女には三人の子どもがいる。 and furigana to {十歳|じゅっさい}の{長男|ちょうなん}を{頭|かしら}に、{彼女|かのじょ}には{三人|さんにん}の{子|こ}どもがいる。
### Kanji and false friends · N5

- [ ] **m-186** `content/kanji/n5/notes.json › n5-k-061 › note.zhHant`
  - Problem: 「中文的樹通常說『樹』」 is tautological and awkward Chinese.
  - Fix: Change 「中文的樹通常說『樹』」 to 「中文說『樹』通常用『樹』這個字」.
- [ ] **m-187** `content/kanji/n5/notes.json › falseFriends › {手紙|てがみ} › note`
  - Problem: Second opinion: 『手紙』 meaning 'toilet paper' is a Cantonese/regional usage; in Taiwan Mandarin the word is rare and toilet paper is 衛生紙, so the claim may not hold for Taiwan.
  - Fix: Change 「中文的『手紙』是衛生紙」 to 「中文的『手紙』在部分地區指衛生紙，台灣幾乎不用」 (and the English to 'In some Chinese-speaking areas these characters mean toilet paper; in Taiwan the word is hardly used').
### Kanji and false friends · N3

- [ ] **m-188** `content/kanji/n3/notes.json › n3-k-349 (鳴) › on`
  - Problem: on is [] although the character's on reading メイ exists (悲鳴, 共鳴).
  - Fix: Change "on": [] to "on": ["メイ"].
- [ ] **m-189** `content/kanji/n3/notes.json › n3-k-275 (押) › on`
  - Problem: Second opinion: on is [] although the on reading オウ exists (押収, 押印).
  - Fix: Change "on": [] to "on": ["オウ"].
- [ ] **m-190** `content/kanji/n3/notes.json › n3-k-035 (成) › kun`
  - Problem: Second opinion: kun is [] although 成る/成す (な.る, な.す) are real readings and the meaning 'become' is listed.
  - Fix: Change "kun": [] to "kun": ["な.る", "な.す"].
- [ ] **m-191** `content/kanji/n3/notes.json › n3-k-316 (緒) › meanings.zhHant`
  - Problem: "一起" is the meaning of the word 一緒, not of the character 緒 (cord, beginning, state of mind); it is listed beside 開端 and 情緒 as if it were a character meaning.
  - Fix: Change zhHant ["一起", "開端", "情緒"] to ["頭緒", "開端", "情緒"].
- [ ] **m-192** `content/kanji/n3/notes.json › n3-k-182 (観) › note`
  - Problem: Describing the Japanese left part as 'a few short strokes above the bird part' is imprecise: Japanese writes 又 above 隹 (as in 権).
  - Fix: en: replace "Japanese writes a few short strokes above the 'bird' part" with "Japanese writes 又 above the 'bird' part". zhHant: replace "日文在『隹』上面只寫幾個短筆畫" with "日文在『隹』上面只寫『又』".
- [ ] **m-193** `content/kanji/n3/notes.json › falseFriends › {退屈|たいくつ} › note.zhHant`
  - Problem: Second opinion: 退屈 is not a word used in everyday Taiwan Mandarin, so 中文的『退屈』讓人想到… presents it as an existing word.
  - Fix: Replace "中文的『退屈』讓人想到退縮、屈服" with "中文沒有常用的『退屈』一詞，字面上讓人想到退縮、屈服".
- [ ] **m-194** `content/kanji/n3/notes.json › n3-k-095 › kun`
  - Problem: The compound 直ちに（ただちに）is listed, but kun has only なお.す/なお.る; the reading ただ.ちに (and す.ぐ) is not taught.
  - Fix: Set kun to ["なお.す","なお.る","ただ.ちに"].
- [ ] **m-195** `content/kanji/n3/notes.json › n3-k-322 › on`
  - Problem: Second opinion: 晴 has on: [], but the on-reading セイ exists (晴天, 快晴) and is not taught.
  - Fix: Set on to ["セイ"].
- [ ] **m-196** `content/kanji/n3/notes.json › n3-k-294 › note.zhHant`
  - Problem: 「犯人」 is explained as 「犯案的人、兇手」; 兇手 means a killer, but 犯人 is any culprit or suspect.
  - Fix: Change 「犯人」是犯案的人、兇手 to 「犯人」是犯案的人、嫌犯.
- [ ] **m-197** `content/kanji/n3/notes.json › n3-k-233 › note.zhHant`
  - Problem: The sentence 「不能像中文那樣當『因為』用，因為要說「から」或「ので」」 repeats 因為 in two different roles and reads as a confusing reason clause.
  - Fix: Change to 「不能像中文那樣單獨當『因為』用；表示原因要說「から」或「ので」。」
- [ ] **m-198** `content/kanji/n3/notes.json › n3-k-227 › note`
  - Problem: Second opinion: 'The character never means to give' is too absolute; 給 does mean to supply/pay in 支給, 給付, 供給 (the entry's own compounds), and 給う.
  - Fix: en: replace "The character never means 'to give' as in Chinese; giving is あげる or くれる." with "It is not the everyday verb 'to give' as in Chinese; giving is あげる or くれる." zhHant: replace "日文的「{給|きゅう}」沒有中文『給』的意思，『給別人』要說「あげる」或「くれる」。" with "日文的「{給|きゅう}」不像中文的『給』那樣當日常動詞用，『給別人』要說「あげる」或「くれる」。"
- [ ] **m-199** `content/kanji/n3/notes.json › n3-k-039 › note.zhHant`
  - Problem: The gloss for 「和室」 repeats the word itself (「和室」（和室）), which tells a Chinese reader nothing.
  - Fix: Change 「{和室|わしつ}」（和室） to 「{和室|わしつ}」（鋪榻榻米的日式房間）.
- [ ] **m-200** `content/kanji/n3/notes.json › n3-k-285 › on`
  - Problem: Second opinion: the common on reading キョ (居住, 住居) is missing; 'on' is empty.
  - Fix: Set on to ["キョ"] (and add 居住（きょじゅう）-type words only if on the word list).
- [ ] **m-201** `content/kanji/n3/notes.json › n3-k-299 › on`
  - Problem: Second opinion: the on reading ガン (願書, 志願) is missing; 'on' is empty.
  - Fix: Set on to ["ガン"].
- [ ] **m-202** `content/kanji/n3/notes.json › n3-k-069 › kun`
  - Problem: The compound 反る（そる）is listed but the kun reading そ.る is not in 'kun', so the shown compound reading is not backed by the entry's readings.
  - Fix: Set kun to ["そ.る"].
- [ ] **m-203** `content/kanji/n3/notes.json › n3-k-252 › on`
  - Problem: Second opinion: the on reading ハイ (背景, 背後) and kun そむ.く are missing.
  - Fix: Set on to ["ハイ"].
### Kanji and false friends · N2

- [ ] **m-204** `content/kanji/n2/notes.json › 辛 › note`
  - Problem: "In Chinese the character means hardship, and spicy is a different character" / "辣則用『辣』字" is overstated: Chinese 辛 also means pungent in 辛辣 and 辛香料, although everyday 'spicy' is 辣.
  - Fix: en: change "and spicy is a different character" to "and everyday 'spicy' is written with a different character, 辣". zhHant: change "辣則用『辣』字。" to "日常說的辣則用『辣』字。"
- [ ] **m-205** `content/kanji/n2/notes.json › 肌 › note`
  - Problem: "In Chinese the character means 'muscle'" ignores that Chinese 肌 also means skin in 肌膚 (the entry's own zhHant meaning list uses 肌膚), so the note contradicts the meanings.
  - Fix: en: change "In Chinese the character means 'muscle';" to "In Chinese the character is mostly known from 肌肉 (muscle);". zhHant: change "中文的『肌』是肌肉，" to "中文的『肌』多見於『肌肉』（也有『肌膚』），".
- [ ] **m-206** `content/kanji/n2/notes.json › 卵 › on`
  - Problem: Second opinion: the on reading ラン is missing (産卵, 卵巣, 卵子); on is empty.
  - Fix: Change on from [] to ["ラン"] (it must match base.json exactly).
- [ ] **m-207** `content/kanji/n2/notes.json › 著 › kun`
  - Problem: Second opinion: the kun readings あらわ.す (著す) and いちじる.しい (著しい, common in writing) are missing; kun is empty.
  - Fix: Change kun from [] to ["あらわ.す", "いちじる.しい"] (must match base.json exactly).
### Kanji and false friends · N1

- [ ] **m-208** `content/kanji/n1/notes.json › n1-k-501 › note.zhHant`
  - Problem: 「競艇」是賽艇 is misleading for a Taiwanese reader: 賽艇 in Taiwan means rowing, while Japanese 競艇 is motorboat racing (as the English note says).
  - Fix: Change 「{競艇|きょうてい}」是賽艇，是日本少數合法可下注的公營競賽之一 to 「{競艇|きょうてい}」是摩托艇競賽，是日本少數合法可下注的公營競賽之一。
- [ ] **m-209** `content/kanji/n1/notes.json › falseFriends › 華奢 › note.zhHant / note.en`
  - Problem: Second opinion: the note says 'In Chinese these characters mean luxurious and extravagant', but 華奢 is not an ordinary Chinese word (Chinese says 奢華); only the reversed word is common. The old Japanese sense かしゃ (lavish) does exist.
  - Fix: Change 中文的『華奢』是奢華、奢侈 to 中文沒有常用的『華奢』一詞，字面容易讓人想到『奢華』（豪華、奢侈）; and change 'In Chinese these characters mean luxurious and extravagant.' to 'The word is not in everyday Chinese; the characters suggest 奢華, luxurious and extravagant.'
- [ ] **m-210** `content/kanji/n1/notes.json › n1-k-1117 › tw`
  - Problem: Second opinion: tw is 憐, but 怜 is not a Japanese simplification of 憐; Japanese 怜 (れい, 'wise') is a different usage, and the note itself says Taiwan writes 'clever' with another character (伶俐). Presenting 憐 as the Taiwan counterpart form is doubtful.
  - Fix: Remove the tw field (keep the note, or set tw to 伶 if a form is wanted) so the entry does not imply 怜 = 憐.
- [ ] **m-211** `content/kanji/n1/notes.json › n1-k-775 › note`
  - Problem: The note says 猶予 is 'not hesitation as in Chinese', but JMdict lists 'hesitation; delaying' as a (less common) sense of 猶予, so the contrast is slightly overstated.
  - Fix: en: change 'not hesitation as in Chinese' to 'mainly not hesitation as in Chinese'. zhHant: change '不是中文『猶豫』的意思' to '主要不是中文『猶豫』的意思'.
### Automated content checks

- [ ] **m-212** `content/reading/n1 n1-rd-001; content/reading/n2 n2-rd-001, n2-rd-002 (18 groups)`
  - Problem: A digit is followed by {日|…} carrying the reading of the whole date (for example 10{日|とおか}).
  - Fix: Put the number inside the group: {10日|とおか}.
- [ ] **m-213** `content/listening/n2 › n2-ls-018 ({二か月|にかげつ}), n2-ls-036 ({三か月|さんかげつ})`
  - Problem: Kana sits inside the base of a furigana group.
  - Fix: Write {二|に}か{月|げつ} and {三|さん}か{月|げつ}.
- [ ] **m-214** `content/ and src/i18n/en.json`
  - Problem: English terms and spelling vary: て-form 97 / te form 28; ます-stem 56 / ます-form 20 / verb stem 10 / ます form 9; UK and US spelling mixed (colour/color, practise, centre/center, favourite/favorite, realise/realize, travelling/traveling, grey/gray); email 97 / e-mail 51 / E-mail 5.
  - Fix: Pick one spelling standard and one term each (て-form, ます-stem, email). Places are listed in scripts/review/out/zh.json.
- [ ] **m-215** `content/grammar/n1 › n1-g-019, n1-g-021, n1-g-024 › notes.zhHant`
  - Problem: Half-width brackets in Chinese text: 用法(1).
  - Fix: Use full-width brackets: 用法（1）.
- [ ] **m-216** `28 example sentences used by more than one item, for example n5-v-0322 / n5-v-0384 / n5-v-0566 (あの白い建物は病院です。)`
  - Problem: The same example sentence appears under several words.
  - Fix: Write a different sentence for all but one of each group (list in scripts/review/out/data-duplicate-sentence.txt).
- [ ] **m-217** `src/i18n/en.json, zh-Hant.json`
  - Problem: Six keys are never used: nav.conjugation, common.cancel, practice.title, checkpoint.result.yourAnswer, conj.teTa.ending, practice.answerRomaji.
  - Fix: Delete the six keys from both files.
- [ ] **m-218** `src/i18n/zh-Hant.json › search.placeholder, about.feedback.body`
  - Problem: English words left in Chinese strings ("English" in the search placeholder, "issue" in the feedback text).
  - Fix: Use 英文 and 問題回報（issue）.
### Conjugation engine and reference

- [ ] **m-219** `content/conjugation/reference.json › English text of groups[0].about, groups[1].about, identify.otherRu / ieRu / fromMasu, lookalikes.intro and the Group 1 rules of forms[0, 1, 2, 6, 7, 8, 10, 12, 13, 14] (33 occurrences of 'row' in 16 English strings)`
  - Problem: The English rules call the vowel sets of the kana chart 'rows' ('the う row (う, く, ぐ, す, つ …)', 'Change the final う-row kana to its い-row kana', 'shifts to another row of the kana chart'). The site's own kana lesson uses the opposite terms: content/foundations/kana.json calls か き く け こ a row ('rows made of a consonant and a vowel', 'the は row gives the p sounds') and き し ち に … 'the い column', and the kana chart (src/lib/kanaChart.ts) is laid out with consonant rows and vowel columns. Read with the site's own definitions, 'shifts to another row' describes the wrong movement: 書く → 書かない stays in the か row and changes column. The Chinese text is correct (「改成同一行的其他段」), so the two languages say different things.
  - Fix: In the English strings of content/conjugation/reference.json replace あ-row → あ-column, い-row → い-column, う-row → う-column, え-row → え-column, お-row → お-column (all 31 hyphenated occurrences), and in groups[0].about.en replace 'is always in the う row (う, く, ぐ, す, つ, ぬ, ぶ, む, る) and shifts to another row of the kana chart depending on the form' with 'is always in the う column of the kana chart (う, く, ぐ, す, つ, ぬ, ぶ, む, る) and moves along its row to another column depending on the form'. Update the code comments that quote the wording (looksIchidan in src/lib/conjugate.ts) for consistency.
- [ ] **m-220** `content/vocab/n3/base.json › n3-v-2073 供(とも)`
  - Problem: 供(とも) 'companion, attendant' carries pos [n, vs, vt] (taken over from JMdict), so the site turns it into the verb 供する and conjugates it with the reading ともする: 供します(ともします), 供して, 供しない, 供される, and asks these in drills (npx tsx scripts/review/conj-ask.ts n3-v-2073 masu: prompt 供する, keyed 供します). ともする is at best an old literary verb; in modern Japanese the する verb is お供する (the entry's own example is 社長のお供で, and お供 is already its own entry n1-v-0709 with vs), and the written form 供する is read きょうする (to offer, to serve; JMdict vs-s). A learner who meets 供する in real text will misread it after this drill.
  - Fix: Change "pos" of n3-v-2073 to ["n"] and delete "verbGroup"; rebuild with npm run data:merge. (お供 n1-v-0709 keeps the する use.)
- [ ] **m-221** `src/lib/conjDrill.ts › conjTypeQuestion (accept list); 181 drillable entries with an `alt` spelling, e.g. n5-v-0706 わかる (alt 分かる), n5-v-0209 きれい (alt 綺麗), n5-v-0070 いる (alt 居る)`
  - Problem: The typed question accepts the kana answer and the form written like the headword (行く: いって and 行って), but not the form written in the entry's own alternative spelling. For わかる the accept list of the て-form is only わかって, so 分かって — the spelling the entry itself lists in alt — is rejected; likewise 綺麗じゃない for きれい. The instruction asks for kana, so this only affects learners who type with an IME, but the behaviour differs from word to word.
  - Fix: In conjTypeQuestion add the alternative spellings to `accept`: `...(v.alt ?? []).flatMap((a) => { const w = conjugableOf({ ...v, word: a }, isVerbGroup(c.group) ? 'verb' : 'adj'); const r = w && conjugate(w.word, w.reading, w.group, form); return r ? [r.word, ...r.alt.map((x) => x.word)] : [] })`.
- [ ] **m-222** `src/lib/conjDrill.ts › distractors / wrongForms (form 'potential', Group 1)`
  - Problem: For the potential of a Group 1 verb the passive-shaped form is offered as a wrong choice (749 questions in the audit), either as 'another real form' or, for verbs in る, through the 'treated as Group 2' rule: 飲む → options 飲める | 飲みられる | 飲まれる | 飲られる; なる → なって | なれる | なろられる | なられる; 乗る → 乗られる | 乗りられる | 乗れる | 乗る. 未然形 + れる is the older potential of 五段 verbs and still standard for some (行かれる, 行かれない), so the 'wrong' choice is a form that can express exactly what the question asks.
  - Fix: When form === 'potential' and c.group === 1, keep the passive out of the choices: in distractors() build `others` from `forms.filter((f) => f !== form && sameStage(f) && !(form === 'potential' && c.group === 1 && f === 'passive'))`, and in wrongForms() skip `out.push(byRule(c, form, 2, 'る'))` when form === 'potential' && last === 'る'.
- [ ] **m-223** `content/conjugation/reference.json › forms[10] (imperative) rules.g3`
  - Problem: The Group 3 rule reads 'Irregular: する → しろ, 来る → 来い.' The engine also gives and accepts the written imperative せよ (勉強しろ／勉強せよ is what the table and the answer line show), and the Group 2 rule of the same form does mention its written variant ('add ろ (よ in formal writing)'). The learner sees せよ in the table with no rule that explains it.
  - Fix: en: "Irregular: する → しろ (せよ in formal writing), {来|く}る → {来|こ}い." zhHant: "不規則：「する → しろ」（書面語用「せよ」）、「{来|く}る → {来|こ}い」。"
- [ ] **m-224** `src/i18n/en.json › conj.form.ba, conj.form.tara`
  - Problem: Both forms have the same English label, 'conditional' (lines 309–310), so the form list, the table and the drill settings show two rows called 'conditional' that differ only in the Japanese name. The Chinese labels are distinct (「條件」 / 「條件、之後」).
  - Fix: "conj.form.ba": "conditional (if)", "conj.form.tara": "conditional (if / when)".
- [ ] **m-225** `content/conjugation/reference.json › adjectives.types.na.about; vocabulary n5-v-0124 同じ`
  - Problem: The description of な-adjectives says they 'Take な before a noun'. 同じ, an N5 entry tagged adj-na that gets the な-adjective table and drill questions (同じだ, 同じじゃない, 同じで, 同じに — all correct), is the standard exception: it joins a noun directly (同じ本, not 同じな本; な only appears before の / ので / のに). Nothing on the page tells the learner.
  - Fix: Append to adjectives.types.na.about — en: " One common exception: {同|おな}じ joins a noun directly ({同|おな}じ{本|ほん})." zhHant: "常見的例外：「{同|おな}じ」直接接名詞（「{同|おな}じ{本|ほん}」），不加「な」。"
### Exercises, tests, SRS, progress, backup

- [ ] **m-226** `src/store/progress.ts answer() is the only writer of `days`; src/components/Test.tsx, src/pages/Checkpoint.tsx, Mock.tsx, Placement.tsx, Skills.tsx never call it`
  - Problem: The daily streak counts answers given in practice sessions only. A day spent on a checkpoint, a full mock exam, the placement test, or reading / listening practice records nothing in `days`, so the streak on the home page breaks although the learner studied.
  - Fix: Add a `touchDay(n = 1)` action that only increments `days[dayKey()]` and call it when a test is finished (Test onFinish) and when a reading or listening item is answered.
- [ ] **m-227** `src/lib/srs.ts review() / gradeFromAnswer()`
  - Problem: A right answer is grade 4 (ease +0) and a wrong one grade 1 (ease −0.54), so ease only falls unless the learner presses "easy" on a flashcard: after two wrong answers ever the ease is 1.42, after three 1.3, and it stays there (intervals 1 → 6 → 8 → 10 → 13 → 17 days, verified in scripts/review/logic.ts). A word answered wrong the first time it is ever shown already gets lapses 1 and the ease penalty.
  - Fix: Grade a wrong answer as 2 (−0.32), do not lower ease or count a lapse when the card is new (reps 0 and no previous successful review), and let a correct typed answer or a correct answer on an overdue card count as grade 5 (+0.1) so that ease can climb back.
- [ ] **m-228** `src/lib/checkpoint.ts kanjiReadingQuestion(), kanjiWritingQuestion(), contextQuestion(); data: examples that repeat the word`
  - Problem: When the example repeats the word or its kanji, only the first occurrence is blanked or stripped of furigana. Kanji reading: the second occurrence keeps its furigana, which gives the answer (16 words: n2-v-0405 関西 「関西出身…関西弁」, n2-v-0823 書籍, n1-v-0288 原子, n1-v-1401 推理, n3-v-2065 棟, n3-v-0130 上, n2-v-0093 〜部, n2-v-0052 〜女, n2-v-0084 〜道, n4-v-0384 押し入れ …). Kanji writing: the same 16 words show the kanji in the sentence. Word in context: 9 words have the answer in the sentence (「（　）出身の同僚は、今でも関西弁で話します」, 「水素（　）二つと酸素原子一つ」, 「（　）小説を読みながら、犯人が誰かを推理する」, 「A（　）とB棟」, 「紙の（　）より、電子書籍」, n2-v-0235 円周 / 円周率, n3-v-1343 田 / 田植え). Lists: out/questions.json → issues["kanjiRead.readingLeaked"], ["context.answerVisibleInSentence"], ["kanjiWrite.kanjiVisibleElsewhere"] (sameGroup: true).
  - Fix: In the three generators return undefined (skip the word) when the target text occurs more than once in example.ja or when another furigana group of the sentence has the same base as a group of the target; or rewrite the 16 examples so the word appears once.
- [ ] **m-229** `src/lib/checkpoint.ts buildCheckpoint(); src/lib/mock.ts (mock builder)`
  - Problem: Sections draw their words independently. In 24 of 300 generated checkpoints and 14 of 200 mock exams one vocabulary item was used twice (kanji reading + conjugation, context + usage, kanji reading + usage), e.g. N4 n4-v-0418 in context and usage, n4-v-0287 通う in kanji reading and usage. The second question can show the reading or the meaning asked by the first.
  - Fix: Keep one Set of used item ids for the whole test and skip a candidate whose id is already in it (the usage and conjugation sections are filled last and have enough candidates).
- [ ] **m-230** `src/lib/kanjiDrill.ts buildKanjiSession() / kanjiQuestionForId()`
  - Problem: A kanji with no usable compound in the vocabulary gets only the meaning question in its lesson and in reviews: N4 60, N3 49, N2 154 and N1 731 kanji (none at N5). For those kanji "learned" means one correct meaning choice out of four.
  - Fix: Fall back to compounds from easier levels and to a reading question built from the kanji's own on / kun readings (choose the reading that this kanji has), so that every kanji gets at least one reading question.
- [ ] **m-231** `src/lib/streak.ts longestStreak() (`Math.round(new Date(y, m - 1, d, 12).getTime() / DAY_MS)`)`
  - Problem: Local noon is exactly x.5 days in UTC during winter time in Europe/London, Dublin and Lisbon and x.458 in summer time, so the rounded day number repeats or skips at the change. Verified with scripts/review/logic.ts london: ten days in a row across 29 March 2026 give 6, across 25 October 2026 give 5 (currentStreak gives 10). The function is exported and tested but not used by any page yet.
  - Fix: Use a calendar day number that does not depend on the time zone: `Date.UTC(y, m - 1, d) / DAY_MS`. Add the London case to tests/srs.test.ts (set process.env.TZ in the test).
- [ ] **m-232** `src/lib/path.ts stepProgress() (finished(), flag(), learned()); src/pages/Mock.tsx line 107; src/pages/Skills.tsx lines 207 and 276`
  - Problem: A listening item is marked done on the first answer even when it is wrong (markDone(id, 0)), a reading passage with any score, and the mock-exam step whatever the result, while vocabulary, grammar, topic and conjugation steps need 80%. Because "learned" is reps >= 1 and one wrong answer sets reps to 0, a finished vocabulary / grammar / kanji step reopens when the learner later misses enough of its items in review, and the home page's "next step" jumps back to it.
  - Fix: Count a reading / listening item as done for the path only when its best score is at least 80 (listening: answered correctly), keep the mock step as "taken" but show the score next to it, and for lesson steps use "ever learned" (store a `seen` flag or use lapses + reps) or remember completed step keys in `done` so that a completed step stays completed.
- [ ] **m-233** `src/components/Test.tsx line 45 (`setInterval(() => setLeft((s) => s - 1), 1000)`)`
  - Problem: The remaining time is decreased once per interval callback. Browsers throttle or suspend timers in background tabs and on locked phones, so the clock of a 105-minute N2 section stops while the tab is hidden and the section can last much longer than the time shown. A reload during a mock exam also loses the run (there is no saved state for a test in progress).
  - Fix: Store the deadline (`Date.now() + minutes * 60_000`) when the section starts and compute `left = Math.max(0, Math.round((deadline - Date.now()) / 1000))` on every tick and on `visibilitychange`; keep the run (seed, answers, section, deadline) in sessionStorage so that a reload resumes it.
- [ ] **m-234** `src/lib/backup.ts ExportSchema (cardSchema); src/pages/Settings.tsx exportFile(); src/components/Layout.tsx and src/pages/Home.tsx badges`
  - Problem: The round trip export → reset → import restores all seven progress fields and the display settings (verified). Validation is looser than the app's own rules: ease 1.0 (below the 1.3 floor), an interval of 2.5 days and a due day of 9007199254740991 are accepted. The conjugation-drill options (jlpt.drill.v1) are not exported. The "due" and "mistakes" badges in the layout and on the home page count every stored id, while the Review and Mistakes pages filter with isKnownItem(), so after importing a file with ids that no longer exist the badge shows a number the page cannot show.
  - Fix: cardSchema: `ef: z.number().min(1.3).max(5)`, `iv: z.number().int().min(0).max(36500)`, `due` within 100 years of today; add `drill` to the export (optional on import); compute both badges with the same isKnownItem() filter the pages use.
### JLPT guide, mock layout, kana

- [ ] **m-235** `content/guide/guide.json › itemTypes[orthography] › strategy[1]`
  - Problem: Second opinion: the tip says "some choices are characters that do not exist in Japanese" / 「有些選項甚至是日文裡不存在的字」. The wrong choices in the official orthography (表記) questions are, as far as I know, real kanji that look or sound alike, not non-existent characters; the official item description does not say otherwise.
  - Fix: Replace en "Readers of Chinese: the Japanese form may differ from the Taiwan form, and some choices are characters that do not exist in Japanese. Learn the Japanese shapes on the kanji pages." with "Readers of Chinese: the Japanese form may differ from the Taiwan form (for example 学 and 學), and a choice that looks right in Chinese may be a different character in Japanese. Learn the Japanese shapes on the kanji pages."; replace zhHant with "懂中文的學習者要注意：日文的字形可能和台灣的寫法不同（例如「学」和「學」），而且在中文裡看起來對的選項，在日文裡可能是另一個字。請在漢字頁面把日文的字形記熟。"
- [ ] **m-236** `content/guide/guide.json › itemTypes[readMedium] › strategy[1].zhHant`
  - Problem: Taiwan Mandarin uses 「」 for quotations; 『為什麼』 uses the nested-quote brackets 『』 for a single-level quote, inconsistent with the 「」 used everywhere else in the guide.
  - Fix: Change "問『為什麼』的題目" to "問「為什麼」的題目".
- [ ] **m-237** `content/guide/guide.json › general[1].body.zhHant`
  - Problem: Single-level quote written with 『』 (『尺度分數』) instead of Taiwan-standard 「」, inconsistent with the rest of the page.
  - Fix: Change "採用『尺度分數』" to "採用「尺度分數」".
- [ ] **m-238** `src/i18n/en.json › kana.mode.type.about`
  - Problem: English says the Type drill covers "the basic, voiced and combined sounds" but the zh-Hant version lists 清音、濁音、半濁音和拗音; the p sounds (ぱ ぴ ぷ ぺ ぽ) are not mentioned in English, so the two versions differ.
  - Fix: Change "Covers the basic, voiced and combined sounds." to "Covers the basic, voiced, p and combined sounds."
### Study paths

- [ ] **m-239** `content/path/n5.json › stage daily-life › step listening:utterance`
  - Problem: Second opinion: the utterance items n5-ls-017..019 choose between 「貸してください」, 「見せてください」, 「座ってもいいですか」, which are taught in grammar lesson 7 (てください, てもいい), but the step is after lesson 6.
  - Fix: Move {"kind":"listening","format":"utterance"} from stage daily-life to stage linking, directly after {"kind":"grammar","lesson":8}, and remove 'and choose what to say in everyday situations' / 並練習在日常情境中選擇該說的話 from the daily-life about text (add it to linking).
- [ ] **m-240** `content/path/n5.json › stage daily-life › step conjugation`
  - Problem: Second opinion: the conjugation drill (N5 verb forms include て-, ない- and た-forms, and 'te' for adjectives) comes after grammar lesson 5, before lessons 7-9 teach the て-form, ない-form and た-form.
  - Fix: Move {"kind":"conjugation"} from stage daily-life to stage people, directly after {"kind":"grammar","lesson":9}.
- [ ] **m-241** `content/path/n5.json › stages start / numbers-questions / wrap-up`
  - Problem: Workload is uneven: stage start has 4 steps, numbers-questions 9, but wrap-up has 16 steps (9 vocabulary lessons, 5 of them in a row: vocab 32-36).
  - Fix: Move {"kind":"vocab","lesson":28} and {"kind":"vocab","lesson":29} (and the listed steps of the fixes above are already moved elsewhere) so wrap-up keeps about 12 steps, e.g. move vocab 28-29 to the end of stage natural; or interleave {"kind":"grammar","lesson":14} between vocab 33 and vocab 34.
- [ ] **m-242** `content/path/n5.json › stage first-steps › about.zhHant`
  - Problem: 「『這、那、哪』」 uses 『』 quotation marks; the rest of the site writes quoted words in Taiwan-style 「」.
  - Fix: Change '『這、那、哪』' to '「這、那、哪」'.
- [ ] **m-243** `content/path/n4.json, n3.json, n2.json, n1.json › stage exam › about.zhHant`
  - Problem: The checkpoint is called 「檢定測驗」 in N4-N1 but 「關卡測驗」 in N5 and in the site UI (checkpoint.title: '{level} 關卡測驗'). 「檢定」 also suggests an official certification.
  - Fix: In the four files change '再通過檢定測驗，完成 N4' (N3/N2/N1) to '再通過關卡測驗，完成 N4' (respectively N3, N2, N1).
- [ ] **m-244** `content/path/n4.json, n3.json, n2.json, n1.json › stage exam › title.zhHant`
  - Problem: Stage title 「模擬考與總複習」 promises a general review, but the stage holds only the mock exam (with a review of wrong answers) and the checkpoint; N5 titles the same stage 「考試練習」 / 'Exam practice' (en title of all five is 'Exam practice').
  - Fix: Change title.zhHant '模擬考與總複習' to '考試練習' in n4.json, n3.json, n2.json and n1.json.
- [ ] **m-245** `content/path/n4.json, n3.json, n2.json, n1.json › stages lesson-N › about`
  - Problem: All 72 lesson stages of N4-N1 have the same about text 'Grammar lesson N with the words and kanji that go with it.' / 「文法第 N 課，以及搭配的單字與漢字。」. It does not say what the stage contains (topics, reading and listening steps) and, for N1, 'the words and kanji' means 4+7 lessons.
  - Fix: Optional wording that is true for every stage: en 'Grammar lesson N, the vocabulary and kanji lessons that go with it, and the extra practice listed below.' zhHant '文法第 N 課、搭配的單字與漢字課程，以及下方列出的其他練習。'
- [ ] **m-246** `content/path/n4.json › stages lesson-3, lesson-4, lesson-5, lesson-6 › topic steps`
  - Problem: Topic pages are not placed near the lessons they support: kosoado sits in lesson-3 (Conditions) and question-words in lesson-4 (Advice, orders and prohibition) although embedded questions are taught in lesson 11; conjunctions sits in lesson-5 (て-form helpers) although reasons and contrast are lesson 10.
  - Fix: Move {"kind":"topic","topic":"question-words"} from stage lesson-4 to stage lesson-11 (after grammar 11), and {"kind":"topic","topic":"conjunctions"} from stage lesson-5 to stage lesson-10 (after grammar 10).
- [ ] **m-247** `content/path/n4.json › stage lesson-9 › step reading:medium`
  - Problem: Reading n4-rd-007 (medium, placed after grammar 9) uses keigo of lesson 14: 「作ってくださった」, 「教えていただいた」, 「おっしゃっていた」; the task listening items n4-ls-003/004 (after lesson 13) use 「いらっしゃいませ」, 「お包みしましょうか」.
  - Fix: Move {"kind":"reading","format":"medium"} from stage lesson-9 to stage lesson-14, after {"kind":"topic","topic":"keigo"}.
- [ ] **m-248** `content/path/n2.json › stages lesson-3 and lesson-5 › topic casual, topic keigo`
  - Problem: Second opinion: the casual-speech topic sits in lesson-3 (Scope and limits) and the keigo topic in lesson-5 (Conditions), unrelated to those lessons; lesson 17 (Reports and written style) is the nearest fit for style topics.
  - Fix: Move {"kind":"topic","topic":"keigo"} from stage lesson-5 to stage lesson-17 and {"kind":"topic","topic":"casual"} from stage lesson-3 to stage lesson-16.
- [ ] **m-249** `src/pages/Path.tsx:39`
  - Problem: `topicIndex.find((x) => x.id === step.topic)!.title` throws a TypeError if a topic step names a topic that was renamed or removed, which crashes the whole path page, the home page and the level page (NextStepCard also renders StepTitle).
  - Fix: Replace line 39 with `const topic = topicIndex.find((x) => x.id === step.topic); return topic ? <Loc text={topic.title} /> : <>{step.topic}</>`.
- [ ] **m-250** `src/lib/path.ts:70-73 and src/pages/Skills.tsx:207, 276; src/pages/Guide.tsx:29`
  - Problem: Reading and listening steps are complete once every item has been answered, even if every answer was wrong (Skills.tsx:276 calls markDone(id, 0) on a wrong choice; line 207 marks a passage done at any score), and the exam-guide step is complete as soon as the page is opened (Guide.tsx:29, useEffect on mount). Vocabulary, grammar, kanji and topic steps need 80%, and path.intro (en.json:610 / zh-Hant.json:610) does not mention these rules.
  - Fix: In path.ts finished(), count an item as done only when its stored score is at least PASS_SHARE * 100: `const done = ids.filter((id) => (doneMap[id] as { score?: number } | undefined)?.score !== undefined && (doneMap[id] as { score: number }).score >= PASS_SHARE * 100).length` and set complete to `done >= Math.ceil(ids.length * PASS_SHARE)`; otherwise add to path.intro: 'reading and listening steps when you have answered every item'.
- [ ] **m-251** `src/i18n/en.json:605 (path.complete)`
  - Problem: 'You have finished the {level} path. Take the checkpoint to move on.' is shown only when every step is complete, and the checkpoint is the last step of the path, so it has already been passed; the Chinese text 「你已經完成 {level} 學習路線！」 says something different.
  - Fix: Change the en text to 'You have finished the {level} path!'.
### Interface text (zh-Hant, English)

- [ ] **m-252** `src/i18n/zh-Hant.json › path.complete`
  - Problem: The English says 'You have finished the {level} path. Take the checkpoint to move on.' but the Chinese '你已經完成 {level} 學習路線！' omits the second sentence, so the two languages do not say the same thing.
  - Fix: Change zh-Hant path.complete to '你已經完成 {level} 學習路線！請參加關卡測驗，繼續前進。'
- [ ] **m-253** `src/i18n/zh-Hant.json › q.wordFormation, section.wordFormation, item.wordFormation`
  - Problem: '語形成' is a literal copy of the Japanese term 語形成 and reads as a fragment in Taiwanese Chinese.
  - Fix: Change '語形成' to '詞語構成' in section.wordFormation and item.wordFormation (q.wordFormation text itself can stay).
- [ ] **m-254** `src/i18n/zh-Hant.json › kana.mode.pick.about, kana.mode.read.about, kana.mode.type.about, q.kanaType, q.kanaType.placeholder`
  - Problem: Romaji is called 羅馬拼音 in the kana strings but 羅馬字 in settings.romaji and search.placeholder, an inconsistent term for the same thing.
  - Fix: Replace '羅馬拼音' with '羅馬字' in those kana strings (e.g. '看假名，選出羅馬字。', placeholder '羅馬字').
- [ ] **m-255** `src/i18n/zh-Hant.json › mock.addMistakes`
  - Problem: '把 {n} 個弱點加入錯題本' uses 錯題本 while every other string calls the list 錯題清單.
  - Fix: Change to '把 {n} 個弱點加入錯題清單'.
### Screens (screenshots)

- [ ] **m-256** `#/learn (core topics list) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/005-learn.png`
  - Problem: In the core-topic rows the N5-N1 level chips take about half of the row width, so the title and description are squeezed into a column of about 8 Chinese characters or 12 English letters. Titles wrap word by word (Keigo / (honorific / language)), furigana wraps away from its word (こそあど split as こそあ/ど, 數字と助數詞 broken over two lines), and the rows become 150-200px tall.
  - Fix: In src/pages/Learn.tsx (Row call around lines 48-68), do not put the chips in the right slot on narrow screens: render them under the description (e.g. wrap the right content in `hidden sm:flex` and add the same chips in a `mt-1 flex gap-1 sm:hidden` line inside `sub`), so the text column gets the full width.
- [x] **m-257** `#/ with seeded progress (header nav with due and mistake badges) › zh-Hant-light-768, zh-Hant-light-1280, zh-Hant-dark-768, zh-Hant-dark-1280, en-light-768, en-light-1280, en-dark-768, en-dark-1280 › scripts/review/out/shots/en-light-1280/004-home-progress.png`
  - Problem: On the top nav (768 and 1280) the red count badges on 複習/錯題 (Review/Mistakes) sit on top of the last letter of the label (習, 題; the w of Review, the s of Mistakes), partly hiding it.
  - Fix: In src/components/Layout.tsx line 65 move the badge off the text: change `-right-2.5 -top-1.5` to `-right-4 -top-2` for the desktop nav and add `pr-3` to the nav link, or place the badge inline (`ml-1` static) instead of absolute.
  - Fixed: Batch 4.
- [ ] **m-258** `#/level/N5 › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/006-level-N5-vocab.png`
  - Problem: The tab bar (Vocabulary, Grammar, Kanji, Reading, Listening) scrolls sideways at 375 and the last tab is cut in half (Liste) with no hint that more can be scrolled.
  - Fix: In src/pages/Level.tsx (~line 119) add a right-edge fade or reduce tab padding/gap (px-2.5) so all five tabs fit, or at least scroll the active tab into view.
- [ ] **m-259** `all main pages › zh-Hant-light-1280, en-dark-1280 › scripts/review/out/shots/zh-Hant-light-1280/001-home.png`
  - Problem: At 1280 the content is a single 768px column centred in a wide page; both sides are empty (home, learn, level), the learn and level lists are very long single columns.
  - Fix: Optional: in src/components/Layout.tsx raise the container to `lg:max-w-5xl` and show the level cards / topic rows in two columns (`lg:grid-cols-2`).
- [ ] **m-260** `#/level/N5?tab=listening › en-light-375, en-dark-375 (the same clipping shows on 007, 008, 009, 011 and 012 in en-375) › scripts/review/out/shots/en-light-375/010-level-N5-listening.png`
  - Problem: In English at 375 the tab bar (Vocabulary, Grammar, Kanji, Reading, Listening) is wider than the screen. The last tab is cut off as 'Liste', and on the listening tab the selected tab is itself half hidden. It looks like a bug and nothing shows that the bar scrolls.
  - Fix: In src/pages/Level.tsx (the tab strip at line 119, `overflow-x-auto`) scroll the active tab into view on mount and tab change (ref + scrollIntoView({inline:'center'})). Also tighten the tab padding at 375 (`px-2.5 text-sm`) so all five English labels fit, or use a short label for 'Vocabulary' in en.json.
- [ ] **m-261** `#/level/N5?tab=kanji (confusable kanji disclosure) › zh-Hant-light-375, zh-Hant-dark-375, zh-Hant-light-768, zh-Hant-dark-1280 › scripts/review/out/shots/zh-Hant-light-375/008-level-N5-kanji.png`
  - Problem: The disclosure title '字同義不同（24）' is not a natural Chinese phrase; the English is 'Same characters, different meaning'. The usual Traditional Chinese term is 同形異義.
  - Fix: In src/i18n/zh-Hant.json line 517 change "kanji.falseFriends" to "同形異義字（{n}）".
- [ ] **m-262** `#/level/N4?tab=kanji (same on 014, 015, 017) › zh-Hant-light-375 and all zh-Hant variants › scripts/review/out/shots/zh-Hant-light-375/013-level-N4-kanji.png`
  - Problem: In the 'topics at this level' chips of the zh-Hant pages many chips show the same word twice, e.g. 助詞 助詞, 疑問詞 疑問詞, 接続詞 接続詞, 敬語 敬語, 外来語 外来語: the Chinese label and the Japanese term with furigana are identical, which looks like a duplicated string and wastes chip width.
  - Fix: In the component that renders the topic chips (search src/pages/Level.tsx / src/components/ for the topics list), skip the second Japanese label when it equals the zh-Hant label (`if (jaLabel !== label) ...`).
- [ ] **m-263** `#/level/N3?tab=listening and N2 tabs › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/020-level-N3-listening.png`
  - Problem: In English at 375 the tab bar is wider than the screen, so the selected "Listening" tab is cut off ("Liste") and the user cannot see which tab is active. Nothing shows that the bar scrolls. Reading, Kanji and N2 pages show the same cut-off "Liste".
  - Fix: In src/pages/Level.tsx (line ~119 scroller) scroll the active tab into view on mount and on tab change (`el.scrollIntoView({inline:"center",block:"nearest"})` on the selected button), or shrink the tab padding at 375 so all five fit.
- [ ] **m-264** `#/level/N3?tab=reading and all level pages › zh-Hant-light-375 and other 375 variants › scripts/review/out/shots/zh-Hant-light-375/019-level-N3-reading.png`
  - Problem: At 375 the level tabs (單字/文法/漢字/閱讀/聽力) are about 34px high, below the 44px tap-target size, and the five tabs are close together.
  - Fix: In the Segmented component (src/components) give each option `min-h-[44px]` at small widths.
- [ ] **m-265** `#/level/N3?tab=reading, N3 listening, N2 grammar/reading › zh-Hant-light-375 › scripts/review/out/shots/zh-Hant-light-375/019-level-N3-reading.png`
  - Problem: The "topics at this level" chips in zh-Hant repeat the same word twice, for example "助詞 助詞", "敬語 敬語", "接續詞 接続詞", "四字熟語 四字熟語", "外來語 外来語". The Chinese label and the Japanese name look the same, so the chip is noisy and the furigana only adds clutter.
  - Fix: In the topic chip component used by src/pages/Level.tsx, hide the Japanese name when it equals the Chinese label (compare after normalising 助詞/助词 and 外來語/外来語), or show only the Japanese name with furigana.
- [ ] **m-266** `#/level/N2?tab=listening, N1 tabs (025-030) › zh-Hant-light-375 › scripts/review/out/shots/zh-Hant-light-375/025-level-N2-listening.png`
  - Problem: In zh-Hant the topic chips repeat the same word twice, for example "助詞 助詞", "接續詞 接続詞", "敬語 敬語", "四字熟語 四字熟語", with the second copy as furigana-style small text. It reads as a duplicate.
  - Fix: In the topic chip component (used by src/pages/Level.tsx) skip the small Japanese label when it equals the Chinese label (compare strings), so only differing forms such as 擬聲語 / 擬音語・擬態語 show it.
- [ ] **m-267** `#/level/N1?tab=reading, ?tab=listening, ?tab=grammar › all variants › scripts/review/out/shots/en-light-768/029-level-N1-reading.png`
  - Problem: The N1 card is titled "N1 final test" (zh: N1 最終測驗) while the N2 card is "N2 checkpoint" (zh: N2 關卡測驗) and the button on both is "Checkpoint" / 關卡測驗. The same feature has two names.
  - Fix: Use one name: in src/i18n strings change the N1 title to the same wording as the other levels ("N1 checkpoint" / "N1 關卡測驗"), or rename the button to match "final test".
- [ ] **m-268** `#/level/N5/vocab/1 and #/level/N5/vocab/7 › zh-Hant-light-375 and en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/034-vocab-lesson-N5-1.png`
  - Problem: At 375 the example sentences wrap in the middle of a word/ending, leaving one or two characters alone on a line (e.g. 'いいえ、コーヒーは飲みませ / ん。', '日本の学校は四月に始まりま / す。', '行きませ / んでした。'). The audio button takes space from the text and the line gap is large, so the sentence looks broken.
  - Fix: In the example sentence row (src/components/ vocab card component) give the sentence text `min-w-0 flex-1` with `text-pretty` / `[word-break:keep-all]` or reduce the audio button's width, and allow wrapping only at punctuation or ruby boundaries (`line-break: strict`).
- [ ] **m-269** `#/level/N5/vocab/7 (furigana always) › all 12 variants, best zh-Hant-light-375 › scripts/review/out/shots/zh-Hant-light-375/035-vocab-lesson-N5-7.png`
  - Problem: With furigana always on, the headword shows its reading twice: as ruby above 昨日/今日/去年... and again as a grey line (きのう, きょう...) directly under it. The same duplicate appears for 〜月 and 〜語 on lesson 1. In example sentences ruby-bearing words also get extra blank space before and after (e.g. '郵便局 は', '去年、 妹 は', '会場 内での').
  - Fix: In the vocab card (src/components/), hide the separate reading line when furigana is shown above the headword (render it only if showFurigana is off or the word has no kanji ruby). Remove the horizontal padding/margin around <ruby> elements in example sentences.
- [ ] **m-270** `#/level/N5/vocab/1 and /vocab/7, /level/N1/vocab/1 › zh-Hant-* › scripts/review/out/shots/zh-Hant-light-1280/034-vocab-lesson-N5-1.png`
  - Problem: Chinese interface strings use an ASCII colon followed by a space: '其他寫法: 在る、有る', '下一步: 句子的基本'. In zh-Hant, full-width colon is expected.
  - Fix: In src/i18n (zh-Hant strings for 'Also written' and 'Next'), replace ': ' with '：' (and drop the following space).
- [ ] **m-271** `#/grammar/n1-g-001 (example sentences) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375, and the 768/1280 variants › scripts/review/out/shots/zh-Hant-light-375/042-grammar-point-N1.png`
  - Problem: Furigana in the example sentences stretches the letter spacing: visible gaps appear after words that carry a long reading ('試合 終了 の', '観客席 から', '発表 される', '急上昇 し た'). At 375 the gaps make words wrap badly: '急上昇　し' ends the line and 'た。' sits alone on the next line, and the highlighted 'や否や' is split over two lines ('や否' / 'や'). The same gap shows in 041 ('教室 にいます' in 040).
  - Fix: In src/components/Ja.tsx (the <ruby> output, line ~41) and the ruby/rt rules in src/index.css (line ~34): give <rt> a smaller font-size and `ruby-overhang: auto` (or `margin-inline: -0.25em` on rt so it can hang over neighbouring kana), keep the ruby base together with `white-space: nowrap`, and keep okurigana attached to its kanji (render '急上昇した' and 'や否や' as one nowrap unit) so a wrap cannot leave 'た。' or a single 'や' on a line by itself.
- [ ] **m-272** `#/grammar/n3-g-001 and #/grammar/n1-g-001 (Notes text) › en-light-375, en-light-768, en-light-1280, en-dark-375, en-dark-768, en-dark-1280 › scripts/review/out/shots/en-light-375/041-grammar-point-N3.png`
  - Problem: The English notes address Chinese speakers and use Chinese: 'Chinese 趁 matches the first use...' (041) and 'Chinese speakers: 否 here is not 『否定』; it is part of the set phrase 「や否や」.' (042). English-speaking users do not read Chinese, so these sentences are meaningless to them and show Chinese quote marks in an English page.
  - Fix: In content/grammar/n3 (the うちに entry, notes.en) and content/grammar/n1/lesson-01.json line 17 (notes.en), delete the Chinese-audience sentences or rewrite them for English readers, e.g. 'Note: 否 here is not the negative "no"; it is part of the set phrase や否や.' Check the same pattern in other entries with `grep -rn "Chinese speakers\|Chinese 趁\|『" content --include=*.json` in the "en" fields (for example content/grammar/n1/lesson-02.json line 473).
- [ ] **m-273** `#/level/N5/grammar/1 (first row) › zh-Hant-*, en-* (all 12) › scripts/review/out/shots/en-light-375/037-grammar-lesson-N5-1.png`
  - Problem: The gloss of 〜は〜です is 'N1 is N2' / 'N1 是 N2', and 〜の〜 is "N1's N2" / 'N1 的 N2'. On a JLPT site N1 and N2 are the level names, so a beginner (N5 page!) reads it as 'level N1 is level N2'.
  - Fix: In the N5 grammar data for n5-g-001 (〜は〜です) and the 〜の〜 point, replace N1/N2 with 'noun A / noun B' (en: 'A is B', "A's B"; zh-Hant: 'A 是 B', 'A 的 B'), or use 名詞1/名詞2. Check the same in the 040 title line 'N 在（某個地方）', which uses a bare N.
- [ ] **m-274** `#/level/N5/grammar/{1} (bottom 'Next lesson →' link), also 038, 039 › all 12 variants of each › scripts/review/out/shots/zh-Hant-light-768/037-grammar-lesson-N5-1.png`
  - Problem: The 'Next lesson →' / '下一課 →' link floats at an odd position: at 375 it sits at x≈242-308 (not on the right edge, not centred), at 768 and 1280 it is in the right third of the content column, not aligned with the right edge of the cards or the main button above it. It also has no visible button/link styling and is below 44 px height only by padding.
  - Fix: In the grammar lesson page (src/pages, where the 'next lesson' link is rendered) make the row `flex justify-end` (or `justify-between` with a 'previous lesson' link) with `px-0`, and give the link `min-h-11 inline-flex items-center` so it aligns with the right edge of the list and is a 44 px target.
- [ ] **m-275** `#/grammar/n5-g-010, #/grammar/n3-g-001, #/grammar/n1-g-001 (listen buttons in the example list) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/040-grammar-point-N5.png`
  - Problem: The speaker (聆聽 / Listen) button next to every example sentence is 36x36 px (measure.json smallTargets, 4 per screen), under 44 px on the 375 screens, and the icon is small and pale.
  - Fix: In the example-sentence component (src/components/, the button with classes 'inline-flex shrink-0 items-center justify-center rounded-full'), change the size from h-9 w-9 to `h-11 w-11` (or keep the 36px look and add `min-h-11 min-w-11` with negative margin).
- [ ] **m-276** `#/grammar/n3-g-001 (Formation box, Explanation/Notes) › en-light-375, zh-Hant-light-375 (all 375 variants) › scripts/review/out/shots/zh-Hant-light-375/041-grammar-point-N3.png`
  - Problem: The Formation box joins four patterns in one long line ('V辞書形／Vている／Vない形 + うちに；い形容詞 + うちに；...'), which wraps inside a word at 375 ('うち / に'). Japanese expressions in the English prose also break across lines ('〜ようになる, 〜 / てしまう', '〜は場所で / す', '卒業する / うちに'). In the English page the formation terms (辞書形, い形容詞, な形容詞) are left in Japanese without an English label.
  - Fix: Split the formation string on '；' and render one pattern per line in the Formation card; wrap Japanese runs inside Explanation/Notes in a span with `style=word-break:keep-all` (or `white-space:nowrap` for runs under ~12 characters); in the en content use 'V dictionary form / V-ている / V-ない form + うちに; i-adj + うちに; na-adj + な + うちに; N + の + うちに'.
- [ ] **m-277** `#/grammar/n5-g-010 (third example) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/040-grammar-point-N5.png`
  - Problem: The highlight pill around 'にあります' pushes the rest of the sentence: 'エレベーターはどこ にあります' fills the line and 'か。' wraps alone to the next line with a large gap; a similar gap appears before the highlight in '教室 にいます'.
  - Fix: In the highlight span of the example sentence (src/components/Ja.tsx or the example component) use `padding-inline: 0.1em` instead of the current larger padding and `box-decoration-break: clone`; wrap the final punctuation with the preceding word (`white-space:nowrap` on 'ますか。') so a lone 'か。' cannot start a line.
- [ ] **m-278** `#/level/N1/grammar/1 (row 〜そばから) › en-light-375, en-light-1280 › scripts/review/out/shots/en-light-375/039-grammar-lesson-N1-1.png`
  - Problem: The English gloss of 〜そばから reads 'no sooner ... than (it is undone again); as fast as ...', which is garbled: the meaning is 'no sooner has ... than ... (again and again)'. The 〜折から row also leaves Japanese in the gloss: '(折から) at a time when'.
  - Fix: In the N1 grammar data for 〜そばから change the en gloss to 'no sooner ... than ... (again); as soon as ... (repeatedly)'; for 〜折（に）／〜折から rewrite to 'on the occasion of ...; when ...; at a time when ..., (so)' without the Japanese '(折から)'.
- [ ] **m-279** `#/kanji/n1-k-010 (stroke order), also 045-kanji-page-N5 › all 12 variants, worst at 375 › scripts/review/out/shots/zh-Hant-dark-375/046-kanji-page-N1.png`
  - Problem: The stroke-number labels in the stroke-order drawing are about 9 px tall and collide: for 価 the numbers 4 and 5 are printed on top of each other, 6/7 and 8 sit on the strokes, and the thin red numbers are almost invisible on the dark card (7 and 1 nearly vanish). The caption also shows the stroke count twice (4 畫 / 8 strokes next to Replay, and again in the badge row).
  - Fix: In the stroke-order component (src/components/, StrokeOrder / data-testid="stroke-order") raise the label font to at least 11-12 px, offset each number away from its stroke start (and nudge a label when it is closer than ~10 px to the previous one), use a lighter red such as dark:fill-rose-300 in dark mode, and drop the stroke count from the caption since the badge already shows it.
- [ ] **m-280** `#/kanji/n5-k-021 and #/kanji/n1-k-010 (stroke order) › zh-Hant and en at 375 › scripts/review/out/shots/en-light-375/045-kanji-page-N5.png`
  - Problem: The text buttons "Replay" and "Hide numbers" (重播 / 隱藏筆順數字) are only 20 px high, and the three "Listen" speaker buttons on the word cards are 36 px, under the 44 px target at 375 (measure.json smallTargets).
  - Fix: Give the two figcaption buttons `min-h-11 px-2 inline-flex items-center` and make the Listen button `h-11 w-11` (it is `inline-flex shrink-0` at 36 px now) in the kanji detail and word cards.
- [ ] **m-281** `#/level/N1/kanji/1 (card for 製) › en-light-375, en-light-768, en-light-1280, en-dark-375, en-dark-768, en-dark-1280 › scripts/review/out/shots/en-light-375/044-kanji-lesson-N1-1.png`
  - Problem: The English meaning of 製 is cut off in the data and ends in a literal ellipsis: "manufacture, made in...".
  - Fix: Fix the English meaning of n1 kanji 製 in content/ (the kanji meaning field): replace "manufacture, made in..." with a complete gloss such as "manufacture, make, made in (a country)".
- [ ] **m-282** `#/level/N5/kanji/1 (and every kanji lesson card) › en-light-375, en-light-768, en-light-1280, en-dark-375, en-dark-768, en-dark-1280 › scripts/review/out/shots/en-light-375/043-kanji-lesson-N5-1.png`
  - Problem: The stroke count is not pluralised: the card for 一 reads "1 strokes" (also on any kanji with 1 stroke elsewhere).
  - Fix: In the kanji lesson card and kanji page, use a plural-aware string in src/i18n (e.g. `strokes_one: "{{count}} stroke"`, `strokes_other: "{{count}} strokes"`) instead of a fixed "{n} strokes".
- [ ] **m-283** `#/level/N1/kanji/1 (card for 株) › zh-Hant-light-375, en-light-375 and all other variants › scripts/review/out/shots/zh-Hant-light-375/044-kanji-lesson-N1-1.png`
  - Problem: The 株 card lists only the kun reading かぶ; the on reading シュ (株式, 株主) is missing, so the N1 reading list is incomplete.
  - Fix: Add the on reading シュ to n1 kanji 株 in content/ (keep かぶ as kun), then re-run the kanji data validation.
- [ ] **m-284** `#/word/n5-v-0048 and #/kanji/n5-k-021 (word header and word cards) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/047-word-verb.png`
  - Problem: The reading is repeated: 行く shows furigana い above the word and the reading line いく under it, and the page title above shows the same word with furigana again; on the kanji page the cards for 五 / 五つ / 五日 show furigana above plus an identical kana line below.
  - Fix: In src/pages/WordPage (header) and the kanji-page word card show either ruby or the separate reading line, not both; hide the reading line when ruby is rendered and drop the ruby from the back-arrow page title.
- [ ] **m-285** `#/word/n5-v-0048 (conjugation note and exception line) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/047-word-verb.png`
  - Problem: At 375 the exception footnote leaves an orphan ("て." / "行いて" wrapped to "いて"), the 使役受身形 alternative "也可以用 行かせられる" leaves "る" alone on a third line, and the ruby above 飲む/話す/寝る in the explanation paragraph touches the line above.
  - Fix: Set `text-wrap: pretty` (`text-pretty`) and `leading-relaxed` on the conjugation rule note, exception note and the alternative-form line, and add `whitespace-nowrap` around each Japanese word (e.g. 行かせられる) so a word is not split.
- [ ] **m-286** `#/word/n5-v-0070 and #/word/n5-v-0048 (conjugation table) › en-light-375, en-light-768, en-light-1280, en-dark-375, en-dark-768, en-dark-1280 › scripts/review/out/shots/en-light-375/048-word-verb-ichidan.png`
  - Problem: The English labels for ば形 and たら形 are both just "conditional" (and 辞書形 / past etc. are not distinguished), so two rows of the table cannot be told apart in English.
  - Fix: In src/i18n (en) label them "ba-conditional" and "tara-conditional" (or "conditional (ば)" / "conditional (たら)") and keep the zh strings 條件 / 條件、之後.
- [ ] **m-287** `#/word/n5-v-0070 and #/word/n5-v-0048 › zh-Hant-light-375, zh-Hant-light-768, zh-Hant-light-1280, zh-Hant-dark-375, zh-Hant-dark-768, zh-Hant-dark-1280 › scripts/review/out/shots/zh-Hant-light-375/048-word-verb-ichidan.png`
  - Problem: The verb group is named two ways on one screen: the tag says 二類動詞（一段）, the table heading says 第 II 類動詞（一段動詞） with a Latin numeral and the note says 第 II 類; the numeral style is mixed.
  - Fix: Use one form in src/i18n zh-Hant, e.g. 第二類動詞（一段動詞） in the heading, the note and the tag (and 第一類 for godan), instead of the Roman numerals I / II.
- [ ] **m-288** `#/word/n5-v-0048 (conjugation table) › zh-Hant-light-1280, en-light-1280, en-dark-1280, zh-Hant-dark-1280 › scripts/review/out/shots/en-light-1280/047-word-verb.png`
  - Problem: At 768 and 1280 the conjugation table puts the form name at the far left, the Japanese form at the middle and the speaker button at the far right, so the eye has to travel about 600 px along each row and the right half is mostly empty.
  - Fix: Limit the table to `max-w-xl` (or use a 3-column grid `grid-cols-[14rem_1fr_auto]`) in the conjugation table component so the form, the Japanese word and the speaker button sit close together.
- [ ] **m-289** `#/kanji/n1-k-010 (Japanese vs Chinese note) › zh-Hant-light-375, en-light-375 and the other 10 variants › scripts/review/out/shots/zh-Hant-light-375/046-kanji-page-N1.png`
  - Problem: The furigana inside the note box (か, かかく, ぶっか, ひょうか, にし, かい) is rendered at about 6 px and is practically unreadable; in dark mode the note box is a neutral brown-grey that does not match the navy cards.
  - Fix: In the note component render ruby with `rt` at least 0.55em (about 8-9 px) and `leading-loose` on the paragraph; for dark mode use `dark:bg-amber-950/30 dark:border-amber-900` instead of the neutral grey.
- [ ] **m-290** `#/word/n5-v-0061 (noun, no conjugation) › all 12 variants › scripts/review/out/shots/en-light-375/051-word-noun.png`
  - Problem: The conjugation section says the word does not conjugate, yet the page still offers the primary 'Conjugation drill' button (變化練習) and 'Rules and tables' button below it. The main call to action on this screen leads to a drill unrelated to the word.
  - Fix: In src/pages/Word.tsx (lines 83-90), render the grid with the reference link and the drill link only when `asVerb || asAdj`; for other words show just the 'Back to the lesson' link (or keep only the 'Rules and tables' link as secondary).
- [ ] **m-291** `#/word/n5-v-0239 (conjugation table) › zh-Hant-light-375, en-dark-375, all 768/1280 variants › scripts/review/out/shots/zh-Hant-light-375/050-word-na-adjective.png`
  - Problem: In the conjugation table the furigana (げんき) of each form sits directly on the divider line of the row above, so the rows look cramped and the ruby nearly touches the border. At 375, 元気じゃなかった and 元気ではなかった also wrap to leave an orphan 'った' / 'かった' on a second line.
  - Fix: In the conjugation row component (src/components/ConjugationTable.tsx or the Forms component used by src/pages/Word.tsx) add vertical padding to rows containing ruby (e.g. `py-3` or `pt-4`) and allow the form text to use more of the row at 375 (shrink the label column, e.g. `basis-2/5` for the label and `min-w-0 flex-1` for the form).
- [ ] **m-292** `#/word/n5-v-0239 and #/word/n5-v-0061 (word card) › all 12 variants › scripts/review/out/shots/en-light-1280/051-word-noun.png`
  - Problem: On words with kanji the reading is shown twice, as ruby above the headword (げんき / いっしょ) and again as a plain kana line directly under it. The page header also repeats the headword with ruby. This is redundant and adds noise above the meaning.
  - Fix: In src/components/VocabCard.tsx either drop the separate reading line when the headword is already rendered with furigana, or drop the ruby on the headword and keep only the reading line.
- [ ] **m-293** `#/reading/n5-rd-005 (before answering) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/060-reading-medium.png`
  - Problem: At 375 px the answer options break Japanese badly: a single character is left alone on the second line (「安くて、小さいパンで / す。」, 「朝ご飯に食べるパンで / す。」, 「おばあさんがくれたパン / です。」) and 「「私」が買った小さいパ / ンです。」 is split in the middle of a word. The options become two lines tall for one orphan character.
  - Fix: On the option text (reading answer option in src/components/, the element that renders the choice label) add `text-wrap: pretty` (Tailwind `text-pretty`) and `line-break: strict`, so the last line is never a single character.
- [ ] **m-294** `#/reading/n5-rd-001 and #/reading/n5-rd-005 › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/060-reading-medium.png`
  - Problem: Words with furigana get an extra gap after them (「教室 です。」, 「郵便局 へ」, 「食堂 の前」, 「先週 の土曜日」) and the first line of a paragraph starts with a visible indent (「 私のアパート」, 「 先週」) because the ruby annotation is wider than its base text. Words without furigana sit tight, so letter spacing looks uneven. The furigana itself is very small (about 9 px), hard to read on a phone.
  - Fix: In the ruby/furigana component and its CSS, give the `rt` a `ruby-overhang: auto` or `ruby-align: center` and set `rt` to `font-size: 0.55em; line-height: 1`, plus `ruby-position: over`. Make furigana at least 10-11 px at 375 (for example `font-size: max(0.55em, 10px)`) and avoid whitespace text nodes between `ruby` and the following kana.
- [ ] **m-295** `#/level/N2/reading/thematic › zh-Hant-light-375, zh-Hant-light-768, zh-Hant-light-1280, zh-Hant-dark-375, zh-Hant-dark-768, zh-Hant-dark-1280 › scripts/review/out/shots/zh-Hant-light-375/056-reading-list-thematic.png`
  - Problem: The second passage title in zh-Hant uses Japanese-style double corner brackets 『普通』是誰決定的？, which render with a different (Japanese) glyph and a visible left gap, so the row text starts further right than row 1. In Taiwan usage the primary quotation marks are 「」; 『』 is only for a quote inside a quote. The English title is also different in wording from the section name (zh 主張理解（長篇） vs en Thematic comprehension).
  - Fix: In the N2 thematic reading content (the title_zh of the second passage in content/ for N2 reading thematic) change 『普通』是誰決定的？ to 「普通」是誰決定的？. Optionally align the category label zh 主張理解（長篇） with en 'Thematic comprehension' (for example 主題理解).
- [ ] **m-296** `#/reading/n5-rd-001 and #/reading/n5-rd-005 › zh-Hant-light-375, zh-Hant-light-768, zh-Hant-light-1280, en-light-375, en-light-768, en-light-1280 › scripts/review/out/shots/en-light-375/059-reading-short.png`
  - Problem: In light mode the disabled 'Check answers' / 核對答案 button has grey-blue text on a light grey-blue fill (about 3:1 contrast), so the label is hard to read; the main action of the screen looks faded. In en the small label 'READ THE TEXT AND ANSWER THE QUESTION' is all caps and wraps to two lines at 375.
  - Fix: In the primary button disabled style (src/components/, the button used for 'Check answers') use a darker label colour such as `disabled:text-slate-600` on `disabled:bg-slate-200` so the contrast is at least 4.5:1. For the type label drop the `uppercase` class or shorten the en string so it fits on one line at 375.
- [ ] **m-297** `#/reading/n5-rd-008 (notice table) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/064-reading-info.png`
  - Problem: In the notice table the four columns are squeezed to about 55-70 px at 375: the header クラス breaks as クラ/ス, every cell 海クラス, 空クラス, 山クラス, 川クラス breaks as 海ク/ラス, and 歳 sits alone on a second line (4〜6 / 歳). The notice title also breaks as プ/ール. Table cells are hard to scan.
  - Fix: In src/components/reading.tsx (NoticeBlock, the table at line 17) keep short cells whole: add `whitespace-nowrap` to the th and td, and keep the existing `overflow-x-auto` wrapper (for example `min-w-max` on the table) so the table scrolls inside its own box. Also add `break-keep` or `text-balance` to the notice title.
- [ ] **m-298** `#/reading/* (question label) › en-light-375, en-dark-375 (screens 061, 062, 063, 064, 066; 065 shows 'CHOOSE WHAT FITS THE NUMBERED BLANK') › scripts/review/out/shots/en-light-375/061-reading-long.png`
  - Problem: The all-caps tracking-wide label above each question ('READ THE TEXT AND ANSWER THE QUESTION', 'CHOOSE WHAT FITS THE NUMBERED BLANK') wraps to two lines at 375 and leaves 'QUESTION' or 'BLANK' alone on the second line. It is also shouty compared with the zh-Hant label.
  - Fix: In src/i18n/en.json (q.reading, line 166, and the cloze label) use a shorter string such as 'Read and answer' / 'Fill the blank', or drop the `uppercase` class from the label element that renders it so it fits on one line.
- [ ] **m-299** `#/reading/n2-rd-011, n3-rd-011, n2-rd-013, n1-rd-011 › all 12 variants (clearest at 768) › scripts/review/out/shots/zh-Hant-light-768/062-reading-integrated.png`
  - Problem: Words that carry glossary highlighting (同僚, 情報, 文章, 優秀, 条件, 縮尺, 測量, 愛着, 休憩中) get a visible gap before and after them, for example '同僚 と顔', '情報 で埋めて', '優秀 な人'. The gap is larger than normal letter spacing and breaks the rhythm of the sentence. In the question stem of 062 Q2 the furigana どうりょう and ちょくせつ and かお run into each other.
  - Fix: In the glossary-word span used by the Ja component (src/components/ruby or the passage renderer in src/pages/Skills.tsx), remove horizontal padding or margin on the highlighted span and set `ruby-align: center` / `ruby-overhang: auto`, so the span adds no extra space.
- [ ] **m-300** `#/reading/n5-rd-001 › zh-Hant-light-375, en-light-375 and all other variants › scripts/review/out/shots/zh-Hant-light-375/067-reading-short-checked.png`
  - Problem: In the glossary box (本文詞語 / Words in this text) the Japanese word column has no fixed width, so the meaning text starts at a different x position and baseline on every row (e.g. メモ vs 出しに行きます vs 待っています), and rows with furigana have uneven height. It looks ragged.
  - Fix: Make each glossary row a two-column grid with a fixed first column (for example grid-cols-[8rem_1fr] items-baseline, or min-w-[7rem]) in the glossary component used by src/pages for reading passages, so all meanings align.
- [ ] **m-301** `#/reading/n5-rd-001 › zh-Hant-light-375 › scripts/review/out/shots/zh-Hant-light-375/067-reading-short-checked.png`
  - Problem: The glossary meaning for 出しに行きます is the bare '去寄', which is not natural Taiwan Chinese and reads like a fragment (English says 'go to send (it)').
  - Fix: Change the zh-Hant gloss of 出しに行きます in the n5-rd-001 passage glossary content to '去寄（信、包裹）' or '去寄出'.
- [ ] **m-302** `#/level/N5/listening/task › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/068-listening-list-task.png`
  - Problem: At 375 the English title 'Task-based comprehension · N5' wraps and leaves 'N5' alone on a second line, and the two-line title sits tight against the intro sentence below it (no gap), unlike the zh title and the other list screens.
  - Fix: Shorten the English title string for the listening task category in src/i18n (for example 'Task comprehension · N5'), and give the page header a bottom margin (mb-2/mb-3) so a wrapped title does not touch the description.
- [ ] **m-303** `#/level/N5/listening/quick › zh-Hant-light-375, zh-Hant-dark-375 › scripts/review/out/shots/zh-Hant-light-375/072-listening-list-quick.png`
  - Problem: The zh-Hant intro '聽到一句短短的話，選出最適當的回應。選項只會唸出來。' wraps at 375 so that the single character '來。' is left alone on the second line.
  - Fix: Shorten the string in src/i18n (zh-Hant), for example '聽一句短話，選出最適當的回應。選項只會唸出來。', so it fits on one line or wraps more evenly.
- [ ] **m-304** `#/listening/n5-ls-001 (and 075 to 078), note under the answer choices › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-dark-375/074-listening-task.png`
  - Problem: The hint "先播放錄音再作答。..." / "Play the recording, then choose..." is drawn in a fully rounded pill; at 375 it wraps to two lines and the pill ends become a stretched capsule with text touching the curved ends.
  - Fix: Where this hint is rendered in src/components/questions.tsx, use `rounded-lg` (or `rounded-xl px-3 py-2`) instead of `rounded-full` so a two-line hint keeps a normal box shape.
- [ ] **m-305** `#/listening/n3-ls-017 (and 077, 078), hidden choices before playback › zh-Hant-light-375, en-light-1280 › scripts/review/out/shots/en-light-1280/076-listening-summary.png`
  - Problem: The hidden answer choices show only a tiny pale grey "・・・" (light mode, especially English where it is thin middle dots) that is very low contrast, so the rows look empty rather than "audio only".
  - Fix: Where the choices are masked in src/components/questions.tsx, render the placeholder with `text-slate-500 dark:text-slate-400` and a larger size (`text-lg tracking-widest`), optionally adding an "audio only" label.
- [ ] **m-306** `#/level/N2/listening/integrated › en-light-375, en-light-1280 vs zh-Hant-light-375 › scripts/review/out/shots/en-light-375/073-listening-list-integrated.png`
  - Problem: List row titles and the page title are bold in zh-Hant but regular weight in English (e.g. "Choosing a summer trip"), so the two language versions of the same list look inconsistent and the English rows look less like tappable items.
  - Fix: Give the row title in the listening list page (src/pages, listening item list) an explicit `font-semibold` instead of relying on the language font default.
- [ ] **m-307** `#/kana (detail dialog あ) › all 12 variants, worst in dark › scripts/review/out/shots/zh-Hant-dark-375/084-kana-detail.png`
  - Problem: The stroke numbers 1, 2, 3 are about 9 px, thin and pink/crimson. On the dark card they have poor contrast and sit on or beside the white glyph. The Replay / Hide numbers controls are small text links (about 20 px high) at 375.
  - Fix: In the stroke-order drawing (src/components/study.tsx) draw the numbers at 12-14 px, bold, in a lighter colour in dark mode (for example `fill-rose-300` under `dark:`). Give Replay and Hide numbers `min-h-11` hit areas.
- [ ] **m-308** `#/listening/n5-ls-001 (answered) › zh-Hant-light-375, en-light-768 › scripts/review/out/shots/zh-Hant-light-375/081-listening-task-answered.png`
  - Problem: The options that were not chosen (ペン, ノート) are dimmed so much that their text and the number circle are very light grey on white (and dark grey on dark). They are hard to read in both themes.
  - Fix: Reduce the fade on unchosen answered options: use `opacity-75` or a text colour of at least 4.5:1 contrast instead of the current stronger fade.
- [ ] **m-309** `#/listening/n5-ls-001 (answered) › zh-Hant-* › scripts/review/out/shots/zh-Hant-light-768/081-listening-task-answered.png`
  - Problem: In the explanation, the text reads 「いいえ」 ；筆記本則是… with a stray space before the full-width semicolon. The Japanese quote is followed by a space that Chinese typography does not need.
  - Fix: In the explanation text of n5-ls-001 (the zh-Hant explanation field in the listening data), remove the space: 「いいえ」；筆記本則是「要りません」（不需要）。
- [ ] **m-310** `#/listening/n5-ls-001 (transcript open) › all 12 variants, best seen at 375 › scripts/review/out/shots/zh-Hant-light-375/080-listening-task-playing.png`
  - Problem: In the transcript the highlighted current line (教室で先生と…) starts with a small indent, so it does not align with the other lines. At 375 the speaker column plus left padding make Japanese lines wrap early, leaving a lone 「す。」 or 「か。」 on a new line.
  - Fix: In the transcript row in src/components/listening.tsx remove the extra horizontal padding or space inside the highlighted line. At small widths put the speaker label above the line (`flex-col sm:flex-row`) so the Japanese uses the full width.
- [ ] **m-311** `#/kana (katakana tab) › zh-Hant-light-768, zh-Hant-dark-768, en-light-768, en-dark-768 › scripts/review/out/shots/zh-Hant-light-768/083-kana-chart-katakana.png`
  - Problem: The 特殊音 (extended katakana) grid has ragged rows with empty cells: ティ トゥ デュ sit in offset columns, ウィ and シェ stand alone, and the columns do not line up with the rows above. It looks broken.
  - Fix: Lay the extended-kana cells out in a regular grid with the same column count per row (for example `grid-cols-5` with group rows padded, or a single auto-fill grid) and drop the blank placeholder cells, or group them in rows of equal length.
- [ ] **m-312** `#/kana (katakana tab) › all 12 variants › scripts/review/out/shots/en-light-1280/083-kana-chart-katakana.png`
  - Problem: The katakana tab shows the same hiragana example words as the hiragana tab (さくら, ねこ, ごはん, かぜ, えんぴつ, さんぽ, でんしゃ, きょう, おちゃ). A learner studying katakana gets hiragana practice words.
  - Fix: In the kana chart data (the example words per group, used by the kana page), give the katakana tab katakana words, for example テレビ, ドア, パン, カップ, コーヒー, ケーキ, and keep the hiragana words for the hiragana tab.
- [ ] **m-313** `#/kana › zh-Hant-light-768, zh-Hant-dark-768 (bottom of page) › scripts/review/out/shots/zh-Hant-light-768/082-kana-chart-hiragana.png`
  - Problem: In the keyboard typing table the kana column is too narrow: 「っ」 (kitte) wraps to two lines (きっ / て) next to the long explanation.
  - Fix: Give the kana column of the typing table `whitespace-nowrap` and a `min-w-[5rem]` width.
- [ ] **m-314** `#/kana (detail dialog きゃ) › zh-Hant-light-375, zh-Hant-dark-375, zh-Hant-*-768, zh-Hant-*-1280 › scripts/review/out/shots/zh-Hant-light-375/085-kana-detail-yoon.png`
  - Problem: In zh-Hant the two stroke-order captions sit side by side and read as one run: "重播 隱藏筆順數字 4 畫 重播 隱藏筆順數字 3 畫". At 375 the line reaches the dialog edge (x about 355 of 375). It is hard to tell which caption belongs to which character; the small text links (重播, 隱藏筆順數字) are also well under 44 px high. In English the same boxes are stacked and read clearly.
  - Fix: In the kana detail dialog component in src/pages/Kana.tsx (the stroke-order pair of きゃ), make each caption a flex-col or flex-wrap block with fixed column width (e.g. `w-1/2 flex-col items-center gap-1`), give the Replay and Hide-numbers buttons `min-h-11 px-2`, and keep a visible gap between the two columns.
- [ ] **m-315** `#/kana/drill (setup) › zh-Hant-light-375, zh-Hant-dark-375 and the other zh-Hant variants › scripts/review/out/shots/zh-Hant-light-375/086-kana-drill-setup.png`
  - Problem: In zh-Hant every group chip repeats the same word twice ("清音 ・ 清音", "濁音 ・ 濁音", "半濁音 ・ 半濁音", "拗音 ・ 拗音") because the Japanese term and its Chinese title are identical. The doubled text with furigana over the first copy is noise and makes the chips wider (five wrapped rows at 375).
  - Fix: In src/pages/Kana.tsx (group chips in KanaDrill, around line 295) show `<Loc text={title.title} />` after the dot only when its text differs from title.ja, e.g. `{title.title.zhHant !== title.ja && <> · <Loc text={title.title} /></>}`. The same duplicate appears in the heading "清音 清音" on the #/kana page.
- [ ] **m-316** `#/kana/drill (setup) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/086-kana-drill-setup.png`
  - Problem: On the 375 images the option controls are about 34 to 36 px high (group chips 34 px, segmented buttons for Script, Drill type and Questions about 36 px), below the 44 px touch target, and the chips are only about 8 px apart.
  - Fix: In src/pages/Kana.tsx the group chip class `px-3 py-1.5` should become `px-3 py-2.5 min-h-11`; in the Segmented component in src/components/ui.tsx give each option `min-h-11`.
- [ ] **m-317** `#/kana/test (question 1) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/092-kana-test-question.png`
  - Problem: On the 375 screens the question-number chips (1 to 20) are about 36 px high and the finish link (交卷 / Finish test) is a bare text link about 20 px high, both under the 44 px tap target; the chips sit close together.
  - Fix: In the kana test page (src/pages, the question-number grid and the finish button) give the chips `min-h-11 min-w-11` and the finish link `inline-flex min-h-11 items-center`.
- [ ] **m-318** `#/topic/pronunciation?level=N5 (tables in sections 2 and 3) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/094-topic-pronunciation.png`
  - Problem: Four-column tables at 375 squeeze the Japanese columns so words break in the middle: おばさ/ん, おじさ/ん, おばあ/さん, きっ/て, おっ/と, さっ/か, いっ/て, かっ/こ. Vocabulary pairs are hard to read and compare.
  - Fix: In the topic table component (src/components, table cell renderer) add `whitespace-nowrap` to cells that contain only Japanese text and let the table scroll inside its own `overflow-x-auto` box, or give the meaning column `break-words` so the Japanese column keeps its width.
- [ ] **m-319** `#/topic/pronunciation?level=N5 (tables) › zh-Hant-light-1280, zh-Hant-dark-768, en-light-1280, en-dark-1280 › scripts/review/out/shots/en-light-1280/094-topic-pronunciation.png`
  - Problem: In the tables the meaning cells are top-aligned while the Japanese cells are vertically centred, so the two words of one row sit at different heights (for example ねこ / cat (2 beats)).
  - Fix: In the topic table cell styles use the same vertical alignment for every cell, e.g. `align-middle` on td/th.
- [ ] **m-320** `#/topic/numbers?level=N5 (paragraphs with ruby such as the 2. 百、千和「万」 section) › zh-Hant-light-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/096-topic-numbers.png`
  - Problem: Furigana above kanji inside running text (いちまん にせん, えん, まん) touches or crowds the line above because the paragraph line height is too small for ruby.
  - Fix: Give paragraphs and list items that contain ruby a larger line height, e.g. `leading-loose` or `[&_ruby]:leading-[2]`, in the topic body styles.
- [ ] **m-321** `#/topic/pronunciation?level=N5 scrolled to pitch diagrams › zh-Hant-light-768, zh-Hant-light-1280, en-light-768, en-light-1280 › scripts/review/out/shots/zh-Hant-light-768/095-topic-pronunciation-pitch.png`
  - Problem: The sticky header is translucent and the text scrolling under it shows through as a grey smear at the bottom of the header; at 1280 the header band is only as wide as the content column.
  - Fix: Make the header background opaque (`bg-white dark:bg-slate-950` instead of a /80 alpha with backdrop blur) in the header component.
- [ ] **m-322** `#/topic/keigo?level=N1 (section 6 phrase list: 'Though very brief, I will conclude my remarks here…') › en-light-768, en-dark-768 (measure.json: overflowX true, 786 px wide at 768 viewport) › scripts/review/out/shots/en-light-768/099-topic-keigo-N1.png`
  - Problem: At 768 px in English an element inside the 'terms' list (dl > div > dd > span) runs 18 px past the viewport (right edge 786 > 768), so the page scrolls horizontally. Cause: a long unbreakable run in the dd (ruby text or a long Japanese string) in the flex row.
  - Fix: In src/components/study.tsx (case 'terms', ~line 193-199) add `break-words [overflow-wrap:anywhere]` to the dd (and `min-w-0` to the Loc span), or drop `flex-nowrap` behaviour for the row; confirm no element exceeds clientWidth at 768.
- [ ] **m-323** `#/topic/keigo?level=N5 (table 4 family words: 弟 さん, 妹 さん) and 100-topic-particles-N5 (妹 は歌が上手です) › all 12 variants › scripts/review/out/shots/zh-Hant-light-1280/098-topic-keigo-N5.png`
  - Problem: Where a one-kanji word carries a long furigana (弟 おとうと, 妹 いもうと), the ruby is wider than the base and pushes the next character away, leaving a visible gap: '弟 さん', '妹 さん', '妹 は歌が'. Same visible gap around ruby words in sentences such as '「 恐縮 」', '拝聴 する', '乗客 は' (099, 102).
  - Fix: In the Ja/ruby renderer (src/components/ruby or the Ja component) use `ruby-align: center` and make the ruby `rt` text `ruby-overhang`/`margin-inline` so overhang over neighbouring kana is allowed (`ruby { ruby-overhang: auto }`), or give the rt a smaller font-size (0.5em) for 3+ kana readings.
- [ ] **m-324** `#/topic/particles?level=N5 (section 2 table 'Example' column, section 3 dialogue and Q/A table) › zh-Hant-*-375, en-*-375 › scripts/review/out/shots/en-light-375/100-topic-particles-N5.png`
  - Problem: At 375 px the example column of tables and the dialogue lines wrap after 4-5 characters ('公園に子供/がいます。', '新しい靴/がほしいで/す。', 'ね/。', 'よ/。') leaving one-character orphan lines and rows 4-6 lines high; dialogue rows are cramped by the speaker label and speaker button.
  - Fix: Same table fix as above (min-w on tables inside overflow-x-auto) and, for dialogue, reduce the speaker-label width `w-14` to `w-8` at <sm in src/components/study.tsx (case 'dialogue', ~line 211) so sentences get more width.
- [ ] **m-325** `#/topic/numbers?level=N5 (0 到 10 table) › all 12 variants › scripts/review/out/shots/zh-Hant-light-1280/097-topic-numbers-table.png`
  - Problem: Rows are vertically misaligned: the Arabic numeral in the first column and the '其他唸法' text sit at the top of the cell while the Japanese kanji (with furigana) sit lower, and 'ゼロ' (no furigana) sits lower than the 0 beside it, so the three cells of one row do not share a baseline.
  - Fix: In src/components/study.tsx set `align-middle` (or `align-baseline`) on the table cell class (cellClass) so all cells of a row align the same way.
- [ ] **m-326** `#/topic/particles/drill/N5 (answered) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/108-topic-drill-answered.png`
  - Problem: The small label 完整句子 / FULL SENTENCE sits directly on top of the furigana of the sentence below (どようび touches the label) with no gap.
  - Fix: In the explanation box in src/components/Session.tsx (the full-sentence block), add `mb-1.5` to the label and `pt-1` / `leading-loose` to the Japanese sentence line so the ruby has room.
- [ ] **m-327** `#/topic/particles/drill/N5 (answered) › all 12 variants › scripts/review/out/shots/en-light-768/108-topic-drill-answered.png`
  - Problem: After answering, the blank in the question still shows an empty line instead of the chosen particle; only the lower box shows the full sentence.
  - Fix: In src/components/Session.tsx/questions.tsx render the correct (or chosen) option inside the blank once the question is answered, e.g. coloured green for correct and red for wrong.
- [ ] **m-328** `#/topic/sentence-basics, 103, 105, 106 (example sentences) › all variants › scripts/review/out/shots/zh-Hant-light-1280/105-topic-giving-receiving-N4.png`
  - Problem: A stray space appears after some words that carry furigana in running Japanese: 授業中 に, 弟 は, 妹 に英語を, 隣の人が 弟 に, 先週 は, 留学生 は, 勉強 します, 社長 に. It looks like a missing particle gap and is uneven next to other ruby words.
  - Fix: In the furigana renderer (src/components/Ja.tsx or the ruby helper it uses) remove the horizontal padding or margin added for ruby that is wider than its base text (ruby-overhang/`ruby-align`), or add `ruby-overhang: none` so the reading does not push neighbouring characters.
- [ ] **m-329** `#/topic/onomatopoeia?level=N3 (section 6 title and contents) › all variants › scripts/review/out/shots/en-light-375/103-topic-onomatopoeia-N3.png`
  - Problem: The section title 'Pairs with and without ˝' (zh: 有「˝」和沒有「˝」) shows a stray accent-like mark instead of the intended small tsu or voiced mark, so the title is unclear.
  - Fix: In src/data/topics/onomatopoeia.json fix the section 6 title (en and zhHant) to name the kana explicitly, e.g. 'Pairs with and without っ' or 'With and without 〜っ'.
- [ ] **m-330** `#/guide/N2 (also 110-guide-N5, 112-guide-N1) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/111-guide-N2.png`
  - Problem: The two exam tables are too cramped at 375. In zh-Hant the time and score cells break inside a number plus unit (「105 分 / 鐘」, 「155 分 / 鐘」) and the headers split mid-word (「分數範 / 圍」, 「基準分 / 數」). In English the time column wraps (「20 / min」, 「105 / min」) and the first column wraps to four lines (Language / Knowledge / (Vocabulary, / Grammar)).
  - Fix: In the guide table component (src/pages/Guide.tsx or the shared table styles) add `whitespace-nowrap` to the number cells and header cells of the Time, Range and Sectional pass mark columns, reduce the cell padding at narrow widths (`px-1 sm:px-3`), and let the first column take the remaining width.
- [ ] **m-331** `#/guide/N5 (also 111, 112) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/110-guide-N5.png`
  - Problem: In the question-type accordion rows at 375 the mock-exam count label is pushed onto its own line and wraps awkwardly: 「模 / 擬考 2 題」 (a single 模 stays on the first line) and 「1 in our / mock」. Long Japanese subtitles with furigana also wrap onto three lines (「文の文法2（文 / の組み立て）」).
  - Fix: In the question-type <summary> row make the count a `whitespace-nowrap` element (`shrink-0 whitespace-nowrap`) inside a flex-wrap container, so the whole 「模擬考 2 題」 / 「2 in our mock」 moves to the next line as one unit.
- [ ] **m-332** `#/guide/N1 (also 110, 111) › zh-Hant-light-768, zh-Hant-light-1280 › scripts/review/out/shots/zh-Hant-light-1280/112-guide-N1.png`
  - Problem: In the zh-Hant guide the 資料來源 (Sources) links are shown with their English titles (「Test sections, test times and composition of test items」, 「N5: purposes of test items (PDF)」, 「FAQ: scaled scores」) next to Chinese 「存檔頁面」. Taiwanese readers see a mix of languages in an interface string list.
  - Fix: Add a zh-Hant label for each source link in src/i18n (for example 「考試科目、考試時間與題型」, 「計分科目、合格標準與成績報告」, 「N5：測驗項目的目的（PDF）」, 「常見問題：尺度分數」) and use it when the language is zh-Hant, or mark the English titles with 「（英文）」.
- [ ] **m-333** `#/topic/particles/drill/N5 › en-light-768, en-dark-768, en-light-1280, en-dark-1280, zh-Hant-light-768 › scripts/review/out/shots/en-light-768/109-topic-drill-summary.png`
  - Problem: In the header navigation the red count badges on Review and Mistakes sit on top of the last letters of the labels (「Revie」 with the w covered, 「Mistake」 with the s covered; zh-Hant 「複習」 and 「錯題」 the second character is covered).
  - Fix: In the header nav link component (src/components/Header or Layout) put the badge after the label in the flow (`ml-1 inline-flex`) instead of `absolute -right-2 -top-1`, or add `pr-3` to the links that can show a badge.
- [ ] **m-334** `#/topic/particles/drill/N5 › zh-Hant-light-375, en-light-375 › scripts/review/out/shots/zh-Hant-light-375/109-topic-drill-summary.png`
  - Problem: In the missed-question cards at 375 the fill-in blank is a wide inline box, so sentences break in the middle of a word and the blank stays on the first line: 「東京から京都まで何時間 ＿＿ か / かりますか」, 「来てくださ / い。」, 「大きいデパートがあ / ります。」. Several lines also end after a single character.
  - Fix: In the blank component used by the summary cards (src/components/questions.tsx) give the blank `inline-block min-w-[3rem] max-w-[5rem]` and use `word-break: keep-all` / `line-break: strict` on the Japanese sentence so words are not cut inside 「ください」, 「かかります」, 「あります」.
- [ ] **m-335** `#/conjugation/drill (with accuracy table) › zh-Hant-light-768, zh-Hant-light-1280, en-light-768, en-light-1280 (and dark) › scripts/review/out/shots/en-light-1280/119-conj-drill-setup-progress.png`
  - Problem: On 768 and 1280 the red count badges on the Review and Mistakes header links sit on top of the last letter of the label ('Review' loses its w, 'Mistakes' its s, and 複習/錯題 lose part of 習/題).
  - Fix: In the header nav component (src/components/, the Review/Mistakes badge), move the badge off the text: position it `-right-3 -top-2` with `absolute`, or give the link `pr-4` and render the badge inline after the label.
- [ ] **m-336** `#/conjugation (irregular verb table) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/117-conjugation-tables.png`
  - Problem: In the irregular verb table at 375 the first column takes too much width, so 'しなかった' breaks inside the word ('しなかっ' / 'た') and the row becomes taller than the others.
  - Fix: In the irregular-verb table in src/pages/Conjugation.tsx (the する/来る table) set the first column to `w-[6.5rem] sm:w-auto` with `text-xs`, and add `whitespace-nowrap` to the する and 来る cells so Japanese forms never split.
- [ ] **m-337** `#/conjugation › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/116-conjugation.png`
  - Problem: At 375 the English explanatory text breaks inside Japanese tokens: 'ます-form' is split as 'ま / す-form', and ～って breaks to '～ / って', and the single character 書 or 止 is left alone at the end of a line followed by the example list on the next line.
  - Fix: Wrap Japanese fragments inside English sentences in a nowrap span (for example `<span className="whitespace-nowrap">ます-form</span>`) in the Loc/markup renderer, or add `word-break: keep-all` (`break-keep`) to those paragraphs in src/pages/Conjugation.tsx.
- [ ] **m-338** `#/conjugation/drill/run (typed question) › zh-Hant-light-375, en-light-375 and all other variants › scripts/review/out/shots/en-light-375/120-conj-drill-type.png`
  - Problem: The 'Quit' / 結束 control at the top right of the drill is plain small text about 20px high, much under 44px, and is easy to hit by mistake or miss.
  - Fix: In the drill run page (src/pages/ConjugationDrill.tsx, the quit button next to the progress bar) give it `min-h-11 px-3 inline-flex items-center` so the tap target is at least 44px.
- [ ] **m-339** `#/conjugation/drill › zh-Hant-light-375, en-light-375 › scripts/review/out/shots/en-light-375/118-conj-drill-setup.png`
  - Problem: At 375 the form chips (ます形, て形, N4 chips) are about 40px high and the 'N5 forms / All forms / Clear' links are plain text about 20px high; both are under the 44px minimum for touch.
  - Fix: In src/pages/ConjugationDrill.tsx add `min-h-11` to the chip buttons and `min-h-11 inline-flex items-center px-1` to the three quick-select links.
- [ ] **m-340** `#/conjugation/drill/run (multiple choice answered) and #/practice/N5/vocab/7 (answered) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/123-conj-drill-mc-answered.png`
  - Problem: After answering, the chosen wrong option (上げった) and the correct option (上げた, 下午；午後) are told apart only by a red or green border and tint. The option rows carry no check or cross icon or text label. The tick or cross appears only in the feedback panel below, which may be off-screen on a short phone.
  - Fix: In the answered state of the option button in src/components/questions.tsx, add a small trailing icon: ✓ (aria-label correct) on the right option and ✕ on the wrong chosen one, so the result is not shown by colour alone.
- [ ] **m-341** `#/practice/N5/vocab/7 and #/conjugation/drill/run (answered) › zh-Hant-light-375, en-light-375, en-light-1280 › scripts/review/out/shots/en-light-1280/126-practice-mc-correct.png`
  - Problem: The dimmed, non-chosen options in light mode are light grey on near-white and are hard to read. The user cannot easily compare the right answer with the distractors afterwards.
  - Fix: In the answered-state class of the option button in src/components/questions.tsx, use a darker muted text colour, for example text-slate-500 instead of the current lighter grey, so contrast is at least 4.5:1; keep opacity out of the text.
- [ ] **m-342** `#/conjugation/drill/run (group question, rule text) › zh-Hant-light-375, zh-Hant-dark-1280 › scripts/review/out/shots/zh-Hant-light-375/124-conj-drill-group.png`
  - Problem: The verb groups are written with Roman numerals set in a Latin font, '第 Ⅰ 類動詞', '第 Ⅱ 類', '第 Ⅲ 類', with wide gaps around the numeral. The vocab card for the same verb writes '二類動詞（一段）', so the two screens name the groups differently. Taiwan usage is 第一類／第二類／第三類.
  - Fix: In the zh-Hant strings for the conjugation group names and rule text (src/i18n, the conjugation group and rule keys), replace 第Ⅰ類／第Ⅱ類／第Ⅲ類 with 第一類／第二類／第三類 and use the same wording in the POS tag '二類動詞（一段）'.
- [ ] **m-343** `#/practice/N5/vocab/7 (word → meaning) › en-light-375, en-dark-375, en-light-1280 › scripts/review/out/shots/en-light-375/125-practice-mc-before.png`
  - Problem: The English meanings are raw dictionary glosses. Option 4 reads 'father; father (e.g. of a discipline); pioneer (e.g. of field of research)', with 'father' repeated. Option 2 reads 'metre (unit of length); meter; gauge', which mixes British and US spelling. At 375 these wrap over two lines.
  - Fix: In the N5 vocab data for the distractor entries (content/ N5 vocab, 父 and メートル), shorten the English gloss to the first sense, for example 'father' and 'metre', and drop the duplicate 'father; father (e.g. ...)' text.
- [ ] **m-344** `#/practice/N5/vocab/7 (word → meaning) › zh-Hant-light-375, zh-Hant-dark-1280 › scripts/review/out/shots/zh-Hant-light-375/125-practice-mc-before.png`
  - Problem: For the question 午後 the correct zh option is '下午；午後'. It contains the question word itself, so it can be picked without knowing the meaning. The distractors 肉 and 公尺 are also very easy.
  - Fix: In the zh-Hant meaning shown as an answer option (the meaning builder in src/components/questions.tsx or the vocab data for 午後), drop meaning variants that repeat the headword, so the option reads '下午'. Prefer same-category distractors such as 上午 or 晚上.
- [ ] **m-345** `#/practice/N5/vocab/7 (answered, word card) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/126-practice-mc-correct.png`
  - Problem: The word card under the feedback shows the reading twice: as furigana over 午後 and again as a separate line 'ごご' directly below. It takes vertical space and looks like a layout glitch.
  - Fix: In the word card used in the answered state (src/components/ word card), do not render the separate reading line when the headword is already shown with furigana.
- [ ] **m-346** `#/practice/N5/vocab/7 (multiple choice, meaning -> word) › zh-Hant-light-375, zh-Hant-dark-375, zh-Hant-light-768, zh-Hant-dark-768, zh-Hant-light-1280, zh-Hant-dark-1280 (also 128-practice-mc-wrong) › scripts/review/out/shots/zh-Hant-light-375/127-practice-mc-reverse-before.png`
  - Problem: In zh-Hant the question 「哪個詞是這個意思？」 shows only the single character 「早」 as the meaning, and the correct option is 「早い」. The prompt is just the kanji of the answer, so the question is trivial and gives no Chinese meaning (the English version shows 'early; soon; earlier than usual; premature'). The result card for 早い in 128 also shows the bare 「早」 as its gloss. Another option in the same lesson, 速い, is also はやい, so a bare 「早」 is a weak gloss.
  - Fix: In the N5 vocab data (content/vocab/n5/base.json, n5-v-0539 早い, and its zh-Hant meaning source) replace the zh gloss 「早」 with a real Traditional Chinese meaning such as 「早的；快要；比平常早」; add a check that a zh gloss is never identical to or a substring of the headword.
- [ ] **m-347** `#/practice/N5/vocab/7 (typed reading, result) › zh-Hant and en, light and dark, 768 and 1280 › scripts/review/out/shots/en-light-768/131-practice-type-correct.png`
  - Problem: After a typed-reading answer the hint 'Keyboard: 1–4 to answer, Enter to continue' (鍵盤：按 1–4 作答，Enter 繼續) is shown, but there are no options 1–4 on this question type, so the hint is misleading. Also shown on 132-practice-type-wrong.
  - Fix: In src/components/Session.tsx line 268 show `practice.kbd` only for multiple-choice questions, and for typed questions use a hint such as 'Enter to continue' / 'Enter 繼續' (new key practice.kbdType in src/i18n/en.json and zh-Hant.json).
- [ ] **m-348** `#/practice/N5/vocab/7 (multiple choice answered wrong) › all 12 variants › scripts/review/out/shots/en-light-375/128-practice-mc-wrong.png`
  - Problem: The correct option (green) and the chosen wrong option (red) are marked only by border and background colour; the rows carry no check or cross icon or text. The ✕ appears only in the banner below. Red/green is not distinguishable for colour-blind users, and the other two options are only faded.
  - Fix: In the option row in src/components/Session.tsx add a trailing icon: a check mark on the correct option and a cross on the wrongly chosen one (with aria-label), for example `<span aria-hidden>✓</span>` / `<span aria-hidden>✕</span>` right-aligned in the row.
- [ ] **m-349** `#/practice/N5/vocab/7 (matching, two pairs done) › all 12 variants, worst in zh-Hant-dark-375 and en-dark-1280 › scripts/review/out/shots/zh-Hant-dark-375/138-practice-match-progress.png`
  - Problem: Cards of already matched pairs (日曜日 / Sunday, 〜分 / minute) are dimmed to grey text on a faint green tint. In dark mode the grey text on the near-black green is low contrast and the furigana (にちようび, ふん) is almost invisible; in light mode the grey on mint is also weak. The learner can no longer read what was matched, and the matched state is shown only by this tint (no check mark, no pair link).
  - Fix: In the matching question component (src/components/questions.tsx or the match exercise component), keep matched cards at full text contrast: replace the faded text class with the normal text colour (e.g. `text-slate-700 dark:text-slate-200`), keep the ruby opacity at least 70 percent, and add a non-colour cue such as a leading check icon or a shared pair number/badge on both matched cards.
- [ ] **m-350** `#/practice/N5/vocab/7 (answered, explanation card) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/134-practice-listen-after.png`
  - Problem: In the example sentence 弟 は 毎日 牛乳 を飲みます。 the furigana for 牛乳 (ぎゅうにゅう) is wider than its base, runs straight into the ruby of 毎日 (まいにち) so it reads as one string 'まいにちぎゅうにゅう', and the sentence shows uneven spaces between words (弟 は 毎日 牛乳 を飲み) while the rest has none. The ruby text is also only about 8px, hard to read. The reading ごぜん/まいにち is repeated directly under the headword as well as above it.
  - Fix: In the ruby/furigana renderer (src/components/ in the Ruby or Furigana component) add `ruby-align: center` with a minimum 0.15em padding on each ruby segment so neighbouring readings cannot touch, stop inserting spaces between segments (or insert them at the same places consistently), raise the ruby font size to about 0.6em of the base (at least 10px), and hide the separate reading line when the headword already shows furigana.
- [ ] **m-351** `#/practice/N5/vocab/7 (flashcard back) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/136-practice-flash-back.png`
  - Problem: At 375px the example sentence 郵便局は午前九時に開きます。 wraps so that only 'す。' sits alone on a second line, because the audio button takes a column beside the sentence. A leading space also appears before 郵便局 and after it. The furigana here is about 8px.
  - Fix: In the example-sentence row of the flashcard (src/components/ flashcard back), let the sentence take the full width and put the speaker button on the same line as the translation or above the sentence at narrow widths (`flex-wrap` with the button `order-last`), and remove the stray whitespace between ruby segments.
- [ ] **m-352** `Header navigation at 768 and 1280 › zh-Hant and en, light and dark (also seen on 134-138) › scripts/review/out/shots/zh-Hant-light-1280/133-practice-listen-before.png`
  - Problem: The red count badge on 複習/Review and 錯題/Mistakes sits on top of the last character of the label (習, 題, 'w', 's'), partly covering it.
  - Fix: In the header nav component (src/components/, the nav link with the badge), give the badge more offset (e.g. `absolute -right-3 -top-2`) or add `pr-3` to the link so the badge sits beside the text instead of over it.
- [ ] **m-353** `#/practice/N5/vocab/7 (matching) › en-light-375, en-dark-375 (also 138) › scripts/review/out/shots/en-light-375/137-practice-match-start.png`
  - Problem: The prompt 'MATCH EACH WORD WITH ITS MEANING' runs almost into the '60s' timer pill (a few pixels gap) on the same row at 375px.
  - Fix: In the matching header row (src/components/ match exercise), make the row `flex-wrap gap-2` or allow the prompt to wrap with `min-w-0 flex-1` and add `shrink-0` to the timer pill; or shorten the English string to 'Match words and meanings'.
- [ ] **m-354** `#/practice/N5/vocab/7 (matching finished) › en-light-375, zh-Hant-light-375, en-light-768, zh-Hant-light-1280, en-dark-1280 (all 12 variants) › scripts/review/out/shots/en-light-375/139-practice-match-done.png`
  - Problem: After matching, all 10 tiles are dimmed: grey text on pale mint in light mode and grey text on dark teal in dark mode (the furigana is even fainter). The finished pairs are harder to read than the unfinished state, and the tiles show no check mark, only colour.
  - Fix: In the matching component in src/components/questions.tsx (matched tile class), stop lowering the text colour or opacity for matched tiles: use `text-emerald-900 dark:text-emerald-100` and add a small check mark icon to each matched tile.
- [ ] **m-355** `#/practice/N5/vocab/7, #/practice/N5/grammar/1 (all practice states: 139, 141, 142, 143, 144; 140 for the listen and word-link controls) › en-light-375, zh-Hant-dark-375 › scripts/review/out/shots/en-light-375/142-practice-fill-after.png`
  - Problem: Small tap targets that belong to the practice screens' own content: the Quit/結束 link is about 29x20 px, the Details/詳細說明 link under the grammar summary is about 68x20 px, the listen (speaker) buttons on the summary are 36x36 px and the All forms link is 36 px high. Quit ends the session, so an accidental tap is costly.
  - Fix: Give the Quit link in the practice header (the `a.shrink-0 text-sm font-semibold` in src/pages/ practice page) `inline-flex min-h-11 items-center px-2`, give the Details link in the feedback block the same `min-h-11`, and change the listen buttons (`h-9 w-9`) to `h-11 w-11` and the word-link `min-h-9` to `min-h-11`.
- [ ] **m-356** `#/practice/N5/grammar/1 (fill the blank) › zh-Hant-light-375, zh-Hant-dark-1280 (all zh-Hant variants of 141 and 142) › scripts/review/out/shots/zh-Hant-light-375/141-practice-fill-before.png`
  - Problem: The prompt 選出最適合填入括號的答案 says 括號 (parentheses) but the question shows a blank line, not brackets; the natural Taiwan wording is 空格. In 142/144 the formation label reads 接續: with an ASCII colon followed by Japanese and Latin text, and the keyboard hint uses a full-width colon, so punctuation is inconsistent.
  - Fix: In src/i18n (zh-Hant strings for the fill-blank prompt) change to `選出最適合填入空格的答案`; in the grammar formation label use a full-width colon `接續：`.
- [ ] **m-357** `#/practice/N5/vocab/7 (summary) › zh-Hant-light-375, zh-Hant-dark-1280 (all zh-Hant variants) › scripts/review/out/shots/zh-Hant-light-375/140-practice-summary.png`
  - Problem: The score line 13 題答對 8 題 puts the total before the correct count, which reads as '13 answered, correct 8' and is awkward. In the missed-word list the meaning of 早い is shown only as 早 (the word itself, no real gloss), and 半 is glossed 半；…點半, which is a fragment.
  - Fix: In src/i18n (zh-Hant summary score string) use `答對 {correct} / {total} 題` (English stays '8 of 13 correct'). In the N5 vocab data fix the zh meaning of 早い to `早的；快的；還早` and of 半 to `一半；…點半`.
- [ ] **m-358** `#/practice/N5/vocab/7 (summary) › en-light-375, en-dark-375, zh-Hant-light-375, zh-Hant-dark-375 › scripts/review/out/shots/en-light-375/140-practice-summary.png`
  - Problem: The example sentence 日曜日は家でゆっくり休みます。 wraps at 375 so that the final 'す。' sits alone on a second line, breaking the word 休みます.
  - Fix: Keep the sentence together at narrow widths: add `[word-break:keep-all]` or wrap the final okurigana and punctuation in `whitespace-nowrap`, or reduce the sentence text size at 375 (the example-sentence span in src/components/ where the sentence is rendered, shared with the speaker button column).
- [ ] **m-359** `#/practice/N5/grammar/1 (answered) › all 12 variants › scripts/review/out/shots/en-light-768/142-practice-fill-after.png`
  - Problem: After answering, the question line at the top still shows an empty blank (＿＿は私の辞書です。) while the full sentence is printed again in the feedback box below; the answered state looks unfinished and the correct word is far from the blank.
  - Fix: In the fill-in-the-blank question (src/components/questions.tsx) render the chosen/correct option inside the blank once answered, for example a `border-b-2` span with the answer in the correct colour (これ), instead of the empty line.
- [ ] **m-360** `#/practice/N5/grammar/1 (ordering ★ answered) › en-light-375, zh-Hant-dark-375 (all 375 variants) › scripts/review/out/shots/en-light-375/144-practice-order-after.png`
  - Problem: Once answered, the sentence-piece row (こちらは 山田 さん★ です。) sits only about 10 px above the first option, much tighter than the gap in the unanswered state (143), and the hint paragraph disappears, so the layout jumps. The correct option itself carries no icon, only the green colour and border.
  - Fix: In the ordering question (src/components/questions.tsx) keep the same bottom margin on the pieces row in both states (`mb-4`) and add a check icon to the correct option (and a cross icon to a wrong selected one).
- [ ] **m-361** `#/practice/N5/grammar/1 (ordering ★ answered) › en-light-1280, zh-Hant-light-1280 (all variants) › scripts/review/out/shots/zh-Hant-light-1280/144-practice-order-after.png`
  - Problem: The translation of こちらは山田さんです。 is 'This is Ms. Yamada.' / 這位是山田小姐。 but さん is gender neutral and nothing in the sentence says Yamada is a woman.
  - Fix: In the N5 grammar lesson 1 ordering question data use a neutral translation: `This is Yamada-san.` and `這位是山田先生／小姐。` (or `這位是山田。`).
- [ ] **m-362** `#/practice/N5/grammar/1, #/practice/N5/kanji/1 (answered states) › zh-Hant and en, light and dark, all widths › scripts/review/out/shots/zh-Hant-light-375/148-practice-kanji-meaning-after.png`
  - Problem: After answering, the correct and the wrong option rows are told apart only by border and background colour (green vs red). The rows carry no check or cross icon or text label; the only non-colour cue is the cross in the result box below. Users with red/green colour blindness cannot tell which row was right. The rejected options are also greyed to low contrast in light mode.
  - Fix: In src/components/questions.tsx (option state classes near lines 49 and 451) add an icon at the end of the row: a check for the correct option and a cross for the chosen wrong one, with a visually hidden label (aria). Keep the faded options at about 4.5:1 contrast.
- [ ] **m-363** `#/practice/N5/grammar/1 › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 (also 146) › scripts/review/out/shots/zh-Hant-light-375/145-practice-pattern-before.png`
  - Problem: At 375 the question pattern これ／それ／あれ／どれ wraps after the third slash and leaves どれ alone on a second line, with a very large line height, so the prompt looks unbalanced and takes much vertical space.
  - Fix: In the grammar question headline (src/components/questions.tsx) use a smaller size on narrow screens (e.g. `text-3xl sm:text-4xl`) and a tighter `leading-tight`, or add `text-balance`, so the four forms fit on one line or split evenly.
- [ ] **m-364** `#/review (cards due) › en-light-375, en-light-768, en-light-1280, en-dark-375, en-dark-768, en-dark-1280 › scripts/review/out/shots/en-light-375/152-review-due.png`
  - Problem: The English heading reads '20 card(s) are due today.' - the '(s)' pseudo-plural looks unfinished.
  - Fix: In src/i18n/en.json line 203 use proper plural handling (e.g. keys review.intro_one: '{n} card is due today.' and review.intro_other: '{n} cards are due today.') or the wording 'Cards due today: {n}'.
- [ ] **m-365** `#/mistakes (seeded list) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/155-mistakes-list.png`
  - Problem: The 'Remove' / 移除 text button and the 'missed N×' / 答錯 N 次 line above each card are tiny (about 16 px high) text targets, and the speaker icons on the word and example rows are about 18 px; all are below 44 px on a phone and sit close together. The same applies to the 'Quit' / 結束 link on the review session (153) and mistakes practice (156) screens.
  - Fix: In the mistakes page (src/pages/ Mistakes page) give the remove button `min-h-11 px-2` (or a padded hit area via `-m-2 p-2`), and give the speaker buttons `h-10 w-10`; do the same for the Quit link in the session header.
- [ ] **m-366** `#/mistakes (word cards) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/155-mistakes-list.png`
  - Problem: Example sentences wrap in the middle of the verb ending at 375: 行きませ / んでした。 and 入りまし / た。 leave a one- or two-character orphan on its own line, and the large line gap caused by the furigana makes the sentence hard to read. In the card for 昨日 the reading きのう is also shown twice (above the headword and again below it).
  - Fix: Reduce the example sentence size on narrow screens (e.g. `text-base sm:text-lg`) or add `[word-break:keep-all]` with a `<wbr>` after particles/clauses so a sentence breaks at clause boundaries; in the word card drop the second reading line when the headword already shows furigana.
- [ ] **m-367** `#/checkpoint/N5 (question 1 answered) › all variants › scripts/review/out/shots/zh-Hant-light-375/159-checkpoint-question-answered.png`
  - Problem: After choosing an answer the selected option is shown only by a border and tint, and the navigator cell for answered questions differs from unanswered ones only by a very faint tint (visible on cell 1 in 160, light indigo or dark purple on grey). Hard to see which questions are still blank before submitting.
  - Fix: In the navigator cell classes add a clear answered style, for example a check mark or `ring-2 ring-brand-400` plus `font-bold`, and add a legend or an unanswered count next to Finish test.
- [ ] **m-368** `#/checkpoint/N5 (result, failed) › zh-Hant-*, en-* at 375/768/1280 › scripts/review/out/shots/zh-Hant-light-375/161-checkpoint-result-fail.png`
  - Problem: The failed result is 4400-4700 px tall: the review list dumps every missed word and grammar card, and the 'Go to N5' (前往 N5) button is the primary button on a failed result, pointing to the level the learner has just failed to pass instead of review.
  - Fix: In the checkpoint result component cap 'Words and grammar to review' to about 8 items with a 'Show all' toggle, and on fail make 'Take it again' / 再測一次 the primary button and 'Go to N5' the secondary one.
- [ ] **m-369** `#/checkpoint/N5 (result, failed) › zh-Hant-* › scripts/review/out/shots/zh-Hant-light-375/161-checkpoint-result-fail.png`
  - Problem: The Chinese gloss of 八 (はち) is just '八', which repeats the headword and teaches nothing; English shows 'eight; 8'.
  - Fix: In the N5 vocab data entry for 八 set the zh-Hant meaning to '八；數字 8' (or '八（數字）').
- [ ] **m-370** `#/placement › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/165-placement-start.png`
  - Problem: The start card says 'Levels covered right now: N5, N4, N3, N2, N1. More are added as their content is published.' (zh: 其他級別的內容上線後會陸續加入). All five JLPT levels are already covered and no other level exists, so the sentence promises content that will not come and looks unfinished at launch.
  - Fix: Remove the second sentence in the placement.coverage strings: src/i18n/zh-Hant.json line 355 (keep '目前涵蓋的級別：{levels}。' or drop the line) and the same key in src/i18n/en.json. Optionally render it in src/pages/Placement.tsx line 113 only when availableLevels.length < 5.
- [ ] **m-371** `#/checkpoint/N1 and #/placement (question) › zh-Hant-light-375, en-light-375 and the other 375 variants › scripts/review/out/shots/zh-Hant-light-375/164-checkpoint-question-timer.png`
  - Problem: The question-number grid buttons are about 36x34 px and the 'Quit' / 結束 and 'Finish test' / 交卷 controls are plain small text links (about 14 px high). The submit action is the weakest-looking control on the screen and these are under 44 px on a phone. The two different words 結束 and 交卷 also sit on the same screen.
  - Fix: In the question navigator component (Session / checkpoint page), give the grid buttons min-h-11 min-w-11 (or at least a 44 px hit area with padding) and turn 'Finish test' into a bordered button with min-h-11; add py-3 to the Quit link. Use one consistent term in zh-Hant (for example 結束測驗 vs 交卷) for the two actions.
- [ ] **m-372** `#/mock/N5 › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/168-mock-N5-start.png`
  - Problem: The question-type chips are small (about 11-12 px text) and at 375 they wrap badly inside the pill: 'Sentential grammar 2 (sentence composition) × / 4' leaves the count '4' alone on a second line, and the first grammar chip wraps inside a rounded pill. 'Sentential grammar' is also awkward English for 文の文法 (use 'Sentence grammar').
  - Fix: In the mock start page chips add whitespace-nowrap only to the '× n' part (wrap the count in a span with whitespace-nowrap) and use text-xs minimum with rounded-xl instead of rounded-full for multi-line chips; change the English label 'Sentential grammar' to 'Sentence grammar' in src/i18n/en.json.
- [ ] **m-373** `#/mock/N5 section 2 (sentence ordering) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/173-mock-N5-s2-order.png`
  - Problem: At 375 px the ordering sentence わたしは[ ][ ][★][ ]です。 breaks in the middle of the word です: 'で' stays on the line with the blanks and 'す。' drops to a line of its own, leaving a large gap between the lines.
  - Fix: In src/components/questions.tsx (OrderView, blank spans around line 191) make the blank boxes narrower on small screens (e.g. `min-w-10 sm:min-w-12`, `mx-0.5`) so the whole sentence fits one line, and wrap the text after the last blank in `<span className="whitespace-nowrap">` so です。 cannot be split.
- [ ] **m-374** `#/mock/N5 section 2 header row (also 173, 174 in English) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/172-mock-N5-s2-q1.png`
  - Problem: The progress/timer row is squeezed at 375 px in section 2 because of the long sub-section label: zh '第 1 題，共 / 22 題' breaks inside the counter, the quit button wraps vertically ('結 / 束'), and the label '句子文法 1（選擇文法形式）' takes 2 lines. In English 'Question / 1 of 22' and '· Text / grammar' also wrap into 2-3 lines.
  - Fix: In src/components/Test.tsx lines 70-93 use `flex flex-wrap`, put `whitespace-nowrap` / `shrink-0` on the counter span, the timer and the quit button, and move the section/itemType label spans (lines 72-74) into their own row (`basis-full order-last` or a second div) on small screens.
- [ ] **m-375** `#/mock/N5 all questions (169-174) › zh-Hant-light-375, en-light-375 (and dark) › scripts/review/out/shots/en-light-375/169-mock-N5-s1-q1.png`
  - Problem: On the 375 images the question-number buttons are 36x36 px and the 'Quit' (結束) and 'Finish test' (交卷) text buttons are about 20 px high, below the 44 px tap target; Quit sits right next to the timer so mis-taps are likely.
  - Fix: In src/components/Test.tsx change the grid buttons (line 126) to `h-11 w-11` (or `h-10 w-10` with `gap-2`), and give the Quit button (line 86) and the Finish button (line 139) `min-h-11 px-2` (or `py-3`).
- [ ] **m-376** `#/mock/N5 between sections › zh-Hant-light-375, zh-Hant-dark-375 › scripts/review/out/shots/zh-Hant-light-375/171-mock-N5-section-break.png`
  - Problem: The line '下一節：言語知識（文法）・讀解，40 分鐘。' wraps at 375 px leaving the single character '鐘。' on its own line, and '40 分' is separated from '鐘'. The section title also uses the Japanese middle dot '・' in Chinese text.
  - Fix: In src/pages/Mock.tsx line 79 add `text-balance` to the paragraph and wrap the minutes in a nowrap span (e.g. render `{n} 分鐘` with `whitespace-nowrap`), or change the zh-Hant testSection names to use '、' instead of '・'.
- [ ] **m-377** `#/mock/N5 header › zh-Hant-light-375 › scripts/review/out/shots/zh-Hant-light-375/169-mock-N5-s1-q1.png`
  - Problem: The button that leaves the mock test is labelled '結束' (practice.quit), which in Chinese reads as 'finish/end' and is easily confused with '交卷' (submit) at the bottom; the confirmation says '要離開測驗嗎？作答內容不會保留。'.
  - Fix: In src/i18n/zh-Hant.json line 191 change "practice.quit" to "離開" (if it is shared with practice screens, add a separate key for Test.tsx).
- [ ] **m-378** `#/mock/N5 selected choice › zh-Hant-light-375, zh-Hant-light-1280, en-light-768 › scripts/review/out/shots/zh-Hant-light-1280/170-mock-N5-s1-q1-selected.png`
  - Problem: In light mode the number badge of the selected option (the '3') is almost the same colour as the selected row background (light indigo), so the circle disappears and the digit looks faint; selection is shown only by border and tint.
  - Fix: In src/components/questions.tsx (McView option badge) give the selected state its own badge style, e.g. `bg-indigo-600 text-white` for the selected option, which also adds a non-colour cue.
- [ ] **m-379** `#/mock/N5 section 2 text-grammar › all 12 variants › scripts/review/out/shots/zh-Hant-light-768/174-mock-N5-s2-cloze.png`
  - Problem: In the passage the ruby words add visible gaps: '日本語を 勉強 していましたが', ' 先週 の土曜日' (leading space before 先週) and ' 私は母に' at the start of a line, as if a space had been inserted around the ruby element. The current blank number (1) is not highlighted in the passage, so the reader must hunt for '（1）' in a long text, and at 375 the passage is about 630 px tall and pushes the choices below the fold.
  - Fix: Check the passage markup in the content for stray spaces next to {勉強|べんきょう} and {先週|せんしゅう} and remove them; in the cloze renderer (src/components/questions.tsx) wrap the active blank '（n）' in a `<mark>`/`font-bold bg-indigo-100 dark:bg-indigo-900` span and consider `max-h-[40vh] overflow-auto` for the passage box at 375.
- [ ] **m-380** `#/mock/N5 (section 2 reading question) › zh-Hant-light-375, zh-Hant-dark-375 › scripts/review/out/shots/zh-Hant-light-375/175-mock-N5-s2-reading.png`
  - Problem: In the progress row at 375px the 'Quit' link 結束 wraps into two lines (結 / 束) and the status '第 18 題，共 22 題 ・ 內容理解（短篇）' wraps awkwardly (題 / 篇）on its own line).
  - Fix: In the mock exam header row (src/pages/Mock*.tsx, the flex row holding the counter, timer pill and quit button) add `whitespace-nowrap shrink-0` to the timer and the quit button and let the counter text take `min-w-0 flex-1` with `flex-wrap`; or move the quit link to its own line below 400px.
- [ ] **m-381** `#/mock/N5 (result) › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/179-mock-N5-result.png`
  - Problem: In the 'Correct answers by question type' list at 375px every score wraps onto two lines ('6 /' then '7'), making the right-hand column look broken and every row taller than needed.
  - Fix: In the type-breakdown row of the mock result page (src/pages/Mock*.tsx) put `whitespace-nowrap shrink-0 tabular-nums` on the score span so the label wraps instead of the number.
- [ ] **m-382** `#/mock/N5 (listening player) › all 375 variants (also 178-mock-N5-s3-spoken) › scripts/review/out/shots/zh-Hant-light-375/177-mock-N5-s3-q1.png`
  - Problem: The playback-speed buttons 0.7× / 0.85× / 1× in the audio player are about 28px high at 375px, well under the 44px target, and sit close together.
  - Fix: In the audio player component (src/components/) give the speed buttons `min-h-[44px] min-w-[44px]` (or at least `py-2.5 px-3`) on small screens.
- [ ] **m-383** `#/mock/N5 (question navigator) › all 375 variants of 175, 176, 177, 178 › scripts/review/out/shots/en-light-375/177-mock-N5-s3-q1.png`
  - Problem: The question-number tiles in the navigator are about 36px high with 8px gaps at 375px, under the 44px minimum and easy to mis-tap in a 22/24-tile grid.
  - Fix: In the mock question navigator (src/pages/Mock*.tsx) use `h-11 min-w-[44px]` for the tiles on small screens (or accept 40px with larger gap) and keep `gap-2`.
- [ ] **m-384** `#/mock/N5 (quick-response question) › all 12 variants › scripts/review/out/shots/en-light-375/178-mock-N5-s3-spoken.png`
  - Problem: The three choices are shown only as '・ ・ ・' with no sentence explaining that the choices are only heard. A learner may think the content failed to load, and the dots are low-contrast grey.
  - Fix: Add a short hint line above the choices (new i18n key in src/i18n/ zh-Hant and en, e.g. zh-Hant '選項只會用聽的，畫面上不會顯示。' / en 'The choices are only spoken and are not shown on screen.') and use a darker text colour for the placeholder dots.
- [ ] **m-385** `#/mock/N5 (result, all answers open, question 7 wrong answer) › all 12 variants › scripts/review/out/shots/en-light-768/180-mock-N5-result-answers.png`
  - Problem: The learner's wrong choice is marked only by a red border and tint, and the correct choice only by green; there is no text or icon such as 'Your answer' / 'Correct', so the marking relies on colour alone (and is hard to tell apart for colour-blind users).
  - Fix: In the answer-review option row (src/pages/Mock*.tsx or src/components/questions.tsx) add a small badge or icon with text, e.g. '✓ 正解 / Correct' on the right option and '✗ 你的答案 / Your answer' on the chosen wrong option.
- [ ] **m-386** `#/mock/N1 › all 375 variants (also 183, 185, 186; speed buttons on 186) › scripts/review/out/shots/zh-Hant-light-375/186-mock-N1-s2-q1.png`
  - Problem: The question-number grid buttons are 36x36 px and the listening speed buttons (0.7x, 0.85x, 1x) are 36 px high, below 44 px; the grid cells are only 6 px apart on a phone.
  - Fix: In src/components/Test.tsx line ~126 use `h-11 w-11` on mobile (`h-11 w-11 sm:h-9 sm:w-9`, fewer columns), and change `min-h-9` to `min-h-11` on the speed radio buttons in the listening player component.
- [ ] **m-387** `#/mock/N1 (also 184, 185, 186) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/183-mock-N1-s1-usage.png`
  - Problem: Furigana that is wider than its base word pushes the following text away, leaving visible gaps in running Japanese: '全力 で走って', '終電 に間に', '弟 はかろうじて', '住職 は', '修復 の', '鑑賞 を妨げる', '住民 の声', '病院 の広報'.
  - Fix: In the ruby styling (src/components/Furigana or the ruby CSS in src/index.css) let wide readings overhang the neighbouring kana (`ruby-overhang`-like: `rt { margin-inline: -0.25em }`) or use `ruby-align: center` with negative inline margin on rt so the base word does not receive extra padding.
- [ ] **m-388** `#/mock/N1 › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/181-mock-N1-start.png`
  - Problem: Item-type chips use fully rounded pills; when an English label wraps to two lines (e.g. 'Sentential grammar 1 (selecting the grammar form) × 10') the pill becomes an oversized capsule with the text crowded at the edge.
  - Fix: In src/pages/Mock.tsx change the chip class from `rounded-full` to `rounded-lg` and keep `px-2.5 py-1`, so wrapped chips stay tidy.
- [ ] **m-389** `#/mock/N1 (result, per-question-type table) › en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/188-mock-N1-result.png`
  - Problem: In the English 375px result, the long English type names squeeze the score column, so every score wraps onto two lines ("2 /" then "6", "1 /" then "10"). The table looks broken and the scores are hard to read.
  - Fix: In src/pages/Mock.tsx (around line 228) make the score cell `whitespace-nowrap` and `w-px` (or `shrink-0`), and let the label cell take the remaining width and wrap: `<td className="px-4 py-2 text-right tabular-nums whitespace-nowrap">`.
- [ ] **m-390** `#/mock/N1 (result, score by section) › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/zh-Hant-light-375/188-mock-N1-result.png`
  - Problem: At 375px the first section row (言語知識 / Language Knowledge) wraps: the score and the 未達基準 badge drop under the title on the left. The other two rows keep the score and badge on the right, so the three rows look inconsistent.
  - Fix: In src/pages/Mock.tsx (around line 206) give the title `min-w-0 truncate`/shorter text, or put the title on its own line for every row (`flex-col items-start sm:flex-row`) so all rows use the same layout at 375.
- [ ] **m-391** `#/mock/N1 (result, per-question-type table) › all 12 variants › scripts/review/out/shots/zh-Hant-light-768/188-mock-N1-result.png`
  - Problem: "綜合理解" / "Integrated comprehension" appears twice in the type table (reading and listening) with no section label, so the two rows cannot be told apart.
  - Fix: Add the section name to the row label or group the rows under the three section headings in src/pages/Mock.tsx, or give the listening type its own name (聽解 綜合理解 / Integrated comprehension (listening)).
- [ ] **m-392** `#/mock/N1 (listening question) › zh-Hant-*-375, en-*-375 › scripts/review/out/shots/en-light-375/187-mock-N1-s2-integrated.png`
  - Problem: On the 375px test screen the speed buttons (0.7x / 0.85x / 1x, about 30 px high) and the question-number buttons (about 36 px) are under 44 px and close together. They are used on every question.
  - Fix: In src/pages/Mock.tsx and the listening player component, add `min-h-11` to the speed toggle buttons and `h-11 w-11` (or at least `min-h-11`) to the question-number buttons at the mobile size.
- [ ] **m-393** `#/mock/N1 (listening options 1 and 4) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/187-mock-N1-s2-integrated.png`
  - Problem: Options with furigana at the start (商社, 出版社) have an odd gap before and after the ruby word ("商社 のプログラム") and sit indented compared with option 2 (IT企業), so the left edges of the four options do not line up.
  - Fix: Check the ruby renderer (the component that renders {漢字|かな}): the ruby base should not get extra horizontal padding or margin when the ruby text is wider than the base. Use `ruby-align: center` / negative side margins only when the ruby is wider, and remove the fixed side padding.
- [ ] **m-394** `#/search › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/189-search-empty.png`
  - Problem: The search placeholder is cut off at 375px ("…English 或" and "…English or 中").
  - Fix: Shorten search.placeholder in src/i18n/zh-Hant.json line 366 (e.g. "漢字、假名、English 或中文") and in src/i18n/en.json line 366 (e.g. "Kanji, kana, English or 中文"); the text under the field already lists all input types.
- [ ] **m-395** `#/search?q=... (clear button) › zh-Hant-dark-*, en-dark-* › scripts/review/out/shots/zh-Hant-dark-375/190-search-kana.png`
  - Problem: The clear (x) button in the search field is dim blue-grey on a dark field in dark mode (low contrast) and it is small. It also looks bolder and more muted than the other icons.
  - Fix: In src/pages/Search.tsx give the clear button `text-slate-500 dark:text-slate-300` and `h-10 w-10` hit area.
- [ ] **m-396** `#/search?q=食 › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/191-search-kanji.png`
  - Problem: A one-character query returns a very long list (page height 9000 to 11000 px) with no result count and no limit, so the page is very long to scroll, especially at 375.
  - Fix: In src/pages/Search.tsx show the first 20 results with a "Show more" button, and show a result count under the heading.
- [ ] **m-397** `#/settings (segmented controls: language, furigana, theme) › all 375 variants, also 197-settings-system-theme › scripts/review/out/shots/en-light-375/196-settings.png`
  - Problem: The radio buttons of the segmented controls (繁體中文/English, 總是顯示/點擊顯示/隱藏, 跟隨系統/淺色/深色) are 36 px high (measure.json: button[role=radio].min-h-9), below the 44 px touch size, and sit tight against each other on a phone.
  - Fix: In the segmented control component used by the settings page (search src/ for `min-h-9`), change it to `min-h-11` on small screens, e.g. `min-h-11 sm:min-h-9`.
- [ ] **m-398** `#/search?q=zzqqxx and #/search?q=eat, #/search?q=taberu › zh-Hant-dark-375/768/1280, en-dark-375/768/1280 › scripts/review/out/shots/en-dark-375/195-search-none.png`
  - Problem: In dark mode the clear (x) button inside the search field is a dim dark blue on a dark navy field and is hard to see (low contrast); it is also a small target.
  - Fix: In the search input of src/pages (the clear button next to the search field), add a dark-mode colour such as `dark:text-slate-300` and make the button at least 40x40 px (`h-10 w-10`).
- [ ] **m-399** `#/level/N5/vocab/7 (also 203, 204) › all 12 variants, clearest at 375 › scripts/review/out/shots/zh-Hant-light-375/202-vocab-lesson-furigana-tap.png`
  - Problem: Example sentences show stray gaps around some words, which look like reserved furigana slots: 去年、 妹 は大学に, 郵便局 は午前, 図書館は 毎週 月曜日が, 毎週 水曜日に, 大学で四年 勉強, 田中さんは今、 教室 にいます (the 'N5 vocab' list also starts 郵便局/毎週 with a leading space). The letter spacing is uneven and the sentences read as broken.
  - Fix: In the furigana/ruby component that renders {漢字|かんじ} segments (search src/components for the ruby renderer, e.g. Furigana.tsx), do not add horizontal padding or margin to a segment that has no reading; reserve space only vertically (line-height or padding-top) in tap mode. Also check the highlight span around the target word, which adds a left and right gap in grammar examples (204, 田中さんは今、 教室 にいます).
- [ ] **m-400** `#/level/N5/vocab/7 and #/grammar/n5-g-010 › all variants, 375 and 768 · en-light-375 › scripts/review/out/shots/en-light-375/202-vocab-lesson-furigana-tap.png`
  - Problem: The audio (speaker) buttons are 36x36 px (40 of them on the vocabulary lesson, measure.json smallTargets), below the 44 px target. They sit in the card corner on 375 with the example text close beside them.
  - Fix: Make the speaker button at least 44x44 on touch widths (e.g. `h-11 w-11` in place of `h-9 w-9` in the audio button component used by the vocabulary card and the example rows), keeping the icon size.
- [ ] **m-401** `#/level/N5/vocab/7 (first word and example tapped) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/203-vocab-lesson-furigana-tapped.png`
  - Problem: After tapping the first word 昨日 the reading きのう appears above the kanji and the permanent grey reading line きのう stays right below it, so the reading is shown twice in a row. The ruby over the example sentence is also tight against the card divider.
  - Fix: In the vocabulary card, hide the separate reading line while the word's own ruby is shown (or show ruby only on the example sentence), and add a little top padding (`pt-2`) to the example sentence row when ruby is visible.
- [ ] **m-402** `#/grammar/n5-g-010 › zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 › scripts/review/out/shots/en-light-375/204-grammar-point-furigana-tap.png`
  - Problem: At 375 the sentence エレベーターはどこにあります／か。 wraps so that か。 sits alone on the second line. Japanese breaks anywhere, so short orphans like this appear (same with 行きませ／んでした。 and 出ます／す。 on the vocabulary lesson).
  - Fix: Add `word-break: keep-all` or `line-break: strict` plus `overflow-wrap: anywhere` to the Japanese example text class so that the sentence ends (か。 / です。) are not split off; or wrap the last 2 characters with the final punctuation in a nowrap span.
- [ ] **m-403** `#/grammar/n5-g-010 › zh-Hant-* (all) › scripts/review/out/shots/zh-Hant-light-375/204-grammar-point-furigana-tap.png`
  - Problem: The 'easily confused' row for ～がありま す／～がいます shows only the gloss '有…', which is cut short and is inconsistent with the English 'there is / there are; have'.
  - Fix: In the grammar content for the related point (the entry that provides the zh-Hant gloss for ～があります／～がいます), replace the gloss '有…' with a full gloss such as '有（東西／人物）' or '有／在'.
- [ ] **m-404** `#/grammar/n5-g-010 (romaji on) › all 12 variants › scripts/review/out/shots/en-light-375/208-grammar-point-romaji.png`
  - Problem: With romaji switched on, the grammar point page shows no romaji at all: the title, the formation line and the four example sentences are identical to the romaji-off screen (206). The setting has no visible effect here although it works on the vocabulary list (207).
  - Fix: In the grammar page and its example-sentence component (src/pages/ and src/components/), read useSettings((s)=>s.romaji) as items.tsx:56 does and render a romaji line under each example and the pattern title (add a sentence-level romaji helper in src/lib/kana.ts), or hide/disable the romaji toggle for grammar and say so in Settings.
- [ ] **m-405** `#/level/N5/vocab/7 (romaji on) › all 12 variants › scripts/review/out/shots/zh-Hant-light-375/207-vocab-lesson-romaji.png`
  - Problem: Romaji appears only for the headword; the Japanese example sentence of each card has no romaji. The headword block stacks furigana, romaji and the kana reading (e.g. きのう / 昨日 / kinou / きのう), so the same reading is shown three times and each card is taller.
  - Fix: In src/components/items.tsx (around lines 56-66) hide the separate kana reading line when furigana or romaji is shown, and add romaji for the example sentence when settings.romaji is on.
- [ ] **m-406** `#/level/N5/vocab/7 · #/grammar/n5-g-010 (furigana on) › all variants › scripts/review/out/shots/zh-Hant-light-768/207-vocab-lesson-romaji.png`
  - Problem: When the furigana is wider than its kanji, it pushes the neighbours apart and leaves visible gaps in the sentence: 妹 は大学, 郵便局 は午前, 毎週 水曜日, 勉強 しました, 教室 にいます. In 郵便局 the ruby ゆうびんきょく sticks out to the left of the card text edge. The romaji line (kinou, kyou...) is also very small (about 11 px) and light grey.
  - Fix: Style ruby with `ruby-align: center` and let long rt overhang neighbouring kana (rt {font-size:.5em; ruby-overhang:auto}); on the romaji line use text-xs and text-slate-600 dark:text-slate-300.
- [ ] **m-407** `#/level/N5/vocab/7 · #/grammar/n5-g-010 › zh-Hant and en at 375 › scripts/review/out/shots/zh-Hant-light-375/205-vocab-lesson-furigana-hidden.png`
  - Problem: At 375 px Japanese example sentences wrap with a single orphan character on the second line (休みで / す。, 入りまし / た。, 行きます, エレベーターはどこにありま す / か。) and the second line has a large line gap. With furigana hidden the line height still seems to reserve ruby space.
  - Fix: On the sentence element add `text-wrap: pretty` / `word-break: keep-all` with `overflow-wrap:anywhere` and `line-break: strict`, and use leading-normal instead of the large ruby line-height when furigana is off.
- [ ] **m-408** `#/grammar/n5-g-010 (both languages) › zh-Hant-light-375, en-light-375 › scripts/review/out/shots/zh-Hant-light-375/209-grammar-point-both-languages.png`
  - Problem: In the Explanation and Notes sections the second-language paragraph follows the first with no gap, so two paragraphs read as one block; the second-language text is small grey-blue text (light mode contrast is low). The same applies to the sub-gloss on 210.
  - Fix: Add `mt-2` to the secondary paragraph in the grammar page and use text-slate-600 dark:text-slate-300 instead of the lighter grey.
- [ ] **m-409** `#/level/N5/vocab/7 and #/grammar/n5-g-010 › all 375 variants › scripts/review/out/shots/en-dark-375/205-vocab-lesson-furigana-hidden.png`
  - Problem: Controls inside the content are under 44 px: the 40 listen buttons per vocabulary lesson and the 4 on a grammar page are 36x36 px, the 'All forms' / 查看所有變化 link is 36 px high.
  - Fix: Make the listen button h-11 w-11 (src/components/ui.tsx:105 uses h-9 w-9) and the link min-h-11 (src/components/items.tsx:141).
- [ ] **m-410** `#/topic/particles?level=N5 (section 2 table, row 3) > all 12 variants > scripts/review/out/shots/zh-Hant-light-1280/211-topic-both-languages.png`
  - Problem: In the example 妹は歌が上手です the ruby for 妹 (いもうと) is wider than the character, so a visible gap opens between 妹 and は and the sentence looks mis-spaced and indented compared with the other rows.
  - Fix: In the ruby/furigana component CSS, centre a ruby that is wider than its base with `ruby-align: center` and keep the extra width inside the ruby box (for example `ruby-overhang: auto`), or add small padding only on the ruby box, instead of letting the base text get the full ruby width as spacing.
- [ ] **m-411** `#/topic/particles?level=N5 (section 1 example 4) > zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 > scripts/review/out/shots/zh-Hant-light-375/211-topic-both-languages.png`
  - Problem: At 375 the Japanese example 猫は好きですが、犬は好きじゃありません。 breaks after じゃあ and leaves "りません。" alone on the second line, which splits the word ありません.
  - Fix: In the example-sentence component add `word-break: keep-all; overflow-wrap: anywhere;` (or `line-break: strict`) to the Japanese line and allow breaks only after punctuation such as 、; a break after ですが、 is then the natural wrap point.
- [ ] **m-412** `#/topic/particles?level=N5 (section 2 usage table) > zh-Hant-light-375, zh-Hant-dark-375, en-light-375, en-dark-375 > scripts/review/out/shots/en-light-375/211-topic-both-languages.png`
  - Problem: The three-column table is squeezed at 375: the Example column wraps 公園に子供/がいます。 across lines and the Use and Meaning columns break into 3 to 5 short lines, so each row grows very tall and is hard to scan.
  - Fix: In the topic-page table styles, below the sm breakpoint stack each row as a card (Use, Example, Meaning on separate lines with display:block on td), or give the Example column a larger min-width and let the table scroll inside its own overflow-x-auto wrapper.
### UI measurements (axe, keyboard, links, Lighthouse, offline)

- [ ] **m-413** `vite.config.ts runtimeCaching (fonts) › scripts/review/out/perf/offline.json`
  - Problem: Fonts have a CacheFirst runtime cache, but the font files downloaded during the very first visit are fetched before the service worker controls the page, so they are not cached: going offline straight after the first visit, the home page reload had 16 failed font requests and fell back to system fonts (later routes: 0 failures).
  - Fix: Call clients.claim() / use workbox clientsClaim: true together with skipWaiting so the first page is controlled at once, or precache the Japanese and Chinese subsets used by the shell (the ~18 files the home page loads).
- [ ] **m-414** `src/pages/Mock.tsx start page › scripts/review/out/audit/tts.json mock-listening`
  - Problem: Without a Japanese voice the mock-exam start page does not warn that the 24 listening questions cannot be played (each question shows the message later, with a disabled play button and no transcript toggle in the mock).
  - Fix: Show the existing no-voice notice on the mock start page when speech is unavailable.
- [ ] **m-415** `vite.config.ts › scripts/review/out/perf/bundle.json`
  - Problem: The service worker precaches 71 files, 15.6 MB raw / 5.3 MB gzip (all five levels' data) right after the first visit, on mobile data too; six files are listed twice in the precache manifest (icons, manifest).
  - Fix: Precache the app shell and N5 only and cache other levels at runtime (StaleWhileRevalidate), or keep full precache but dedupe the six double entries (remove them from includeAssets or globPatterns).
- [ ] **m-416** `src/pages/Home.tsx`
  - Problem: Home page layout shift 0.167 (Lighthouse; good is under 0.1) from content arriving after the first render.
  - Fix: Reserve space for the late content (min-height on the progress and level cards) or render a same-size skeleton.
- [ ] **m-417** `src/components/Layout.tsx language button (visible EN, aria-label 切換語言)`
  - Problem: The accessible name does not contain the visible text, so voice-control users saying EN cannot activate it.
  - Fix: Start the aria-label with the visible text, e.g. EN - 切換語言.
- [ ] **m-418** `src/pages/Kana.tsx kana chart table`
  - Problem: Data cells of the kana chart are not associated with header cells.
  - Fix: Use th scope=col for the vowel row and th scope=row for the consonant column.
### Code

- [ ] **m-419** `tests/ (no test calls recordCheckpoint, markDone or answer of useProgress)`
  - Problem: The store actions that implement unlocking and scoring have no test: recordCheckpoint (best score, passed flag kept once earned, unlocking the next level only when passed), markDone (keeps the best score), answer (SRS update, mistakes counter, daily counter) and unlock. tests/app.test.ts only covers the export/import round trip, mergeSaved, streaks and the pure functions. A regression here would lock learners out of a level or lose a pass without any test failing.
  - Fix: Add tests/progress.test.ts that calls useProgress.getState().recordCheckpoint('N5', 70, false) and expects unlocked to stay ['N5'] and passed false; then recordCheckpoint('N5', 85, true) and expects unlocked ['N5','N4'], best 85, attempts 2; then recordCheckpoint('N5', 50, false) and expects best 85 and passed still true. Add similar cases for markDone('x', 60) then markDone('x', 40) (score stays 60), and answer(['a'], 1) (mistakes.a.n === 1, cards.a.reps === 0) followed by answer(['a'], 4, { clearMistake: true }) (mistake removed). Reset with useProgress.getState().reset() in beforeEach (vitest runs in node, so stub localStorage or call persist.clearStorage()).
- [ ] **m-420** `src/store/progress.ts:129, src/store/settings.ts:52, src/store/drill.ts:50`
  - Problem: The stores have version 1 but no migrate function. Zustand 5.1.0 then discards the saved state when the stored version differs from the code version (it only logs console.error), and the next action writes the empty state over the old save. The first time anyone bumps a version, every learner loses progress. The same happens when the saved JSON is corrupt: hydration fails, the store stays empty and the next write replaces the damaged data without a copy.
  - Fix: Add `migrate: (state) => state` to the persist options of each store now (for example `{ name: PROGRESS_KEY, version: 1, migrate: (s) => s as ProgressState }`) and extend it with a case per version when the shape changes, so that a version bump keeps the saved data.
- [ ] **m-421** `src/lib/kana.ts:14`
  - Problem: A learner who types final ん the way a Japanese IME wants it, with a doubled n, is rejected: normalizeKana('honn') gives ほんん and normalizeKana('nihonn') gives にほんん, so the correct reading is marked wrong. (A doubled n before a consonant, 'kannji', also becomes かんんじ, but that case is ambiguous and can stay.)
  - Fix: In normalizeKana change the last line to `return toHiragana(cleaned.replace(/nn$/, 'n'), { convertLongVowelMark: false }).replace(/'/g, '')` so that a word-final 'nn' means one ん.
- [ ] **m-422** `src/lib/search.ts:96`
  - Problem: The index stores English glosses with the leading 'to ' removed (line 49), but the query keeps it, so a dictionary-style query finds nothing: search(index, 'to eat') returns no word although 食べる has the gloss 'to eat' (checked with src/data/vocab/n5.json; 'eat' finds it).
  - Fix: In search() add `const rawEn = raw.replace(/^to /, '')` after line 93 and use it for the English matches: `ascii ? bestGloss(e.en, rawEn, rankEnglish) + 10 : 0` (line 108) and `ascii ? rankEnglish(e.en, rawEn) * 100 + 10 : 0` (line 122). Keep `raw` for the romaji query.
- [ ] **m-423** `src/lib/speech.ts:50-57 and 77`
  - Problem: Second opinion: speak() and a new speakSequence() call engine.cancel(), which makes the running utterance of an earlier sequence fire onerror. That handler (advance) schedules the next line, and the old sequence only stops when its own stop function is called. If a learner taps a speaker button (ui.tsx SpeakButton -> speak) while a listening recording is playing, the recording may continue with its next lines after the single word.
  - Fix: In speakSequence make advance check `stopped` and also stop when cancelled from outside: replace `u.onerror = advance` with `u.onerror = (e) => { if (e.error === 'canceled' || e.error === 'interrupted') { stopped = true; onEnd?.(); return } advance() }`.
- [ ] **m-424** `src/lib/speech.ts:87-100`
  - Problem: Second opinion: the SpeechSynthesisUtterance objects are only referenced by the speech engine. In Chrome and Safari such utterances can be garbage collected before they finish, and then onend never fires, so a listening recording stops after a line and the player stays on 'Stop' (playing never becomes false).
  - Fix: Keep a module-level reference: add `const active = new Set<SpeechSynthesisUtterance>()` above speakSequence, call `active.add(u)` before `engine.speak(u)` and `active.delete(u)` inside advance.
- [ ] **m-425** `src/components/listening.tsx:78-81 (autoPlay) and src/lib/speech.ts:71`
  - Problem: Second opinion: on iOS Safari the first speech must start inside a user gesture. The listening player starts speakSequence from a useEffect (autoPlay) after a route change; if it is blocked, every utterance fires onerror, advance() runs through all lines on timers in silence and the player flips back to 'Play' with nothing heard and no message.
  - Fix: In speakSequence count lines that ended with onerror and a 'not-allowed' error; when the first line fails with e.error === 'not-allowed', stop the sequence and call onEnd so the Play button is shown again (`u.onerror = (e) => { if (e.error === 'not-allowed') { stopped = true; onEnd?.(); return } advance() }`).
- [ ] **m-426** `src/lib/speech.ts:110 (stopSpeaking is never called)`
  - Problem: Speech started with speak() (word buttons, kana listening, the settings test sentence) keeps playing after the learner leaves the page, because only the listening player cancels on unmount and stopSpeaking has no caller.
  - Fix: In src/components/Layout.tsx add a route-change effect, for example `const { pathname } = useLocation(); useEffect(() => stopSpeaking, [pathname])`, importing stopSpeaking from '../lib/speech.ts'.
- [ ] **m-427** `.github/workflows/deploy.yml:7-10`
  - Problem: The permissions pages: write and id-token: write are granted to the whole workflow, so the build job (which runs npm ci and project scripts) holds the deploy token although it only needs contents: read. The Playwright smoke test (npm run e2e) is also never run before publishing.
  - Fix: Change the top-level block to `permissions:\n  contents: read` and add under the deploy job `permissions:\n      pages: write\n      id-token: write`. Optionally add a step `- run: npx playwright install --with-deps chromium && npm run e2e` after the build step.
- [ ] **m-428** `scripts/validate.ts:68-132 and 151-207`
  - Problem: validate.ts reports 'is stale (run npm run data:merge)' for topics, guide, kana, conjugation and the manifest, but not for vocab, grammar, checkpoint, kanji, reading, listening and path. If an author edits content/ and forgets data:merge (or the other way round), CI passes and the site ships data that differs from content/.
  - Fix: For each of those folders, re-run the merge in memory (or `npm run data:merge -- <level>` into a temp dir) and compare with the committed file, pushing `<file>: is stale (run npm run data:merge)` to problems when they differ, as already done for topics.json at line 216.
- [ ] **m-429** `vite-plugin-pwa > workbox-build > glob > minimatch (4 advisories)`
  - Problem: npm audit reports 4 moderate advisories, all in the build tool chain and none in code that ships to users: glob GHSA-3g3m-2fjr-6pw4 and GHSA-c6wh-w8c3-cv3g (range <=14.0.5), minimatch GHSA-g3hv-75wg-m249 (<11.0.1) and a minimatch.escape advisory (<=11.0.7), reached through vite-plugin-pwa 2.0.0 > workbox-build. They affect only the build machine. npm's suggested fix (vite-plugin-pwa 1.1.0) is a downgrade of the installed 2.0.0, not a real fix.
  - Fix: No change needed for the launch; do not run npm audit fix. Re-check after workbox-build releases a version that depends on glob >=14.0.6 and minimatch >=11.0.8.
- [ ] **m-430** `src/main.tsx:8 and vite.config.ts:16`
  - Problem: Second opinion: registerType 'autoUpdate' with registerSW({ immediate: true }) checks for a new version only when the page loads, and when the new service worker takes control the page reloads by itself. A learner in the middle of a checkpoint, mock exam or practice session can lose the running session at that moment, and a PWA left open for days never checks for updates.
  - Fix: Keep autoUpdate, but check periodically and let the learner finish: `registerSW({ immediate: true, onRegisteredSW: (_url, r) => { if (r) setInterval(() => void r.update(), 60 * 60 * 1000) } })`; or switch to registerType 'prompt' with an 'Update available' banner if losing a running session is not acceptable.
- [ ] **m-431** `tests/ (src/lib/pitch.ts, src/lib/furigana.ts splitAt/replaceRange/segsToMarkup, src/lib/speech.ts findJapaneseVoice)`
  - Problem: No test imports moras, pitchPattern, splitAt, replaceRange or findJapaneseVoice. moras and pitchPattern decide which syllables are drawn high on every word page, and splitAt/replaceRange build the blanks of the fill-in questions.
  - Fix: Add tests such as `expect(moras('きょうと')).toEqual(['きょ','う','と'])`, `expect(pitchPattern('はし', 1).high).toEqual([true,false])`, `expect(pitchPattern('さくら', 0)).toMatchObject({ high: [false,true,true], particleHigh: true })`, `expect(pitchPattern('おとこ', 3)).toMatchObject({ high: [false,true,true], particleHigh: false })` and `expect(replaceRange('{私|わたし}は{学校|がっこう}へ', 2, 4, '＿')).toBe('{私|わたし}は＿へ')`.
- [ ] **m-432** `src/components/Layout.tsx:45`
  - Problem: The page title is set once to `${t('app.name')} · ${t('app.range')}` and never changes per route. Every route (lesson, grammar point, checkpoint, settings) has the same document title, which fails WCAG 2.4.2 and makes history and tabs useless. Focus is also not moved to the new page content after a route change (only scrollTo), so keyboard and screen-reader users are left on the old link.
  - Fix: In PageHeader add `const h1 = useRef<HTMLHeadingElement>(null); useEffect(() => { const s = h1.current?.textContent; if (s) document.title = `${s} · ${t('app.name')}`; h1.current?.focus({ preventScroll: true }) }, [t])`, give the h1 `ref={h1} tabIndex={-1} className="... outline-none"`, and in Layout set the generic title only when location.pathname === '/' (remove it from the [lang, t] effect for other routes).
- [ ] **m-433** `src/components/ui.tsx:121`
  - Problem: The switch used in Settings, the first-visit dialog and the checkpoint timer is `h-7 w-12` (28 px high), well under 44 px.
  - Fix: Wrap the visual track in a button that is at least 44 px high: change the button class to `relative inline-flex h-11 w-14 shrink-0 items-center justify-center` and draw the 28 x 48 track as an inner `<span className="relative block h-7 w-12 rounded-full ...">` carrying the colour and the knob.
- [ ] **m-434** `src/pages/Kanji.tsx:141`
  - Problem: The kanji detail page always prints the romaji of every on/kun reading (`romaji(cleanReading(r))`) regardless of the 'Show romaji' setting, which is off by default and described as 'Off by default, kana is better practice'. The setting is ignored on this page.
  - Fix: Read `const showRomaji = useSettings((s) => s.romaji)` in KanjiDetail and render the `<p>` with the romaji only when showRomaji is true.
- [ ] **m-435** `src/components/Session.tsx:122`
  - Problem: The 'perfect' message uses `text-emerald-600` (#059669) at 16 px semibold on white, a contrast of about 3.8:1, below the 4.5:1 AA requirement. The same class pair is used for body-size text at Settings.tsx:157 (import/reset status message, text-sm) and Path.tsx:126 ('path complete').
  - Fix: Change `text-emerald-600` to `text-emerald-700` in Session.tsx:122, Settings.tsx:157 and Path.tsx:126 (keep dark:text-emerald-400).
- [ ] **m-436** `src/components/Test.tsx:126`
  - Problem: The question-number buttons show answered, unanswered and current only by background colour (indigo-100 vs slate-200 vs indigo-600); there is no text or accessible state for 'answered', and the buttons are `h-9 w-9` (36 px). aria-current={i === index} also emits aria-current="false" on the others.
  - Fix: Add a visible marker for answered (a CheckIcon or a dot) and an aria-label such as t('checkpoint.q', {a: i + 1, b: questions.length}) plus an 'answered' string, use `aria-current={i === index ? 'step' : undefined}`, and change the size to `h-11 w-11`.
- [ ] **m-437** `src/App.tsx:2`
  - Problem: All 24 page modules are imported statically, so the entry chunk contains every page and component (plus src/data/conjugation.json, 46 KB, imported eagerly through conj.tsx and Word/Conjugation). Only level data is lazy. The first visit downloads code for the whole app before the home page can render.
  - Fix: Convert page imports to `const KanaPage = lazy(() => import('./pages/Kana.tsx').then((m) => ({ default: m.KanaPage })))` (and the same for Conjugation, ConjDrill, Mock, Checkpoint, Guide, Skills, Topic, Kanji, Grammar, Word) and wrap <Routes> in <Suspense fallback={<Spinner />}> inside an error boundary that offers a reload when a chunk fails to load.
- [ ] **m-438** `src/components/Layout.tsx:87`
  - Problem: Interactive targets in the header are under 44 px: the desktop nav links are `px-2.5 py-2 text-sm` (about 36 px high) and the About and language buttons are `h-10` (40 px). The language toggle's accessible name ('Switch language') also does not contain its visible text ('中文' / 'EN'), which fails label-in-name (WCAG 2.5.3) for voice control.
  - Fix: Use `min-h-11 px-3` on the nav links and `h-11 w-11` / `h-11 min-w-12` on the two header buttons; set the toggle's aria-label to `${visibleText} · ${t('nav.switchLanguage')}`.
- [ ] **m-439** `src/pages/Home.tsx:96`
  - Problem: The home page has no h1: its first heading is the h2 'Levels' (SectionTitle), and the header only has a link. Heading order starts at level 2.
  - Fix: Add `<h1 className="sr-only">{t('app.name')}</h1>` as the first child of the page div.
- [ ] **m-440** `src/components/Session.tsx:222`
  - Problem: The verdict (Correct / Wrong) is inside a block that is mounted after the answer and has no aria-live; focus moves to the Next button (autoFocus), so a screen reader announces only 'Next' and not whether the answer was right.
  - Fix: Keep an always-mounted `<div role="status" className="sr-only">` in Session and put `{feedback !== null && t(feedback ? 'practice.correct' : 'practice.wrong')}` in it, or give the Next button `aria-describedby` pointing at the verdict paragraph.
- [ ] **m-441** `src/components/Session.tsx:241`
  - Problem: Labels are joined to values with a hard-coded ASCII colon: `{t('practice.answer')}:` here, and the same in items.tsx:126 (`lesson.alsoWritten`), items.tsx:177 (`grammar.formation`), Path.tsx:123 (`path.continue`) and Path.tsx:176 (`path.next`). In Traditional Chinese the label ends with a full-width colon: "正確答案:" should be "正確答案：".
  - Fix: Add an i18n key `common.colon` (en ": ", zh-Hant "：") or put the colon into each string ("practice.answer": "正確答案：") and remove the literal `:` from the five JSX sites.
- [ ] **m-442** `src/components/Test.tsx:79`
  - Problem: aria-label is put on a plain span (the timer, line 79) and on a plain div (the question-number group, line 119). aria-label on an element with no role is ignored or unreliable in assistive technology, so the timer is read as bare '12:30' and the group has no name.
  - Fix: Timer: `<span role="timer" aria-label={t('checkpoint.timeLeft')}>`; question grid: add `role="group"` to the div at line 119.
- [ ] **m-443** `src/components/Test.tsx:45`
  - Problem: The exam countdown decrements a counter once per setInterval tick. Browsers throttle timers in background tabs (once per minute after five minutes hidden), so a mock section or checkpoint can run far longer than the stated time.
  - Fix: Store `const end = useRef(Date.now() + minutes * 60000)` and in the interval do `setLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000)))`.
- [ ] **m-444** `src/components/Session.tsx:160`
  - Problem: Text-only action buttons and links have no padding or minimum height and are about 20 px high: Quit in Session, Quit/Finish in Test (Test.tsx:84, 139), transcript toggle (listening.tsx:115), translation toggle (reading.tsx:71), stroke replay/numbers (study.tsx:71, 74), the quick-select buttons in ConjDrill.tsx:97, Remove in Mistakes.tsx:70, and the group chips in Kana.tsx:291 (about 34 px).
  - Fix: Add `inline-flex min-h-11 items-center px-2` (and `-mx-2` where alignment matters) to each of these classes.
- [ ] **m-445** `src/components/questions.tsx:285`
  - Problem: The answer input removes the focus outline (`outline-none`) and shows focus only as a border colour change from slate-300 to indigo-500, which is a weak, low-contrast focus indicator.
  - Fix: Replace `outline-none focus:border-indigo-500` with `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 focus:border-indigo-500`.
- [ ] **m-446** `src/components/questions.tsx:158`
  - Problem: The 'hidden choice' placeholder puts aria-label on a plain span inside the button; aria-label on a generic element is not reliably exposed, so the button may be read as just '1' (the badge) with no word 'choice'.
  - Fix: Move the label to the button: `aria-label={hideOptions ? t('listen.choice', { n: i + 1 }) : undefined}` and make the span `aria-hidden`.
- [ ] **m-447** `src/components/questions.tsx:376`
  - Problem: When 'Flip' is pressed the button is removed from the DOM, so keyboard focus drops to the body; the four grade buttons that replace it are not announced or focused.
  - Fix: After setFlipped(true), focus the first grade button (ref + useEffect on `flipped`), or keep the flip button mounted and disabled.
- [ ] **m-448** `src/pages/Checkpoint.tsx:44`
  - Problem: AnswerReview mounts a full McView or OrderView for every question inside a closed <details>, so on a result page (a mock has 100+ questions with passages and players) the whole set is rendered although hidden. McView's effect `if (q.audio) speak(q.audio)` also runs for each audio question on mount, so opening the results page can speak a word aloud with no user action.
  - Fix: Render the list only when open: keep `const [open, setOpen] = useState(false)` with `<details onToggle={(e) => setOpen(e.currentTarget.open)}>` and map the questions only if open; additionally pass a `quiet` prop to McView from AnswerReview so the audio effect is skipped.
- [ ] **m-449** `src/components/ui.tsx:93`
  - Problem: When the browser has no Japanese voice (or no speechSynthesis) SpeakButton returns null with no explanation anywhere on the lesson, example, kana and kanji pages; only the listening player and Settings show a notice. In addition, speech is fire-and-forget: speak() is never stopped when leaving a page (stopSpeaking in speech.ts is exported but unused), so a word keeps playing after navigation.
  - Fix: Show a one-time notice (for example reuse t('listen.noVoice') in Layout when !useJapaneseVoice() and a Japanese page is open), and in Layout add `useEffect(() => stopSpeaking, [location.pathname])` using stopSpeaking from lib/speech.
- [ ] **m-450** `src/pages/Level.tsx:199`
  - Problem: Completion is shown only by an aria-hidden CheckIcon (and green colour) next to topics, guide and mock links here, and in Learn.tsx:31 (DoneMark), Path.tsx:82 (step done) and Skills.tsx:55 (entry done, replaces the number). Screen-reader users get no 'done' information.
  - Fix: Add `<span className="sr-only">{t('common.done')}</span>` (new i18n key: en "Done", zh-Hant "已完成") next to each CheckIcon.
- [ ] **m-451** `src/pages/Learn.tsx:104`
  - Problem: t('conj.home.body') contains Japanese (ます, 来る, ‘て形’) and is rendered as plain text, so those words get no lang="ja" (Chinese glyph forms in the zh-Hant UI). Home.tsx wraps the sibling string in LangText, which shows this one was missed. The same happens with t('listen.hint') (Skills.tsx:303, contains ・・・).
  - Fix: Render `<p ...><LangText lang={lang}>{t('conj.home.body')}</LangText></p>` (with `const lang = useLang()`) in Learn.tsx:104, and the same for listen.hint in Skills.tsx:303.
- [ ] **m-452** `src/pages/Kana.tsx:121`
  - Problem: The typing table has a third <th> with no content, which axe reports as an empty table header (the Chinese/English note column has no header). Conjugation.tsx:360 has the same empty `<th />` in the irregular-forms table.
  - Fix: Kana.tsx:121: `<th className="px-3 py-2">{t('kana.typing.note')}</th>` (new key: en "Note", zh-Hant "說明"); Conjugation.tsx:360: `<th scope="col"><span className="sr-only">{t('conj.table.title')}</span></th>`.
- [ ] **m-453** `src/pages/Kanji.tsx:56`
  - Problem: The Taiwan form (`t('kanji.tw', { char: kanji.tw })`) is embedded in the UI sentence, so it carries the page language: in the English UI it is not lang="zh-Hant" and may be drawn with a Japanese or default glyph, which hides the Taiwan/Japan difference the chip is meant to show (the detail page, line 153, wraps it correctly).
  - Fix: Use the same pattern as line 153: `{t('kanji.tw', { char: '' })}<span lang="zh-Hant">{kanji.tw}</span>`.
- [ ] **m-454** `src/components/study.tsx:114`
  - Problem: The pitch diagram span is lang="ja" and has aria-label="{reading}, pitch accent type {n}" (an English or Chinese sentence), so a screen reader reads the label with the Japanese voice, and aria-label on a span with no role is unreliable.
  - Fix: Use `role="img"` with the aria-label on an outer span that has no lang attribute, and keep lang="ja" only on the inner mora spans.
- [ ] **m-455** `src/pages/Topic.tsx:141`
  - Problem: The missed-quiz row links to `${back}#${r.section.id}` (a route with a second #). With HashRouter this only sets location.hash; nothing in TopicBody scrolls to the section, so the link opens the topic page at the top, not at the section it names.
  - Fix: In TopicBody add `const { hash } = useLocation(); useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [hash, level])`.
- [ ] **m-456** `src/pages/Settings.tsx:40`
  - Problem: The export revokes the blob URL synchronously right after a.click(). In Safari and some Firefox versions this cancels the download before it starts, so the learner's backup file may be empty or missing, with no message.
  - Fix: Replace `URL.revokeObjectURL(url)` with `setTimeout(() => URL.revokeObjectURL(url), 1000)`.
- [ ] **m-457** `src/pages/Search.tsx:81`
  - Problem: Second opinion: the level Chip is absolutely positioned over the card (`absolute right-14 top-4`, grammar `right-10 top-3`) while the card's text column has no right padding for it, so a long word, pattern or meaning in the top-right area can run underneath the chip. The chip is also after the card in reading order, away from the word it labels.
  - Fix: Pass the level into VocabCard/GrammarRow and render the Chip inside the card's flex row before the speaker button (no absolute positioning).
- [ ] **m-458** `src/pages/Learn.tsx:62`
  - Problem: Levels that have no content for a topic are shown by `opacity-40` on the chip: this fails text contrast and the available/unavailable state is conveyed by opacity only.
  - Fix: Remove the chip for levels without content (`{have.includes(l) && <Chip>{l}</Chip>}`) or add a line-through plus a title/sr-only 'not available'.
- [ ] **m-459** `src/components/questions.tsx:521`
  - Problem: plainOption is exported but never used anywhere in src (dead code); it also returns the English text for non-Japanese options regardless of the interface language.
  - Fix: Delete the function (lines 521-525) and the then-unused stripFurigana import if it has no other user.
### Credits and licences

- [ ] **m-460** `LICENSE-DATA.md, README.md › Licences, src/i18n/en.json › about.sources.fonts`
  - Problem: The fonts bundled in the build (@fontsource-variable/noto-sans-jp and noto-sans-tc) are credited only on the About page, with no link to the licence text and no repository-level mention; LICENSE-DATA.md and README.md do not list them.
  - Fix: Add to LICENSE-DATA.md under 'Sources and attribution': '**Fonts.** Noto Sans JP and Noto Sans TC (via @fontsource-variable), licensed under the SIL Open Font License 1.1, https://openfontlicense.org/'. Also add an 'SIL Open Font Licence 1.1' link to LINKS in src/pages/About.tsx.
- [ ] **m-461** `package.json`
  - Problem: package.json has no "license" field although the repository code is MIT (LICENSE).
  - Fix: Add "license": "MIT" after "version": "0.1.0".
- [ ] **m-462** `src/pages/About.tsx › LINKS`
  - Problem: Jonathan Waller / tanos.co.uk (CC BY, an attribution-required source) is named in text but has no link in the About page link list, and the CC BY licence has no link there either.
  - Fix: Add ['tanos.co.uk (Jonathan Waller)', 'https://www.tanos.co.uk/jlpt/'] to LINKS in src/pages/About.tsx.
- [ ] **m-463** `LICENSE-DATA.md › JMdict / KANJIDIC2; src/i18n/en.json › about.licence.body`
  - Problem: CC BY-SA requires indicating changes. LICENSE-DATA.md says the files are 'derived' but does not say what was changed (selection by level, added Traditional Chinese meanings, simplified structure). The About page and its zh-Hant version do not link LICENSE-DATA.md for the full notice.
  - Fix: Append to the JMdict paragraph in LICENSE-DATA.md: 'Changes: only the words of the JLPT level lists were kept; fields were reduced to reading, part of speech and English glosses, and Traditional Chinese meanings and example sentences were added.' Add the same note to about.licence.body in en.json and zh-Hant.json.
- [ ] **m-464** `src/i18n/en.json › about.sources.jlpt; src/i18n/zh-Hant.json › about.sources.jlpt`
  - Problem: 'JLPT' is used descriptively, but no sentence says the site is unofficial or not affiliated with the JLPT organisers (Japan Foundation / JEES).
  - Fix: Append to about.sources.jlpt (en): ' This site is independent and is not affiliated with or endorsed by the organisers of the JLPT.' and (zh-Hant): '本站為獨立網站，與 JLPT 主辦單位無關，亦未獲其認可。'
### Second review (REVIEW-antigravity.md), merged

- [ ] **m-465** `src/pages/Settings.tsx exportFile()`
  - Problem: The object URL is revoked right after a.click(). Claimed to break export; in Chromium the download completes (checked with Playwright: no failure, file saved), but some browsers need the URL a moment longer.
  - Fix: Revoke the URL in a setTimeout of a few seconds.
- [ ] **m-466** `content/word-formation/n2.json › n2-wf-016 真正面`
  - Problem: Read ましょうめん; まっしょうめん is the more common reading (both are in dictionaries).
  - Fix: Use {真正面|まっしょうめん}.
- [ ] **m-467** `n3-v-1461 ちゃんと (vs, adv; verbGroup 3) › src/lib/conjDrill.ts drillable()`
  - Problem: Adverbs that also take する (ちゃんと, あちこち, だぶだぶ) are drilled as する verbs (ちゃんとしろ).
  - Fix: Exclude adv-first entries from the conjugation drill unless する is shown.
- [ ] **m-468** `src/data/path/n4.json … n1.json › lesson-N about`
  - Problem: Every N4–N1 stage says "Grammar lesson N with the words and kanji that go with it", though the vocabulary and kanji are not chosen to match, and the reading, listening and topic steps are not mentioned.
  - Fix: Write a short stage-specific description.
- [ ] **m-469** `src/i18n guide.length, guide.sectionsNote › src/data/guide.json paraphrase`
  - Problem: Text length shows a bare number (80, 1,000) without a unit; the sections note simplifies how N4/N5 combine language knowledge and reading; the paraphrase description does not mention the underlined word in N4–N1.
  - Fix: Add the unit (字 / characters), refine the note per level and mention the underlined expression.
- [ ] **m-470** `src/i18n/zh-Hant.json and content prose (many items)`
  - Problem: Terms and phrasing such as 點擊顯示, 跟隨系統, 錯題本 vs 錯題清單, 文字稿 vs 逐字稿, 做飯, 部下, 橋樑, 櫃台, plus mixed labels (羅馬字 / 羅馬拼音, 受身形 / 被動形).
  - Fix: Settle one glossary and replace per the list in REVIEW-antigravity.md.
- [ ] **m-471** `src/lib/kanjiDrill.ts kanjiFillQuestion (return instead of continue), src/lib/questions.ts pickDistractors (homophones)`
  - Problem: The kanji fill question gives up on the first compound without 3 distractors; vocabulary distractors can share the right answer's reading (載せる/乗せる).
  - Fix: Continue to the next compound; exclude distractors with the same reading.
- [ ] **m-472** `src/lib/checkpoint.ts buildPlacement, src/pages/Placement.tsx`
  - Problem: The placement test always asks all 50 questions (10 per level) with no early stop.
  - Fix: Stop or step down when a level falls below the threshold.
- [ ] **m-473** `content/kanji/n4, n3, n2 notes.json (弟 テイ, 氷 ヒョウ, 薄 ハク, 隅 グウ, 役 エキ …)`
  - Problem: Some kanji list no on reading, or omit a Jōyō reading.
  - Fix: Add a reading only where the entry's own words use it.
- [ ] **m-474** `REVIEW-antigravity.md › LIVE-003`
  - Problem: Guide archive links keep English titles in zh-Hant; kanji page shows KANJIDIC notation (ひと.つ) and romaji, and compound cards repeat the reading.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-475** `REVIEW-antigravity.md › LIVE-007`
  - Problem: Fill prompts say 括號 while a blank line is shown; the kanji practice feedback has no kanji card; reading/listening misses are not added to Mistakes; last drill button says 繼續.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-476** `REVIEW-antigravity.md › CONTENT-005`
  - Problem: 得る(うる) has no verb group, so it has no conjugation table.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-477** `REVIEW-antigravity.md › CONTENT-006`
  - Problem: 背 is listed as せい and 悪口 as わるくち without the more common せ / わるぐち.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-478** `REVIEW-antigravity.md › CONTENT-007`
  - Problem: Above-level kanji are common in N5/N4 examples; with furigana hidden they are unreadable.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-479** `REVIEW-antigravity.md › CONTENT-012`
  - Problem: Several N5/N4 glosses carry JMdict noise or Chinese slips (野 lists 野生 against its own note; 落とす 掉落; 気分 氣氛).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-480** `REVIEW-antigravity.md › CONTENT-017`
  - Problem: Assorted N3–N1 gloss and transitivity slips (代える, 破れる 撕破, 増やす 增多, 哉 "exclamation mark", 遅刻 10分 read ぷん).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-481** `REVIEW-antigravity.md › CONTENT-020`
  - Problem: Some topics sit in a stage before the grammar they need; N5 vocabulary lessons bunch up at the end.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-482** `REVIEW-antigravity.md › CONTENT-023`
  - Problem: N4 reading/listening translation slips (講義 for a handout, bare surnames, 櫃台/櫃檯).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-483** `REVIEW-antigravity.md › CONTENT-024`
  - Problem: N3 listening slips (スマホを…割れて, 研究室 at a language school, 不嫌棄的話, 來著).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-484** `REVIEW-antigravity.md › CONTENT-026`
  - Problem: n3-rd-004 repeats the story of n3-rd-011; n3-rd-013 header 時給 with a 日給 row.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-485** `REVIEW-antigravity.md › CONTENT-027`
  - Problem: N2 reading discourse/translation slips (n2-rd-010, n2-rd-014 loses 普通).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-486** `REVIEW-antigravity.md › CONTENT-028`
  - Problem: N1 checkpoint slips (n1-r-001 omits 駅で; n1-u-008 headword まかなう vs options 賄う).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-487** `REVIEW-antigravity.md › CONTENT-031`
  - Problem: Conjugation/kana/guide note slips (fromMasu omits します, ヴ row missing, conj.form.ba and tara share one label).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-488** `REVIEW-antigravity.md › CONTENT-034`
  - Problem: N2/N1 listening register and translation slips (かしこまりました to a manager, parable for たとえ話).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-489** `REVIEW-antigravity.md › CONTENT-035`
  - Problem: N5 grammar formation and translation slips (n5-g-008 どこ without か, n5-g-032 走到).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-490** `REVIEW-antigravity.md › CONTENT-037`
  - Problem: N1 reading segmentation and US/UK spelling drift.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-491** `REVIEW-antigravity.md › ZH-001`
  - Problem: こんばんは glossed 晚上好 (less natural in Taiwan).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-492** `REVIEW-antigravity.md › ZH-006`
  - Problem: Mixed Taiwan/mainland everyday terms (空調, 代碼, 智能, 地鐵 vs 捷運, 聯繫).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-493** `REVIEW-antigravity.md › ZH-008`
  - Problem: Study paths say 檢定測驗 / 模擬試題 instead of 關卡測驗 / 模擬考; 住房, 培訓.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-494** `REVIEW-antigravity.md › ZH-009`
  - Problem: n2-wf-009 says 失重.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-495** `REVIEW-antigravity.md › ZH-010`
  - Problem: 來著, 不嫌棄的話, 講義, 櫃台 in N4/N3 listening and reading.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-496** `REVIEW-antigravity.md › ZH-014`
  - Problem: N1 reading MOE variants (櫃台, 收銀台, 份量) and 市政府/市公所.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-497** `REVIEW-antigravity.md › CODE-010 (timer)`
  - Problem: The test countdown counts interval ticks, so it runs slow in a background tab.
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-498** `REVIEW-antigravity.md › LIVE-006 (navigation)`
  - Problem: Leaving a test by a header link discards it without a warning (Quit asks).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
- [ ] **m-499** `REVIEW-antigravity.md › CODE-014`
  - Problem: Engine and UI edge cases (kana ゆく → ゆいて, 関する passive, hiragana+extended kana drill with 0 questions, mock pause without Quit).
  - Fix: See REVIEW-antigravity.md (kept in scripts/review/notes/).
### Second review, part 2 (REVIEW-antigravity-2.md), merged

- [ ] **m-500** `content/grammar › n4-g-026, n4-g-029, n4-g-042, n2-g-029, n1-g-013, n1-g-015, n1-g-016, n1-g-037 › notes.zhHant, explanation.zhHant, formation`
  - Problem: The Chinese notes and some formulas say 「ます」形 for the ます-stem, while other points write 「ます」形去掉「ます」 or Vます形（ますを取る）.
  - Fix: Write 「ます」形去掉「ます」 (or Vます形（ますを取る）) in these points for consistency.
- [ ] **m-501** `content/grammar/n2/lesson-12.json › n2-g-086, n2-g-088, n2-g-089 › formation`
  - Problem: Vます形 + かねない / 得る / かねる without （ますを取る）.
  - Fix: Add （ますを取る） for consistency with other points.
- [ ] **m-502** `content/grammar/n1/lesson-13.json › n1-g-102 › pattern, formation`
  - Problem: The pattern 〜（の）なんのって marks の as optional; in standard use の is required and the final って is the optional part (痛いのなんの).
  - Fix: Use the pattern 〜のなんのって and note that って can be dropped (〜のなんの).
- [ ] **m-503** `content/grammar/n1/lesson-03.json › n1-g-021 › examples[2].zhHant`
  - Problem: 這台困難的手術 uses the Mainland classifier 台 for an operation.
  - Fix: Write 這場困難的手術.
- [ ] **m-504** `#/kanji/n5-k-002 › src/i18n/en.json kanji.strokes; stroke numbers in dark mode`
  - Problem: "1 strokes" in English (no singular), and the red stroke-order numbers are dim in dark mode.
  - Fix: Use a singular form for 1 and brighten the stroke numbers in dark mode.
- [ ] **m-505** `#/conjugation/drill (verb form chips) › #/placement, #/about (en.json)`
  - Problem: Verb form chips show Japanese only while adjective chips also show English; the placement and about pages still say more levels are coming although all five are published.
  - Fix: Add short English glosses to the verb chips and remove the stale sentences.
- [ ] **m-506** `src/pages/Settings.tsx`
  - Problem: The segmented control flashes mixed colours during fast theme switching; Reset progress does not bring the first-visit language picker back.
  - Fix: Drop the colour transition on the active segment; decide whether reset should also reset the picker and say so.
- [ ] **m-507** `content/grammar/n5/lesson-08..14 › n5-g-046, 056, 064, 071, 082`
  - Problem: 普通形 and 普通体 mixed in n5-g-064, an extra space in （ます を取る） in n5-g-082, and some helpful remarks in notes.en missing from notes.zhHant.
  - Fix: Align the terms, trim the space and port the missing remarks.
- [ ] **m-508** `content/grammar/n4 › n4-g-001, 003, 005, 008, 010, 011, 015, 018, 027, 050, 053; lessons.json lesson 8`
  - Problem: Pattern shorthand without the stem vowel, う → わ not stated for 言われる/言わせる, keys that miss the comma-less or kana form, a negative paraphrased as positive (n4-g-005), and a lesson title missing two points.
  - Fix: Clarify the patterns, broaden the keys, keep the negative in n4-g-005 and extend the lesson 8 title.
- [ ] **m-509** `content/grammar/n3 › n3-g-008, 023, 028, 043, 046, 048, 067, 077, 080, 092, 096`
  - Problem: Formation strings that leave out drilled attachments, glosses that lose the nuance of おかげで / をきっかけに, and お〜いただけないでしょうか labelled 尊敬.
  - Fix: Refine the formation strings and glosses; call お〜いただく humble.
- [ ] **m-510** `content/grammar/n2 › n2-g-006 examples[2], n2-g-016 examples[3]`
  - Problem: Train doors opening read {開|ひら}く (あく is usual); ラーメンをはじめ translated 除了拉麵.
  - Fix: Use {開|あ}く／{開|あ}かない and 以拉麵為首.
- [ ] **m-511** `content/grammar/n2 › n2-g-079, 081, 085, 091`
  - Problem: Formation strings leave out attachments used in the examples; 来まい has no reading (こまい).
  - Fix: Extend the formation strings and write 来まい（こまい）.
- [ ] **m-512** `content/grammar/n1 › n1-g-080, 107, 110`
  - Problem: 信頼するに足る証拠 (信用 is the usual collocation), the ごとく formation omits かの, and なりとも sounds stiff where 何なりと is natural.
  - Fix: Fix the collocation, add かのごとく and consider なりと.
- [ ] **m-513** `content/grammar/n1 › n1-g-006, 017, 024, 031, 033, 034, 038, 039, 041, 044, 046, 047, 048, 051`
  - Problem: n1-g-033 says とあって is in the next lesson (it is lesson 7), a stray B in n1-g-038, a literary but valid distractor in n1-g-024, しまい missing in n1-g-046, and formation strings without the noun/な-adjective variants.
  - Fix: Fix the lesson reference, the typo and the formation strings; replace the distractor.
- [ ] **m-514** `content/grammar/n4 › n4-g-058, 064, 093, 097`
  - Problem: Japanese forms 辞 and 譲 inside Chinese prose (辞書形, 謙譲語).
  - Fix: Write 辭書形 and 謙讓語.
- [ ] **m-515** `content/grammar n5–n2 (zhHant)`
  - Problem: Chinese glosses inside 「」 (so they are tagged as Japanese), mixed verb-class and register terms, 櫃台, 只占, 部下.
  - Fix: Use 『』 for Chinese inside Chinese text, standardise the terms, and use 櫃檯, 只佔, 部屬.
- [ ] **m-516** `content/grammar/n2/lesson-10..18 (zhHant)`
  - Problem: MOE orthography (月台, 秘密, 油污, 債台高築), calques (滿員電車, 香菸的火), 第Ⅰ類 numerals and Chinese metalanguage inside 「」.
  - Fix: Apply MOE forms, rewrite the calques and unify the terms and brackets.
- [ ] **m-517** `content/grammar/n1/lesson-10..17 (zhHant)`
  - Problem: Typos 棉薄之力 and 不再睡前吃, Japanese 研修, 企劃書 vs 企畫書, 『』 at the top level in n1-g-091, and 台 for 臺.
  - Fix: Fix the typos and align the terms.
- [ ] **m-518** `content/grammar/n1/lesson-01..06 (zhHant)`
  - Problem: 話筒 for 受話器, 舞台, 『』 around plain dialogue, and colloquial 一塊錢 in formal text.
  - Fix: Use 聽筒, 舞臺, 「」 and 一元.

## Limits

What this review did not cover, or covered only in part:

- **Vocabulary and kanji were sampled, not read in full.** Each level had a seeded random 10 % sample plus every reading the automated check flagged. The confirmed critical-or-major error rate per sample, against the 3 % threshold:
  - Vocabulary: N5 0/72, N4 0/66, N3 3/211 (1.4 %), N2 1/173 (0.6 %), N1 0/269.
  - Kanji: N5 0/32, N4 0/32, N3 2/53 (3.8 %), N2 1/53 (1.9 %), N1 0/148.
  
  Only N3 kanji passed 3 %, so the rest of the N3 kanji was reviewed in full as well (330 more kanji, 2 more major findings). The other levels' unsampled 90 % was checked only by the automated scripts (readings, JMdict gloss match, stroke counts, links, level fit).
- **Kanji readings are a selection by design.** Many entries list no on or no kun reading even where KANJIDIC2 has one (N3: 43 with no on reading, e.g. 顔, 猫, 寒). This looks deliberate: only readings used at that level are listed (`scripts/review/kanji-empty-on.ts` prints the list). It is reported only where the entry's own word list uses the missing reading (割 in 分割, 側 in 側面).
- **Two-step judging.** Sonnet reviewers did the first pass on each unit with a checklist. The main reviewer then judged every critical and major finding against the source: confirmed, downgraded or rejected (rejections are mostly duplicates of the same root cause found on several screens). Minor findings were not re-checked one by one and are listed as reported.
- **Order exercises.** The site scores only the piece in the starred slot, as the real test does. A second grammatical order counts here only when it puts a different piece in that slot, which most of the reported ones do. Equally natural alternatives are critical. Grammatical but clearly less natural ones are major.
- **Conjugation tables in tests.** `conjugate()` was checked against a hand-written reference of 87 words in every form and run over every vocabulary verb and adjective. Every page that shows a table was not opened one by one.
- **Screenshots** cover 211 screens in fixed states (empty progress, seeded progress, one answered state per question type). They do not cover every lesson or every question. The kana drill crashes after Start, so its question and answer states could not be captured or reviewed. Those blank captures account for most of the gap between the images taken and the images opened (the shots-15 reviewer opened 40 of 72). Two units whose first reviewers opened only 10 and 9 of 72 images (shots-20, shots-33) were reviewed again in full.
- **Lighthouse** used simulated mobile throttling on a local production build, not a field measurement. It was run on 5 representative pages.
- **Accessibility** was checked with axe-core, a keyboard walk on 10 screens and code reading. No screen reader was used.
- **Originality was barely checked.** Of the 87 sampled entries, only 12 were searched on the web: 11 distinctive N3–N1 sentences and 1 English explanation. None matched a study site, textbook companion or example dictionary. The other ~75, mostly short, generic N5/N4 sentences, were skipped, and the 10 explanations were not compared with public pages. This is a spot check, not evidence that the whole site is original.
- **Not tested:** real iOS/Android devices and their browsers (Chromium only), real network conditions, storage quota limits on devices, and installing the PWA from a store-like prompt.
