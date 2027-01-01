# AUDIT

The strictest review of the site. To go on after a break: read "Where to continue", then the table, then the open findings.

## Where to continue

**Paused on 2026-12-31, 04:15: the owner's weekly limit was almost used up, and they will be away for about two months. NOTHING OF THE SITE WAS CHANGED: the live
version is still `87270f1c`. No finding below is fixed yet.** Do not delete the folder `.judge/`: the reviewers' files are only there.

Next, in this order (the cheapest useful way first):
1. If there is little time: prove and fix only the list "Serious, first" below, then stop. That needs no more reviewing.
2. Otherwise finish step 1: kanji-05…09 (kanji-04 has a file, stopped in the middle of the run: check that it is whole), topics, conjugation, guide, ui
   (`r1/lang` → `r1/lang-out`); solve n4-drill-01 to n5-topic-03 (`r1/solve` → `r1/solve-out`, groups in `groups.json`; a file that exists is done);
   the 12 attack groups (`briefs/attack.md`, `r1/full`); `r1/gen/gsolve`. Then `compare.py r1`, `open.py 1`, `open.py 2` and the score.
3. Areas 3, 4, 6, 8, 9, 10: see the table. `sound/same.py` was stopped at about 16,000 of 26,387 without a result: run it again (voice engine on port 50121).
4. Then step 2 (prove), 3 (fix), 4 (random fifths), as the request says.

- Start again: preview of `rv` on port 4199 and of this copy on 4190 (both are stopped), voice engine (stopped).
- Two throw-away copies in `.judge/` (not in git): `rv` for the reviewers (60 hidden mistakes, list sealed in
  `.judge/audit/sealed/planted.json`, not to be read before an area is finished; `open.py <area>` shows one area), `mut` for the 100 code breaks.
- Live version at the start: `87270f1c`.
- Working files are in `.judge/audit/` (not in git): `briefs/` what each reviewer is told; `export.sh <copy> <out>` writes the texts and questions
  they read; `gen.sh` makes every question the program can make (71,023) and checks them by rules, `genrules.py` against JMdict; `words/jm.py` all
  words against JMdict; `sound/same.py` every recording against a new synthesis; `use/crawl.mjs` presses every control, `use/walk.mjs` taps at random,
  `use/learn.mjs` a learner who walks a whole path; `mut/run.mjs` the 100 code breaks; `exam/` the official facts.

## Areas

