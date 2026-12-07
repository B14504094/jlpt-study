# JLPT N5–N1 Independent Second Review (`REVIEW-antigravity.md`)

- **Review Date:** 2026-12-07
- **Live Site:** https://b14504094.github.io/jlpt-study/
- **Repository Baseline Commit:** `b151bdb` *(Pre-existing uncommitted changes from concurrent reviewer in `.gitignore`, `package.json`, `package-lock.json`, `tsconfig.json`, and `scripts/review/` were left completely untouched and unread for strict independence.)*
- **Random Sample Seed:** `20261207` (30 vocab + 15 kanji per level N5–N1)
- **Verified Screenshots Location:** `C:\Users\jacky\.gemini\antigravity\brain\07db65e7-40f5-4036-961a-30951661f1b4\screenshots\` *(outside repo per read-only rule)*

## Severity Rubric
- **Critical (`critical`):** Factual errors in JLPT answers/keys (wrong answer marked correct, multiple valid answers, broken conjugation), crashes/broken core flows, missing/unusable audio or features that prevent study, Simplified Chinese / severe Traditional Chinese errors that teach wrong meanings, or severe layout breakage making UI unusable.
- **Major (`major`):** Incorrect or misleading grammar explanations, wrong/missing furigana on non-trivial words, unnatural Japanese examples, Mainland Chinese terminology or mixed Simplified/Shinjitai in prose, significant mobile overflow/overlap, untranslated UI text, or confusing UX barriers.
- **Minor (`minor`):** Stylistic phrasing improvements, minor punctuation (`“”` vs `「」`), subtle nuance additions, minor spacing/contrast polish, or non-blocking UX enhancements.

---

## Summary Table (Area × Level)

*(Populated incrementally; counts and verdicts finalized at end of review.)*

| Area | Level | Items Checked | Issues Found (C / M / m) | Verdict |
|---|---|---:|---|---|
| Live Site & UI (Desktop & 375px, zh-Hant/en, Light/Dark) | Cross-level | Pending | Pending | Pending |
| Vocab (Auto + 30/level sample) | N5 | Pending | Pending | Pending |
| Vocab (Auto + 30/level sample) | N4 | Pending | Pending | Pending |
| Vocab (Auto + 30/level sample) | N3 | Pending | Pending | Pending |
| Vocab (Auto + 30/level sample) | N2 | Pending | Pending | Pending |
| Vocab (Auto + 30/level sample) | N1 | Pending | Pending | Pending |
| Kanji & False Friends (Auto + 15/level sample) | N5–N1 | Pending | Pending | Pending |
| Grammar Lessons | N5 | Pending | Pending | Pending |
| Grammar Lessons | N4 | Pending | Pending | Pending |
| Grammar Lessons | N3 | Pending | Pending | Pending |
| Grammar Lessons | N2 | Pending | Pending | Pending |
| Grammar Lessons | N1 | Pending | Pending | Pending |
| Topic Pages | N5–N1 | Pending | Pending | Pending |
| Reading Passages & Cloze | N5–N1 | Pending | Pending | Pending |
| Listening Scripts & Audio | N5–N1 | Pending | Pending | Pending |
| Checkpoint Tests | N5–N1 | Pending | Pending | Pending |
| Mock / Placement / Drills / Code Logic | Cross-level | Pending | Pending | Pending |
| Traditional Chinese (`zh-Hant`) Audit | Cross-level | Pending | Pending | Pending |
| Foundations & i18n (`guide`, `kana`, `conjugation`, `path`) | Cross-level | Pending | Pending | Pending |

---

## Top 10 Improvements (Ranked by Learner Impact)

*(To be ranked and finalized after all content, UI, and learner-view findings are compiled.)*

---

## 1. Live Site & UX Findings

### Turn B1: Desktop (`1280×800`), 繁體中文 (`zh-Hant`), Light Mode (`淺色`) — 45-Route Sweep
- **Verified checks:** Zero console errors, zero uncaught page errors, zero 4xx/5xx HTTP errors, and zero horizontal overflow (`scrollWidth <= innerWidth`) across all 45 routes. Default `<html lang="zh-Hant">`; onboarding modal (`"選擇語言"`) and locked-level prompts render cleanly. Empty states (`#/review`, `#/mistakes`, `#/mistakes/practice`, `#/nonexistent-404`) and `#/kanji/n5-k-002` SVG stroke animation verified.

- **[`LIVE-001`] Slow multi-file cold loads on Conjugation, Particles, and Study Path routes**
  - **Severity:** `major`
  - **Location:** `#/conjugation` (`src/pages/Conjugation.tsx#L4,L207`), `#/topic/particles`, `#/path/n1`, `#/topic/yojijukugo`, `#/topic/keigo`
  - **Problem:** Cold uncached loads take ~19.5s (`19,503ms`, triggering 50 JSON requests) on `#/conjugation`, ~10.0s on `#/topic/particles`, ~7.5s on `#/path/n1`, ~5.3s on `#/topic/yojijukugo`, and ~3.6s on `#/topic/keigo`. Code inspection confirms `Conjugation.tsx` calls `useAllData()` (`src/data/index.ts#L218-L243`), which fetches **all 5 JLPT levels and all 18 topic files simultaneously** at mount just to build example links across levels (the same heavy `useAllData()` pattern is also used by `ConjDrill`, `Placement`, `Mistakes`, `Review`, and `Search`). While the loading state (`"載入中…"`) does not error, 10–19.5s stalls feel broken on mobile or slower connections.
  - **Suggested Fix:** Avoid calling `useAllData()` on `#/conjugation` (ship lightweight precomputed example IDs/links per form in `conjugation.json` or fetch lazily on expand), and bundle per-topic/path summaries rather than eagerly fetching all 5 levels.
  - **Screenshot Name:** `N/A — measured during Turn B1 route sweep`

- **[`LIVE-002`] Contradictory "remaining levels coming soon" copy when N5–N1 are all live**
  - **Severity:** `minor`
  - **Location:** `#/about` (`src/i18n/zh-Hant.json:408`, `src/i18n/en.json:408`) and `#/placement` (`src/i18n/zh-Hant.json:355`)
  - **Problem:** Both pages display all five levels (`N5, N4, N3, N2, N1`) and then immediately state `"其餘級別會逐一加入。"` / `"其他級別的內容上線後會陸續加入。"` / `"The remaining levels are added one at a time."`, which contradicts the fact that all five JLPT levels are already available and may confuse learners into thinking levels are incomplete.
  - **Suggested Fix:** Remove the trailing `"其餘級別…"` / `"remaining levels…"` sentence (or change to note ongoing content/audio refinements across N5–N1).
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

- **[`LIVE-003`] Unlocalized English JLPT archive link labels in 繁體中文 Guide pages & raw KANJIDIC2/duplicated reading display on Kanji detail**
  - **Severity:** `minor`
  - **Location:** `#/guide/n5`, `#/guide/n1` (`src/i18n/zh-Hant.json:436`); `#/kanji/n5-k-002` (`src/pages/Kanji.tsx`)
  - **Problem:** (1) On `#/guide/*`, official `jlpt.jp` archive reference links show untranslated English titles with `"· 存檔頁面"` appended (e.g., `"Test sections, test times and composition of test items · 存檔頁面"`). (2) On `#/kanji/n5-k-002`, beginners see unexplained KANJIDIC2 punctuation (`ひと.つ、ひと-`) plus English romaji (`ichi, itsu, hitotsu, hito`), and every compound card prints its furigana reading twice (both as ruby above the kanji and again as plain kana directly below). Note also `#/kanji/n5-k-002` headline `一` is `kanjiMeaning(k)` rather than `k.char` (`src/pages/Kanji.tsx#L139`), which for Chinese-identical meanings blends into the character itself.
  - **Suggested Fix:** Localize/gloss `jlpt.jp` link titles in `zh-Hant.json`; briefly explain `.` / `-` reading notation or format as `ひとつ（ひと.つ）`; hide the duplicate plain-kana line on compound cards when global furigana is enabled.
  - **Screenshot Name:** `browser_evidence/c36f06f0-fd3b-4f42-afdc-0c00d381aed8/final_step_27.png` (`#/kanji/n5-k-002`)

### Turn B2: Desktop (`1280×800`), 繁體中文 (`zh-Hant`), Light Mode (`淺色`) — 9 Interactive Flows + Search + Settings
- **Verified checks:** Zero console errors, zero uncaught page errors, zero 4xx/5xx HTTP errors, and zero horizontal overflow (`scrollWidth <= innerWidth`) across all interactive flows (`#/practice/n5/{vocab,kanji,grammar}/1`, `#/conjugation/drill/run`, `#/reading/n5-rd-001`, `#/reading/{n5,n2}-cz-001`, `#/listening/n5-ls-001`, `#/checkpoint/n5`, `#/placement`, `#/mistakes`, `#/mistakes/practice`, `#/review`, `#/search`, `#/settings`). Romaji auto-conversion (`gatsu`→`がつ`, `tabeta`→`たべた`), invalid backup rejection (`"這不是有效的進度匯出檔。"`), reset confirmation, search matching (`食べる`/`たべる`/`taberu`/`吃`/`eat`), and SRS review queue updates worked cleanly.

- **[`LIVE-004`] Settings Export (`blob:` download) fails/interrupts synchronously via `URL.revokeObjectURL`**
  - **Severity:** `critical`
  - **Location:** `#/settings` (`[data-testid="export"]`, `src/pages/Settings.tsx#L31-L41`)
  - **Problem:** Clicking `"匯出進度"` triggers `jlpt-study-progress-2026-12-07.json`, but `Settings.tsx#L40` calls `URL.revokeObjectURL(url)` synchronously in the same tick right after `a.click()`. In headless WebView/Chromium this immediately aborts the `blob:` download (`failure: "interrupted"`, `path: null`), breaking progress backup/export and blocking valid re-import verification from an exported file. *(To be tested separately in Turn B3 via staged valid JSON upload.)*
  - **Suggested Fix:** Delay `URL.revokeObjectURL(url)` (e.g., `setTimeout(() => URL.revokeObjectURL(url), 1000)`) or use a `FileReader`/data URI fallback so the browser completes the blob read before revocation.
  - **Screenshot Name:** `N/A — Settings download interruption observed in Turn B2 + verified at src/pages/Settings.tsx#L40`

- **[`LIVE-005`] `#/mistakes` renders completely blank rows for failed Kanji (`n5-k-*`) items**
  - **Severity:** `major`
  - **Location:** `#/mistakes` (`src/pages/Mistakes.tsx#L74`, cross-linked with `CODE-012`)
  - **Problem:** After answering a kanji item wrong in `#/practice/n5/kanji/1`, `#/mistakes` displays `"答錯 1 次"` and `"× 移除"` above an empty row with no character, reading, meaning, or link (reproducing `CODE-012` live). Furthermore, on `#/mistakes`, non-verb vocabulary cards have no detail link to `#/word/<id>`, even though `#/word/<id>` resolves for all vocab items.
  - **Suggested Fix:** Render `KanjiRow` / `QuizRow` in `MistakesList` and `renderMissed`, and link all vocab items to `#/word/<id>`.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

- **[`LIVE-006`] Placement `Enter` double-advances (`Q13 -> Q15`), lazy load stalls ~20s, and Mid-Test Nav discards answers silently**
  - **Severity:** `major`
  - **Location:** `#/placement`, `#/checkpoint/n5` (`src/components/Test.tsx#L52-L61,L87-L88`)
  - **Problem:**
    1. *Double-advance (`Test.tsx#L52-L61`):* On `#/placement`, pressing `Enter` while `"下一題"` has focus advances **two** questions (`Q13 -> Q15`), skipping `Q14` because both the button activation and the window `keydown` `Enter` listener fire.
    2. *Cold load stall (`#/placement`):* Clicking `"開始"` waited ~20s before Q1 loaded (`useAllData()` loads all 5 levels × 18 topics).
    3. *Silent mid-test loss (`#/checkpoint/n5` / `#/placement`):* Clicking `"結束"` prompts confirmation (`"要離開測驗嗎？作答內容不會保留。"`), **but** clicking any header navigation link (`首頁`, `學習`, etc.) discards all answers silently with no warning.
  - **Suggested Fix:** Ignore `Enter` in `Test.tsx`'s window listener when target is an interactive button/link/control (`CODE-010`), show clear loading progress / lazy-load per placement stage, and warn via React Router `useBlocker` / navigation guard before discarding active test answers.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

- **[`LIVE-007`] Grammar fill prompt `"填入括號"` mismatches underline blank (`'　'`), Kanji practice lacks feedback card, and Reading/Listening misses aren't tracked in Mistakes**
  - **Severity:** `minor`
  - **Location:** `src/i18n/zh-Hant.json#L157,L164`, `src/components/Ja.tsx#L28-L30`, `#/practice/n5/kanji/1`, `#/practice/n5/vocab/1`, `#/reading/*`, `#/listening/*`, `#/conjugation/drill/run`
  - **Problem:**
    - `q.fill` / `q.context` ask learners to `"選出最適合填入括號的答案"`, whereas `Ja.tsx#L28-L30` strips `(　)` and renders a full-width space `'　'` (`aria-label` missing; DOM text reads as blank whitespace `'生まれたて　赤ちゃんは'`, `'温泉が　ことから'`) with a thin `border-b-2` underline.
    - `#/practice/n5/kanji/1`: wrong answers show only `"差一點"` + `"下一題"` without displaying the kanji's reading/meaning/compound card below feedback (unlike vocab/grammar).
    - Reading/Listening sessions do not record missed items into `#/mistakes`, and `#/reading/*` & `#/practice/*` lack an inline furigana toggle button without leaving to Settings.
    - `#/conjugation/drill/run` final question button reads `"繼續"` instead of `"完成"` / `"查看結果"`.
    - `#/listening/n5-ls-001` has Play/Stop only (no Pause/Replay), though audio controls updated state (`▶ 播放` ↔ `■ 停止`).
  - **Suggested Fix:** Update `"填入括號"` copy to `"填入空格／底線"` and add accessible blank styling/markup in `Ja.tsx`; render the kanji card below feedback in `Session.tsx`; expose a quick furigana toggle in practice/reading headers; relabel the last drill button `"查看結果"`.
  - **Screenshot Name:** `pending Turn B5 dedicated screenshot`

*(Turn B3 EN/Dark mode and Turn B4 375px phone sweeps pending...)*

---

## 2. Japanese Content Findings (N5–N1, Topics, Foundations)

### 2.0 Automated & Spot-Verified Cross-Level Content Findings

