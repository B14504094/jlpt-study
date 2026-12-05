# JLPT Study

A free website for learning Japanese from JLPT N5 to N1, with explanations in
Traditional Chinese (繁體中文) or English. Vocabulary and grammar for each
level, exercises inside every lesson, a verb conjugation guide with a drill,
and a checkpoint test between levels.
No accounts: progress stays in the visitor's browser.

Static site: Vite + React + TypeScript + Tailwind CSS, installable as a PWA,
deployed to GitHub Pages.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run validate` | Check every data file (schemas, empty fields, Simplified characters, duplicate ids, examples that miss their word or pattern) and print a count table |
| `npm test` | Unit tests (spaced repetition, answer checking, question generation, checkpoint scoring, verb and adjective conjugation, …) |
| `npm run build` | Type-check and build into `dist/` |
| `npm run check` | The three above, in order — all must pass before a deploy |
| `npm run e2e` | Mobile smoke test with Playwright against the built site (`npx playwright install chromium` once) |

Pushing to `main` runs validate, test and build on GitHub Actions and
publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`).

## Content

Source content lives in `content/`; `npm run data:merge -- <level>` builds the
files the app loads from `src/data/`. The authoring workflow and every rule
for writing content are in [`content/README.md`](content/README.md).
[`PROGRESS.md`](PROGRESS.md) lists what is finished and what comes next.

## Licences

- Source code: MIT, see [`LICENSE`](LICENSE).
- Study content (`content/`, `src/data/`): CC BY-SA 4.0, see
  [`LICENSE-DATA.md`](LICENSE-DATA.md) for sources and attribution (JMdict /
  EDRDG, Open Anki JLPT Decks, tanos.co.uk).

The JLPT has published no official vocabulary or grammar lists since 2010, so
the levels follow widely used community lists.
