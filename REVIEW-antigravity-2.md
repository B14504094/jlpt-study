# JLPT Study Site Independent Review — Part 2 (`REVIEW-antigravity-2.md`)

- **Scope:** Addendum / Part 2 covering all checks completed after commit `8a41fd3` (which merged the earlier partial `REVIEW-antigravity.md` into `REVIEW.md`), plus all remaining areas: live English + Dark mode (`1280×800`), phone viewport (`375×812`) across both languages and themes, N5 Grammar 08–14, N4–N1 Grammar, all 18 Topics, Taiwanese Beginner Learner View, Summary Table, and Top 10 Improvements.
- **Strict Independence & Read-Only Rules:** `REVIEW.md` was **not** read; no repository files other than this document were created, modified, or deleted (`8a41fd3` / `4bcc771` external updates are noted where relevant).
- **Live Site Note:** Because `https://b14504094.github.io/jlpt-study/` is being fixed and redeployed in batches, every live UI finding records the exact local test timestamp (`+08:00`).

---

## Summary Table (Area × Level — Part 2 Verified Totals)

*(Populated and cross-checked by script after Browser Turn B4/B5 and all Grammar/Topic waves finish.)*

| Area | Level | Items Checked | Issues Found (C / M / m) | Verdict |
|---|---|---:|---|---|
| Live Site & UI — Desktop EN/Dark (Turn B3) & Phone `375px` (Turn B4/B5) | Cross-level | Pending Turn B4/B5 | Pending | Pending |
| Foundations, Checkpoint, Reading, Listening, Sampled Vocab/Kanji, Study Paths & Core Engine | N5–N1 | Delivered in Part 1 (`8a41fd3`) | — | — |
| Grammar Lessons 08–14 (`lesson-08`–`14`) | N5 | 42 pts / 185 practice | 0 / 0 / Pending | Pending final count |
| Grammar Lessons 01–16 (`lesson-01`–`16` + `lessons.json`) | N4 | 111 pts / 417 practice | 0 / 3 / Pending | Pending final count |
| Grammar Lessons 01–17 (`lesson-01`–`17` + `lessons.json`) | N3 | 116 pts / 368 practice | 0 / 7 / Pending | Pending final count |
| Grammar Lessons 01–18 (`lesson-01`–`18` + `lessons.json`) | N2 | Pending `R-G-N2B` | Pending | Pending |
| Grammar Lessons 01–17 (`lesson-01`–`17` + `lessons.json`) | N1 | Pending `R-G-N1A/B` | Pending | Pending |
| Specialized Topics (all 18 topics) | N5–N1 | Pending Batches B–C | Pending | Pending |
| Traditional Chinese (`zh-Hant`) Quality & Consistency (Part 2) | Cross-level | Pending remaining waves | Pending | Pending |
| Taiwanese Beginner Learner Evaluation | N5 / Beginner | Pending Turn B4 | Pending | — |

---

## Top 10 Improvements (Ranked by Learner Impact)

*(To be ranked after Browser Turn B4 mobile review, Grammar N2–N1, and all 18 Topics finish.)*

---

## 1. Live Site & UX Findings (`https://b14504094.github.io/jlpt-study/`)

### Turn B3: Desktop (`1280×800`), English (`en`), Dark Mode — Valid Import & Route Sweep (`Tested: 2026-12-07 11:24 +08:00`)
- **Verified checks:** Zero console/page errors, zero failed network requests (`>= 400`), zero horizontal overflow (`scrollWidth <= innerWidth`), and zero untranslated Chinese strings across all 22 swept routes. Importing `valid-backup.json` via `[data-testid="import-input"]` succeeded (`"Progress imported."`), kept UI language as `English` while restoring Dark theme, N4 unlock, streak, 2 reviews, and 2 mistakes. Toggling `"Show meanings and explanations in both languages"` ON rendered English + `zh-Hant` cleanly on `#/word/n5-v-0017`, `#/grammar/n5-g-001`, and `#/topic/particles`. Practice fill-in underline (`#/practice/n5/grammar/1`, `border-b-2 border-indigo-400`) was clearly visible in Dark mode (`b3-en-dark-nav-badge-overlap.png`).

