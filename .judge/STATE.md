# One-right-answer audit: where it stands (2026-12-12, nothing committed; live site = 72b1c54)
- Verdicts are kept in .judge/<set>/batch-NNN.{A,B}.txt. NEVER rerun rows.ts on a set that has verdicts (it wipes the folder). `npx tsx scripts/judge/status.ts <set>` shows what is left.
- authored: A+B done (99 failed). All 99 rewritten in content/ + 2 more (ending-particles-07, kosoado-07); 0 deleted. They wait in .judge/redo1 (7 batches) for A and B.
- words (193 batches): A done 1-46, B done 1-36 (036 was finishing). Then kanji (45), forms (28), parts (6), later derived (build only after redo1 passes; cz rows' data still need {s,en,zhHant}).
- Easy option sets: 61 N5/N4 words (batches 001-012) have mostly greetings as wrong options: make new candidates with nouns/verbs and judge again.
- apply: delete src/data/checked + content/judged first, then run all sets in one go, redo sets last: `npx tsx scripts/judge/apply.ts authored redo1 words kanji parts forms derived`.
- Code: src/ and scripts/ compile; tests/ do not yet (removed makers: see `npx tsc --noEmit`). Data plugin and tests/helpers attach `checked`.
- Left after judging: validator + fuzzer invariants (key in ledger, options within the set), tests for これ/あれ, お母さん/友達, reports (unit + e2e), BUGS.md counts per level, PROGRESS.md, npm run check, Playwright, commit, push, deploy, live smoke.
