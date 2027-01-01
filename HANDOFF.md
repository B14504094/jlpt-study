# HANDOFF (2027-01-02, Groups 1–4 live at `28b307a9`; Steps 5A–5D on `group-5-fixes`)

## Live & Branches
- Live site (`https://b14504094.github.io/jlpt-study/`) and `origin/main` = `28b307a9` (Groups 1–4 merged via fast-forward and verified with GitHub Actions `deploy.yml` run `52999300445` and local `E2E_COMMIT=28b307a npm run e2e:live`, `58/58` passed).
- Pre-deploy rollback tag: `before-groups-1-to-4` at `87270f1c`.
- Branch `group-1-fixes` retained at `28b307a9` (not deleted). Local `main` (`5ee6e1c4`) carries only the post-deploy `HANDOFF.md` update ahead of `origin/main`.
- Active working branch for Group 5: `group-5-fixes` (branched off `main` `5ee6e1c4`, not pushed/deployed).

## Completed in Group 1 (on `group-1-fixes`)
- Checked all 7 open code/progress findings against `main`:
  - **NOT on main** (6): `speed` missing from `FIELDS` (`src/store/progress.ts:110`), `examCity` dropped (`src/store/settings.ts:93-94`), `"shown today"` stuck (`src/store/opened.ts:43`), late-review `Math.min` (`src/lib/srs.ts:71`), DST 23-hour streak (`src/lib/streak.ts:9-15`), `nextExam` excluding today (`src/lib/exams.ts:81`).
  - **REAL on main and FIXED** (1 + 4 from scan across `13/13` `src/store` & `87/87` `src/lib` files): `backup.ts` `allVerbs`, `safeStorage.ts` `failing`, `progress.ts` `validFields`, `backup.ts`/`Settings.tsx` `kinds` + `mergeSaved`, `movedIds.ts` `t` on duplicate merge.
- Merged `tests/unnoticed.test.ts` (9 unit tests) and `e2e/unnoticed.spec.ts` (4 browser tests, breaks 89/93/98 proven). Added `tests/group1-storage.test.ts` and `e2e/group1-backup.spec.ts`.

## Completed in Task 1 & Group 2 (on `group-1-fixes`)
- **Fixed flaky E2E test (`e2e/level-below.spec.ts:73`):** Added `type` branch so both `mc` and `type` N5 questions are answered wrong; verified 90/90 (`--repeat-each=10`, 0 retries).
- **Group 2 verdict (15 AUDIT.md items + 6 cross-level scan items):**
  - **NOT on main (6):** `n2-d-0187`, `n2-g-098`, `n2-g-111`, `n2-u-014`, `n3-rd-012`, `n1-p-006`.
  - **REAL on main and FIXED (9 + 6):** `n3-v-1998` (`衆`), `n1-v-1077` (`蔵`), `n3-k-367` (`幾`), `n1-g-021` (`★ order`), `n1-s-0002`, `n1-s-0014`, `n1-s-0269`, `n1-s-0334`, `n2-s-0028`, plus `n1-s-0001`, `n1-s-0013`, `n2-v-0980`, `n2-v-1257`, `n1-v-0433`, `n1-v-2697`.
  - Quick check confirmed in Group 3: `n1-g-021` ★ order sentence has **no audio file** (`scripts/lib/spoken.ts:59` only collects grammar `p.examples`; `OrderView` has no audio player).

## Completed in Group 3 (on `group-1-fixes`)
- **Group 3 verdict across all 14 open `AUDIT.md` items:**
  - **NOT on main (3, were only in `rv`):** `統率` (`n1-v-1145`), `減る` (`n3-v-1902`), `往復三時間` (`n2-v-0248`).
  - **REAL on main and FIXED (11):** `夜が明ける` (`n3-v-0312`), `一件` (`n1-xl-014` via `scripts/lib/furi.ts` `件` counter), `観` (`n3-k-182` note), `快` (`n2-k-229` note), `n2-d-0480` (`parts` split + `why.zhHant` `意向形`), leaked internal IDs (`n1-g-076`, `n1-g-077`, `n1-g-091`, `n1-g-093`), `guide.json` (`paraphrase` `"from N3 up"`, `general[3]` built-in synthesised recordings).
- **Cross-level N5–N1 scans & 3 additional REAL fixes:** `n3-d-0240`, `n2-d-0287`, `n1-v-1057`. Removed the 3 superseded MP3s in commit `29c70c58`.

### Group 4 — Live layout & readability fixes (on `group-1-fixes`)
- Fixed `Layout.tsx`, `<SideScroll>`, `practice.css` (`@container (min-width: 20rem)`), `<Fold>`, `Ja.tsx` / `Kanji.tsx` / `items.tsx`, `study.tsx` (`e2e/group4-layout.spec.ts`, 10 Playwright tests).

### Step 5A — Stabilize 2 flaky E2E specs & Sound audit (on `group-5-fixes`)
- Stabilized `e2e/buddy.spec.ts:154-160` and `e2e/double-tap.spec.ts:86` (`340 / 340`, `--repeat-each=10 --retries=0`).
- Sound audit found `2` longer-line melody defects (`N3` `p/2f0hnl1ehwp.mp3`, `N1` `f/22c9wve0nhf.mp3`).