- **[`LIVE2-001`] Header notification badges overlap `Review` / `Mistakes` text labels (`Tested: 2026-12-07 11:24 +08:00`)**
  - **Severity:** `major`
  - **Location:** Header navigation (`#/practice/n5/grammar/1`, visible across all routes with `due > 0` or `mistakes > 0` when at `1280×800` in `en`)
  - **Problem:** The circular red count badges (`2`) sit slightly too far left/inward, directly overlapping and obscuring the trailing letters `w` in `Review` and `s` in `Mistakes`.
  - **Suggested Fix:** Add right padding / `gap` or offset the badge (`-right-2 -top-1.5` / `inline-flex items-center gap-1` pill badge) so count chips never collide with nav link text.
  - **Screenshot Name:** `b3-en-dark-nav-badge-overlap.png`

- **[`LIVE2-002`] `#/mistakes` renders completely blank row for failed Kanji (`n5-k-002`) in EN + Dark mode (`Tested: 2026-12-07 11:24 +08:00`)**
  - **Severity:** `major`
  - **Location:** `#/mistakes` (`src/pages/Mistakes.tsx#L74`)
  - **Problem:** After restoring a valid backup containing `mistakes["n5-k-002"]`, `#/mistakes` shows `"missed 1× Remove"` above empty space with no kanji character, readings, meaning, or link.
  - **Suggested Fix:** Render `KanjiRow` (and `QuizRow` for topic IDs) inside `MistakesList` and `renderMissed`.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

- **[`LIVE2-003`] Live Dark/EN check confirms `#/word/n2-v-0804` (`生ずる`) wrong group rule and `#/kanji/n4-k-159` (`弟`) missing compounds (`Tested: 2026-12-07 11:24 +08:00`)**
  - **Severity:** `major`
  - **Location:** `#/word/n2-v-0804` (`src/pages/Word.tsx#L49-L55`), `#/kanji/n4-k-159` (`src/pages/Kanji.tsx#L125`)
  - **Problem:** `#/word/n2-v-0804` labels `生ずる` as `"ichidan verb"` / **Group 2 (ichidan verbs, ru-verbs)** and prints *"A verb that ends in る with an い-row or え-row kana before it..."* (`ず` is う-row). `#/kanji/n4-k-159` (`弟`) renders zero `"WORDS WITH THIS KANJI"` entries between the kanji card and `← 兄` / `姉 →`.
  - **Suggested Fix:** Add a dedicated `〜ずる` (`zuru`) rule in `groupReason()` / `Word.tsx`, and populate/resolve cross-level compounds (`<= current level`) in `merge.ts` and `Kanji.tsx`.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

- **[`LIVE2-004`] Ungrammatical `"1 strokes"` in English UI & dim Dark-mode KanjiVG stroke numbers (`Tested: 2026-12-07 11:24 +08:00`)**
  - **Severity:** `minor`
  - **Location:** `#/kanji/n5-k-002` (`src/i18n/en.json#L525`), `#/kanji/n4-k-159`
  - **Problem:** `en.json` defines `"kanji.strokes": "{n} strokes"` without singular handling, displaying `"1 strokes"` in two places on `一`. In Dark mode, small red stroke order numbers (`1`–`7`) have low contrast against the dark background and numbers `6`/`7` sit close to/over white strokes on `弟`.
  - **Suggested Fix:** Support singular/plural formatting (`1 stroke` vs `{n} strokes`) and brighten stroke-order numbers / add a subtle backdrop halo in dark mode.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

- **[`LIVE2-005`] `#/conjugation/drill` omits English glosses on Verb chips only & stale English copy on `#/placement`/`#/about` (`Tested: 2026-12-07 11:24 +08:00`)**
  - **Severity:** `minor`
  - **Location:** `#/conjugation/drill` (`src/pages/ConjDrill.tsx#L143-L164`), `#/placement`, `#/about` (`src/i18n/en.json#L408`)
  - **Problem:** Adjective form chips on `#/conjugation/drill` display both Japanese and English (`過去形 past`, `否定形 negative`, etc.), whereas all 15 verb form chips show Japanese only (`ます形`, `辞書形`, `使役受身形`), giving beginners no English clue. In addition, `#/placement` (`"More are added as their content is published."`) and `#/about` (`"The remaining levels are added one at a time."`) retain stale copy even though `N5, N4, N3, N2, N1` are all published.
  - **Suggested Fix:** Show compact English glosses on verb chips (or tooltips/sublabels matching adjective chips), and remove stale `"More are added..."` / `"remaining levels..."` sentences.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

*(Browser Turn B4 `375×812` mobile sweep & Turn B5 dedicated screenshots pending...)*