| | Area | Checked | Hidden mistakes found | Real findings (fixed / proven / open) |
|---|---|---|---|---|
| 0 | Reviewers and tests tested | 60 mistakes hidden, 100 code breaks run | – | tests noticed 74 of 100 breaks; 6 of the other 26 have no real effect; merged & verified with full suite: `tests/unnoticed.test.ts` (7 breaks), `e2e/unnoticed.spec.ts` (breaks 89, 93, 98 now proven to fail when broken). No test yet for 8, 29, 69, 70, 75, 84, 99, 100 |
| 1 | Language | 8,102 of 8,102 words, all grammar points, about 1,000 of 2,211 kanji, 0 of 39 topics; Group 3 cross-level scans: `109/109` non-checked JSON files (`354,131` strings) for internal IDs, `2,304/2,304` drills (`599/599` `mistake` drills), `2,211/2,211` kanji (`又` + `"never means"`), `2,680/2,680` verbs (`vi`/`vt`), `112/112` data files (`夜が明ける`/counters), `84/84` guide/UI files | not opened yet | Group 3: 11 AUDIT.md items + 3 cross-level scan items fixed (`tests/group3-language.test.ts`, 2 judges passed, 3 spoken MP3s re-recorded with VOICEVOX Nemo + `melody.py`); 3 Group 3 items verified **not on main**; remaining `r1/lang-out/` & unchecked kanji/topics open |
| 2 | Questions | solved without the key: N1, N2, N3 and the first N4 file (5,125 of 11,193), attack: none; Group 2 N5–N1 cross-level scan: `8,102/8,102` vocab (`6,476` `kr`, `6,531` `kw`, `1,554` `kz`), `2,211/2,211` kanji (`2,204` `own`), `649/649` ★ order, `1,407/1,407` grammar fill, `4,197/4,197` extra sentences; Step 5B: `75/75` `r1/disagree.txt` + `401` `{入|い}れ` cross-level hits + all `《` items in `content/extra/*.json`; Step 5C: all `55` N5 + `40` N4 `kata_only` extra sentences | not opened yet | Group 2: 9 AUDIT.md items + 6 cross-level scan items fixed (`tests/group2-answers.test.ts`); 6 AUDIT.md items verified **not on main**; Step 5B: `9` **not on main** (rv-only), `8` already fixed in Groups 2–3, `12` false alarms, `46` REAL bugs + `1` N4 cross-level scan hit (`n4-xl-035`) = `47` fixed (`tests/group5-disagree.test.ts`); Step 5C: all `55` N5 + `40` N4 (`95/95`) `kata_only` extra sentences fixed (`tests/group5c-katakana.test.ts`, `0` remaining N5–N1) |
| 3 | Teaching | not begun | | |
| 4 | Sound | `melody.py --test` (`30/30`+`30/30`), short `9,867/9,867`, longer `--sentences 0` `16,521/16,521`, Pass 1 acoustic/decode/timeline/orphan `26,388/26,388`, Pass 2 VOICEVOX byte-match `5,160` (`4,653/4,653` N5 + `500/500` N4–N1 + all 10 Pass 1 flags), `hear.py` Whisper `small` (`500` N5 + `500` N5–N1) | not opened yet | Task 1: added `'pause longer'` candidate in `scripts/audio/record.py`, repaired the 2 longer-line melody defects (`p/2f0hnl1ehwp.mp3`, `f/22c9wve0nhf.mp3` via `retakes.json`), plus re-recorded 6 Step 5B spoken lines (`melody.py --list` `0/9,867 wrong`, `--sentences 0 --list` `0/16,521 wrong`); all 8 superseded MP3s deleted |
| 5 | Exam | finished | 3 of 3 | 3 open |
| 6 | Use | every control on 351 pages for two kinds of learner in Chromium; Step 5D on `group-5-fixes`: `e2e/group4-layout.spec.ts`, `e2e/line-breaks.spec.ts`, `e2e/question-types.spec.ts`, `e2e/pages.spec.ts`, `e2e/recordings.spec.ts` run on pre-installed WebKit (`114/114` non-skipped: `57+57` passed, `50` skipped) and Firefox (`116/116` non-skipped: `58+58` passed, `48` skipped); full default `npm run e2e` `662/662` passed (`0` retries); not: other specs in WebKit/Firefox, random taps, two tabs, full storage, bad network, midnight, damaged saves | not opened yet | 1 open (cross-browser `pauseAudio()`/`useLayoutEffect` audio-stop timing fixed) |
| 7 | Look | live: 2,275 pages measured in five sizes; Group 4 fixed on `group-1-fixes`; Step 5D fixed Firefox/WebKit `StrokeOrder` `labelSpots` SVG clipping in `src/components/study.tsx` | 1 of 4 | verified on `group-1-fixes` + Step 5D (`group-5-fixes`) |
| 8 | Learning | only by reading some code | not opened yet | open |
| 9 | Rest | not begun | | |
| 10 | Code | `src/store` 13 of 13 read; `src/lib` 87 of 87 scanned for lost-progress/backup/date/timezone (25 of 25 matching files read in full); remaining `src/lib` & components still open | not opened yet | Group 1: 5 fixed (`tests/group1-storage.test.ts`, `e2e/group1-backup.spec.ts`); 6 initial findings verified **not on main** |

## Findings

State: **open** (found), **proven** (a second reviewer could not disprove it, and it is so on the live version), **fixed** (with the test that fails
without it), **not a mistake**, **taste** (listed for the owner, not changed).

**All are open: none was given to a second reviewer yet. Those marked (rv) were seen only in the reviewers' copy, which has hidden mistakes: look first whether the
live data has them.** More in `.judge/audit/r1/found.md`, `r1/lang-out/` (S = serious, M = minor), `r1/disagree.txt`, `prove/jm-verdict.txt`, `look/sw-live-*.json`.