- **[CODE/CONTENT-001]** | **severity:** `major` | **location:** `src/data/vocab/n3.json` (`n3-v-0246`, `n3-v-0346`, `n3-v-0382`, `n3-v-0936`, `n3-v-0947`, `n3-v-1146`), `src/data/vocab/n2.json` (`n2-v-0179`, `n2-v-0180`, `n2-v-0254`, `n2-v-0284`, `n2-v-0295`, `n2-v-0602`, `n2-v-0629`, `n2-v-0670`, `n2-v-1017`, `n2-v-1168`, `n2-v-1302`) | **problem:** Essential Day-1 beginner greetings and survival expressions (`おはよう`, `こんにちは`, `こんばんは`, `さようなら`, `ありがとう`, `すみません`, `ごめんなさい`, `はじめまして`, `よろしく`, `いただきます`, `ごちそうさま`, `いってきます`, `いってらっしゃい`, `ただいま`, `お帰り`, `どういたしまして`) are absent from `N5` vocabulary flashcards and instead placed inside `N3` and `N2` (likely inherited uncritically from the source Anki/old-JLPT deck sorting). | **suggested fix:** Move core survival greetings into `N5` Lesson 1–2 (and `path/n5.json` start stages) so complete beginners learn greetings alongside basic pronouns and `です`. | **screenshot name:** N/A — data/code
- **[CONTENT-002]** | **severity:** `major` | **location:** `src/data/vocab/n2.json` (`n2-v-1584` `命ずる`, `n2-v-1094` `通ずる`, `n2-v-0987` `存ずる`, `n2-v-1720` `論ずる`, `n2-v-0408` `感ずる`, `n2-v-0841` `信ずる`, `n2-v-0245` `応ずる`, `n2-v-0804` `生ずる`) & `src/data/vocab/n1.json` (`n1-v-2176` `報ずる`, `n1-v-1115` `転ずる`, `n1-v-0653` `演ずる`, `n1-v-0726` `重んずる`), `src/pages/Word.tsx#L49-L55` | **problem:** All 12 `〜ずる` verbs are tagged `pos: ["v1", ...]` and `verbGroup: 2` (Ichidan) instead of `vs` / literary サ変 (`〜ずる`). While `src/lib/conjugate.ts#L245-L266` special-cases `〜ずる` under `ichidan()` via `zuru(p, form)` (`ConjException = 'zuru'`) so conjugated strings (including `'nai'` like `生じない` and `'ba'` `ずれば`) are generated, learners still see the misleading `"二類動詞（一段）"` / `"第Ⅱ類動詞（一段）"` group header on their word pages (`src/pages/Word.tsx#L49-L55`), and `groupReason(word)` outputs the `identify.ieRu` explanation (*"ends in る with an い-row or え-row kana before it"*), which is factually false for `ずる` (`ず` is う-row). Furthermore, `conjugateAll` generates unused forms like potential `生じられる` and imperative `生じろ` for formal intransitive verbs such as `生ずる`. | **suggested fix:** Distinguish `〜ずる` (`vz` / literary サ変 derived from `〜する`) in `groupReason()` / `WordPage` instead of showing the `い/え-row + る` Group 2 rule, and hide/annotate unnatural potential/imperative forms where appropriate. | **screenshot name:** N/A — data/code
- **[CONTENT-003]** | **severity:** `major` | **location:** `src/data/vocab/n3.json` (`n3-v-0635` `上` `かみ`) | **problem:** The example sentence `"この祭りには、上は90歳から下は3歳まで、たくさんの人が参加した。"` gives furigana `{上|かみ}` and `{下|しも}` to illustrate the headword `上 (かみ)`. In the idiomatic age-range expression `上は〜から下は〜まで`, standard Japanese reading is `うえ` and `した` (`かみ` / `しも` refers to upstream/downstream, upper/lower half of body/garment/poem). | **suggested fix:** Replace the example for `n3-v-0635` (`かみ`) with a genuine `かみ` context (e.g., `川の上流/上座/お上`), rather than mis-reading `上は90歳から下は3歳まで`. | **screenshot name:** N/A — data/code
- **[CONTENT-004]** | **severity:** `major` | **location:** `src/data/checkpoint/n2.json` (`n2-wf-016` `真正面`) | **problem:** Uses `reading: "ましょうめん"` and `{真正面|ましょうめん}`. While `ましょうめん` exists as a minor variant, standard modern Japanese (NHK Accent Dictionary / Daijirin / JLPT) is `まっしょうめん`. | **suggested fix:** Change primary reading and furigana to `まっしょうめん` (optionally mentioning `ましょうめん` in notes if needed). | **screenshot name:** N/A — data/code
- **[CONTENT-005]** | **severity:** `minor` | **location:** `src/data/vocab/n3.json` (`n3-v-0474` `得る` `うる`) | **problem:** Tagged `pos: ["vt"]` with no verb-group POS (`v1` / `v5`), leaving `verbGroup` unset so `conjugate()` returns `null` and the entry cannot participate in conjugation displays/drills. | **suggested fix:** Clarify `得る (うる/える)` handling (`える` Ichidan except attributive/dictionary `うる`) or document its irregular `うる`/`える` conjugation on the word page. | **screenshot name:** N/A — data/code
- **[CONTENT-006]** | **severity:** `minor` | **location:** `src/data/vocab/n5.json` (`n5-v-0342` `背` `せい`), `src/data/vocab/n3.json` (`n3-v-1195` `悪口` `わるくち`) | **problem:** Both `背` (`せい` vs standard textbook `せ` in `背が高い`) and `悪口` (`わるくち` vs far more common spoken `わるぐち`) list only the secondary/variant reading as primary without noting the more standard/frequent reading (`せ`, `わるぐち`). | **suggested fix:** List `せ` / `わるぐち` as primary or note both readings on the word entry. | **screenshot name:** N/A — data/code
- **[CONTENT-007]** | **severity:** `minor` | **location:** `src/data/vocab/` & `src/data/grammar/` & `src/data/reading/` & `src/data/listening/` (N5–N1 above-level kanji density) | **problem:** High proportion of above-level kanji appears in early-level example sentences (e.g., N5 vocab examples: 1,702/2,990 = 56.9% above-N5 kanji; N5 grammar examples/fill: 55.8%; N5 reading: 49.8%; N5 listening: 50.0%; N4 vocab examples: 31.6%). All kanji have `{base|rt}` furigana (0 bare kanji violations), so learners can read them with furigana on, **but** when learners set furigana mode to `hidden` or `tap`, N5 sentences become unreadable without N3–N1 kanji knowledge. | **suggested fix:** Keep furigana visible on above-level kanji even in `hidden` mode (or add a "hide only learned/current-level kanji furigana" option — e.g. WK/JLPT-aware furigana hiding). | **screenshot name:** N/A — data/code

### N5 & N4 Sampled Vocabulary, Kanji & False Friends (`W1-C`)
- **Inspected:** 30 sampled N5 vocab + 15 sampled N5 kanji + all 24 N5 `falseFriends`; 30 sampled N4 vocab + 15 sampled N4 kanji + all 15 N4 `falseFriends` (plus `n5-v-0311`, `n5-k-034`, and scan of N4 `compounds: []`).

- **[`CONTENT-008`] Duplicate `word: "外"` in N5 (`n5-v-0599` `ほか` vs `n5-v-0361` `そと`) with mismatched `example.target`**
  - **Severity:** `major`
  - **Location:** `src/data/vocab/n5.json` (`n5-v-0599` L255 vs `n5-v-0361` L216), `src/data/kanji/n5.json` (`n5-k-034` L48)
  - **Problem:** `n5-v-0599` uses `"word": "外"`, `"reading": "ほか"`, even though its own example is `"ほかに質問はありませんか。"` with `"target": "ほか"`. Bare `外` on flashcard fronts is ambiguous with `n5-v-0361` (`そと`); typing practice demands `ほか` for bare `外`; `target` (`"ほか"`) fails to match `word` (`"外"`); and `n5-k-034` (`外`) links `"n5-v-0599"` under `compounds`.
  - **Suggested Fix:** Change `n5-v-0599` `word` to `"ほか"` (optionally `"alt": ["他", "外"]`) and remove `"n5-v-0599"` from `n5-k-034.compounds`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-009`] Duplicate bare `word: "十"` in N5 (`n5-v-0448` `とお` vs `n5-v-0311` `じゅう`) ambiguous on flashcards**
  - **Severity:** `major`
  - **Location:** `src/data/vocab/n5.json` (`n5-v-0448` L471 vs `n5-v-0311` L155)
  - **Problem:** Both entries share `"word": "十"` and `"meanings.en": ["ten", "10", ...]`, giving learners no way to distinguish `とお` (native ten items / 10 days) from `じゅう` (Sino-Japanese 10) on kanji-only flashcards or English prompts.
  - **Suggested Fix:** Clarify `n5-v-0448` `meanings.en` to `["ten (things)", "ten", "ten years of age"]` (or display `"とお"` / prompt note distinguishing native counting).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-010`] N4 vocab `親` (`n4-v-0111`) contains spurious JMdict gloss `"key"`**
  - **Severity:** `major`
  - **Location:** `src/data/vocab/n4.json` (`n4-v-0111`, L221)
  - **Problem:** `meanings.en` is `["parent", "parents", "mother and father", "key"]` — an unrelated archaic JMdict card-game sense that misleads N4 learners.
  - **Suggested Fix:** Remove `"key"` from `meanings.en`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-011`] N4 kanji `弟` (`n4-k-159`) omits primary on-reading `"テイ"`**
  - **Severity:** `major`
  - **Location:** `src/data/kanji/n4.json` (`n4-k-159`, L9)
  - **Problem:** Lists only `"on": ["ダイ"]`, omitting primary on-reading `"テイ"` (used in `弟妹`, `子弟`, `義弟`).
  - **Suggested Fix:** Update `on` to `["テイ", "ダイ"]` (optionally also `"デ"`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-012`] Sampled N5 & N4 vocab/kanji glosses with misleading JMdict/KANJIDIC2 artifacts or `zhHant` slips**
  - **Severity:** `minor`
  - **Location:** `src/data/vocab/n5.json` (`n5-v-0465`, `n5-v-0527`, `n5-v-0546`, `n5-v-0446`, `n5-v-0410`, `n5-v-0276`, `n5-v-0007`), `src/data/vocab/n4.json` (`n4-v-0323`, `n4-v-0324`, `n4-v-0547`, `n4-v-0158`, `n4-v-0533`), `src/data/kanji/n4.json` (`n4-k-039`, `n4-k-094`, `n4-k-040`, `n4-k-091`), `src/data/kanji/n5.json` (`falseFriends[9..10]`)
  - **Problem:**
    - `n5-v-0465` (`止まる`): puts `"to stop (doing, working, being supplied)"` before `"to come to a halt"`, confusing N5 learners with `やめる`.
    - `n5-v-0527` (`走る`, `vi`): bare `"to drive"` blurs distinction with transitive `運転する`.
    - `n5-v-0546` (`晩`): includes `"dinner"`, `"evening meal"` in `en` (absent in `zhHant` and redundant with `晩ご飯`).
    - `n5-v-0446` (`動物`) / `n5-v-0410` (`使う`): noisy parenthetical JMdict tails (`"animal other than humans (esp. mammals)"`, `"to use (a person, animal, puppet, etc.)"`).
    - `n5-v-0276` (`先`): `zhHant` omits `"之前"` despite `en` `"previous"`. `n5-v-0007` (`明るい`): `en` puts `"cheerful"` before `"bright"`.
    - `n4-v-0323` (`ごちそう`): raw `"entertainment"` / `"gorgeous dinner"`. `n4-v-0324` (`踊り`): `"Lantern Festival dance"` misleads Taiwan learners (元宵節 vs Obon).
    - `n4-v-0547` (`落とす`, `vt`): `zhHant` lists intransitive `"掉落"`; `n4-v-0158` (`気分`): `zhHant` lists `"氣氛"` (`雰囲気`) instead of `"感受/身體感覺"`; `n4-v-0533` (`近所`): `zhHant` lists `"鄰居"` (`ご近所さん`) and `en` duplicates `"neighbourhood"/"neighborhood"`.
    - `n4-k-039` (`野`): `meanings.zhHant` lists `"野生"`, directly contradicting its own `note.zhHant` (`"沒有中文『野生』的意思"`); `n4-k-094` (`楽`) `en` omits `"fun"`; `n4-k-040` (`以`) `en` omits `"from"/"beyond"`; `n4-k-091` (`研`) uses `"study of"`.
    - `n5.json` `falseFriends[9..10]`: UK `"skilful"`/`"unskilful"` alongside US spelling elsewhere.
  - **Suggested Fix:** Trim JMdict noise, align `en` and Taiwan `zhHant` glosses cleanly, fix `n4-k-039` `"野生"` → `"野外"/"鄉野"`, and standardize US spelling.
  - **Screenshot Name:** `N/A — data/code`

### N3, N2 & N1 Sampled Vocabulary, Kanji & False Friends (`W1-D`, `W1-E`)
- **Inspected:** 30 sampled N3 vocab + 15 sampled N3 kanji + all 16 N3 `falseFriends`; 30 sampled N2 vocab + 15 sampled N2 kanji + all 16 N2 `falseFriends`; 30 sampled N1 vocab + 15 sampled N1 kanji + all 24 N1 `falseFriends`.

