# HANDOFF (2026-12-31, Group 1 done on `group-1-fixes`)

## Live
- `main` = `87270f1c`, https://b14504094.github.io/jlpt-study/. Group 1 fixes are on branch `group-1-fixes` (not merged to `main`, not deployed).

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

## Unfinished or untested
- Review: language (kanji about 1,000 of 2,211, topics 0 of 39), questions (5,125 of 11,193 solved, no attack round), sound (no result),
  use, look (second round), learning, code (`src/store` 13/13 checked; `src/lib` scanned 87/87 for progress/backup/date/timezone, full logic review of remaining `src/lib` + components still to do). Teaching and "rest": not begun. Table in `AUDIT.md`.

## PLANTED mistakes: never push, never copy from
- `C:\Users\jacky\jp\.judge\rv`: 60 hidden mistakes; sealed list `.judge\audit\sealed\planted.json`.
- `C:\Users\jacky\jp\.judge\mut`: 100 code breaks.
- Both are plain folders ignored by git, on no branch. Run no git command inside them: it would act on the main folder.

## Remaining open findings (not yet verified against `main`, none fixed; details in AUDIT.md)
- Marked (rv) in AUDIT.md = seen in the copy with planted mistakes: check the live data first.
- Right answers marked wrong: 衆, 蔵, 幾, ★ n1-g-021, five answers that differ from the key, six questions with a second possible answer.
- Wrong readings, labels or notes: 統率, 夜が明ける, 減る, 往復三時間, 一件, 観, 快, n2-d-0480.
- English meanings that do not fit the example; keigo not marked in English; rules stated too absolutely; internal ids in notes.
- Look, measured live: too wide with 150 % text, choices break inside words, guide and settings texts cut off.
- Guide: "from N4 up" underlined (true from N3), device voice text out of date.

## Next steps
1. Wait for user approval to either deploy Group 1 (merge to `main`, tag `before-...`, push, `npm run e2e:live`) or continue with Group 2 (right answers marked wrong).
2. For Group 2: check each open question/answer finding against `main`, drop anything only in `rv`, verify across all levels, have two independent agents check any changed text, and add tests.

## VOICEVOX Nemo (stopped)
- Folder `C:\Users\jacky\voicevox\nemo`. Start in PowerShell: `cd C:\Users\jacky\voicevox\nemo; .\run.exe --host 127.0.0.1 --port 50121 --use_gpu`
- Python for the sound scripts: `C:\Users\jacky\voicevox\venv\Scripts\python.exe`
