# HANDOFF (2026-12-31, Groups 1, 2 & 3 done on `group-1-fixes`)

## Live
- `main` = `87270f1c`, https://b14504094.github.io/jlpt-study/. Group 1, Group 2, and Group 3 fixes are on branch `group-1-fixes` (not merged to `main`, not deployed).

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
- **Independent review, tests & audio:** Two independent language agents unanimously passed all 14 edits (Rounds 1 & 2); added `tests/group3-language.test.ts` (9 tests); updated `content/judged.json` for `drill:n2-d-0480` and `text:n1-xl-014:0`; re-recorded all 3 changed spoken sentences (`audio/s/1funr3kxl4s.mp3`, `audio/9/13ts9mufq29.mp3`, `audio/h/0j6asogxqzh.mp3`) with VOICEVOX Nemo + `readings.py` + `record.py` (no `--tidy`) + `melody.py` (`0 of 3 wrong`, `0 of 9867 wrong`); left the 3 superseded MP3s (`audio/2/0g8u954ha42.mp3`, `audio/m/0japt06dmam.mp3`, `audio/w/1db7wxv9p6w.mp3`) untouched pending user approval to delete.

## Unfinished or untested
- Review: language (other `r1/lang-out/` items such as English dictionary-sense mismatches and unmarked keigo; remaining ~1,200 kanji & 39/39 topics), questions (remaining ~6,068 of 11,193 solved + 12 attack groups in `r1/disagree.txt`), sound (full `hear.py`/`same.py`), use (WebKit/Firefox/random taps/two tabs/full storage/bad network/midnight/damaged saves), look (150% text overflow & word breaks, guide/settings clipping, kanji card spacing, 9px stroke numbers), learning, rest, and full component/`src/lib` audit beyond Group 1. Teaching & rest: not begun.

## PLANTED mistakes: never push, never copy from
- `C:\Users\jacky\jp\.judge\rv`: 60 hidden mistakes; sealed list `.judge\audit\sealed\planted.json`.
- `C:\Users\jacky\jp\.judge\mut`: 100 code breaks.
- Both are plain folders ignored by git, on no branch. Run no git command inside them: it would act on the main folder.

## Next steps
1. Ask user about deleting the 3 superseded MP3 files (`audio/2/0g8u954ha42.mp3`, `audio/m/0japt06dmam.mp3`, `audio/w/1db7wxv9p6w.mp3`) and whether to deploy or continue to the next group (e.g., Layout/Look overflow & clipping fixes, or remaining `r1/lang-out/` / `r1/disagree.txt`).
2. When deploying `main` (only after explicit user approval): tag `before-...`, push `main`, run `npm run e2e:live`, and roll back if it fails.

## VOICEVOX Nemo (stopped)
- Engine: `C:\Users\jacky\voicevox\nemo\run.exe --host 127.0.0.1 --port 50121 --use_gpu`
- Python: `C:\Users\jacky\voicevox\venv\Scripts\python.exe -I`
- UniDic dir (use forward slashes on Windows): `C:/Users/jacky/voicevox/unidic/unidic-lite-1.0.8/unidic_lite/dicdir`
