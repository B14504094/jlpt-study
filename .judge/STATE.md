# One-right-answer audit: where it stands (2026-12-13, branch no-debatable; live site = main = 72b1c54)
- Verdicts are kept in .judge/<set>/batch-NNN.{A,B}.txt. NEVER rerun rows.ts on a set that has verdicts (it wipes the folder). `npx tsx scripts/judge/status.ts <set>` shows what is left. Commit and push the branch after every few batches. Merge into main only when everything is done.
- authored: done. redo1 (101 rewrites): 21 rejected, rewritten. redo2 (21): 3 rejected, rewritten (fix3.py), waiting in redo3 for A and B. 0 deleted so far.
- words (193 batches: m 1-77, cx 78-112, kanjiword 113-160, match 161-182, odd 183-190, sy 191-193), plain (B done, A to do), kanji (45), forms (28), parts (6): in progress.
- Sentences (cx) left with fewer than 3 options: after applying, `npx tsx scripts/judge/rows.ts again1` (then again2 …) builds a new round with the surviving options and new ones; judge with A and B.
- derived: build with `rows.ts derived` once redo3 passes; judge with A and B.
- Planned: one extra reading of all authored questions by a fresh judge (the judges caught a few more on a second reading).
- apply: delete src/data/checked + content/judged first, then all sets in one go, redo sets last: `npx tsx scripts/judge/apply.ts authored redo1 redo2 redo3 words plain again1 … kanji parts forms derived`.
- Code and tests compile. `npm run validate` now checks every question against content/judged; tests/judged.ts + judged.test.ts run every builder. They pass only once the sets are complete.
- Left after judging: npm run check, Playwright, BUGS.md counts per level, PROGRESS.md, merge into main, deploy, live smoke.