- **[`CONTENT-013`] N3 vocab `段` (`n3-v-1429`) `target: "段"` hits `階段` (`かいだん`) first, corrupting reading & writing drills**
  - **Severity:** `major`
  - **Location:** `src/data/vocab/n3.json` (`n3-v-1429`, L666)
  - **Problem:** Example sentence `"足が痛いので、階段を一段ずつゆっくり上りました。"` contains `段` earlier inside `{階段|かいだん}` and then inside `{一段|いちだん}`. Because `findTarget()` / `targetMark()` locate `indexOf("段")`, the app highlights `階段` and extracts `かいだん` as the reading for `n3-v-1429` (`だん`) in kanji reading/writing drills (while `contextQuestion` silently skips it).
  - **Suggested Fix:** Rewrite the example to use standalone `{段|だん}` with `target: "段"` and no earlier occurrence of `段` (e.g., `"この段は高いので、気をつけてください。"`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-014`] N3 adverb `ちゃんと` (`n3-v-1461`) misclassified as Group 3 `vs` verb, drilling `ちゃんとしろ`**
  - **Severity:** `major`
  - **Location:** `src/data/vocab/n3.json` (`n3-v-1461`, L343)
  - **Problem:** Tagged `"pos": ["vs", "adv"], "verbGroup": 3` even though `ちゃんと` is an adverb. Consequently, `posGroup()` classifies it as a verb, and `drillable()` / `WordPage` generate Group 3 verb conjugations (`ちゃんとできる`, `ちゃんとしろ`, `ちゃんとさせられる`).
  - **Suggested Fix:** Change `pos` to `["adv"]` and remove `verbGroup: 3` (and guard `['vs', 'adv']` entries in `posGroup()`/`drillable()`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-015`] N2 vocab `区切る` (`n2-v-0471`) & `せりふ` (`n2-v-0933`) omit primary English senses used in their own examples**
  - **Severity:** `major`
  - **Location:** `src/data/vocab/n2.json` (`n2-v-0471` L535, `n2-v-0933` L1170)
  - **Problem:** `区切る` lists only `"to punctuate"`, `"to mark off (with a comma)"` in `meanings.en`, omitting `"to divide; to partition"` (the first `zhHant` sense `"隔開、劃分"` and its own example `"divide the room into two"`). `せりふ` lists `"comment"`, `"remark"`, `"phrase"`, omitting `"lines (in a play/film); dialogue"` (the first `zhHant` sense `"台詞"` and its own example `"practised my lines"`).
  - **Suggested Fix:** Prepend `"to divide; to partition; to mark off"` to `n2-v-0471` and `"lines (in a play, film, etc.); dialogue"` to `n2-v-0933` `meanings.en`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-016`] N2 kanji `氷` (`n2-k-312`), `薄` (`n2-k-220`), `隅` (`n2-k-334`) have empty `on: []`, and N3/N2 kanji omit key Jōyō readings**
  - **Severity:** `major`
  - **Location:** `src/data/kanji/n2.json` (`n2-k-312` L180, `n2-k-220` L136, `n2-k-334` L258, `n2-k-283` L217, `n2-k-288`, `n2-k-282`), `src/data/kanji/n3.json` (`n3-k-121` L68, `n3-k-145`, `n3-k-306`, `n3-k-173`, `n3-k-126`, `n3-k-031`, `n3-k-257`, `n3-k-169`)
  - **Problem:** `n2-k-312` (`氷`), `n2-k-220` (`薄`), and `n2-k-334` (`隅`) ship with `"on": []`, omitting standard Jōyō on-readings `ヒョウ` (`氷山`), `ハク` (`希薄`, N1 `薄弱`), and `グウ` (`一隅`). Furthermore, `n3-k-121` (`役`) omits `エキ` (used in the app's own `使役形`, `現役`) while claiming Chinese senses are unused in daily Japanese; `n2-k-283` (`紅`) omits `ク` / `くれない` and ignores `紅葉（もみじ）`; and 9 additional sampled N3/N2 kanji drop standard Jōyō readings (`育 はぐく.む`, `束 たば.ねる`, `末 バツ`, `由 ユイ/よし`, `要 かなめ`, `頼 たの.もしい`, `負 ま.かす`, `冊 サク`, `恋 こ.う`, `氷 ひ`).
  - **Suggested Fix:** Restore the standard Jōyō readings on each affected kanji and mention `紅葉（もみじ）` and `エキ` accurately in notes.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-017`] N3 `代える` (`n3-v-0561`) & `破れる` (`n3-v-1092`) gloss errors and N3/N2/N1 sample `minor` gloss/tag issues**
  - **Severity:** `minor` *(upgraded sub-items noted)*
  - **Location:** `src/data/vocab/n3.json` (`n3-v-0561` L1034, `n3-v-1092` L1215, `n3-v-1429`, `n3-v-1880`, `n3-v-1515`, `n3-v-0376`, `n3-v-0998`, `n3-v-1452`), `src/data/vocab/n2.json` (`n2-v-0279`, `n2-v-1447`, `n2-v-0804`, `n2-v-0784`), `src/data/kanji/n3.json` (`n3-k-126`, `n3-k-257`), `src/data/kanji/n2.json` (`n2-k-312`, `n2-k-019`, `falseFriends[10]`), `src/data/vocab/n1.json` (`n1-v-1191` L121, `n1-v-2200` L1838, `n1-v-1983` L995, `n1-v-0604`, `n1-v-0683`), `src/data/kanji/n1.json` (`n1-k-552` L517, `n1-k-1150` L1098, `n1-k-004` L984, `n1-k-259` L326, `n1-k-744`)
  - **Problem:**
    - *Transitivity & core sense slips:* `n3-v-0561` (`代える`) has `換える/替える` glosses (`"to exchange"`, `"to renew"`) instead of `"to substitute; to replace"`; `n3-v-1092` (`破れる`, `vi`) uses transitive `"撕破"`; `n3-v-1880` (`増やす`, `vt`) uses intransitive `"增多"`; `n2-v-0279` (`驚かす`, `vt`) uses `"嚇一跳"` instead of `"嚇人一跳"`; `n1-v-0683` (`おごる`) omits `"vi"` despite intransitive example usage.
    - *Missing primary glosses / EN-zhHant asymmetry:* `n3-v-1429` (`段`) omits counter/rank in `en`; `n3-v-1515` (`積む`) omits `"to load"`/`"to accumulate"` in `en`; `n2-v-1447` (`プログラム`) omits `"computer program"` in `en`; `n3-v-0376` (`いずれ`) omits `"adv"` from `pos`; `n3-v-0998` (`まるで`) omits negative-polarity sense in `en`; `n2-v-0804` (`生ずる`) leads with directional `"to result from"`; `n2-v-0784` (`純情`) lacks adjectival `en` glosses + uses `"naivete"`; `n1-v-1191` (`赤字`) omits proofreading red-ink sense in `en`; `n1-v-2200` (`募金`) omits `"donation"` in `en`; `n1-v-1983` (`集計`) duplicates `"totalization"`/`"totalisation"`; `n1-v-0604` (`うちわ`) omits `"with a fan"` in `example.en`.
    - *Kanji notes/glosses/pacing:* `n3-k-126` (`由`) has archaic `"wherefore"`; `n3-k-257` (`頼`) claims food-ordering without a food example; `n2-k-312` (`氷`) includes `"icicle"`/`"freeze"`; `n2-k-019` (`減`) includes `"get hungry"`; `n2.json falseFriends[10]` (`お気の毒に`) uses condescending `"真可憐"`; `n1-k-552` (`斜`) lacks a `note`; `n1-k-1150` (`哉`) calls a classical particle `"exclamation mark"`; `n1-k-259` (`顧`) lists compound `"顧客"` as a character gloss (fix to `"光顧、顧慮"`, keeping `note`'s distinction from `照顧` = `世話をする`); `n1-k-004` (`第`, Grade 3, used in N3/N2) appears in N1 Lesson 99; `n1-k-744` (`臭`) omits the Japan `自+大` (9 strokes) vs Taiwan `自+犬` (10 strokes) glyph note; `n3-v-1452` (`遅刻`) has `10{分|ぷん}` (`readingOf()` yields `10ぷん` vs `じゅっぷん`).
  - **Suggested Fix:** Align transitivity, `en`/`zhHant` sense parity, KANJIDIC2 artifacts, and missing notes per item above.
  - **Screenshot Name:** `N/A — data/code`

### Study Paths (`src/data/path/*.json`, `W1-E` — all 5 levels, 85 stages / 833 steps)

- **[`CONTENT-018`] N4–N1 Study Paths use false boilerplate stage `about` text & omit topics/reading/listening**
  - **Severity:** `major`
  - **Location:** `src/data/path/n4.json` (`lesson-1..16`), `src/data/path/n3.json` (`lesson-1..17`), `src/data/path/n2.json` (`lesson-1..18`), `src/data/path/n1.json` (`lesson-1..17`)
  - **Problem:** Every lesson stage in N4–N1 repeats `"Grammar lesson N with the words and kanji that go with it."` / `"文法第 N 課，以及搭配的單字與漢字。"`. In reality, vocab and kanji lessons are ordered independently by theme/frequency (e.g., N4 `lesson-1` pairs "Ability and purpose" grammar with `greetings` vocab and family kanji; N1 `lesson-17` pairs "Casual and spoken expressions" with `technology` vocab and Jinmeiyō plant/time kanji), AND every stage description omits the `topic`, `reading`, and `listening` steps inside that stage.
  - **Suggested Fix:** Author stage-specific `en`/`zhHant` descriptions summarizing actual grammar, vocab/kanji themes, and included skills (matching `src/data/path/n5.json`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-019`] N4–N1 Study Paths back-load Reading & Listening into late stages and invert Listening progression**
  - **Severity:** `major`
  - **Location:** `src/data/path/n4.json` (`lesson-8..16`), `src/data/path/n3.json` (`lesson-9..17`), `src/data/path/n2.json` (`lesson-9..18`), `src/data/path/n1.json` (`lesson-9..17`)
  - **Problem:** First half of N4–N1 paths (`lesson-1..7` in N4; `lesson-1..8` in N3/N2/N1 — e.g., 134 consecutive steps in N1 and 82 in N3) have zero reading and zero listening, bunching reading into the middle-late stages and listening at the very end. Worse, listening order is inverted from longer multi-turn tasks (`task`, `point`, `summary`) to short single-exchange items (`quick`, `utterance`) placed at the end. N1 also packs 16–20 steps per stage with 7–8 consecutive kanji lessons (~70–80 kanji back-to-back).
  - **Suggested Fix:** Interleave reading and listening from early stages (`lesson-2` onward), scaffold listening from short (`quick`/`utterance`) to longer (`task`/`point`/`summary`/`integrated`), and break N1 kanji streaks into smaller alternating blocks.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-020`] Minor topic-to-grammar misalignments & uneven N5 late-stage pacing**
  - **Severity:** `minor`
  - **Location:** `src/data/path/n5.json` (`first-steps`, `people`, `wrap-up`), `n4.json` (`lesson-2`, `lesson-4`), `n3.json` (`lesson-5..7`), `n2.json` (`lesson-3`, `lesson-5`), `n1.json` (`lesson-15`, `lesson-17`)
  - **Problem:** In `n5.json`, `topic:particles` appears in `first-steps` before verbs/core particles (`grammar:3..4`), `topic:giving-receiving` precedes `grammar:13`, and vocab lessons accelerate `3..3..5..6..7..9` into `wrap-up` (16 steps). In N4–N1, several topics follow `topics.json` array order rather than matching grammar lessons (e.g., N3 `ending-particles` in `lesson-6` instead of `lesson-10`; N1 `keigo` in `lesson-15` instead of `lesson-16` "Formal and written expressions", and `confusables` inside `lesson-17` "Casual and spoken expressions").
  - **Suggested Fix:** Align topic placement with matching grammar stages and smooth N5's late-stage vocab distribution.
  - **Screenshot Name:** `N/A — data/code`

### N2 Checkpoint & Word Formation (`W2-E`)
- **Inspected:** All 36 top-level items (44 comprehension/vocab/paraphrase questions) in `content/checkpoint/n2.json` and all 53 items in `content/word-formation/n2.json` (total 89 entries / 97 questions). All 0-based `answer` indices, distractors, and N2 passage logic verified single-answer unambiguous (note `{真正面|ましょうめん}` on `n2-wf-016` was already logged under `CONTENT-004`).

- **[`CONTENT-021`] `n2-u-004` typo merges `"很重，要說"` into `"很重要說"` ("is very important")**
  - **Severity:** `major`
  - **Location:** `content/checkpoint/n2.json` (`n2-u-004`, L592)
  - **Problem:** `explain.zhHant` reads `"包包以大小來說很重要說「ずいぶん重い」。"` — missing comma / typo merges `很重` + `要說` into `"很重要說"`, changing `"heavy, so you say..."` into `"very important"`.
  - **Suggested Fix:** Fix to `"包包以大小來說很重，要說「ずいぶん重い」。"`.
  - **Screenshot Name:** `N/A — data/code`

### N4 Checkpoint, Reading & Listening (`W2-B`)
- **Inspected:** All 76 items / 97 scored questions across `content/checkpoint/n4.json` (32 items / 40 questions), `content/reading/n4/{passages-01,cloze-01}.json` (12 items / 25 questions), and `content/listening/n4/{task,point,utterance,quick}-01.json` (32 items). Verified 0 furigana errors, 0 Simplified/shinjitai characters, and 0 answer-key errors.

- **[`CONTENT-022`] `n4-rd-009` uses unnatural English calque `{会|あ}います` for a weekly club meeting**
  - **Severity:** `major`
  - **Location:** `content/reading/n4/passages-01.json` (`n4-rd-009`, L359)
  - **Problem:** Club poster reads `"{毎週|まいしゅう}{木曜日|もくようび}の{午後|ごご}4{時|じ}{半|はん}から6{時|じ}まで{会|あ}います。"`. In Japanese, `会う` means meeting a person, not a club holding a scheduled session (calqued from English "We meet every Thursday...").
  - **Suggested Fix:** Replace `{会|あ}います` with `{集|あつ}まります` or `{活動|かつどう}します` (or write `…4{時|じ}{半|はん}から6{時|じ}までです`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-023`] N4 Checkpoint/Reading/Listening minor style & translation slips**
  - **Severity:** `minor`
  - **Location:** `content/listening/n4/{task-01,utterance-01,quick-01}.json` (`n4-ls-001`, `n4-ls-005`, `n4-ls-022`, `n4-ls-026`), `content/reading/n4/passages-01.json` (`n4-rd-002`, `n4-rd-004`, `n4-rd-005`, `n4-rd-009`, `n4-rd-010`), `content/checkpoint/n4.json` (`n4-r-001`–`n4-r-003`)
  - **Problem:**
    - `n4-ls-001`: translates office `プリント` as school `"講義"` (Taiwan usage for workplace handouts is `"資料"` / `"文件"`).
    - `n4-rd-004`: translates `{起|お}きるようになりました` literally as `"變得會起床了"` instead of `"變得（會）早起了"`; `n4-rd-004`, `n4-rd-005`, `n4-rd-009` refer to characters by bare single-character surnames (`"王"`, `"森"`, `"陳"`).
    - `n4-r-001`: assigns `"林小姐"` to gender-neutral `リンさん` while mixing `你`/`妳`. `n4-ls-026`: uses `"讓妳等"` then `"讓你等了"` for speaker `M`.
    - `n4-r-002`: translates first-time visit `今度` literally as `"next time"` / `"下次"` (better `"改天"` / `"sometime"`). `n4-r-003`: formal notice begins a sentence with conversational `でも、`. `n4-ls-022`: `en` omits `Section Manager` (`課長`). `n4-ls-005`: uses N3 `〜おきに`.
    - `n4-r-003` / `n4-rd-010` use `"櫃台"` vs `"櫃檯"` in `n4-ls-002` / `n4-ls-007`.
  - **Suggested Fix:** Adjust Taiwan phrasing (`講義`→`資料`, `"變得會起床了"`→`"變得早起了"`, add surname titles), align pronouns/gender and `櫃檯`, and refine `でも、`→`ただし、` / `Section Manager`.
  - **Screenshot Name:** `N/A — data/code`

### N3 Listening (`W2-D`)
- **Inspected:** All 39 items across `content/listening/n3/{task,point,summary,utterance,quick}-01.json`. Verified 0 `critical`/`major` issues, 0 answer-key errors, accurate furigana, and natural TTS intelligibility.

- **[`CONTENT-024`] N3 Listening minor grammar/setting/Taiwan phrasing slips**
  - **Severity:** `minor`
  - **Location:** `content/listening/n3/task-01.json` (`n3-ls-007`), `summary-01.json` (`n3-ls-018`, `n3-ls-019`), `utterance-01.json` (`n3-ls-026`), `quick-01.json` (`n3-ls-032`)
  - **Problem:**
    - `n3-ls-007`: `スマホを{落|お}として{割|わ}れてしまったので` mixes transitive object `スマホを` directly into intransitive `割れてしまった` without `画面が`, and clerk line `script[11]` uses slightly redundant `{代|か}わりのスマホのお{渡|わた}しをいたしますね` (`お〜いたします` usually omits `を`).
    - `n3-ls-018`: teacher at a `{日本語学校|にほんごがっこう}` tells students to come to his `{研究室|けんきゅうしつ}` (university office rather than `{職員室|しょくいんしつ}`).
    - `n3-ls-019` option 4: awkward `"為了道歉把相機弄出傷痕"` word order (`"為了弄傷相機的事道歉"`).
    - `n3-ls-026`: `"不嫌棄的話，我來幫點忙吧？"` misuses hospitality phrase `不嫌棄` for `よかったら` (use `"可以的話"`).
    - `n3-ls-032`: translates `〜っけ` with Northern/Mainland colloquial `"來著"` (`"是幾點來著？"` — see also `ZH-*`).
  - **Suggested Fix:** Clarify `n3-ls-007` clause & keigo, swap `職員室`, and refine Taiwan phrasing per items above.
  - **Screenshot Name:** `N/A — data/code`

### N3 Checkpoint & Reading (`W2-C`), N2 Reading (`W3-A`) & N1 Checkpoint (`W3-C`)
- **Inspected:**
  - `content/checkpoint/n3.json` (36 top-level entries / 44 MCQs) and `content/reading/n3/{passages-01,passages-02,cloze-01}.json` (16 items / 36 questions/blanks) — 0 `critical`/`major` issues, all 80 MCQs unambiguously single-answer.
  - `content/reading/n2/{passages-01,passages-02,cloze-01}.json` (18 items / 42 questions/blanks) — 0 comprehension/furigana errors, **1 `major`** unshuffled `answer: 0` pattern on live cloze.
  - `content/checkpoint/n1.json` (36 top-level entries / 44 MCQs; confirmed `wordFormation` is N2-only) — 0 `critical`/`major` issues, all 44 MCQs unambiguously single-answer.

- **[`CONTENT-025`] ALL 10/10 N2 Cloze blanks have `answer: 0` and render unshuffled on `#/reading`**
  - **Severity:** `major`
  - **Location:** `content/reading/n2/cloze-01.json` (`n2-cz-001`, `n2-cz-002` — all 10 blanks), `src/pages/Skills.tsx#L148-L150`
  - **Problem:** Every single blank in both N2 cloze passages puts the correct answer at `answer: 0`. Because `Skills.tsx#L148-L150` explicitly passes `shuffleOptions = false` to `passageQuestions(passage, rng, false)` and `clozeQuestions(cloze, rng, false)`, all 10 N2 cloze blanks on the live Reading practice page have Option 1 as the correct answer (similarly `reading/n2/passages-02.json` puts 11/14 answers at indices 1–2).
  - **Suggested Fix:** Shuffle `options` and update `answer` evenly across `0..3` in `content/reading/n2/cloze-01.json` (e.g., `[2,0,3,1,2]` and `[1,3,0,2,1]`) and balance `passages-02.json` (or enable seeded option shuffling in `Skills.tsx`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-026`] N3 Reading & Checkpoint `minor` issues (duplicated smartphone essay story, header mismatch `時給` vs `日給`, UK/US drift)**
  - **Severity:** `minor`
  - **Location:** `content/reading/n3/passages-01.json` (`n3-rd-002`, `n3-rd-004`), `passages-02.json` (`n3-rd-011`, `n3-rd-013`, `n3-rd-014`), `content/checkpoint/n3.json` (`n3-r-001`)
  - **Problem:**
    - `n3-rd-004` (`short`) repeats nearly the exact same anecdote and thesis ("forgot smartphone on train, stared outside, solved work problem") as `n3-rd-011` (`long`).
    - `n3-rd-013` table header column 3 says `{時給|じきゅう}` (`"Hourly wage"` / `"時薪"`), but Row E lists `{日給|にっきゅう}9,000{円|えん}`.
    - Minor translation/consistency slips: `n3-rd-002` translates `さくらマンション` as `"Sakura Mansion"` (Japanglish calque, after calling `マンション` `"apartment building"` in sentence 1); `n3-r-001` mixes `"elevator"` (AmE) + `"apologise"` (BrE) against `"lift"`/`"realize"` elsewhere.
  - **Suggested Fix:** Replace `n3-rd-004` with a distinct short topic, change `n3-rd-013` header to `"{時給|じきゅう}・{日給|にっきゅう}"` (`"Wage"` / `"時薪／日薪"`), and unify `"Apartments"` / EN spelling.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-027`] N2 Reading `minor` Japanese discourse/translation slips (`n2-rd-010`, `n2-rd-014`, `n2-cz-002`)**
  - **Severity:** `minor`
  - **Location:** `content/reading/n2/passages-01.json` (`n2-rd-010`), `passages-02.json` (`n2-rd-014`), `cloze-01.json` (`n2-cz-002`)
  - **Problem:**
    - `n2-rd-010` `text[1]`: switches abruptly from passive `{言|い}われた` to implicit neighbor subject `{続|つづ}けた` without reintroducing `{彼女|かのじょ}は`/`{女性|じょせい}は`.
    - `n2-rd-014` `translation.zhHant`: renders `上司より先に帰らないのが普通だという職場` as `"以前也有很多職場認為比上司早下班是不應該的"`, losing the essay's core keyword `普通`.
    - `n2-cz-002` `text[0]`: declarative sentence S3 before blank `(1)` reads slightly abruptly until S4 reveals `からだろう`. Also `explain.en` has `"criticises"` vs `-ize` elsewhere.
  - **Suggested Fix:** Smooth `n2-rd-010` subject transition, retain `「普通」` in `n2-rd-014`, and optionally quote S3 in `n2-cz-002`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-028`] N1 Checkpoint `minor` translation omission (`駅で`), `まかなう` vs `賄う`, and phrasing polish**
  - **Severity:** `minor`
  - **Location:** `content/checkpoint/n1.json` (`n1-r-001`, `n1-r-003`, `n1-u-008`, `n1-u-015`, `n1-p-004`, `n1-p-012`)
  - **Problem:**
    - `n1-r-001` (`paragraphs[1]`): both `translation.en` and `zhHant` omit `{駅|えき}で` (`"at the station"` / `"在車站"`), and `zhHant` narrows `詰め寄る` to `"逼問"` instead of `"激動地找站務員理論"`.
    - `n1-u-008` (`word: "n1-v-2257"`): vocab headword in `vocab/n1.json` is kana `"まかなう"` (`alt: ["賄う"]`), so checkpoint prompt displays `まかなう` while all 4 options write `{賄|まかな}う` and `explain` writes `賄う` (unreadable if learner hides furigana).
    - `n1-u-015`: `explain.zhHant` leads `名残` with `"遺跡"` (`ruins`) before `"痕跡、餘韻"`. `n1-r-003` `translation.zhHant`: mid-sentence subject shift (`讓受試者…的人`) and stiff `人們…要求…`. `n1-p-004`: `"事到如今"` carries negative tone on a neutral smartphone sentence; `n1-p-012`: `"交付這場困難交涉"` (`託付` is more natural).
  - **Suggested Fix:** Add `"at the station"`/`"在車站"` in `n1-r-001`, align `まかなう` / `賄う` presentation, replace `"遺跡"` with `"痕跡、殘跡"`, and smooth `n1-r-003` / `n1-p-004` / `n1-p-012`.
  - **Screenshot Name:** `N/A — data/code`

### Foundations (`guide`, `kana`, `conjugation`, `topics.json`, `affixes`, `W1-A`)
- **Inspected:** `src/i18n/{zh-Hant,en}.json` (649 keys each), `src/data/guide.json` (5 levels, 21 itemTypes, 8 sources, 4 tips), `src/data/kana.json`, `src/data/conjugation.json` (15 verb + 6 adj forms, 98 grammar refs verified), `src/data/topics.json` (18 topics), `content/word-formation/{affixes,n2,n2-todo}.json`.

- **[`CONTENT-029`] `conjugation.json` `honorific.intro` falsely claims `いらっしゃる` etc. are regular in all forms except `ます`**
  - **Severity:** `major`
  - **Location:** `src/data/conjugation.json` (`honorific.intro` L1073–1074 vs `exceptions.honorific` L1033–1034)
  - **Problem:** `honorific.intro` states `"In every other form they are regular: いらっしゃって, くださらない."` / `"其他形態則照規則變化"`, directly contradicting `exceptions.honorific` and the conjugated table rendered directly below it (`imperative` is ALSO irregular ending in `い`: `いらっしゃい`, `ください`, `なさい`, `おっしゃい`, and `ござる` has NO imperative).
  - **Suggested Fix:** Update `honorific.intro` (`en` & `zhHant`) and `exceptions.honorific` to note both the `ます` stem (`い`) and irregular imperative (`い`, with `ござる` lacking an imperative).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-030`] JLPT Exam Guide misstates N4–N1 Paraphrase format, omits `guide.length` units, and oversimplifies N3–N5 `sectionsNote`**
  - **Severity:** `major`
  - **Location:** `src/data/guide.json` (`itemTypes[4]` `paraphrase`), `src/i18n/{zh-Hant,en}.json` (`guide.length` L439, `guide.sectionsNote` L453), `src/pages/Guide.tsx`
  - **Problem:**
    - `guide.length`: `guide.json` stores bare numbers (`"80"`, `"1,000"`), so UI displays `"文章長度：80"` / `"Text length: 80"` without `"字"` / `"characters"`.
    - `guide.sectionsNote`: displayed on N3, N4, AND N5, saying `"the language knowledge part is split into two timed sections, but they count together in the score"` — misleading for N4/N5 (where Language Knowledge is combined WITH Reading into one 0–120 score) and blurs that the second timed section includes Reading on N3–N5.
    - `itemTypes[4]` (`paraphrase`): says `"You choose the word or sentence that means the same as the one given"` and `"Find the one part of the sentence that has been reworded"` — failing to explain that official JLPT N4–N1 `言い換え類義` tests an **underlined word/expression inside a sentence** (only N5 presents whole-sentence options).
  - **Suggested Fix:** Add `"約 {len} 字"` / `"about {len} characters"`, differentiate N4/N5 vs N3 scoring notes in `Guide.tsx`, and clarify N4–N1 underlined-phrase format in `guide.json`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-031`] Foundations, Conjugation & Word-Formation `minor` accuracy & sync issues**
  - **Severity:** `minor`
  - **Location:** `src/data/conjugation.json` (`identify.fromMasu`, `irregular.aru`, `exceptions.ii`, `adjectives.types.na`, `adjectives.forms[2..3]`), `src/data/kana.json` (`groups[0,6]`, `typing[2]`), `src/data/guide.json` (`itemTypes[2,16,20]`), `src/data/topics.json` (`topics[8]`), `src/i18n/en.json` (`conj.form.{ba,tara}`), `content/word-formation/{affixes,n2-todo}.json`
  - **Problem:**
    - `conjugation.json`: `identify.fromMasu` forgets Group 3 `します`/`{来|き}ます` among `い`-row before `ます`; `irregular.aru` omits `causativePassive`; `exceptions.ii` `en` says `"Only the plain present"` (ignoring polite `いいです`/`よい`); `adjectives.types.na` cites kanji `{有名|ゆうめい}` for `"ends in い"`; `adjectives.forms` omits polite `じゃありません`/`ではありません`.
    - `kana.json`: `groups[6]` says `"a small ァ ィ ゥ ェ ォ"` then cites `デュ` (`ュ`) and forgets `ヴァ・ヴィ・ヴ・ヴェ・ヴォ`; `groups[0]` displays `を` without noting its `o` pronunciation; `typing[2]` calls kana `し`/`ち` `"rows (行)"`.
    - `guide.json`: `listenPoint`/`listenIntegrated` omit printed-vs-spoken choice notes; `wordFormation` `en` says `"second half"`. `topics.json`: `giving-receiving` conflates `敬語` (`尊敬語` + `謙讓語`).
    - `en.json`: `conj.form.ba` and `conj.form.tara` share identical `"conditional"` label without distinguishing them.
    - `content/word-formation/`: `affixes.json` categorizes `被` as `"degree"` and `際` as `"place"`; `n2-todo.json` still retains 7 discarded draft stubs (`n2-wf-004`, `018`, `024`, `041`, `046`, `049`, `060`).
  - **Suggested Fix:** Refine the factual notes/labels above, distinguish `tara` (`"conditional / after"`), fix `affixes.json` groups, and clean `n2-todo.json`.
  - **Screenshot Name:** `N/A — data/code`

### N2 & N1 Listening (`W3-B`, `W3-E`)
- **Inspected:** All **38** N2 listening items (`task-01`, `point-01`, `summary-01`, `quick-01`, `integrated-01`: `n2-ls-001`–`n2-ls-038`) and all **38** N1 listening items (`task-01`, `point-01`, `summary-01`, `quick-01`, `integrated-01`: `n1-ls-001`–`n1-ls-038`). Verified 0 answer-key errors, 0 Simplified/shinjitai characters, and 100% single-answer MCQ validity across all 76 items.

- **[`CONTENT-032`] N2 listening `n2-ls-001` misreads `遅らせる` as `{遅|おそ}らせる` instead of `おくらせる`**
  - **Severity:** `major`
  - **Location:** `content/listening/n2/task-01.json` (`n2-ls-001`, `script[4]`, L13)
  - **Problem:** Reads `"{一時間|いちじかん}{遅|おそ}らせることになったの。"` — `遅らせる` is strictly read **`おくらせる`** (`おそらせる` is non-existent and directly conflicts with the spoken TTS pronunciation).
  - **Suggested Fix:** Change `{遅|おそ}らせる` to `{遅|おく}らせる`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-033`] N1 listening `n1-ls-014` misuses `{顔色|かおいろ}が{変|か}わる` for eager positive interest**
  - **Severity:** `major`
  - **Location:** `content/listening/n1/point-01.json` (`n1-ls-014`, `script[12]`, L249)
  - **Problem:** Writes `"{先生|せんせい}の{顔色|かおいろ}が{変|か}わってね"` (`zhHant`: `"老師的臉色馬上就變了"`) when the professor excitedly warms to unused historical records. In Japanese, `顔色が変わる` idiomatically conveys anger, shock, fear, or displeasure, not enthusiastic approval.
  - **Suggested Fix:** Replace `{先生|せんせい}の{顔色|かおいろ}が{変|か}わってね` with `{先生|せんせい}の{目|め}の{色|いろ}が{変|か}わってね` or `{先生|せんせい}の{表情|ひょうじょう}がパッと{変|か}わってね` (and update `zhHant` to `"老師的眼神馬上就變了"` / `"表情立刻就變了"`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-034`] N2 & N1 Listening `minor` Japanese register, furigana consistency & English phrasing slips**
  - **Severity:** `minor`
  - **Location:** `content/listening/n2/{task-01,point-01,quick-01,integrated-01}.json` (`n2-ls-003`, `n2-ls-006`, `n2-ls-009`, `n2-ls-014`, `n2-ls-025`, `n2-ls-036`), `content/listening/n1/{task-01,point-01,summary-01}.json` (`n1-ls-001`, `n1-ls-009`, `n1-ls-015`, `n1-ls-016`)
  - **Problem:**
    - *Japanese register/clarity:* `n2-ls-014` uses customer-facing `かしこまりました` to an internal manager `部長` (`承知しました`/`わかりました` is standard); `n2-ls-036` `script[4]` drops from `です・ます` to `{魅力|みりょく}ね`; `n1-ls-015` `setup` (`{容器|ようき}メーカーの{男|おとこ}の{人|ひと}と{女|おんな}の{人|ひと}`) is syntactically ambiguous over which speaker works at the container maker.
    - *Numeric kanji consistency:* `n2-ls-006` (`38{度|ど}`) and `n2-ls-009` (`1{時|じ}{過|す}ぎ`) use bare digits instead of kanji+furigana (`{三十八度|さんじゅうはちど}`, `{一時|いちじ}`).
    - *English translation slips:* `n2-ls-003` `"Thank you for yours."` is overly clipped; `n2-ls-006` mixes `"clinic"` (title) and `"hospital"` (body); `n2-ls-025` mixes `"since ..., but ..."`; `n1-ls-001` `explain.en` attaches `(そこはいじらなくていい)` to the wrong clause (`"checked by Mori-san"`); `n1-ls-016` translates `たとえ話` as religious `"parable"` instead of `"analogy"`; `n1-ls-009` mixes `"parking lots"` and `"car parks"`.
  - **Suggested Fix:** Align internal keigo (`承知しました`), clarify `n1-ls-015` setup, normalize kanji numbers if desired, and refine English translations per items above.
  - **Screenshot Name:** `N/A — data/code`

### N5 Grammar Lessons 01–07 (`R-G-N5A`)
- **Inspected:** `content/grammar/n5/lessons.json` (14 lesson titles) and `lesson-01.json`–`lesson-07.json` (**42** grammar points `n5-g-001`–`042`, **168** examples, **123** `fill` MCQs, **64** `order` items = **187** practice items). Verified **0 `critical` / 0 `major`** content errors: all 123 `fill` MCQs and 64 `order` questions are unambiguously single-answer, all 242 unique `{base|rt}` furigana tags are accurate, and `en`/`zhHant` contrastive notes are clear and accurate.

- **[`CONTENT-035`] N5 Grammar 01–07 `minor` formation, time-word & translation slips**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n5/lesson-02.json` (`n5-g-008`), `lesson-03.json` (`n5-g-016`), `lesson-04.json` (`n5-g-021`), `lesson-06.json` (`n5-g-032`)
  - **Problem:**
    - `n5-g-008` `formation`: includes interrogative `どこ` in `"N + は + ここ／そこ／あそこ／どこ + です"` without adding `か` (`ですか`, unlike `n5-g-006` which uses `ですか`).
    - `n5-g-021` `formation`: extraneous Japanese comma `、` after `から` (`"N（時間・場所）+ から、N（時間・場所）+ まで"`).
    - `n5-g-016` `notes.{en,zhHant}`: groups `毎日` (frequency) and `いつ` ("when") as *"words whose meaning shifts with today's date"* (`以今天為基準的時間詞`) alongside `今日・明日・昨日・来週`.
    - `n5-g-032` `examples[0].zhHant`: translates `"駅までいっしょに行きましょう。"` as `"我們一起走到車站吧。"` (`走到` = walk to) instead of `"去車站"`.
  - **Suggested Fix:** Add `／どこ + ですか` in `n5-g-008`, drop the comma in `n5-g-021`, separate `毎日`/`いつ` from relative date words in `n5-g-016`, and change `"走到"` to `"去"` in `n5-g-032`.
  - **Screenshot Name:** `N/A — data/code`

### N1 Reading (`R-N1-RD`)
- **Inspected:** All 3 files read in full to EOF: `content/reading/n1/passages-01.json` (10 passages `n1-rd-001`–`010`, 18 questions), `passages-02.json` (8 passages `n1-rd-011`–`018`, 26 questions), `cloze-01.json` (2 cloze `n1-cz-001`–`002`, 10 blanks) = **20 items / 54 questions & blanks**. Verified 0 comprehension/cloze answer-key errors and all 1,133 unique `{base|rt}` pairs.

- **[`CONTENT-036`] N1 Reading `n1-rd-018` misreads `他大学` as `{他大学|たいがく}` across 4 occurrences**
  - **Severity:** `major`
  - **Location:** `content/reading/n1/passages-02.json` (`n1-rd-018`, L585, L613, L614, L654)
  - **Problem:** Reads `"{他大学|たいがく}"` in the notice, table, and question option. `他大学` is read **`ただいがく`** (`たいがく` collides with `退学` / `大学` typo).
  - **Suggested Fix:** Replace all 4 occurrences of `{他大学|たいがく}` with `{他大学|ただいがく}` (or `{他|た}{大学|だいがく}`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CONTENT-037`] N1 Reading `minor` furigana segmentation & English dialect/quote inconsistencies**
  - **Severity:** `minor`
  - **Location:** `content/reading/n1/passages-01.json` (`n1-rd-001`, `n1-rd-010`), `passages-02.json` (`n1-rd-011`–`018`), `cloze-01.json` (`n1-cz-001`–`002`)
  - **Problem:** `n1-rd-001` segments `{人手|ひとで}{不足|ぶそく}` whereas `n1-rd-013` segments `{人手不足|ひとでぶそく}`; English prose switches between US spelling in `passages-01.json` (`labor`, `judgment`, `gray`, `realize`) and UK spelling in `passages-02.json`/`cloze-01.json` (`metres`, `colour`, `judgements`, `favourite`, `criticise`), and `n1-rd-010` uses single quotes (`‘clumsy self.’`) instead of double quotes.
  - **Suggested Fix:** Unify `{人手不足|ひとでぶそく}` segmentation and standardize English dialect and quotation marks.
  - **Screenshot Name:** `N/A — data/code`

### N5 Checkpoint, Reading & Listening (`R-N5-CRL`)
- **Inspected:** All 7 files read in full to EOF: `content/checkpoint/n5.json` (14 `paraphrase` + 4 `passages`/12 Qs = 18 items / 26 Qs), `content/reading/n5/{passages-01,cloze-01}.json` (9 passages/12 Qs + 2 cloze/8 blanks), `content/listening/n5/{task,point,utterance,quick}-01.json` (8+7+6+8 = 29 items).
- **Clean verification:** N5 Reading (11 items / 20 Qs) and N5 Listening (29 items) had **0 issues** across furigana, answer keys, distractors, level gating, `zhHant` terms, and `「」`/`『』` conventions. `checkpoint/n5.json` question stems, passages, and all 26 answer keys are likewise clean.

- **[`CONTENT-038`] 25 of 26 questions in N5 Checkpoint contain bare unannotated kanji inside `explain.{en,zhHant}`**
  - **Severity:** `major`
  - **Location:** `content/checkpoint/n5.json` (`n5-p-001`–`012`, `n5-p-014`, `n5-r-001`–`004` — 25/26 items, 50 fields), `scripts/lib/checks.ts#L219-L255`
  - **Problem:** While `Loc.tsx` parses `{base|rt}` in explanations and Reading/Listening check `proseProblems`, `checkpointProblems()` omits `proseProblems` on `explain`, leaving bare kanji without furigana in beginner explanations (e.g., `面白くない`, `両親`, `二年前`, `三時間`, `下手`, `暇`, `勤める`, `働く`, `冷蔵庫`, `映画館`, `土曜日`, `洗濯`, `誕生日`) even though N5 beginners have not learned many of these kanji yet (and `explain.zhHant` uses `「」` on Chinese glosses `「無聊」`, `「雙親」`, etc. across 9 paraphrase items—tracked in `ZH-*`).
  - **Suggested Fix:** Annotate all Japanese kanji in `checkpoint/n5.json` explanations with `{base|rt}` markup and add `proseProblems(..., explain, false)` to `checkpointProblems()` in `scripts/lib/checks.ts` (note N4–N1 checkpoints share this schema omission in `checks.ts`).
  - **Screenshot Name:** `N/A — data/code`

*(Deep human-level review waves 4–7 in progress...)*

---

## 3. Traditional Chinese & Terminology Consistency

### 3.0 Automated Cross-Site `zh-Hant` Scan (`48,585` strings scanned)

- **Simplified-only Chinese characters:** **0** verified violations outside Japanese kanji quotes (every hit inside `src/data/` and `src/i18n/zh-Hant.json` after stripping Japanese ruby/kana quotes was an explicitly quoted Japanese word or kanji component explanation).
- **Curly quotes (`“”` / `‘’`):** **0** occurrences (consistently uses Taiwan `「」` for Japanese/quotes and `『』` for Chinese glosses/nested quotes).
- **Mainland Terms & Cross-Page Terminology Drift (verified hits from automated scan):**
  - **[ZH-001]** | **severity:** `major` | **location:** `src/data/vocab/n2.json` (`n2-v-0629` `こんばんは`, `meanings.zhHant[0]` & `example.zhHant`) | **problem:** Uses Mainland China greeting **`"晚上好"`** (`"晚上好。今晚的月亮好美啊。"`), which is unnatural in Taiwan (Taiwanese speakers use `晚安` or avoid `晚上好`). | **suggested fix:** Replace with `晚安` / `晚上好（問候語）` with natural Taiwan translation (`晚安。今晚的月亮好美啊。` or `您好，今晚的月色真美。`). | **screenshot name:** N/A — data/code
  - **[ZH-002]** | **severity:** `major` | **location:** `src/data/kanji/n1.json` (`n1-k-343` `網`, `meanings.zhHant[1]` & `note.zhHant`) | **problem:** Uses Mainland **`"網絡"`** (`「〜{網|もう}」是網絡`) instead of Taiwan **`"網路"`**, even contrasting with `'網路'` inside the same note (`中文『網路』『上網』的網`). | **suggested fix:** Replace `"網絡"` with `"網路"`. | **screenshot name:** N/A — data/code
  - **[ZH-003]** | **severity:** `major` | **location:** `src/data/vocab/n2.json` (`n2-v-1407` `コピー`), `src/data/reading/n1.json` (`n1-rd-018` `glossary[4]`) | **problem:** Uses Mainland **`"複印"`** (`"複印、拷貝"`, `"未經許可，禁止複印這份資料。"`, `"影印、複印"`) instead of Taiwan **`"影印"`** (note `n5-ls-006` already uses `"影印"`). | **suggested fix:** Standardize on `"影印"` (and `"複製"` for digital copy). | **screenshot name:** N/A — data/code
  - **[ZH-004]** | **severity:** `major` | **location:** `src/data/vocab/n3.json` (`n3-v-0188`, `n3-v-0298`, `n3-v-0962`), `src/data/vocab/n2.json` (`n2-v-1356`), `src/data/vocab/n1.json` (`n1-v-1924`), `src/data/topics/confusables.json` (`N2:surprise-and-for-now`) | **problem:** Uses **`"信號"`** (`"暗號、信號"`, `"起跑信號"`, `"哨聲信號"`) instead of Taiwan **`"訊號"`**. | **suggested fix:** Replace `"信號"` with `"訊號"` across vocab and topic examples. | **screenshot name:** N/A — data/code
  - **[ZH-005]** | **severity:** `major` | **location:** `src/data/vocab/n3.json` (`n3-v-0737`), `src/data/vocab/n2.json` (`n2-v-0447`), `src/data/vocab/n1.json` (`n1-v-1744`), `src/data/kanji/n1.json` (`n1-k-201`) | **problem:** Uses Mainland **`"工資"`** instead of Taiwan **`"薪水"` / `"薪資"`**. | **suggested fix:** Replace `"工資"` with `"薪水"` or `"薪資"`. | **screenshot name:** N/A — data/code
  - **[ZH-006]** | **severity:** `minor` | **location:** `src/data/vocab/n3.json` (`n3-v-0322` `エアコン`, `n3-v-0901` `コード`, `n3-v-1456`), `src/data/vocab/n5.json` (`n5-v-0401` `地下鉄` `"地鐵"` vs `topics/particles.json` `n5-q-particles-12` `"捷運"`), `src/data/vocab/n4.json` (`n4-v-0189`) & `n3/n2/n1` (`"聯繫"` vs `"聯絡"`), `src/i18n/zh-Hant.json` (`settings.furigana.tap` `"點擊顯示"` vs `"點按"`), `src/data/vocab/n3.json`/`n2`/`n1` (`"數據"` in general contexts where Taiwan prefers `"資料"`) | **problem:** Mixed Taiwan vs Mainland/formal-written terms: `"空調"` vs `"冷氣／暖氣"`, `"代碼"` vs `"代號／程式碼"`, `"智能"` vs `"智慧"`, `"地鐵"` vs `"捷運"` for `{地下鉄|ちかてつ}`, `"聯繫"` for contacting people vs `"聯絡"`. | **suggested fix:** Standardize everyday Taiwan phrasing (`冷氣／冷暖氣`, `代號／程式碼`, `智慧`, `聯絡`, and clarify `地鐵〔日本稱地鐵，相當於台灣的捷運〕`). | **screenshot name:** N/A — data/code
  - **[ZH-007]** | **severity:** `major` | **location:** Cross-file (`src/i18n/zh-Hant.json`, `src/data/conjugation.json`, `src/data/grammar/n*.json`, `src/data/topics/*.json`, `src/data/vocab/n2.json` `n2-v-1440`) | **problem:** Grammatical terminology varies inconsistently across the site: (1) Verb groups: `zh-Hant.json` uses `"一類動詞（五段）"`, `conjugation.json` uses `"第Ⅰ類動詞（五段動詞）"`, grammar lessons mostly use `"第一類動詞"` / `"第二類動詞"`, while `n1-g-106`, `topics/giving-receiving.json`, and `topics/keigo.json` switch to `"五段動詞"` / `"一段動詞"`; (2) Plain style: mixed between `"普通體"` (50), `"簡體"` (42 — easily confused with Simplified Chinese!), and `"常體"` (9); (3) Furigana label: `"振假名"` in Settings (`zh-Hant.json`) vs `"注音假名"` (`n2-v-1440`) vs `"漢字讀音"` / `"標音"`; (4) `"日文"` (995) vs `"日語"` (332). | **suggested fix:** Adopt one standard Taiwan glossary across UI and lessons (e.g., `一類動詞（五段）` / `二類動詞（一段）` / `三類動詞（不規則）`, `常體（普通形）` avoiding `簡體`, and `假名標注（振假名）`). | **screenshot name:** N/A — data/code

- **[`ZH-008`] Study paths mix `"檢定測驗"` / `"模擬試題"` instead of UI terms `"關卡測驗"` / `"模擬考"` + Mainland `"住房"` / `"培訓"`**
  - **Severity:** `minor`
  - **Location:** `src/data/path/n5.json` (`exam.about.zhHant`), `src/data/path/{n4,n3,n2,n1}.json` (`exam.about.zhHant`), `src/data/vocab/n3.json` (`n3-v-0101`), `src/data/vocab/n2.json` (`n2-v-0500`)
  - **Problem:** `path/n5.json` writes `"模擬試題"` while `zh-Hant.json` and `path/n4..n1.json` use `"模擬考"`. Meanwhile `path/n4..n1.json` write `"檢定測驗"`, whereas `zh-Hant.json` (`path.checkpoint`, `checkpoint.title`) and `path/n5.json` consistently use `"關卡測驗"`. In sampled vocab, `n3-v-0101` uses Mainland `"住房"` (Taiwan: `"住屋／住家"`), and `n2-v-0500` uses `"培訓"` (Taiwan: `"訓練／教育訓練"`).
  - **Suggested Fix:** Standardize study path exam descriptions to `"模擬考"` and `"關卡測驗"` (or `"最終測驗"` for N1 matching `checkpoint.titleFinal`), and update `住房` / `培訓` to natural Taiwan phrasing.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-009`] `n2-wf-009` uses Mainland physics term `"失重"` alongside Taiwan `"無重力"`**
  - **Severity:** `minor`
  - **Location:** `content/word-formation/n2.json` (`n2-wf-009`, L199)
  - **Problem:** `explain.zhHant` writes `"也就是中文的『失重、無重力』"`, whereas `translation.zhHant` and standard Taiwan usage use `"無重力"` (`"失重"` is Mainland usage).
  - **Suggested Fix:** Change to `"也就是中文的『無重力』（日文也說「{無重力|むじゅうりょく}」）。"`.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-010`] Mainland/unnatural Taiwan idioms in N4/N3 Reading & Listening (`來著`, `講義` for office handout, `櫃台` vs `櫃檯`, `不嫌棄的話`)**
  - **Severity:** `minor`
  - **Location:** `content/listening/n3/{quick-01,utterance-01}.json` (`n3-ls-032`, `n3-ls-026`), `content/listening/n4/task-01.json` (`n4-ls-001`), `content/checkpoint/n4.json` (`n4-r-003`), `content/reading/n4/passages-01.json` (`n4-rd-010`, `n4-rd-004`, `n4-rd-005`, `n4-rd-009`)
  - **Problem:** `n3-ls-032` uses Mainland/Northern `"來著"` (`"是幾點來著？"`; same pattern noted in `n3` `〜っけ`); `n3-ls-026` uses `"不嫌棄的話"` for offering coworker help; `n4-ls-001` calls office `プリント` `"講義"`; `"櫃台"` (`n4-r-003`, `n4-rd-010`) alternates with MOE standard `"櫃檯"` (`n4-ls-002`, `n4-ls-007`).
  - **Suggested Fix:** Replace `"來著"` with `"啊／的"` (`"是幾點開始的啊？"`), `"不嫌棄"` → `"可以的話"`, workplace `"講義"` → `"資料／文件"`, and unify `"櫃檯"`.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-011`] Site-wide UI, Foundations & Reading/Checkpoint Traditional Chinese terms, quotes (`「」` vs `『』`) & MOE orthography (`W1-A`, `W2-C`, `W3-A`, `W3-C`)**
  - **Severity:** `major`
  - **Location:** `src/i18n/zh-Hant.json` (L89–90, L153, L164, L254, L256, L264, L320, L336, L343–344, L366–367, L378, L382–384, L386, L430, L460, L535, L554–558, L582, L593, L656), `src/data/{kana,conjugation,guide}.json`, `content/checkpoint/{n3,n1}.json`, `content/reading/n{3,2}/passages-*.json`
  - **Problem:**
    - *Mainland / non-Taiwan phrasing in UI & prose:* `zh-Hant.json` uses `"點擊顯示"` (`settings.furigana.tap` → `"點按顯示"`), `"跟隨系統"` (`settings.theme.system` → `"依系統設定"`), `"錯題本"` (`mock.addMistakes` vs `"錯題清單"` everywhere else), `"開 issue 回報"` (developer jargon for beginners), and `"文字稿"` (`listen.*` vs `guide.json` `"逐字稿"`). `kana.json` uses `"憋住"` (Taiwan: `"停頓一拍"`). Checkpoint/Reading prose contains `"做飯"` (`n3-r-001` → `"煮飯"`), `"一次性事情"` (`n3-u-001`), `"300個肥皂"` (`n2-rd-001` → `"塊"`), `"部下"` (`n2-rd-007` → `"部屬"`), `"只有持有"` (`n3-rd-013`), `"一週前以前"` (`n3-rd-014`), bare surnames (`"陳"`, `"李"` in `n3-rd-013`), `"滿員電車"` (`n2-rd-011`), `"遺跡"` for `名残` (`n1-u-015`), `"事到如今"` (`n1-p-004`), `"交付…交涉"` (`n1-p-012`), `"逼問"` (`n1-r-001`).
    - *Inconsistent linguistic/exam labels:* `zh-Hant.json` mixes `"一類動詞"` (pos) vs `"第Ⅰ類"` (`conj.group.*`), `"羅馬字"` (`settings.romaji`/`search`) vs `"羅馬拼音"` (`kana`), `"振假名"` (`settings`) vs `"假名標音"`, `"語形成"` (`section/item` vs `"構詞"`), `"前後文脈"` vs `"前後文填詞"`, `"接頭語／接尾語"` vs `"接頭詞／接尾詞"`, `"受身形／使役受身形"` (`conjugation.json` / `conj.home.body`) vs `"被動形／使役被動"` (`conj.form.*`), `"普通體／常體／普通形"` (`conjugation.json`), `"形態"` vs `"變化形"`, `"模擬試題"` (`guide.json`) vs `"模擬考"` (`mock.*`), `"試題本"` vs `"題本"`, `"解說文"` (JP calque), `"總分合格分數"` omitted in `mock.passMark`.
    - *Taiwan MOE orthography & punctuation slips:* `n1-u-010` writes `"橋樑"` (Taiwan MOE standard: `"橋梁"`); `n3-rd-013`/`n3-rd-014` write `"櫃台"` (vs `"櫃檯"`); `n1-p-016` (`「成真」`) and `n1-r-003` (`「像錄影一樣保存」`, `「記得」`) use `「」` for Chinese glosses in `explain.zhHant` (violating repo rule `『』` for Chinese / `「」` for Japanese), while `n2-rd-014` uses `『普通』` inside `title`/`translation.zhHant` (where standard Taiwan prose uses `「普通」`).
  - **Suggested Fix:** Normalize all Mainland terms and cross-page UI glossary entries per above, enforce `「」`/`『』` conventions consistently, and switch `"橋樑"`→`"橋梁"`, `"櫃台"`→`"櫃檯"`.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-012`] N1 `n1-ls-006` triggers `Loc.tsx` `lang="ja"` bug via `「無法回答」`, plus N2/N1 Listening Taiwan phrasing (`培訓`, bare surnames, `進行預約`)**
  - **Severity:** `major`
  - **Location:** `content/listening/n1/task-01.json` (`n1-ls-006` L227, `n1-ls-001` L39), `content/listening/n1/integrated-01.json` (`n1-ls-037`, `n1-ls-035`, `n1-ls-038`), `content/listening/n1/summary-01.json` (`n1-ls-016` L66, `n1-ls-017`, `n1-ls-018` L196), `content/listening/n1/quick-01.json` (`n1-ls-032`), `content/listening/n2/{task,point,summary,quick,integrated}-01.json` (`n2-ls-001`, `002`, `003`, `008`, `009`, `019`, `027`, `036`, `037`)
  - **Problem:**
    - *`Loc.tsx` `「」` bug (`major`):* `n1-ls-006` writes `"對方一直堅持「無法回答」"` in `translation.zhHant`. Because `src/components/Loc.tsx#L27` splits `zh-Hant` on `/(「[^」]*」)/` to wrap every `「...」` segment in `<span lang="ja">`, Chinese prose `"無法回答"` is wrongly tagged `lang="ja"` (affecting font/glyph selection).
    - *Mainland / stiff Taiwan phrasing (`minor` items):* `n1-ls-037` uses intransitive `"接受培訓"` / `"在海外分公司培訓"` (`"受訓"`/`"參加研習"` in Taiwan) and translates `論外か` ("out of the question") misleadingly as `"就更不用說了"` (`"根本不用考慮"`); bare 1-character surnames (`"林"`, `"森"`, `"中村"`) appear in `n1-ls-001`, `n2-ls-001`, `n2-ls-008`, `n2-ls-019`, `n2-ls-036`; `n2-ls-002` translates `読めていなくて` as `"還沒讀完"` instead of `"還沒能讀"`; `n2-ls-003` closes an ongoing client call with `"請多多指教"` (`"麻煩您了"`); `n2-ls-009` uses `"成長不起來"` (`"上不去"`); `n2-ls-019` opens a voicemail with `"喂"` (`"您好"`); `n2-ls-027` uses `"遲到的我才應該道歉"`; `n2-ls-037` uses stiff `"進行預約"`; `n1-ls-016` writes `"這段課"` (`"這堂課"`); `n1-ls-017` repeats `"有必要有意識地"`; `n1-ls-018`/`n1-ls-035` mix `"占了"` vs `"佔掉"`; `n1-ls-016..029` mix 3-dot `"…"` and 6-dot `"……"` in `explain.zhHant`.
  - **Suggested Fix:** Change `"「無法回答」"` → `"『無法回答』"` in `n1-ls-006` (and check all non-Japanese `「」` across `translation.zhHant`); normalize `"培訓"` → `"受訓／研習"`, `"占／佔"`, bare surnames, and Taiwan dialogue phrasing.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-013`] Systemic `「」` on Chinese glosses (58 fields) & grammar term drift (`字典形`/`辭書形`, `禮貌體`/`禮貌形`) in N5 Grammar 01–07**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n5/lesson-01.json`–`lesson-07.json` (58 `explanation.zhHant`/`notes.zhHant` fields across `n5-g-001`–`041`, plus `n5-g-013`–`040` terminology)
  - **Problem:**
    - *Unconverted `「」` on Chinese text (58 fields):* None of `n5` `lesson-01`–`07` use `『』`; Chinese words and example phrases (`「是」`, `「有」`, `「在」`, `「明天會去」`, `「我明天不去了」`, `「喜歡」`, etc.) are wrapped in `「」` alongside Japanese quotes, triggering `Loc.tsx#L27` to tag them `lang="ja"` (and a few phrases like `原來如此`, `大的包包`, `這本書、那個人` are left unquoted).
    - *Terminology drift:* `n5-g-025` (`lesson-05`) and `n5-g-032` (`lesson-06`) use `"字典形"` instead of standard Taiwan `"辭書形"` (`n5-g-038`); `n5-g-013` mixes `"禮貌形"` (`explanation`) vs `"禮貌體"` (`meaning`); lessons alternate `"日文"` vs `"日語"` and `"讀作"` vs `"唸成／唸作"`.
  - **Suggested Fix:** Replace `「…」` wrapping Chinese glosses/phrases with `『…』` across `explanation.zhHant`/`notes.zhHant` (and unify on `"辭書形"` / consistent `"禮貌體"`).
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-014`] N1 Reading Taiwan MOE variants (`櫃台`/`收銀台`/`份量`), `市政府` vs `市公所` & non-nested `『』` (`R-N1-RD`)** *(Also cross-links `n1-rd-018` `glossary[4]` `"影印、複印"` into `ZH-003`)*
  - **Severity:** `minor`
  - **Location:** `content/reading/n1/passages-01.json` (`n1-rd-003`, `n1-rd-007`), `passages-02.json` (`n1-rd-015`–`018`), `cloze-01.json` (`n1-cz-001`, `n1-cz-002`)
  - **Problem:** `n1-rd-018` and `n1-cz-002` write `"櫃台"` instead of MOE `"櫃檯"` (plus `n1-rd-003` `"收銀台"` vs `"收銀臺"`, `n1-rd-007` `"份量"` vs MOE `"分量"`); `n1-rd-017` translates the same municipal hall as `"市政府"` in the body and `"市公所"` in the address line; and `n1-rd-015`, `n1-rd-016`, and `n1-cz-001` use double brackets `『』` for non-nested terms (`『已經懂了』`, `『等待時間』`, `『積讀』`) inside `translation.zhHant` while nearby quotes use `「」`.
  - **Suggested Fix:** Standardize `"櫃檯"`, `"分量"`, `"市政府"` inside `n1-rd-017`, and use `「…」` for first-level quotations inside `translation.zhHant`.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-015`] N5 Checkpoint `explain.zhHant` wraps Chinese glosses in `「」` (`9` paraphrase items) (`R-N5-CRL`)**
  - **Severity:** `minor`
  - **Location:** `content/checkpoint/n5.json` (`n5-p-001`, `002`, `003`, `005`, `006`, `007`, `009`, `011`, `013`)
  - **Problem:** Wraps Chinese glosses (`「無聊」`, `「雙親」`, `「前年」`, `「前天」`, `「不擅長」`, `「有空」`, `「在…工作」`, `「睡覺之前」`, `「洗衣服」`, `「不可以…」`) inside `「」`, causing `Loc.tsx#L27` to tag them `lang="ja"` instead of using `『…』`.
  - **Suggested Fix:** Replace `「…」` on Chinese glosses with `『…』`.
  - **Screenshot Name:** `N/A — data/code`

