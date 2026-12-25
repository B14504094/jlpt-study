# JLPT Study

A free website for learning Japanese from JLPT N5 to N1, with explanations in
Traditional Chinese (繁體中文) or English. Every level has the same modules:

- **Foundations:** kana charts with stroke order, audio, drills and a skip
  test; pronunciation and pitch accent; sentence basics.
- **Words and kanji:** vocabulary, kanji (readings, meanings, stroke order,
  radical, compounds, notes where Japanese differs from Chinese) and grammar,
  with exercises inside every lesson.
- **Conjugation:** verbs, い/な adjectives and noun + だ, with word tables and
  a drill.
- **Core topics:** particles, numbers and time, counters, こそあど and question
  words, conjunctions, ending particles, giving and receiving,
  transitive/intransitive pairs, keigo, casual speech, onomatopoeia, idioms,
  loanwords and confusable words, each with a reference page and a drill.
- **Exam skills:** reading in every test format, listening scripts read by
  the browser's speech engine, a guide to the test with strategies, and a
  timed mock test with a score report per section.
- **Study path** through all of it, and a checkpoint test between levels.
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
| `npm run coverage` | Count the content of every module at every level; fails if a level marked done has an empty module (`-- --md` prints a Markdown table) |
| `npm run check` | validate, coverage, test and build, in order — all must pass before a deploy |
| `npm run e2e` | The full browser suite with Playwright against the built site (`npx playwright install chromium` once); run it before pushing |
| `npm run e2e:live` | The live smoke suite (the tests tagged `@live`) against the deployed site; it also runs after each deploy |

Pushing to `main` runs validate, coverage, test and build on GitHub Actions and
publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`).

## Content

Source content lives in `content/`; `npm run data:merge -- <level>` builds the
files the app loads from `src/data/`. The authoring workflow and every rule
for writing content are in [`content/README.md`](content/README.md).
[`PROGRESS.md`](PROGRESS.md) lists what is finished and what comes next.

- Official JLPT dates go into [`src/data/exams.json`](src/data/exams.json), one entry for each exam of a city: `{ "city": "taipei" or "hongkong", "date": "2027-07-04", "signUp": { "from": "2027-03-25", "to": "2027-04-10" }, "source": "https://www.jlpt.tw/…", "checked": "2026-12-26" }`; leave out `signUp` until it is published (the days in this example are made up).
- Only pages of jlpt.jp, jlpt.tw and japanese-edu.org.hk count as a source. Without an entry the site shows the first Sunday of July or December as 「預計」; run `npm run validate` after a change.

## Licences

- Source code: MIT, see [`LICENSE`](LICENSE).
- Study content (`content/`, `src/data/`): CC BY-SA 4.0, see
  [`LICENSE-DATA.md`](LICENSE-DATA.md) for sources and attribution (JMdict
  and KANJIDIC2 / EDRDG, Open Anki JLPT Decks, tanos.co.uk, kanji-data,
  jlpt.jp). Taiwan forms are checked with OpenCC's Japanese shinjitai table
  (Apache-2.0).
- Stroke order data (`src/data/strokes/`): derived from KanjiVG by Ulrich
  Apel, CC BY-SA 3.0.

The JLPT has published no official vocabulary or grammar lists since 2010, so
the levels follow widely used community lists.
