# Progress

Last updated: 2026-12-05 (session 1 stopped early: usage limit). Nothing is deployed yet.

## Done

- **Licences checked.** open-anki-jlpt-decks: MIT (c) 2020 Jamie Sinclair. tanos.co.uk lists: Creative Commons BY (site is offline; confirmed from the archived "Use my data" page, snapshot 2025-01-24). JMdict via jmdict-simplified 3.6.2 (2026-11-30): CC BY-SA 4.0, EDRDG attribution required. All three are credited in the About strings (`src/i18n/*.json`, keys `about.sources.*`).
- **Tooling.** `package.json` scripts, `tsconfig.json`, `vite.config.ts` (base `/jlpt-study/`, PWA), `vitest.config.ts`, `index.html`, `src/index.css` (Tailwind v4, `lang="ja"` → Noto Sans JP, `lang="zh-Hant"` → Noto Sans TC).
- **Data pipeline** (`scripts/`, documented in `content/README.md`): `data:import`, `data:export`, `data:check`, `data:merge`, `validate`. Zod schemas in `src/data/schema.ts`. Simplified / Japanese-only character list in `scripts/lib/hanzi.ts` (cross-checked against OpenCC).
- **N5 vocabulary import.** `content/vocab/n5/base.json`: 712 words (ids frozen), 12 batches in `content/vocab/n5/todo/`.
- **N5 grammar outline.** `content/grammar/n5/outline.json` (84 points, 14 lessons) and `lessons.json`.
- **App logic (pure, untested so far).** `src/lib/`: `srs.ts` (SM-2), `kana.ts`, `furigana.ts`, `rng.ts`, `streak.ts`, `questions.ts` (all exercise types), `checkpoint.ts` (checkpoint + placement build/score), `backup.ts` (export/import), `speech.ts`.
- **App state and UI pieces.** `src/store/{settings,progress}.ts`, `src/data/index.ts` (lazy level loading), `src/i18n/` (en + zh-Hant, same keys), components: `Ja`, `Loc`, `ui`, `icons`, `items`, `questions` (multiple choice, typing, ★ ordering, flashcard, matching), `Session` (practice runner), `Test` (checkpoint/placement runner), `Layout`, `LanguagePicker`.

## In progress when the session stopped

- **N5 vocabulary batches** (`content/vocab/n5/done/batch-NN.json`). Batches 05, 06, 09, 10 were reported finished and passing `data:check`. Batches 01–04, 07, 08, 11, 12 were still being written by background writers — check which files exist and re-run `npx tsx scripts/check-batch.ts vocab <file>` on each. Any missing batch must be written (rules in `content/README.md`).
- **N5 grammar lessons** (`content/grammar/n5/lesson-01.json … lesson-14.json`), same situation: check which exist, run `npx tsx scripts/check-batch.ts grammar <file>`.
- Writers' notes to act on: `n5-v-0262 この` and `n5-v-0355 そう` matched the wrong JMdict entry (pos/glosses in `base.json` are wrong; add `jmdictId`/`pos` overrides in `content/vocab/overrides.json` and re-import, the authored `en` override already fixes the glosses). Furigana style differs slightly between batches for number + counter (`{五|ご}{人|にん}` vs grouped) — both are valid.

## Next (Phase 1 is not finished)

1. Small i18n fixes: add keys `lang.self`, `lang.short`, `welcome.sub`, `nav.main` and use them in `LanguagePicker.tsx` / `Layout.tsx` (a few strings there are still hard-coded).
2. Write `src/main.tsx`, `src/App.tsx` (HashRouter) and the pages: Home, Level, VocabLesson, GrammarLesson, GrammarPoint, Practice, Review, Mistakes, Checkpoint, Placement, Search, Settings, About. All building blocks exist; routes planned: `/`, `/level/:level`, `/level/:level/vocab/:lesson`, `/level/:level/grammar/:lesson`, `/grammar/:id`, `/practice/:level/:kind/:lesson`, `/review`, `/mistakes`, `/checkpoint/:level`, `/placement`, `/search`, `/settings`, `/about`.
3. Write `content/checkpoint/n5.json` (≥12 paraphrase items, ≥3 reading passages), then `npm run data:merge -- n5`.
4. Icons: `public/favicon.svg`, `apple-touch-icon.png`, `pwa-192.png`, `pwa-512.png`, `pwa-512-maskable.png` (`scripts/make-icons.ts` is referenced in package.json but not written).
5. Tests in `tests/`: SRS scheduling, kana answer checking, question generation, checkpoint scoring, i18n key parity. One Playwright mobile smoke test in `e2e/` + `playwright.config.ts`.
6. `npm run validate && npm test && npm run build` must pass (none has been run yet; expect TypeScript fixes).
7. Deploy: the GitHub CLI is not installed on this machine. Run `winget install --id GitHub.cli -e`, then `gh auth login`. Then create the public repo `jlpt-study`, add `.github/workflows/deploy.yml` (build + deploy to Pages on push to `main`), push, and verify `https://<username>.github.io/jlpt-study/` in a mobile viewport.
8. Phases 2–5: N4, N3, N2, N1 — follow "Workflow for one level" in `content/README.md`.