- **[`ZH-016`] N5 Grammar 08–14 & N4 Grammar 01–16 shinjitai (`辞`/`譲`), `「」`→`『』`, and grammar terminology drift (`R-G-N5B`, `R-G-N4A`, `R-G-N4B`)**
  - **Severity:** `minor`
  - **Location:** `content/grammar/n5/lesson-08.json`–`lesson-14.json` (`n5-g-043`–`084`); `content/grammar/n4/lesson-04..15.json` (`n4-g-014..020`, `027`, `050..054`, `058`, `063`, `064`, `074`, `075`, `090..093`, `096`, `097`, `103`)
  - **Problem:**
    - *Japanese shinjitai inside `zhHant` grammar prose:* N4 `lesson-09.json` (`n4-g-058`, `064`) writes `「辞書形＋…」` (shinjitai `辞`, vs `辭書形` in `n4-g-060`) and `lesson-14.json` (`n4-g-093`, `097`) writes `「謙譲語」` (shinjitai `譲`, vs `謙讓語` in `n4-g-094`).
    - *Systemic `「」` on Chinese glosses / mixed templates:* All 7 files in N5 `lesson-08`–`14` have **0 `『』`**, putting Chinese glosses and templates (`「自從…以後」`, `「吃了之後」`, `「名詞＋が＋できます」`, `「寫法、用法、做法」`, etc.) inside `「」` (plus unquoted `因為吃了` in `n5-g-043`), triggering `Loc.tsx#L27` `lang="ja"`. By contrast, N4 `01`–`08` have **0 `「」`→`『』` violations**, while N4 `09`–`16` only have 3 Chinese terms in `「」` (`n4-g-090`/`091` `「數字＋量詞」`, `n4-g-103` `「必須」`), 1 Japanese pattern in `『』` (`n4-g-092` `『疑問詞＋でも』`), and `lesson-11` (`n4-g-074`/`075`) `『綠』`/`『禁菸』`/`『客滿』` in `examples`/`fill`.
    - *Grammar terminology drift:* `n5-g-043` uses `"日語"` vs `"日文"` elsewhere in L08–14; N5 L09–11 mix `"禮貌體"` / `"禮貌形"` and `"普通形"` / `"普通體"` / `"常體"`; N4 `04`, `08`, `09`, `14` mix `"第一類/第二類/第三類動詞"`, `"1類/2類"`, `"五段動詞/一段動詞/不規則動詞"` (`n4-g-027`), and `"第Ⅰ類/第Ⅱ類動詞"` (`lesson-08`, `09`); N4 `lesson-14` (`n4-g-096`) switches to `"受身形"` instead of N4 `"被動形"`.
  - **Suggested Fix:** Replace `辞`→`辭`, `譲`→`讓`, swap Chinese glosses from `「」` to `『』` across N5 `08`–`14` and N4 `13`/`15` (and `『疑問詞＋でも』`→`「疑問詞＋でも」`), and unify verb-group, voice (`被動形`), and register (`普通形` / `禮貌體`) terminology across N5–N4.
  - **Screenshot Name:** `N/A — data/code`

