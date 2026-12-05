# Progress

Last updated: 2026-12-05. **Phase 1 (N5) is built and passing locally; it is not deployed yet** (see "Next").

## Counts

| Level | Words | Vocab lessons | Grammar points | Grammar lessons | Fill-in | ★ order | Paraphrase | Passages |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| N5 | 712 | 36 | 84 | 14 | 247 | 125 | 14 | 4 |
| N4–N1 | 0 | – | 0 | – | – | – | – | – |

## Done

- **Licences checked.** open-anki-jlpt-decks: MIT (c) 2020 Jamie Sinclair. tanos.co.uk lists: Creative Commons BY (site is offline; confirmed from the archived "Use my data" page, snapshot 2025-01-24). JMdict via jmdict-simplified 3.6.2 (2026-11-30): CC BY-SA 4.0, EDRDG attribution required. Credited on the About page (`about.sources.*`), in `LICENSE-DATA.md` and in `README.md`.
- **Tooling.** Vite + React + TypeScript + Tailwind v4, HashRouter, vite-plugin-pwa, wanakana, zod, Vitest, Playwright. Vite base `/jlpt-study/`.
- **Data pipeline** (`scripts/`, documented in `content/README.md`): `data:import`, `data:export`, `data:check`, `data:merge`, `validate`. Schemas in `src/data/schema.ts`. Simplified / Japanese-only character list in `scripts/lib/hanzi.ts`.
- **N5 content, complete.** Vocabulary: `content/vocab/n5/base.json` (ids frozen) + `done/batch-01…12.json`. Grammar: `content/grammar/n5/outline.json`, `lessons.json`, `lesson-01…14.json`. Checkpoint: `content/checkpoint/n5.json`. Built output in `src/data/` (committed).
- **App.** Language picker and header toggle (zh-Hant / English, "show both"), furigana (always / on tap / hidden), romaji, dark mode. Pages in `src/pages/`: Home dashboard, Level, VocabLesson, Grammar (lesson + point), Practice, Review (SM-2), Mistakes, Checkpoint, Placement, Search, Settings (export / import / reset, unlock all), About. All text comes from `src/i18n/*.json`.
- **Exercises.** Flashcards with SM-2, meaning multiple choice (both directions), typed reading (romaji → kana), listening (hidden without a Japanese voice), grammar fill-in and particle choice, ★ ordering, timed matching. Keyboard: 1–4 and Enter.
- **Checkpoint engine.** 37 questions for N5 in seven sections, optional 40-minute timer, per-section score, 70% to pass, unlocks the next level and awards a badge, weak-point list, answer review. Placement test and "Unlock all levels".
- **Quality gates.** `npm run validate` ✓, `npm test` ✓ (77 tests in `tests/`), `npm run build` ✓, `npm run e2e` ✓ (mobile smoke test, Pixel 7 viewport, `e2e/smoke.spec.ts`).
- **Deploy workflow written:** `.github/workflows/deploy.yml` (validate, test, build, publish to GitHub Pages on push to `main`).

## Next

1. **Deploy (blocked: needs the GitHub CLI).** `gh` is not installed on this machine. Run `winget install --id GitHub.cli -e`, open a new terminal, then `gh auth login`. After that:
   - `gh repo create jlpt-study --public --source . --remote origin --push`
   - enable Pages with GitHub Actions as the source: `gh api -X POST repos/{owner}/jlpt-study/pages -f build_type=workflow`
   - set `REPO_URL` in `src/config.ts` to the repository URL (shows the feedback link on the About page), commit, push
   - wait for the "Deploy to GitHub Pages" run, then open `https://<username>.github.io/jlpt-study/` in a mobile viewport and confirm it loads.
   - Note: the local commits use the personal e-mail in `git config user.email`; switch to the GitHub no-reply address before the first push if that should stay private.
2. Report the URL and wait for feedback on Phase 1 before starting N4.
3. **Phases 2–5: N4, N3, N2, N1**, one level per phase. Follow "Workflow for one level" in `content/README.md`: import vocabulary, write zh-Hant batches, write the grammar outline and lessons, write the checkpoint file, merge, validate, test, commit, deploy, report counts.

## Notes for whoever continues

- Content writers' conventions worth keeping: words are spelled as in `base.json` (私, 友達, 今日 with furigana); single-particle grammar points use bare `keys` and each example must contain exactly one match; some fill-in questions are one-line dialogues (`A「…」B「…」`) because only context makes the wrong option wrong.
- The N5 outline teaches the ない-form in lesson 9 but lesson 8 already needs it; lesson 8 (n5-g-044) carries a short "how to make it" summary. Plain forms of adjectives and nouns are explained inside n5-g-057–059 rather than in a point of their own.
- `README` says a checkpoint needs at least 12 paraphrase items and 3 passages; the schema only enforces 6 and 2.
- Kanji questions underline whole furigana groups, so a counter such as 〜人 can be asked inside `{三十人|さんじゅうにん}`.
- Possible later improvements: the main bundle includes zod (used for import validation) and the font CSS is large (~90 kB gzip); both are fine for now.