---

## 2. Japanese Content Findings (Post-`8a41fd3`: Grammar & Topics)

### N5 Grammar Lessons 08–14 (`R-G-N5B`)
- **Inspected:** `content/grammar/n5/lesson-08.json`–`lesson-14.json` (**42** grammar points `n5-g-043`–`084`, **168** examples, **124** `fill` MCQs, **61** `order` items = **185** practice items). Verified **0 `critical` / 0 `major`** content errors: all 124 `fill` and 61 `order` items have unique valid answers and full `{base|rt}` furigana coverage.

- **[`CONTENT2-001`] N5 Grammar 08–14 `minor` formation spacing & `en` vs `zhHant` parity omissions**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n5/lesson-08.json` (`n5-g-046`), `lesson-10.json` (`n5-g-056`), `lesson-11.json` (`n5-g-064`), `lesson-12.json` (`n5-g-071`), `lesson-14.json` (`n5-g-082`)
  - **Problem:** `n5-g-064` `formation` mixes `普通形` and `普通体`; `n5-g-082` `formation` has an extra space `（ます を取る）`; and `zhHant` notes omit helpful clarifications present in `en` on `n5-g-046` (verb-final `〜なければなりません` vs Chinese pre-verbal `必須`/`得`), `n5-g-056` (`改說「好きです」`), `n5-g-071` (`〜すぎる` opposite), and `n5-g-082` (`駅までの行き方` using `までの`).
  - **Suggested Fix:** Align `普通形`, trim extra space in `n5-g-082`, and port the omitted `en` notes into `notes.zhHant`.
  - **Screenshot Name:** `N/A — data/code`

### N4 Grammar Lessons 01–16 (`R-G-N4A`, `R-G-N4B`)
- **Inspected:** `content/grammar/n4/lessons.json` (16 lessons) and `lesson-01.json`–`lesson-16.json` (**111** grammar points `n4-g-001`–`111`, **444** examples, **306** `fill` MCQs, **111** `order` items = **417** practice items). Verified **0 `critical`** errors: all 306 `fill` MCQs, 111 `order` questions, and all `{base|rt}` furigana annotations are accurate and unambiguous.

- **[`CONTENT2-002`] N4 Grammar `zhHant` mistranslates `ます`-stem as `「ます」形` in 3 lessons (`n4-g-026`, `029`, `042`), teaching ungrammatical conjugations**
  - **Severity:** `major`
  - **Location:** `content/grammar/n4/lesson-04.json` (`n4-g-026`, L358), `lesson-05.json` (`n4-g-029`, L18), `lesson-06.json` (`n4-g-042`, L528)
  - **Problem:** While `notes.en` specifies `"ます-stem"`, `notes.zhHant` translates it as `「ます」形`: `"「なさい」只能接在「ます」形後面"` (teaching `*寝ますなさい`), `"不能接「ます」形，不能說「食べみる」"`, and `"常見錯誤是接在「ます」形後面（✗「帰りさせてください」）"`. Across N4 lessons, `「ます」形` refers to full `〜ます` verbs (`買います`, `来ます`), so calling the `ます`-stem `「ます」形` directly misleads learners.
  - **Suggested Fix:** Rewrite all three notes to `"「ます」形去掉「ます」後的語幹"` (matching `formation`'s explicit wording).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT2-003`] N4 Grammar 01–16 `minor` `pattern` shorthand, `keys` regex misses & lesson-title/gloss slips**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n4/lessons.json` (L9), `lesson-01.json` (`n4-g-001`, `003`, `005`), `lesson-02.json` (`n4-g-008`, `010`, `011`), `lesson-03.json` (`n4-g-015`, `018`), `lesson-04.json` (`n4-g-027`), `lesson-08.json` (`n4-g-050`, `053`)
  - **Problem:** `n4-g-001` (`〜られる／〜える`) & `n4-g-008` (`〜よう／〜おう`) omit stem-vowel parentheses (`（え）る`/`（お）う`); `n4-g-050`/`053` explain Group 1 `"あ-row + れる/せる"` while citing `言われる`/`言わせる` without stating `う → わ`; `n4-g-015` `keys: ["と、"]` misses comma-less `order[0]`; `n4-g-027` `keys` requires `[一-龯]+` and misses kana `しろ` in `fill[2]`; `n4-g-005` `fill[1].zhHant` paraphrases negative `遅れないように` affirmatively (`"為了趕上電車"`); `n4-g-003` omits `〜ないようになる` comparison from `notes.zhHant`; `lessons.json` Lesson 8 title omits `n4-g-055..056`; `{友|とも}だち` vs `{友達|ともだち}` varies slightly.
  - **Suggested Fix:** Clarify patterns and `う → わ`, broaden `keys` regexes, preserve negative framing in `n4-g-005`, and broaden Lesson 8's title.
  - **Screenshot Name:** `N/A — data/code`

### N3 Grammar Lessons 01–17 (`R-G-N3A`, `R-G-N3B`)
- **Inspected:** `content/grammar/n3/lessons.json` (17 lessons) and `lesson-01.json`–`lesson-17.json` (**116** grammar points `n3-g-001`–`116`, **464** examples, **252** `fill` MCQs, **116** `order` items = **368** practice items). Verified **0 `critical`** errors: all 252 `fill` MCQs and 116 `order` items have valid single answers.

- **[`CONTENT2-004`] `n3-g-032` `formation` writes `Vない形 + ないわけにはいかない`, duplicating `ない`**
  - **Severity:** `major`
  - **Location:** `content/grammar/n3/lesson-05.json` (`n3-g-032`, L244)
  - **Problem:** States `"V辞書形 + わけにはいかない／Vない形 + ないわけにはいかない"`. Across this repo (`n3-g-001`, `034`, `035`), `Vない形` denotes the complete negative form including `ない` (`行かない`), so appending `+ ないわけにはいかない` literally outputs `*行かないないわけにはいかない`.
  - **Suggested Fix:** Change to `"V辞書形 + わけにはいかない／Vない形 + わけにはいかない"`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT2-005`] `n3-g-071` `fill[1]` misreads intransitive `ペットは{入|はい}れない` as transitive `{入|い}れない`**
  - **Severity:** `major`
  - **Location:** `content/grammar/n3/lesson-11.json` (`n3-g-071` `〜ことになっている`, `fill[1]`)
  - **Problem:** Reads `"この{店|みせ}では、ペットは{中|なか}に{入|い}れないこと（　）なっています。"` (`en`: `"In this shop, pets are not allowed inside."` / `zhHant`: `"這家店規定寵物不能帶進店裡。"`). With `ペットは` as subject, `入れない` is the intransitive potential negative of `入る` (`はいれない`), not transitive `入れる` (`いれない`, which takes `ペットを`).
  - **Suggested Fix:** Change furigana to `{入|はい}れない` and `zhHant` to `"這家店規定寵物不能進入。"` (or change `ペットは` → `ペットを` if keeping transitive `いれない`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT2-006`] N3 Grammar 01–17 `minor` formation, `order` scrambling & gloss slips**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n3/lesson-02.json` (`n3-g-008`), `lesson-04.json` (`n3-g-023`, `028`), `lesson-07.json` (`n3-g-043`, `046`, `048`), `lesson-10.json` (`n3-g-067`), `lesson-11.json` (`n3-g-077`), `lesson-12.json` (`n3-g-080`), `lesson-14.json` (`n3-g-092`, `096`)
  - **Problem:** `n3-g-008` `formation` omits `お忙しいところを` adj/noun usage; `n3-g-048` `formation` omits `普通形 + の + に加えて` tested in `order[0]`; `n3-g-067` groups `い形容詞` with `+ な` and `n3-g-092`/`096` omit `を取る`/`語幹` on `(〜い)`/`(〜な)`; `n3-g-046` `order[0]` (`{今|いま}は` inside `pieces`) allows alternative scrambling `町の図書館として今は使われています`; `n3-g-023` drops thankful `多虧`/`thanks to` on `おかげで`; `n3-g-028` shifts `をきっかけに` toward `趁著` (`〜ついでに`); `n3-g-080` mislabels humble `お〜いただけないでしょうか` as `honorific` / `尊敬`.
  - **Suggested Fix:** Refine the `formation` formulas, fix `n3-g-046` piece boundary, restore `多虧`/`為契機` nuances, and call `お〜いただく` humble/keigo rather than `尊敬`.
  - **Screenshot Name:** `N/A — data/code`

### N2 Grammar Lessons 01–09 (`R-G-N2A`)
- **Inspected:** `content/grammar/n2/lessons.json` (18 lessons) and `lesson-01.json`–`lesson-09.json` (**70** grammar points `n2-g-001`–`070`, **280** examples, **141** `fill` MCQs, **70** `order` items = **211** practice items). Verified **0 `critical`** errors, 100% single-answer MCQs and valid `order` / `keys` / `similar`.

- **[`CONTENT2-007`] `n2-g-029` `notes.zhHant` mistranslates `ます`-stem as `「ます」形` for `〜すぎる`**
  - **Severity:** `major`
  - **Location:** `content/grammar/n2/lesson-04.json` (`n2-g-029`, L322)
  - **Problem:** Same translation defect as `CONTENT2-002`: `notes.zhHant` warns against `"接在動詞「ます」形後面…的「〜すぎる」（「食べすぎる」）"` while `notes.en` writes `"ます-stem"` (and `n2-g-005`/`009`/`012` correctly specify `"動詞「ます」形去掉「ます」"`).
  - **Suggested Fix:** Change to `"動詞「ます」形去掉「ます」後面"`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT2-008`] N2 Grammar `n2-g-006` misreads train doors opening as `{開|ひら}く` instead of `{開|あ}く` + `n2-g-016` nuance drift**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n2/lesson-01.json` (`n2-g-006`, L416), `lesson-02.json` (`n2-g-016`)
  - **Problem:** `n2-g-006` `examples[2].furigana` reads `{電車|でんしゃ}のドアが{開|ひら}くか{開|ひら}かないかのうちに` — in standard Japanese, train doors opening is `{開|あ}く／{開|あ}かない`, not `ひらく`. `n2-g-016` `examples[3].zhHant` renders `ラーメンをはじめ` ("starting with ramen") as `"除了拉麵"` (sounding like `〜のほかに`).
  - **Suggested Fix:** Change `{開|ひら}く／{開|ひら}かない` to `{開|あ}く／{開|あ}かない`, and change `"除了拉麵"` to `"以拉麵為首"` / `"包括拉麵在內"`.
  - **Screenshot Name:** `N/A — data/code`

*(N2 Grammar 10–18, N1 Grammar 01–17, and all 18 Topics in progress...)*

---

## 3. Traditional Chinese & Terminology Consistency (Part 2)

*(Includes post-`8a41fd3` findings from `R-G-N5B`, `R-G-N4A/B`, `R-G-N3A/B`, `R-G-N2A`; remaining grammar & topics will be appended and summarized in tables at the end.)*

- **[`ZH2-001`] Mainland terms `來著` (`n3-g-070`), `一次性` (`N3`/`N2` × 7), and `做飯` (`n3-g-006`, `n3-g-104`, `n2-g-068`)**
  - **Severity:** `major`
  - **Location:**
    - `來著` (including `notes.en` citing Chinese `來著`!): `content/grammar/n3/lesson-10.json` (`n3-g-070` `meaning.zhHant`, `explanation.zhHant`, `notes.{en,zhHant}`, `examples[0..1].zhHant`, `fill[0].zhHant`, `order[0].zhHant`)
    - `一次性`: `content/grammar/n3/lesson-03.json` (`n3-g-015`), `lesson-11.json` (`n3-g-072`), `lesson-15.json` (`n3-g-098`, `n3-g-100`); `content/grammar/n2/lesson-01.json` (`n2-g-001`, `002`, `008`), `lesson-02.json` (`n2-g-010`)
    - `做飯`: `content/grammar/n3/lesson-01.json` (`n3-g-006`), `lesson-15.json` (`n3-g-104`); `content/grammar/n2/lesson-09.json` (`n2-g-068`, mixing `做飯` in example vs `做菜` in `fill[1]`)
  - **Problem:** Natural Taiwan Mandarin uses `…（的）啊？` / `…對吧？` instead of Northern/Mainland `來著`, `單次／只發生一次的／僅此一次的` instead of `一次性` (which in Taiwan denotes disposable goods), and `煮飯／做菜` instead of `做飯`.
  - **Suggested Fix:** Replace all occurrences with natural Taiwan phrasing (`…啊？`/`…對吧？`, `單次／只發生一次`, `煮飯／做菜`), and update `n3-g-070` `notes.en` accordingly.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH2-002`] Japanese shinjitai `辞` (`辞書形`) & `譲` (`謙譲語`) inside N4 Chinese grammar prose**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n4/lesson-09.json` (`n4-g-058`, `n4-g-064`), `lesson-14.json` (`n4-g-093`, `n4-g-097`)
  - **Problem:** Uses Japanese shinjitai `辞` (`「辞書形＋…」`) and `譲` (`「謙譲語」`) instead of Traditional Chinese `辭書形` (`n4-g-060`) and `謙讓語` (`n4-g-094`, `n4-g-098`) in Chinese-prose labels.
  - **Suggested Fix:** Replace `辞` → `辭` and `譲` → `讓` (and write unbracketed Traditional Chinese `謙讓語`/`尊敬語` consistently).
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH2-003`] Systemic `「」`→`『』` bracket slips across N5–N2 Grammar (`Loc.tsx` `lang="ja"` impact) + `部下`/`櫃台`/`占` + terminology drift**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n5/lesson-08..14` (all 7 files, 0 `『』`), `content/grammar/n4/lesson-11..15` (`n4-g-074`, `075`, `090..092`, `103`), `content/grammar/n3/lesson-01..13` (`n3-g-050..054`, `056`, `068`, `077`, `079`, `085..087`), `content/grammar/n2/lesson-01..09` (`n2-g-001`, `027`, `029`, `055`, `065`)
  - **Problem:**
    - *Systemic `「」` on Chinese glosses inside `explanation.zhHant`/`notes.zhHant`:* All 7 files of N5 `08`–`14` have 0 `『』` (wrapping Chinese glosses/templates like `「自從…以後」`, `「動詞＋ます」`, `「寫法、用法、做法」` in `「」` so `Loc.tsx` tags them `lang="ja"`); also N4 `n4-g-090`/`091` (`「數字＋量詞」`), `n4-g-103` (`「必須」`), N3 `n3-g-068` (`「你怎麼不寫作業？」`), and reversed `『疑問詞＋でも』` (`n4-g-092`) / `『句子＋なんて』` (`n3-g-054`) / `『動作名詞＋すら＋する』` (`n2-g-027`). Conversely, N3 `lesson-08` (`13` strings) and N4 `lesson-11` (`3` strings) use `『』` for non-nested terms inside `examples`/`fill`/`order`.
    - *Grammar term inconsistency:* Verb classes mix `第一類/第二類/第三類` vs `1類/2類` vs `第Ⅰ類/第Ⅱ類` vs `五段動詞/一段動詞/不規則動詞`; voice mixes `被動形` vs `受身形` (`n4-g-096`); N5 mixes `禮貌體`/`禮貌形` and `普通形`/`普通體`/`常體` and `日文`/`日語`.
    - *Taiwan MOE & lexical slips in N2:* `n2-g-001` uses `"櫃台"` (→ `"櫃檯"`); `n2-g-029` uses `"只占"` (Taiwan MOE: `"只佔"`); `n2-g-055` & `n2-g-065` use `"部下"` (vs `"部屬"` in `n2-g-025`).
  - **Suggested Fix:** Convert Chinese glosses in `explanation.zhHant`/`notes.zhHant` to `『』` and keep `「」` strictly for Japanese (fixing `n4-g-092`/`n3-g-054`/`n2-g-027`), standardize grammar nomenclature, and update `櫃台`→`櫃檯`, `只占`→`只佔`, `部下`→`部屬`.
  - **Screenshot Name:** `N/A — data/code`

*(Further findings from N2 10–18, N1 01–17, Topics, and Browser B4/B5 will be appended below.)*

---

## 4. Taiwanese Beginner Learner Evaluation

*(To be completed after Turn B4 `375px` mobile sweep and remaining grammar/topic waves finish.)*

---

## 5. Appendices

### 5.1 Baseline & Scope Notes
- Repository HEAD at Part 2 start: `8a41fd3` (1 commit ahead of `origin/main` `4bcc771`); `REVIEW.md` untouched and unread.
- Cross-referenced code checks verified directly: `src/i18n/en.json#L525` (`"{n} strokes"`), `src/pages/ConjDrill.tsx#L143-L164`, `src/components/conj.tsx#L47`.

### 5.2 Verified Screenshot Index (`BROWSER_HOST_FACTS`)
1. `b3-en-dark-nav-badge-overlap.png` ← `browser_evidence/c36f06f0-fd3b-4f42-afdc-0c00d381aed8/final_step_171.png` — Desktop (`1280×800`), `English`, Dark mode, `#/practice/n5/grammar/1` (`Tested: 2026-12-07 11:24 +08:00`: red `2` badges overlapping `Review` / `Mistakes` text; clear indigo underline blank).
