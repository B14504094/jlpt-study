# HANDOFF (2026-12-31, Groups 1 & 2 done on `group-1-fixes`)

## Live
- `main` = `87270f1c`, https://b14504094.github.io/jlpt-study/. Group 1 and Group 2 fixes are on branch `group-1-fixes` (not merged to `main`, not deployed).

## Completed in Group 1 (on `group-1-fixes`)
- Checked all 7 open code/progress findings against `main`:
  - **NOT on main** (were only in `rv`): `speed` missing from `FIELDS` (`src/store/progress.ts:110`), `examCity` dropped (`src/store/settings.ts:93-94`), `"shown today"` stuck (`src/store/opened.ts:43`), late-review `Math.min` (`src/lib/srs.ts:71`), DST 23-hour streak (`src/lib/streak.ts:9-15`), `nextExam` excluding today (`src/lib/exams.ts:81`).
  - **REAL on main and FIXED**: `backup.ts` `ExportSchema.shape.drill` omitted `allVerbs: z.boolean()`, stripping `allVerbs` on import.
- Scanned `src/store` (13 of 13 files) and `src/lib` (87 of 87 scanned; all 25 date/storage/backup/state files read in full) + `Settings.tsx` and `movedIds.ts`, finding and fixing 4 more real bugs:
  - `src/store/safeStorage.ts`: `setItem` cleared `failing` even when another key remained in `unsaved`.
  - `src/store/progress.ts`: `validFields` turned corrupt non-record objects (`round`, `last`) into `{}` instead of dropping them.
  - `src/lib/backup.ts` + `src/pages/Settings.tsx`: `ExportSchema.shape.settings` omitted `kinds`, and `Settings.tsx` bypassed `mergeSaved` when applying imported settings.
  - `src/data/movedIds.ts`: `migrateMovedIds` dropped `t` (last missed question type) when merging duplicate mistake entries.
- Merged `tests/unnoticed.test.ts` (9 unit tests) and `e2e/unnoticed.spec.ts` (4 browser tests) from `wip-audit`, and proved breaks 89, 93, 98 fail when broken. Added `tests/group1-storage.test.ts` and `e2e/group1-backup.spec.ts`.

## Completed in Task 1 & Group 2 (on `group-1-fixes`)
- **Fixed flaky E2E test (`e2e/level-below.spec.ts:73`):** Simulation showed ~13% of random seeds draw 0 `mc` (all `type`) for the 3 N5 questions on `N4` review `1` (`reader: 'chinese'`), and lines 87–94 skipped `q.kind === 'type'`. Added the `type` branch so both `mc` and `type` N5 questions are answered wrong; verified 90/90 passed (`--repeat-each=10`, 0 retries).
- **Group 2 verdict across all 15 open items (`AUDIT.md`):**
  - **NOT on main (6):** `n2-d-0187`, `n2-g-098`, `n2-g-111`, `n2-u-014`, `n3-rd-012`, `n1-p-006`.
  - **REAL on main and FIXED (9):** `n3-v-1998` (`衆`), `n1-v-1077` (`蔵`), `n3-k-367` (`幾`), `n1-g-021` (`★ order`), `n1-s-0002`, `n1-s-0014`, `n1-s-0269`, `n1-s-0334`, `n2-s-0028`.
- **Cross-level N5–N1 scan (`8,102/8,102` vocab, `2,211/2,211` kanji, `649/649` ★ order, `1,407/1,407` grammar fill, `4,197/4,197` extra):** Found & fixed 6 additional same-pattern items (`n1-s-0001`, `n1-s-0013`, `n2-v-0980` `剃る`, `n2-v-1257` `女房`, `n1-v-0433` `滑らか`, `n1-v-2697` `入り口`).
- Two independent judge subagents reviewed and passed all 15 modified questions without seeing each other's answers; updated `content/judged.json` for those 15 keys, rebuilt `src/data/` (`n3`, `n2`, `n1`), and added `tests/group2-answers.test.ts` (8 tests).

## Unfinished or untested
- Review: language (kanji about 1,000 of 2,211, topics 0 of 39), questions (5,125 of 11,193 solved, no attack round), sound (no result),
  use, look (second round), learning, code (`src/store` 13/13 checked; `src/lib` scanned 87/87 for progress/backup/date/timezone, full logic review of remaining `src/lib` + components still to do). Teaching and "rest": not begun. Table in `AUDIT.md`.

## PLANTED mistakes: never push, never copy from
- `C:\Users\jacky\jp\.judge\rv`: 60 hidden mistakes; sealed list `.judge\audit\sealed\planted.json`.
- `C:\Users\jacky\jp\.judge\mut`: 100 code breaks.
- Both are plain folders ignored by git, on no branch. Run no git command inside them: it would act on the main folder.

## Remaining open findings (not yet verified against `main`, none fixed; details in AUDIT.md)
- Marked (rv) in AUDIT.md = seen in the copy with planted mistakes: check the live data first.
- Group 3 (Wrong readings, labels or notes): `統率` (`n1-v-1145`), `夜が明ける` (`n3-v-0312`), `減る` (`n3-v-1902`), `往復三時間` (`n2-v-0248`), `一件` (`n1-xl-014`), `観` (`n3-k-182`), `快` (`n2-k-229`), drill `n2-d-0480`.
- English meanings that do not fit the example; keigo not marked in English; rules stated too absolutely; internal ids in notes.
- Look, measured live: too wide with 150 % text, choices break inside words, guide and settings texts cut off.
- Guide: "from N4 up" underlined (true from N3), device voice text out of date.

## Next steps
1. Wait for user approval to either deploy Groups 1 & 2 (merge to `main`, tag `before-...`, push, `npm run e2e:live`) or continue with Group 3 (wrong Japanese / explanations).
2. For Group 3: check each open language/explanation finding against `main`, drop anything only in `rv`, scan across all levels, have two independent agents check any changed text, re-record via VOICEVOX Nemo + `melody.py` if any spoken text changes, and add tests.

## VOICEVOX Nemo (stopped)
- Folder `C:\Users\jacky\voicevox\nemo`. Start in PowerShell: `cd C:\Users\jacky\voicevox\nemo; .\run.exe --host 127.0.0.1 --port 50121 --use_gpu`
- Python for the sound scripts: `C:\Users\jacky\voicevox\venv\Scripts\python.exe`