*(Further findings from Waves 4–7 & live browser review will be appended below.)*

---

## 4. Code, Exam Generation & Content Sync Findings

### 4.0 Automated Sync, i18n & Structural Scan

- **i18n Key & Placeholder Parity:** `en.json` and `zh-Hant.json` both contain **649 keys** with **0** missing keys and **0** `{placeholder}` mismatches.
- **Content Sync (`content/` vs `src/data/`):**
  - Grammar (`N5` 84, `N4` 111, `N3` 116, `N2` 138, `N1` 132), Reading (`N5`–`N1` passages & cloze), Listening (`N5`–`N1`), Path (`N5`–`N1`), Guide, Kana, Conjugation, and Topics (`topics.json` + 18 topic files) are in sync with `content/`.
  - `content/checkpoint/n2.json` omits `wordFormation` because `scripts/merge.ts` merges `content/word-formation/n2.json` (53 items) into `src/data/checkpoint/n2.json` at build time; `content/word-formation/n2-todo.json` (60 draft items) and `content/vocab/n*/todo/` (duplicate pre-authored copies matching `done/` counts) remain unmerged/uncleaned working files in `content/`.
- **Initial Verified Structural Findings:**
  - **[`CODE-001`] Kanji `compounds` pipeline, `KanjiDetail` & `kanjiDrill` omit cross-level vocab, leaving 60/166 N4 (+ N3/N2/N1) kanji with empty compounds**
  - **Severity:** `major`
  - **Location:** `scripts/merge.ts#L182`, `src/pages/Kanji.tsx#L125,L171`, `src/lib/kanjiDrill.ts`, `src/data/kanji/n{4,3,2,1}.json` (e.g., N4 60/166 including `私`, `兄`, `弟`, `姉`, `妹`, `体`, `病`, `飲`, `飯`, `肉`, `茶`, `牛`, `魚`, `朝`, `早`, `買`, `紙`, `質`, `野`; N3 49/367; N2 154/367; N1 731/1232)
  - **Problem:** `merge.ts` generates `kanji.compounds` using ONLY the current level's `vocab/${lv}.json`, AND `Kanji.tsx#L125` (`data.vocabById.get(c)`) resolves IDs only within the active level. When a kanji's common words appeared at lower JLPT levels (e.g., `弟`, `早い`, `買う`, `紙`, `質問`, `野菜` in N5), `kanji.compounds` is `[]`, `KanjiPage` hides the compound-word section entirely, and `kanjiDrill` skips reading/writing/fill questions so learners only get meaning recognition.
  - **Suggested Fix:** Populate `compounds` across cumulative `N5..level` vocab in `merge.ts` (when same-level compounds are absent or sparse) and resolve compound lookups across loaded lower levels in `KanjiPage` / kanji drills.
  - **Screenshot Name:** `N/A — data/code`