### Serious, first
- A right answer is marked wrong (Group 2 check against `main` `87270f1c` / `group-1-fixes`, two independent judges A & B passed all changes):
  - **not a mistake on main** (seen only in `rv`): `n2-d-0187` (縮小 drill `right` is already `工場を縮小するそうだ`), `n2-g-098` (fill[0] key `せ` in `提出せねばならない`), `n2-g-111` (fill[0] key `{解|と}け` in `解けっこない`), `n2-u-014` (`率直` key 0 `率直な意見`), `n3-rd-012` (all 4 answers `2, 3, 0, 2` match passage), `n1-p-006` (`閉口している` key 3 `どうすることもできず困っている`).
  - **fixed** (`tests/group2-answers.test.ts`, all N5–N1 spoken texts validated, `content/judged.json` updated for the 15 double-judged questions):
    - `衆` (`n3-v-1998`): removed valid alternate reading `しゅ` from `checked/n3.json` `kr` (leaves `["じゅう", "ちゅう", "しょう"]`).
    - `蔵` (`n1-v-1077`): replaced valid alternate kanji `倉` with `座` in `checked/n1.json` `kw` (`["暗", "比", "座"]`), and added `"倉"` to `content/vocab/spellings.json`.
    - `幾` (`n3-k-367`): changed `checked/n3.json` `own` from `{a:"いくつ", w:["いつつ","いきつ","あくつ","いぐつ"]}` to `{a:"いく", w:["いぐ","えく","おく","いこ"]}`, and added `"幾": ["き"]` to `content/kanji/alone.json` (typed question accepts `き`, `いく`, `いくつ`, `いくら`).
    - ★ order `n1-g-021`: changed `content/grammar/n1/lesson-03.json` piece `ようやく` → `ついに` (`結婚 [十年目 | にして | ついに | 第一子が] 誕生した。` — eliminates literary `ようやくにして` ambiguity) and set `checked/n1.json` `order[0]` to `{"star":[1],"also":[[0,1,3,2]]}` so ★ always lands on `にして`.
    - Multi-answer extra sentences (`content/extra/n1.json`, `n2.json`): fixed `n1-s-0002` (removed `載るそばから`, added `載るかたわら`, tightened EN/ZH-TW to match Japanese), `n1-s-0014` (replaced `捨てるそばから`/`捨てたそばから` with `捨てたが最後`), `n1-s-0269` (removed `べし`), `n1-s-0334` (removed `べくもない`), `n2-s-0028` (removed `に先立って` and `にかかわらず`, added `にわたって`).
    - Same-pattern cross-level scan fixes (`8,102` vocab & `4,197` extra scanned): sister extra sentences `n1-s-0001` (removed `鳴るそばから`) & `n1-s-0013` (replaced `慣れてきたそばから` with `慣れてきたばかりか`), plus 4 vocab `kr` vs `typed.also` collisions: `女房` `n2-v-1257` (removed `にょうぼ`), `剃る` `n2-v-0980` (removed `する`), `滑らか` `n1-v-0433` (removed `すべらか`), `入り口` `n1-v-2697` (replaced `いりくち`/`はいりぐち` with `にゅうぐち`/`いりごち`).
  - Flaky E2E test fixed: `e2e/level-below.spec.ts:73` now answers both `mc` and `type` N5 questions wrong (previously skipped `type`, failing whenever 0 `mc` were drawn ~13% of runs).