### Group 5 Task 1 & Step 5B — Melody repair + `r1/disagree.txt` (on `group-5-fixes`)
- **Task 1 (2 melody repairs):** Added `'pause longer'` candidate strategy in `scripts/audio/record.py:193-195`; ran `melody.py --sentences 0 --repair` (`repaired 2 {'pause longer': 2}`) and `record.py` without `--tidy`, creating retakes `audio/c/1f37yolrnrc.mp3` & `audio/o/28dp8eg9vho.mp3` via `src/data/retakes.json`.
- **Step 5B (`75/75` `r1/disagree.txt` items checked strictly against `group-5-fixes`/`main`):**
  - **NOT on main (9, rv-only):** `para:n1-p-006`, `drill:n2-d-0187`, `fill:n2-g-098:0`, `fill:n2-g-111:0`, `usage:n2-u-014`, `read:n3-rd-012:0`, `drill:n2-d-0343`, `sent:n3-s-0187`, `text:n3-rd-106:0`.
  - **Already fixed in Groups 2–3 (8):** `order:n1-g-021:0`, `sent:n1-s-0002`, `sent:n1-s-0014`, `sent:n1-s-0269`, `sent:n1-s-0334`, `sent:n2-s-0028`, `text:n1-xl-014:0`, `drill:n2-d-0480`.
  - **False alarms on main (12):** `order:n2-g-028:0`, `n2-g-030:0`, `n2-g-042:0`, `n2-g-140:0`, `n2-g-107:0`, `n2-g-108:0`, `n2-g-125:0`, `n2-g-132:0`, `n3-g-028:0`, `n3-g-051:0`, `n3-g-106:0`, `n3-g-109:0`.
  - **REAL bugs fixed (46 + 1 N4 cross-level scan hit `n4-xl-035` = 47, `tests/group5-disagree.test.ts`):**
    - Potential `{入|はい}れ` reading fix in `n3-xl-001`, `n3-xl-008`, `n3-rd-107` (preserving transitive `{荷物|にもつ}を{入|い}れる{棚|たな}`), `n3-ls-104`, and `n4-xl-035`;
    - `{演出家|えんしゅつか}` replacing film `監督` in stage dialogue `n2-xl-006`;
    - `ask` hint fixes in `n1-d-0060`, `n2-d-0325`, `n2-d-0326`, `n2-d-0342`, `n2-d-0348`;
    - `★ order` fixes in `n1-g-007` and `n3-g-041` (`pieces` punctuation-free for `validate`);
    - Extra-sentence fixes in `n3-s-0279`, `n2-s-0406`, `n2-s-0407`, plus 28 N3 katakana distractors (`n3-s-0396..0407`, `0412..0427`);
    - Topic fixes in `n1-q-loanwords-03`, `n1-q-loanwords-14`, `n2-q-yojijukugo-02`.
  - Two independent blind `research` judges checked all 47 items (Round 1: `45/47` + shared flags on `n3-g-041` and `n3-s-0396`; Round 2: `47/47` PASS; Round 3 after comma removal for `validate`: `2/2` PASS).
  - Updated `content/judged.json` (48 keys), re-recorded 6 changed spoken lines with VOICEVOX Nemo + `readings.py` + `record.py` without `--tidy` (`audio/1/2436l2w96s1.mp3`, `audio/a/044oabarkya.mp3`, `audio/e/1djcdoq6jce.mp3`, `audio/n/140j7ty6rkn.mp3`, `audio/o/20dfinuspxo.mp3`, `audio/p/0knnpsttpxp.mp3`).
  - Final `melody.py --list` = **`0 of 9,867 wrong`**; `melody.py --sentences 0 --list` = **`0 of 16,521 wrong`**. Deleted all 8 user-approved superseded MP3 files; `npm run check` passed `100/100` test files (`1,730/1,730` tests). Confirmed `n3-s-0407` distractors (`ハンカチ`, `チケット`, `レシート`) cannot ring on a phone call.

### Group 5 Step 5C — N5 (55) & N4 (40) `kata_only` Extra Sentences (on `group-5-fixes`)
- Replaced non-katakana distractors in all `55` N5 + `40` N4 (`95/95`) pure-katakana extra sentences in `content/extra/{n5,n4}.json` using only already-taught pure-katakana nouns (`n5-s-0826` keeps `{円|えん}` + `3` katakana nouns; `n5-s-1017` keeps `{一|いち}` + `3` katakana nouns; `n4-s-0267` replaced 4 kanji distractors with `3` pure-katakana nouns), proved failing first with `tests/group5c-katakana.test.ts` (`0` remaining across all N5–N1 extra sentences).
- Two independent blind `research` language judges checked all `95/95` items without seeing each other's answers (`95/95` unanimous `PASS`, `0` flags).
- Re-placed affected `.step` values via `scripts/extra.ts place` (`14` moved in N5, `8` moved in N4), merged `n5`/`n4`, updated all `95` hashes in `content/judged.json` (`remaining_problems=0`), and confirmed `audio:list` (`26,388` texts) unchanged (`0` spoken text changes).
- Verified `npm run check` (`validate`, `coverage`, `101/101` Vitest files / `1,732/1,732` tests, `build`), `npm run audit:taught` (`0` untaught questions), and Playwright spot-checks (`e2e/recordings.spec.ts`, `e2e/question-types.spec.ts`, `e2e/pages.spec.ts`: `43/43`).