- **[`CODE-002`] Unshuffled `ReadingRun` options expose 10/10 `answer: 0` N2 cloze & skewed answers live** *(Merged with `CONTENT-025` / prior raw-JSON skew)*
  - **Severity:** `critical`
  - **Location:** `src/pages/Skills.tsx#L148-L150`, `src/data/reading/n2.json` (`cloze`: 10/10 `answer: 0`), `src/data/reading/n4.json` (`n4-cz-002`: 4/5 `answer: 0`), `src/data/topics/*.json` (11/18 topic files with 100% `answer: 0` raw JSON — runtime-shuffled in `src/lib/topicDrill.ts#L19-L39` / `Topic.tsx#L117`)
  - **Problem:** `ReadingRun` explicitly passes `shuffleOptions = false` to `passageQuestions(passage, rng, false)` and `clozeQuestions(cloze, rng, false)` (leaving `const rng = mulberry32(id.length)` unused). Consequently, on the live `#/reading/*` practice page, **every single one of the 10 N2 cloze blanks** (`n2-cz-001`, `n2-cz-002`) has Option 1 as the correct answer, `n4-cz-002` has Option 1 on 4/5 blanks, and clicking "Practice again" repeats the identical order. (By contrast, `TopicDrill` via `quizQuestion()` *does* shuffle at runtime, though balancing raw JSON `answer` and distractor lengths across 38.6%-longest MCQs remains worthwhile.)
  - **Suggested Fix:** Add a `seed` state (rotated on restart) in `ReadingRun` and call `passageQuestions(passage, mulberry32(seed))` and `clozeQuestions(cloze, mulberry32(seed))` with default `shuffleOptions = true`, and rebalance `content/reading/n2/cloze-01.json` `answer` indices.
  - **Screenshot Name:** `N/A — data/code`