- Group 2 audio check: `n1-g-021` ★ order sentence has no audio file (`scripts/lib/spoken.ts:59` only collects grammar `p.examples`; `OrderView` has no audio player).
- Wrong Japanese, readings, labels, and notes (Group 3 check against `main` `87270f1c` / `group-1-fixes`, two independent judges A & B unanimously passed all 14 edits across Rounds 1 & 2):
  - **not a mistake on main** (seen only in `rv`): `統率` (`n1-v-1145` already reads `とうそつ` / `{統率|とうそつ}`), `減る` (`n3-v-1902` already `pos: ["v5", "vi"]`), `往復三時間` (`n2-v-0248` already `"three hours to get to work and back"` / `"來回要三個小時"`).
  - **fixed** (`tests/group3-language.test.ts`, `n3`/`n2`/`n1` merged, `content/judged.json` hashes updated for `drill:n2-d-0480` & `text:n1-xl-014:0`, all 3 changed spoken sentences re-recorded with VOICEVOX Nemo + `readings.py` + `record.py` without `--tidy` + `melody.py` `0 of 9867 wrong`; 3 superseded MP3s `audio/2/0g8u954ha42.mp3`, `audio/m/0japt06dmam.mp3`, `audio/w/1db7wxv9p6w.mp3` removed in commit `29c70c58`):
    - `夜が明ける` (`n3-v-0312` `明ける` + cross-level scan hit `n3-d-0240`): fixed `{夜|よる}が{明|あ}ける` → `{夜|よ}が{明|あ}ける` (`content/vocab/n3/done/batch-06.json`, `content/drills/n3.json`; re-recorded `audio/s/1funr3kxl4s.mp3`).
    - `一件` (`n1-xl-014` in `content/texts/n1-mock-1.txt:400`): added `件` (`けん` + `short(r, '16')`) to `scripts/lib/furi.ts` so `{一|いち}{件|けん}` builds as `{一件|いっけん}` (re-recorded `audio/9/13ts9mufq29.mp3`).
    - Cross-level scan hits `n1-v-1057` (`区画`, `content/vocab/n1/done/batch-18.json`) & `n2-d-0287` (`content/drills/n2.json`): fixed `{一|いち}{区画|くかく}` → `{一|ひと}{区画|くかく}` (preserving `{区画|くかく}` ruby boundary for `findTarget()`; re-recorded `audio/h/0j6asogxqzh.mp3`) and `n2-d-0287` why `{一|いち}{通|とお}り` → `{一通|ひととお}り`.
    - `観` (`n3-k-182` in `content/kanji/n3/notes.json`): replaced false `{又|また}` / `『又』` shape claim with `a few short strokes` / `幾個短筆畫`.
    - `快` (`n2-k-229` in `content/kanji/n2/notes.json`): replaced false `"never means 'fast'"` / `"沒有中文『快（速度快）』的意思"` absolute claim, noting `{快速|かいそく}` retains the rapid sense.
    - Drill `n2-d-0480` (`content/drills/n2.json`): moved `{守|まも}る` into `parts[2]` (`"{守|まも}るようではないか。"`) so fixing the mistake no longer duplicates `守る`, and updated `why.zhHant` to explicitly cite `意向形`.
    - Internal IDs in user-facing notes (`n1-g-076`, `n1-g-077`, `n1-g-091`, `n1-g-093` in `content/grammar/n1/lesson-10.json` & `lesson-12.json`): replaced all 4 leaked IDs with human-readable lesson/pattern references (`N1 Lesson 6`, `N1 Lesson 1`, `earlier/later in this lesson`); verified `0` remaining across all `109/109` non-checked JSON files.
    - `content/guide/guide.json` (`paraphrase.what` & `general[3].body`): fixed `"from N4 up"` → `"from N3 up"` (`N4 以上` → `N3 以上`) and updated outdated `"your device's text-to-speech"` note to reflect built-in synthesised VOICEVOX Nemo recordings.
- Lost progress, Group 1 check against `main` (`87270f1c`):
  - **not a mistake on main** (seen only in `rv`): speed scores missing from `FIELDS` (`src/store/progress.ts:110` has `'speed'`); "shown today" stuck on first day (`src/store/opened.ts:43` sets `day: dayNumber()`); late-review interval `Math.min` (`src/lib/srs.ts:71` uses `Math.max(6, grown)`); DST 23-hour streak (`src/lib/streak.ts:9-15` uses local noon `12`); `examCity` dropped (`src/store/settings.ts:93-94` keeps it); `nextExam` excluding today (`src/lib/exams.ts:81` uses `>= today`).
  - **fixed** (`tests/group1-storage.test.ts`, `e2e/group1-backup.spec.ts`):
    - `src/lib/backup.ts`: `ExportSchema.shape.drill` omitted `allVerbs: z.boolean()`, dropping `allVerbs` on import.
    - `src/store/safeStorage.ts`: `setItem` cleared `failing` even while `unsaved.size > 0` (e.g., Settings import failing on `jlpt.progress.v1` while smaller stores succeeded).
    - `src/store/progress.ts`: `validFields` coerced invalid non-record `round`/`last` objects to `{}` instead of `undefined`.
    - `src/lib/backup.ts` + `src/pages/Settings.tsx`: `ExportSchema.shape.settings` omitted `kinds`, and `Settings.tsx` applied imported settings without `mergeSaved(..., DEFAULT_SETTINGS)`.
    - `src/data/movedIds.ts`: `migrateMovedIds` dropped `t` (last missed question type) when merging duplicate mistake entries.