### Group 5 Step 5D — Cross-browser layout/core check + full E2E verification (on `group-5-fixes`)
- **Pre-installed local browsers (0 installed):** Verified `$env:LOCALAPPDATA\ms-playwright` already contained `firefox-1572` and `webkit-2388` matching `node_modules/playwright-core/browsers.json`.
- **Cross-browser bugs & test issues found and fixed:**
  - `src/components/study.tsx` (`labelSpots`): Fixed real Firefox + WebKit `StrokeOrder` SVG stroke-number clipping (`kanji stroke 4 clipped` on `#/kanji/n5-k-010`) by clamping stroke label box coordinates cleanly inside `viewBox="0 0 109 109"` (`x ∈ [4, 96]` or `90` for two-digit labels, `y ∈ [15, 103]`).
  - `src/components/Layout.tsx`, `src/components/listening.tsx`, `src/lib/player.ts`, `src/lib/speech.ts`: Fixed real cross-browser audio-stop timing race caught by `e2e/recordings.spec.ts:179` on WebKit and Firefox (`useLayoutEffect` route/clip stop cleanup + exported `pauseAudio()` called from `halt()` and `stopSpeaking()`).
  - `e2e/question-types.spec.ts`: Added `if (!w.speechSynthesis)` guard matching `recordings.spec.ts` (`window.speechSynthesis` is `undefined` on Playwright WebKit for Windows).
  - `e2e/group4-layout.spec.ts`: Handled `reading-input` alongside `option-*` in `Regression guards` when `N5/vocab/1` randomly draws a `type` question.
- **Cross-browser 5-spec verification (`E2E_BROWSERS=all`, `e2e/group4-layout.spec.ts`, `e2e/line-breaks.spec.ts`, `e2e/question-types.spec.ts`, `e2e/pages.spec.ts`, `e2e/recordings.spec.ts`):**
  - `webkit-375`: `57 passed, 0 failed, 25 skipped` (`24` Chromium-only skips in `line-breaks.spec.ts` + `1` Windows-WebKit-no-voices skip in `recordings.spec.ts`).
  - `webkit-1280`: `57 passed, 0 failed, 25 skipped` (WebKit total: `114 passed, 0 failed, 50 skipped`).
  - `firefox-375`: `58 passed, 0 failed, 24 skipped` (`24` Chromium-only skips in `line-breaks.spec.ts`).
  - `firefox-1280`: `58 passed, 0 failed, 24 skipped` (Firefox total: `116 passed, 0 failed, 48 skipped`).
- **Full verification suite on `group-5-fixes`:**
  - `npm run check`: `validate` (`26,391` spoken texts), `coverage`, Vitest `101/101` files (`1,732/1,732` tests), `build` (`113` PWA precache entries = `8,214.84 KiB` / `8.02 MB` < `10 MB`).
  - `npm run audit:taught`: `0` untaught questions (`{}`, baseline `{}`).
  - Whole built site size: `dist` `36.42 MB` + `audio` `317.21 MB` = `353.63 MB` (< `500 MB`).
  - Full default `npm run e2e` (`chromium`, `retries: 0`): **`662 passed`** (`0` failed, `0` skipped, `0` retries/flakes, `15.5m`).

## Unfinished or untested
- Remaining open areas: `r1/lang-out/` items (English dictionary senses & unmarked keigo), remaining ~1,200 kanji & `39/39` topics, other non-core E2E specs on WebKit/Firefox, plus teaching & rest areas.

## PLANTED mistakes: never push, never copy from
- `C:\Users\jacky\jp\.judge\rv`: 60 hidden mistakes; sealed list `.judge\audit\sealed\planted.json`.
- `C:\Users\jacky\jp\.judge\mut`: 100 code breaks.
- Both are plain folders ignored by git, on no branch. Run no git command inside them: it would act on the main folder.

## Next steps
1. **Awaiting user approval** before merging `group-5-fixes` (Steps 5A–5D) into `main`, tagging pre-deploy, deploying live, and running `npm run e2e:live`.
2. Continue remaining `r1/lang-out/` / kanji / topic items on a clean working branch in the next round.
3. When deploying `main` in future rounds (only after explicit user approval): tag `before-...`, push `main`, run `npm run e2e:live`, and roll back if it fails.

## VOICEVOX Nemo (stopped)
- Engine: `C:\Users\jacky\voicevox\nemo\run.exe --host 127.0.0.1 --port 50121 --use_gpu`
- Python: `C:\Users\jacky\voicevox\venv\Scripts\python.exe -I`
- UniDic dir (use forward slashes on Windows): `C:/Users/jacky/voicevox/unidic/unidic-lite-1.0.8/unidic_lite/dicdir`