*(Also confirmed `CONTENT-002` downstream bug on `〜ずる` verbs: `src/pages/Word.tsx#L55` calls `groupReason()`, which displays `identify.ieRu` for `しょうずる` despite `ず` being a う-row kana.)*

### 4.1 Exam, Drill, SRS, Backup & Speech Code Audit (`W1-B`, 60 source files verified)

- **[`CODE-003`] Uncapped SM-2 `ef` in `srs.ts` exceeds `backup.ts` `max(5)`, breaking re-import of valid exports**
  - **Severity:** `critical`
  - **Location:** `src/lib/srs.ts#L48`, `src/lib/backup.ts#L8-L14`
  - **Problem:** `review()` computes `ef = Math.max(MIN_EASE, round2(c.ef + ...))` with no upper bound (`grade = 5` adds `+0.1` indefinitely, letting `ef` exceed `5.0` and `iv` grow unboundedly). Meanwhile, `cardSchema` in `backup.ts#L9` enforces `ef: z.number().min(1).max(5)`. A committed learner using "Easy" exports a valid backup file that `parseExport()` then rejects on import.
  - **Suggested Fix:** Cap `ef` in `srs.ts` (e.g., `MAX_EASE = 5.0` or standard `3.0`) and cap `iv` (e.g., `36500` days), and relax `cardSchema.ef` upper bound in `backup.ts` so historical exports always import cleanly.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-004`] `kanjiWritingQuestion` picks `v.alt` / same-meaning homophone kanji as "wrong" distractors**
  - **Severity:** `critical`
  - **Location:** `src/lib/checkpoint.ts#L188-L231` (`L211-L216`)
  - **Problem:** When generating distractors, `kanjiWritingQuestion` substitutes same-reading kanji without excluding `v.alt` or synonymous homophone vocabulary (`同訓異字`). On live data, `n5-v-0525 初め` (`alt: ["始め"]`) outputs valid variant `"始め"` as a distractor 10/10 times; similar ambiguous collisions occur on `尊い`/`貴い`, `作り`/`造り`, `初めに`/`始めに`, `荒い`/`粗い`, `勤め`/`務め`, `交ぜる`/`混ぜる`, `上る`/`昇る`, and `越える`/`超える`.
  - **Suggested Fix:** Reject candidates matching `v.alt` or any vocab item sharing the same reading and overlapping `meanings`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-005`] `kanjiReadingQuestion` offers valid alternate readings of the same word as distractors**
  - **Severity:** `critical`
  - **Location:** `src/lib/checkpoint.ts#L138-L186` (`L159-L171`)
  - **Problem:** Fallback distractor generation collects alternate readings of the same kanji (`s.base === seg.base`) without excluding readings valid for `v.word` in the same sentence. On live data, `n3-v-0474 得る` (`起こり得ること`) offers `"える"` as a distractor for `"うる"`, and `n3-v-0362`/`n3-v-0363 行き` offer `"ゆき"`/`"いき"` against each other.
  - **Suggested Fix:** Track valid alternate readings per word (`得る`, `行き`, `日本`, `明日`, `昨日`, etc. and shared `vocab.word` groups) and exclude them from `wrong`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-006`] `findTarget` & `kanjiCandidates` match substrings without segment verification (72 vocab mismatches)**
  - **Severity:** `major`
  - **Location:** `src/lib/checkpoint.ts#L111-L116,L128-L136`
  - **Problem:** Unlike `contextQuestion` (`L254`), `findTarget` uses raw `ja.indexOf(target)` and `kanjiCandidates` neither verifies `segsText(t.mid) === target` nor excludes `〜` affixes. Across vocab data, 72 entries mismatch: e.g., `n3-v-1429 段` hits `{階段|かいだん}` instead of `一段`; `n1-v-2487 弓` hits `{弓道部|きゅうどうぶ}` instead of `{弓|ゆみ}`; `n5-v-0565 百` expands to `{百円|ひゃくえん}`; `n1-v-0620 売り出し` hits `{大売|おおう}り{出|だ}し`.
  - **Suggested Fix:** Exclude `〜` affixes in `kanjiCandidates`, scan all `target` occurrences in `ja` for an exact ruby-segment match (`segsText(mid) === target`), and skip unaligned entries.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-007`] Kanji & Vocab distractor filters omit multi-gloss / homophone checks and bail early on `kanjiFillQuestion`**
  - **Severity:** `major`
  - **Location:** `src/lib/kanjiDrill.ts#L19-L35,L73-L107`, `src/lib/questions.ts#L50-L74,L129`
  - **Problem:**
    - `kanjiMeaningQuestion` (`kanjiDrill.ts#L21`) only compares `meanings.en[0]`, ignoring remaining glosses and distractor-vs-distractor overlap (e.g. pairing `'ahead, previous, before'` with `'in front, before'` for `先`).
    - `kanjiFillQuestion` (`L93`) returns `undefined` instead of `continue` on the first compound with `< 3` distractors, aborts never checking remaining compounds, and `replace(k.char, '〇')` only replaces the first character when a kanji repeats.
    - `pickDistractors` (`questions.ts#L69`) and `matchQuestion` (`L129`) fail to deduplicate `o.reading === c.reading` among distractors, producing homophone choices (`衆` vs `州`, `死亡` vs `脂肪`, `載せる` vs `乗せる`, `つぐ` vs `継ぐ`).
  - **Suggested Fix:** Compare full `en`/`zhHant` meaning sets pairwise, change `L93` `return undefined` to `continue` (masking/filtering repeated kanji), and exclude shared readings among distractors.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-008`] `posGroup` & `drillable` misclassify `n+vs` verbs and conjugate `adv` words (`ちゃんとしろ`, `あちこちしろ`)**
  - **Severity:** `major`
  - **Location:** `src/lib/questions.ts#L31-L36`, `src/lib/conjDrill.ts#L65-L73`
  - **Problem:** `posGroup` treats `['n', 'vs']` words that already end in `する` (`コピーする`, `けんかする`, `チェックする`) as `'noun'`, while treating `['vs', 'adv']` / `['pn', 'vs', 'adv']` entries (`ちゃんと`, `しっかり`, `あちこち`, `どうにか`, `ひょっと`, `だぶだぶ`) as `'verb'`. Meanwhile, `drillable` checks `v.verbGroup !== undefined` without excluding `['adv', 'adj-no', 'pn', 'aux', 'suf', 'pref']` (unlike its `adjType` branch), generating conjugation drills like `あちこちしろ`, `だぶだぶしろ`, and `ちゃんとしろ`.
  - **Suggested Fix:** Refine `posGroup` (`word.endsWith('する')` / exclude `adv`/`adj-na` from `'verb'`) and add POS exclusions to `drillable`'s verb branch.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-009`] Web Speech TTS lifecycle bugs (`speech.ts`, `listening.tsx`) & Mock Exam dead-end when `!hasVoice`**
  - **Severity:** `major`
  - **Location:** `src/lib/speech.ts#L48-L112`, `src/components/listening.tsx#L62-L115`
  - **Problem:** (1) `speak` and `speakSequence` do not call `stripFurigana`, speaking literal `{...|...}` if markup is passed (`Kana.tsx#L94` passes `ex.ja`). (2) `speakSequence` keeps no module-level strong reference to `SpeechSynthesisUtterance`, risking Chromium GC dropping `onend` mid-clip and wedging `playing` state. (3) Calling `engine.cancel()` synchronously before `engine.speak(u)` triggers Chromium/Safari async cancellation races. (4) `stopSpeaking()` and `speak()` do not clear pending `speakSequence` `setTimeout` timers, so a stopped dialogue can speak again 450–900ms later. (5) No pause/resume control; changing `listenRate` mid-clip has no effect. (6) **In Mock Exam mode (`transcript=false`), when `!hasVoice` (common on headless/Linux/locked environments), Play is disabled, transcript is hidden, and `spokenOptions` hides choices (`・・・`), leaving listening questions completely unanswerable while `listen.noVoice` instructs the user to read a hidden transcript.**
  - **Suggested Fix:** Call `stripFurigana` inside `speech.ts`, store active utterance & sequence cleanup at module scope, defer `play(0)` slightly after `cancel()`, pause `i === lines.length - 1 ? 0`, and reveal transcript/choices as fallback in Mock when `!hasVoice`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-010`] `Test.tsx` countdown uses `setInterval` (drifts when backgrounded) & global `Enter` swallows focused buttons**
  - **Severity:** `major`
  - **Location:** `src/components/Test.tsx#L43-L61`
  - **Problem:** (1) Countdown decrements `setLeft(s => s - 1)` per 1s tick instead of computing against a `Date.now()` deadline, so background tabs pause or drift timed Mock Exams. (2) Global `keydown` `Enter` listener calls `e.preventDefault()` unconditionally, blocking keyboard activation on `Finish test`, `Previous`, `Quit`, `Play`, and pill buttons—and doing nothing on the last question.
  - **Suggested Fix:** Derive remaining seconds from `Math.ceil((deadline - Date.now()) / 1000)` + `visibilitychange`, and ignore `Enter` in the window listener when `e.target` is an interactive element (`BUTTON`, `A`, `INPUT`, `TEXTAREA`, `SUMMARY`).
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-011`] Same-day repeated SM-2 reviews inflate new cards to 15–38 day intervals in minutes**
  - **Severity:** `major`
  - **Location:** `src/lib/srs.ts#L46-L59`, `src/components/Session.tsx#L66,L213`
  - **Problem:** Every question in `Session` and each word in `MatchView` (`Session.tsx#L213` loops `answer([id], ...)`) calls `review(card, grade, today)` unconditionally without checking `card.due <= today`. Answering one word across 3 practice questions + `MatchView` in 2 minutes advances a brand-new card from `reps=0` straight to `reps=3..4` (`iv=15..38` days), bypassing 1-day and 6-day consolidation completely.
  - **Suggested Fix:** Only advance `reps`/`iv` when `card.due <= today` (or at most once per calendar day per card, excluding lapses `grade < 3`), cap `iv`, and record activity day once per `MatchView`.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-012`] `MistakesList`, `MistakesRun` & `ReviewBody` render blank rows / empty missed cards for Kanji & Topic IDs**
  - **Severity:** `major`
  - **Location:** `src/pages/Mistakes.tsx#L74,L104`, `src/pages/Review.tsx#L34`
  - **Problem:** `Mistakes` and `Review` retain kanji (`n*-k-*`) and topic quiz (`n*-q-*`) items (`isKnownItem`), and `lookupOf` builds questions for them—**but** `Mistakes.tsx#L74` only renders `ConjItemRow`, `VocabCard`, or `GrammarRow` and returns **`null`** for kanji/topic IDs (showing `"錯 1 次 [移除]"` above blank space), while neither `MistakesRun` nor `ReviewBody` passes `renderMissed` to `<Session>` (rendering empty summary cards).
  - **Suggested Fix:** Render `KanjiRow` and topic `QuizRow` in `MistakesList` and pass `renderMissed` into `<Session>` in `MistakesRun` and `ReviewBody`.
  - **Screenshot Name:** `N/A — data/code` *(to verify live in Turn B2 / screenshot in B5)*

