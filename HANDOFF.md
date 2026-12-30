# HANDOFF (2026-12-31, review paused)

## Live
- `main` = `87270f1c`, https://b14504094.github.io/jlpt-study/. The review changed nothing on it. Pushing `main` deploys.

## Unfinished or untested
- `wip-audit` = `content-questions` + this file: AUDIT.md, `tests/unnoticed.test.ts`, `e2e/unnoticed.spec.ts`. No change to the site's code or content.
- The new tests pass alone; the full test suite was not run with them. The browser tests for breaks 89, 93, 98 are not proven to fail with the break.
- Review: language (kanji about 1,000 of 2,211, topics 0 of 39), questions (5,125 of 11,193 solved, no attack round), sound (no result),
  use, look (second round), learning, code: partly. Teaching and "rest": not begun. Table in AUDIT.md.

## PLANTED mistakes: never push, never copy from
- `C:\Users\jacky\jp\.judge\rv`: 60 hidden mistakes; sealed list `.judge\audit\sealed\planted.json`.
- `C:\Users\jacky\jp\.judge\mut`: 100 code breaks.
- Both are plain folders ignored by git, on no branch. Run no git command inside them: it would act on the main folder.

## Open findings (none confirmed by a second reviewer, none fixed; details in AUDIT.md)
- Marked (rv) in AUDIT.md = seen in the copy with planted mistakes: check the live data first.
- Right answers marked wrong: 衆, 蔵, 幾, ★ n1-g-021, five answers that differ from the key, six questions with a second possible answer.
- Wrong readings, labels or notes: 統率, 夜が明ける, 減る, 往復三時間, 一件, 観, 快, n2-d-0480.
- Saved progress (from reading code): speed scores, "shown today", late reviews, streak at clock change, `allVerbs` in backups.
- English meanings that do not fit the example; keigo not marked in English; rules stated too absolutely; internal ids in notes.
- Look, measured live: too wide with 150 % text, choices break inside words, guide and settings texts cut off.
- Guide: "from N4 up" underlined (true from N3), device voice text out of date.

## Next 5 steps
1. Read AUDIT.md, "Where to continue" and "Serious, first".
2. Check each serious finding against the data in `.judge\live-wt`; drop those that are only in `rv`.
3. A second reviewer (Opus) tries to disprove the rest; look for the same mistake elsewhere.
4. Fix, each with a test that fails without it; two judges for changed text; new recordings through `scripts/audio/melody.py`.
5. Full check, tag, deploy, live smoke suite. Only then go on with the review (notes in `.judge\audit\`, only on this computer: keep them).

## VOICEVOX Nemo (stopped)
- Folder `C:\Users\jacky\voicevox\nemo`. Start in PowerShell: `cd C:\Users\jacky\voicevox\nemo; .\run.exe --host 127.0.0.1 --port 50121 --use_gpu`
- Python for the sound scripts: `C:\Users\jacky\voicevox\venv\Scripts\python.exe`
