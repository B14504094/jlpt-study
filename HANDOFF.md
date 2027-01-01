# HANDOFF (2027-01-01, Groups 1–4 live at `28b307a9`; Step 5A on `group-5-fixes`)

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
- **Cross-level N5–N1 scans & 3 additional REAL fixes:**
  - Checked `109/109` non-checked JSON files (`354,131` user strings) for internal IDs (`0` left), `2,304/2,304` drills (`599/599` `mistake` drills), `2,211/2,211` kanji (`又` + `"never means"`), `2,680/2,680` verbs (`vi`/`vt`), `112/112` `src/data/` files (`夜が明ける` + counters), and `84/84` guide/UI files.
  - Fixed 3 additional scan hits: `n3-d-0240` (`{夜|よ}が{明|あ}ける`), `n2-d-0287` (`{一通|ひととお}り`), and `n1-v-1057` (`{一|ひと}{区画|くかく}`, keeping `{区画|くかく}` ruby boundary intact for `findTarget()`).
- **Independent review, tests & audio (Group 3):** Two independent language agents unanimously passed all 14 edits (Rounds 1 & 2); added `tests/group3-language.test.ts` (9 tests); updated `content/judged.json` for `drill:n2-d-0480` and `text:n1-xl-014:0`; re-recorded all 3 changed spoken sentences (`audio/s/1funr3kxl4s.mp3`, `audio/9/13ts9mufq29.mp3`, `audio/h/0j6asogxqzh.mp3`) with VOICEVOX Nemo + `readings.py` + `record.py` (no `--tidy`) + `melody.py` (`0 of 3 wrong`, `0 of 9867 wrong`); removed the 3 superseded MP3s (`audio/2/0g8u954ha42.mp3`, `audio/m/0japt06dmam.mp3`, `audio/w/1db7wxv9p6w.mp3`) in commit `29c70c58`.

### Group 4 — Live layout & readability fixes (on `group-1-fixes`)
- **REAL on main & fixed across 11 files (`e2e/group4-layout.spec.ts`, 10 Playwright tests):**
  - Header `zh-Hant` 10 px overflow at 390 px 150 % (`src/components/Layout.tsx`), plus `<SideScroll>` wrappers for wide tables (`src/pages/Guide.tsx`, `src/pages/Kana.tsx`, `src/pages/Conjugation.tsx`).
  - Mid-word choice wrapping on 320 px 100 % & 390 px 150 % (`src/styles/practice.css`: gated 2-column `.answers[data-size='short']` on `@container (min-width: 20rem)`).
  - Truncated Guide/Settings `<Fold>` notes & 1-char-per-line `基準分數` (`src/components/ui.tsx`, `src/styles/pages.css`, `src/pages/Guide.tsx`).
  - Kanji key-word furigana running together (`src/components/Ja.tsx`, `src/pages/Kanji.tsx`, `src/components/items.tsx`: `overhang={false}` & non-breaking items) and `9 px` stroke-order labels raised to `12 px` (`src/components/study.tsx`).
- **Verified NOT on main (already passing):** dark-mode `--color-bad` contrast (>= 7.31:1 AAA in `src/styles/tokens.css`), 1024 px Next-button feedback clearance (`padding-right: 14rem` in `src/styles/practice.css`), `/level/N1/grammar/12` long patterns at 320 px.

### Step 5A — Stabilize 2 flaky E2E specs & Sound audit (on `group-5-fixes`)
- **Stabilized 2 flaky E2E specs:** fixed `ahead-note` async load race in `e2e/buddy.spec.ts:154-160` (no buddy code touched) and added deterministic `SWITCHABLE` fallback when random sampling misses a kind in `e2e/double-tap.spec.ts:86`. Both specs passed **`340 / 340`** (`--repeat-each=10 --retries=0`, `5.3m`).
- **Sound audit (read-only on `audio/` & `content/audio/`):**
  - `melody.py --test`: `30/30` right pass, `30/30` wrong found.
  - `melody.py` short: **`0 of 9,867 wrong`**; `melody.py --sentences 0` longer: **`2 of 16,521 wrong`** (`N3` sentence `p/2f0hnl1ehwp.mp3` squeaks up at end; `N1` listening `f/22c9wve0nhf.mp3` rises after accent; `0` wrong in N5/N4/N2).
  - Full-corpus Pass 1 (`26,388/26,388`) + VOICEVOX Pass 2 (`5,160`: `4,653/4,653` N5 + `500/500` N4–N1 + all Pass 1 flags): **`5,160/5,160` byte-exact (`same=1.0`)**, `0` missing/orphan/silent/clipped/cut-off files, `0` outliers > 6 dB.
  - `hear.py` Whisper `small` (`500` N5 + `500` N5–N1): top non-digit diffs were ASR/UniDic artifacts (`0` real recording defects).
  - Zero audio files modified or deleted yet (awaiting user decision on repairing the 2 longer-line N3/N1 melody defects).

## Unfinished or untested
- Review: decision on repairing the 2 Step 5A Sound findings (`p/2f0hnl1ehwp.mp3`, `f/22c9wve0nhf.mp3`), remaining `r1/lang-out/` items (English dictionary senses & unmarked keigo), remaining `r1/disagree.txt` solver/attack items, remaining ~1,200 kanji & 39/39 topics, cross-engine `E2E_BROWSERS=all` (WebKit/Firefox) & edge-case use checks, plus teaching & rest areas.

## PLANTED mistakes: never push, never copy from
- `C:\Users\jacky\jp\.judge\rv`: 60 hidden mistakes; sealed list `.judge\audit\sealed\planted.json`.
- `C:\Users\jacky\jp\.judge\mut`: 100 code breaks.
- Both are plain folders ignored by git, on no branch. Run no git command inside them: it would act on the main folder.

## Next steps
1. Review Step 5A Sound findings with user (whether to run `melody.py --repair` for the 2 N3/N1 longer-line recordings or proceed directly to Step 5B).
2. Continue Group 5 in small steps on `group-5-fixes` without deploying until explicitly approved.
3. When deploying `main` in future rounds (only after explicit user approval): tag `before-...`, push `main`, run `npm run e2e:live`, and roll back if it fails.

## VOICEVOX Nemo (stopped)
- Engine: `C:\Users\jacky\voicevox\nemo\run.exe --host 127.0.0.1 --port 50121 --use_gpu`
- Python: `C:\Users\jacky\voicevox\venv\Scripts\python.exe -I`
- UniDic dir (use forward slashes on Windows): `C:/Users/jacky/voicevox/unidic/unidic-lite-1.0.8/unidic_lite/dicdir`