### Widespread
- English meanings of words give the first dictionary sense, not the one that the example and the Chinese use (冷める, 針, 候補, 部, せめて, 段階, 素直, 目, 見通し …).
- Respectful and humble words are not marked in English. English meanings of words give the first dictionary sense (`r1/lang-out/`). Most `"never means"` notes verified OK (39/40 non-Group-3 hits inspected), and `0` leaked internal IDs remain (`n1-g-076, 077, 091, 093` fixed in Group 3).

### Look, measured on the live version (Group 4 status on `group-1-fixes`)
- **Fixed on `group-1-fixes`** (`e2e/group4-layout.spec.ts`, 10 Playwright tests covering 27 routes across 320 px 100 %, 360 px 100 %, 390 px 100 %/150 %, and 1024 px desktop in both Taiwan Traditional Chinese and English):
  - **150 % text overflow at 390 px:** fixed header overflow (+10 px in `zh-Hant` via `min-w-0` + wrapped brand title in `src/components/Layout.tsx`) and wrapped wide tables in `<SideScroll>` (`src/pages/Guide.tsx`, `src/pages/Kana.tsx`, `src/pages/Conjugation.tsx`).
  - **Choices breaking mid-word (320 px & 390 px 150 %):** gated 2-column `.answers[data-size='short']` rules in `src/styles/practice.css` on `@container (min-width: 20rem)` so narrow screens stack choices cleanly in 1 column.
  - **Truncated Guide/Settings notes & 1-char-per-line `基準分數`:** changed `.fold` header layout in `src/components/ui.tsx` and `src/styles/pages.css` to wrap cleanly instead of ellipses (`whitespace-nowrap` removed), and added `min-w-[5em]` on the Guide `passMark` header (`src/pages/Guide.tsx`).
  - **Kanji card neighbouring readings & 9 px stroke numbers:** added `overhang={false}` + `whitespace-nowrap` key-word separation in `src/components/Ja.tsx`, `src/pages/Kanji.tsx`, and `src/components/items.tsx`; increased `StrokeOrder` SVG labels from `9 px` to `12 px` with widened placement bounds in `src/components/study.tsx`.
- **Verified NOT on main (already passing):** dark-mode `--color-bad` (`#ff9a90`) contrast >= 7.3:1 AAA across `paper`/`sheet`/`bad-wash`; answer feedback padding at 1024 px (`padding-right: 14rem` in `src/styles/practice.css`); `/level/N1/grammar/12` long grammar patterns fitting within 320 px.

### Sound audit (Step 5A on `group-5-fixes`, read-only on `audio/` & `content/audio/`)
- **`melody.py --test`:** `30 of 30` right pass, `30 of 30` wrong found.
- **`melody.py` short (`--list`):** **`0 of 9,867 wrong`** (`N5`: 0/1,837, `N4`: 0/1,062, `N3`: 0/2,276, `N2`: 0/1,879, `N1`: 0/2,813).
- **`melody.py --sentences 0 --list` (longer sentences & listening lines):** **`2 of 16,521 wrong`** (`0` in N5, N4, N2):
  - **open (awaiting approval before touching audio):** `N3` sentence `p/2f0hnl1ehwp.mp3` (`大学生のうちに、車の免許を取りたいです。`) — `squeaks 5.1 up at the end`.
  - **open (awaiting approval before touching audio):** `N1` listening `f/22c9wve0nhf.mp3` (`3、ありがとうございます。では、本日ご契約ということで、よろしいですね。`) — `rises 3.1 after the accent`.