- **[`CODE-013`] Placement test lacks adaptive stopping, forcing beginners through all 50 N5–N1 questions**
  - **Severity:** `major`
  - **Location:** `src/lib/checkpoint.ts#L467-L494`, `src/pages/Placement.tsx#L33-L108`
  - **Problem:** `buildPlacement` pre-generates all 5 levels × 10 items (50 questions) in one flat quiz with no branching or early stop. An N5 beginner who fails N5 must either grind through 40 intimidating N4–N1 items or submit an "unanswered questions" prompt. It also omits listening, reading, conjugation, and sentence ordering.
  - **Suggested Fix:** Score level-by-level with adaptive stop/step-up (e.g., stop or step down once a level drops below threshold) so beginners finish cleanly in 10–20 questions.
  - **Screenshot Name:** `N/A — data/code`

- **[`CODE-014`] Engine & UI `minor` edge cases (`ゆく`, `良い` duplicate `alt`, defective `関する`, `KanaDrill` empty extended-hiragana, `MockPlan`/`listening.tsx`)**
  - **Severity:** `minor`
  - **Location:** `src/lib/conjugate.ts#L185,L203,L363,L384`, `src/pages/Kana.tsx#L94,L317`, `src/lib/questions.ts#L218-L233`, `src/lib/mock.ts#L116-L135`, `src/pages/Mock.tsx#L149`, `src/lib/backup.ts#L10`, `src/components/questions.tsx#L514`, `src/lib/reading.ts#L89-L98`, `src/lib/pitch.ts#L20-L24`, `src/pages/Placement.tsx#L53-L61`, `src/components/listening.tsx#L68,L101`
  - **Problem:**
    - `conjugate.ts`: kana `ゆく` conjugates `te`/`ta` as `ゆいて`/`ゆいた`; `iAdjective('良い', 'いい', 'present')` adds `alt: [{ word: '良い', reading: 'よい' }]` with duplicate kanji spelling; `irregular()` generates passive/imperative/causative for defective 1-kanji verbs (`関する`, `対する`, `値する`).
    - `Kana.tsx`: `KanaDrill` does not disable Start for `hiragana` + `extended` (`0` questions), and `KanaBody` passes unstripped `ex.ja`.
    - `questions.ts`: `grammarPatternQuestion` filters distractors by `meaning.en` only and does not check `< 3` distractors.
    - `mock.ts` / `Mock.tsx`: `mockSupply` ignores shared `usedWords`, `MockPlan` renders passage counts identically to question counts, inter-section `pause` lacks a Quit button, and `markDone` fires even on failed mocks.
    - `backup.ts`: `cardSchema.iv` omits `.int()`; Import has replace-only mode.
    - `questions.tsx`: `completedSentence()` skips `q.variant === 'wordFormation'`.
    - `reading.ts` (`transcript`) and `pitch.ts` (`pitchPattern`) are dead/duplicated helpers alongside `listening.tsx` and `study.tsx`.
    - `listening.tsx`: adds 900ms trailing pause after final `'N'` line; changing `listenRate` doesn't update mid-clip playback.
    - `Placement.tsx#L53-L61`: dormant `clearedAll` display bug prints `from` instead of `after` if `N1` were absent.
  - **Suggested Fix:** Clean up the edge cases above (`ゆく`, defective 1-kanji+する filter, `hiragana`+`extended` disable guard, `wordFormation` in `completedSentence`, quit button on Mock pause, dead helper consolidation).
  - **Screenshot Name:** `N/A — data/code`

---

## 5. Taiwanese Beginner Learner Evaluation

*(Pending completion of interactive flows and content review.)*

---

## 6. Appendices

### 6.1 Baseline Automated Checks (`typecheck`, `validate`, `coverage`, `test`)
Executed read-only via `npm.cmd` at commit `b151bdb`:
- `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (exit 0)
- `npm.cmd run validate` (`tsx scripts/validate.ts`): **PASS** (`✓ all data files are valid`)
  - N5: 712 words (36 lessons), 84 grammar (14 lessons), 1,048 examples, 247 fill-in, 125 ★ order, 14 paraphrase, 4 passages, 79 kanji, 17 topics, 11 reading, 29 listening
  - N4: 659 words (33 lessons), 111 grammar (16 lessons), 1,103 examples, 306 fill-in, 111 ★ order, 14 paraphrase, 4 passages, 166 kanji, 15 topics, 12 reading, 32 listening
  - N3: 2,107 words (105 lessons), 116 grammar (17 lessons), 2,571 examples, 252 fill-in, 116 ★ order, 16 paraphrase, 4 passages, 367 kanji, 14 topics, 16 reading, 39 listening
  - N2: 1,724 words (86 lessons), 138 grammar (18 lessons), 2,276 examples, 280 fill-in, 138 ★ order, 16 paraphrase, 4 passages, 367 kanji, 10 topics, 18 reading, 38 listening
  - N1: 2,682 words (134 lessons), 132 grammar (17 lessons), 3,210 examples, 264 fill-in, 132 ★ order, 16 paraphrase, 4 passages, 1,232 kanji, 9 topics, 20 reading, 38 listening
- `npm.cmd run coverage` (`tsx scripts/coverage.ts`): **PASS** (`✓ every module of every finished level has content`; study path steps: N5 88, N4 93, N3 187, N2 166, N1 299)
- `npm.cmd test` (`vitest run`): **PASS** — 9 test files, **225/225** tests passed (`conjugate.test.ts` 75, `srs.test.ts` 14, `kana.test.ts` 14, `wordFormation.test.ts` 6, `app.test.ts` 14, `questions.test.ts` 15, `checkpoint.test.ts` 21, `conjDrill.test.ts` 32, `modules.test.ts` 34).

### 6.2 Seeded Random Sample IDs (`seed = 20261207`)

<details>
<summary>150 random vocab + 75 random kanji IDs drawn via mulberry32(20261207)</summary>

- **N5 Vocab (30):** `n5-v-0553`, `n5-v-0638`, `n5-v-0599`, `n5-v-0667`, `n5-v-0069`, `n5-v-0407`, `n5-v-0343`, `n5-v-0465`, `n5-v-0446`, `n5-v-0329`, `n5-v-0234`, `n5-v-0224`, `n5-v-0410`, `n5-v-0566`, `n5-v-0504`, `n5-v-0448`, `n5-v-0007`, `n5-v-0551`, `n5-v-0670`, `n5-v-0690`, `n5-v-0276`, `n5-v-0104`, `n5-v-0090`, `n5-v-0527`, `n5-v-0635`, `n5-v-0677`, `n5-v-0674`, `n5-v-0628`, `n5-v-0361`, `n5-v-0546`
- **N5 Kanji (15):** `n5-k-052`, `n5-k-071`, `n5-k-029`, `n5-k-079`, `n5-k-031`, `n5-k-004`, `n5-k-053`, `n5-k-018`, `n5-k-044`, `n5-k-057`, `n5-k-077`, `n5-k-073`, `n5-k-067`, `n5-k-008`, `n5-k-063`
- **N4 Vocab (30):** `n4-v-0295`, `n4-v-0613`, `n4-v-0520`, `n4-v-0547`, `n4-v-0207`, `n4-v-0635`, `n4-v-0143`, `n4-v-0324`, `n4-v-0140`, `n4-v-0061`, `n4-v-0648`, `n4-v-0272`, `n4-v-0478`, `n4-v-0634`, `n4-v-0124`, `n4-v-0052`, `n4-v-0573`, `n4-v-0323`, `n4-v-0343`, `n4-v-0379`, `n4-v-0171`, `n4-v-0608`, `n4-v-0533`, `n4-v-0111`, `n4-v-0290`, `n4-v-0164`, `n4-v-0621`, `n4-v-0158`, `n4-v-0417`, `n4-v-0562`
- **N4 Kanji (15):** `n4-k-017`, `n4-k-104`, `n4-k-054`, `n4-k-056`, `n4-k-062`, `n4-k-099`, `n4-k-091`, `n4-k-101`, `n4-k-039`, `n4-k-122`, `n4-k-129`, `n4-k-094`, `n4-k-040`, `n4-k-159`, `n4-k-074`
- **N3 Vocab (30):** `n3-v-0790`, `n3-v-0643`, `n3-v-1363`, `n3-v-1378`, `n3-v-1429`, `n3-v-0916`, `n3-v-1880`, `n3-v-1092`, `n3-v-1445`, `n3-v-1503`, `n3-v-0794`, `n3-v-0501`, `n3-v-1459`, `n3-v-1452`, `n3-v-1115`, `n3-v-1077`, `n3-v-0426`, `n3-v-0902`, `n3-v-1710`, `n3-v-0376`, `n3-v-1515`, `n3-v-0893`, `n3-v-0561`, `n3-v-1926`, `n3-v-0260`, `n3-v-1461`, `n3-v-0416`, `n3-v-0998`, `n3-v-2028`, `n3-v-0101`
- **N3 Kanji (15):** `n3-k-145`, `n3-k-306`, `n3-k-121`, `n3-k-173`, `n3-k-126`, `n3-k-253`, `n3-k-214`, `n3-k-031`, `n3-k-164`, `n3-k-012`, `n3-k-091`, `n3-k-257`, `n3-k-210`, `n3-k-169`, `n3-k-105`
- **N2 Vocab (30):** `n2-v-0222`, `n2-v-1307`, `n2-v-0045`, `n2-v-0500`, `n2-v-1447`, `n2-v-1443`, `n2-v-1279`, `n2-v-0644`, `n2-v-1180`, `n2-v-0460`, `n2-v-0150`, `n2-v-0471`, `n2-v-0804`, `n2-v-1260`, `n2-v-1028`, `n2-v-0933`, `n2-v-0418`, `n2-v-1448`, `n2-v-1275`, `n2-v-1230`, `n2-v-0957`, `n2-v-1384`, `n2-v-0899`, `n2-v-0279`, `n2-v-0255`, `n2-v-0888`, `n2-v-0298`, `n2-v-1705`, `n2-v-1104`, `n2-v-0784`
- **N2 Kanji (15):** `n2-k-091`, `n2-k-147`, `n2-k-283`, `n2-k-340`, `n2-k-334`, `n2-k-288`, `n2-k-205`, `n2-k-220`, `n2-k-312`, `n2-k-215`, `n2-k-282`, `n2-k-156`, `n2-k-331`, `n2-k-321`, `n2-k-019`
- **N1 Vocab (30):** `n1-v-1455`, `n1-v-1211`, `n1-v-1114`, `n1-v-1811`, `n1-v-0281`, `n1-v-0029`, `n1-v-1823`, `n1-v-1854`, `n1-v-2197`, `n1-v-0347`, `n1-v-0820`, `n1-v-2146`, `n1-v-1913`, `n1-v-1423`, `n1-v-0363`, `n1-v-1009`, `n1-v-2300`, `n1-v-1419`, `n1-v-0401`, `n1-v-0148`, `n1-v-0232`, `n1-v-0683`, `n1-v-1191`, `n1-v-1983`, `n1-v-2200`, `n1-v-1105`, `n1-v-0576`, `n1-v-1283`, `n1-v-0604`, `n1-v-1875`
- **N1 Kanji (15):** `n1-k-622`, `n1-k-259`, `n1-k-244`, `n1-k-004`, `n1-k-026`, `n1-k-133`, `n1-k-552`, `n1-k-519`, `n1-k-756`, `n1-k-744`, `n1-k-357`, `n1-k-630`, `n1-k-1150`, `n1-k-313`, `n1-k-762`

</details>

### 6.3 Verified Screenshot Index
### 6.3 Verified Screenshot Index
*(Only screenshots confirmed via `BROWSER_HOST_FACTS` are listed here.)*

1. `browser_evidence/c36f06f0-fd3b-4f42-afdc-0c00d381aed8/final_step_27.png` — Desktop (`1280×800`), `zh-Hant`, Light mode, `#/kanji/n5-k-002` (Turn B1: stroke SVG, readings `ひと.つ、ひと-`, romaji, and duplicated compound readings `いっしょ`/`ひとり`).
2. `browser_evidence/c36f06f0-fd3b-4f42-afdc-0c00d381aed8/final_step_142.png` — Desktop (`1280×800`), `zh-Hant`, Light mode, `#/` after Settings Reset (Turn B2: stats cleared to 0 and locked N4–N2 verified).