- **`same` / acoustic audit (`audit_same.py`):**
  - Pass 1 across all **`26,388 / 26,388`** `.audio/texts.json` recordings: `0` missing, `0` unplayable, `0` orphan MP3 files, `0` silent, `0` long tail silence, `0` cut-off ends, `0` long mid-clip gaps, `0` clipped; loudness `median -20.3 dB` (`p5..p95 -20.6..-19.9 dB`, `0` outliers `> 6 dB`); `0` reading defects across `25,372` non-digit/non-Latin items (`23` natural VOICEVOX `いう→ゆう` + `1` `×→バツ`). Flagged `9` `starts late` (`0.41–0.46 s`, all unvoiced initial `す`/`ふ` in `好き`/`スポーツ`/`スプーン`/`深い`/`隙間`/`スペース`) and `1` `-0.13 s` timeline estimate diff (`N2` `p/0288ypex3up.mp3`), all of which matched fresh VOICEVOX `/synthesis` byte-for-byte.
  - Pass 2 VOICEVOX `/synthesis` byte-level verification on **`5,160`** items (**`4,653 / 4,653`** N5 + **`500 / 500`** stratified N4–N1 + all 10 Pass 1 flags + both `melody.py` longer-line flags): **`5,160 / 5,160` matched byte-for-byte (`same=1.0`, `0` `'another sound'`)**.
- **`hear.py` (Whisper `small` ASR):** `500` N5 (`212` exact, `334` within 10%, `10.5%` sound diff) + `500` N5–N1 (`244` exact, `398` within 10%, `5.9%` sound diff). Inspected top non-digit mismatches were Whisper homophone/UniDic-kanji tokenization artifacts on byte-verified recordings (`0` real recording defects).

### Exam and guide
- guide.json: fixed in Group 3 on `group-1-fixes` (`"from N3 up"` and built-in synthesised recordings).
- Taste, for the owner: our N3–N1 paraphrase questions compare whole sentences, the exam underlines one word.

### Not mistakes
- `acceptedOrders` in practiceGen.ts accepts orders that are no sentences (読んで本をいる人), but only the lists for the judges use it, not the site. Take it away there.

## Official exam facts (for area 5)

The pages of jlpt.jp are closed for maintenance; its PDF files open: "Purposes of test items" for each level (n5_e_revised.pdf … n1_e_revised.pdf), and the
guidebook. With the page of JEES for the second test of 2026 (times) and the official results page (pass marks) they give:

- **N5** 20 / 40 / 30 min. Kanji reading, orthography, context, paraphrase | sentence grammar 1 and 2, text grammar, short text (~80 characters),
  middle text (~250), information (~250) | task, key points, verbal expressions, quick response. Total 80 of 180; 38 of 120, 19 of 60.
- **N4** 25 / 55 / 35 min. … and usage | short (100–200), middle (~450), information (~400) | the same four. 90; 38, 19.
- **N3** 30 / 70 / 40 min. Kanji reading, orthography, context, paraphrase, usage | grammar 1, 2, text; short (150–200), middle (~350), long (~550),
  information (~600) | task, key points, outline, verbal expressions, quick response. 95; 19 each.
- **N2** 105 / 50 min. Kanji reading, orthography, word formation, context, paraphrase, usage, grammar 1, 2, text, short (~200), middle (~500),
  integrated (~600), theme (~900), information (~700) | task, key points, outline, quick response, integrated. 90; 19 each.
- **N1** 110 / 55 min. Kanji reading, context, paraphrase, usage, grammar 1, 2, text, short (~200), middle (~500), long (~1,000), integrated (~600),
  theme (~1,000), information (~700) | as N2. 100; 19 each.
- The number of questions of each type is not published any more.

## Decisions made without asking

- Reviewers work on the copy with the hidden mistakes, so one reading both finds real mistakes and measures the reviewer.
- "The strongest model" was to be Claude Fable 5.2, but it needs paid credits here: Opus reads and solves the Japanese and proves findings, Sonnet does the rest.

## The request (2026-12-31, verbatim)

> Do the strictest review this site has ever had, then fix what you find. I am asleep: do not stop to ask me anything. If something is unclear, choose the safer way and write it down.
>
> HOW TO THINK
> Assume serious mistakes are left that every earlier check missed. Each of these was once reported as fine:
> - 1,785 recordings had the wrong melody. The settings were right, the finished sound was not.
> - Right readings were marked wrong. The answer key was right, the question was unclear.
> - Every lesson opened with the same question, but only with few cards due.
> - Offline failed, but only on the first visit.
> - Raw code was visible, in only 5 texts.
> - Search showed N1 first. Labels copied from a dictionary were wrong.
> So: check what the learner really sees and hears, check every item and not a sample, try unusual situations, and compare with a source that is not our own data. "All tests pass" proves nothing here.
>
> STEP 0: TEST THE REVIEWERS
> In a separate copy that is never pushed, hide 60 mistakes of all kinds: wrong reading, wrong translation, two right answers, unnatural Japanese, wrong sound file, broken button, layout fault, lost progress. Reviewers do not know about them. An area where fewer than 9 in 10 are found is reviewed again with a better method. Also break the code in 100 small ways and see if our tests notice. Where they do not, write a better test.
>
> STEP 1: REVIEW
> Every reviewer starts fresh and does not see PROGRESS.md, old reports or judged.json.
> 1. LANGUAGE: all 8,102 words, all grammar points, 2,211 kanji and 39 topics. Reading, meaning, level, label, example, Chinese (as written in Taiwan) and English. Is the Japanese what a careful native speaker would say? Is the explanation true, also in the exceptions?
> 2. QUESTIONS: solve every written question (lessons, topics, reading, listening, checkpoints, mocks) without seeing the key. Compare afterwards. Then a second reviewer tries to prove that another choice is right too, or that the answer can be guessed without knowing Japanese. For questions made by the program: check all of them by rules, and solve at least 30 of each type in each level.
> 3. TEACHING: go through all of N5 in path order as a Chinese reader who knows nothing, then as someone who cannot read Chinese. Note every place where something is used before it is taught, is not clear, is too much at once, or repeats too much. Then the start, middle and end of N4 to N1.
> 4. SOUND: every recording. The words match the text on the screen, the reading, the melody, the right man or woman, the same loudness, nothing cut off, no long silence.
> 5. EXAM: compare question types, order, numbers and times of the mocks with the official JLPT site. Do not copy official questions.
> 6. USE: press every button on every page. Let a robot tap at random for thousands of steps and check that nothing breaks. Mix: new, half finished, all finished, 0 / 3 / 300 cards due, old and damaged saves, both reader versions, both languages, every setting, two tabs, back button, reload, midnight, no network, bad network, storage full. Chrome, Firefox and Safari's engine.
> 7. LOOK: every kind of page at 320, 360, 390, 820 and 1452 wide, light and dark, and with large text. Look at the pictures with your eyes, do not only measure. Is it calm and clear for a tired beginner?
> 8. LEARNING: do the reviews come at good times, can every lesson, step and level be finished, is every word, point and kanji really asked, and are the progress numbers true?
> 9. REST: keyboard, screen reader, contrast, speed on a slow phone, privacy, and the licences and credits of all data, voices and pictures.
> 10. CODE: read all of src/lib, src/store and src/components fresh, looking for mistakes in thinking.
>
> STEP 2: PROVE IT
> A finding counts only when a second reviewer tried to disprove it and could not, and it was reproduced on the live version. Then look for the same mistake everywhere else, and find out why no check caught it.
>
> STEP 3: FIX
> Serious first: a right answer marked wrong, wrong Japanese, lost progress, something that does not open. Every fix gets a test that fails without it. New or changed text goes through the two judges with planted mistakes, new recordings through scripts/audio/melody.py. Matters of taste are not changed: list them for me.
>
> STEP 4: AGAIN
> New reviewers check a random fifth of everything. If they find one serious mistake, that whole area is reviewed again. Stop only when two rounds in a row find nothing serious.
>
> RULES
> - No new features and no new lessons. Keep the site calm: no countdowns and no numbers of waiting reviews. No speaking exercises, no controversial topics. Do not change the study buddy.
> - Keep all ids and everyone's saved progress working.
> - Tag before each deploy. All tests pass, run the live smoke suite, roll back if it fails. Never force-push.
> - Offline copy under 10 MB, whole site under 500 MB.
> - At most 2 subagents at a time. Use the strongest model for the Japanese, for solving questions and for proving findings, Sonnet for the rest.
> - Keep AUDIT.md: every area, how much of it is done, every finding and its state. Commit often. If tokens run out, nothing half-finished may be live, and "continue" must be enough to go on.
>
> FINAL REPORT, short and in plain words
> - For each of the 10 areas: how much was really checked (for example 8,102 of 8,102), how many of the hidden mistakes were found, how many real ones were found and fixed. If something was only sampled or not checked, say so.
> - The 10 worst findings, each with before and after.
> - What only a person can check, and the matters of taste for me to decide.
