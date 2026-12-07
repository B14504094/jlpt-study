
## What to check: build, dependencies, storage and the remaining library code

You are the senior front-end engineer of the review. Read in full: `package.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `tsconfig*.json`, `.github/workflows/*.yml`, `.gitignore`, `index.html`, `src/config.ts`, `src/i18n/index.ts`, `src/store/*.ts`, and in `src/lib/`: `speech.ts`, `furigana.ts`, `search.ts`, `path.ts`, `backup.ts`, `streak.ts`, `reading.ts`, `kana.ts`, `kanaDrill.ts`, `kanjiDrill.ts`, `topicDrill.ts`, `pitch.ts`, `rng.ts`, `types.ts`. Skim `scripts/*.ts` (the data pipeline) for anything that could silently ship wrong data, and list the test files in `tests/` and `e2e/` against the library files to find logic without tests.

Another job is auditing `src/lib/questions.ts`, `checkpoint.ts`, `mock.ts`, `srs.ts`, `conjugate.ts`, `conjDrill.ts`, `wordClass.ts` in depth, and another is measuring the built site (Lighthouse, bundle size, offline). Do not repeat those.

You may run read-only commands: `npm audit --json`, `npm ls --depth=0`, `npm outdated`, `npx tsc --noEmit -p .`, `npm run -s validate`, `npm test`. Do not run `npm run build`, `npm run check`, `npm install`, `npm audit fix` or Playwright.

Check
- `npm audit`: list every advisory with package, severity, whether the package ships to users or is only a development tool, and the fix (the version to move to). An advisory in code that ships is major or critical by its nature; development-only advisories are minor unless they affect the build output.
- Dependencies: anything unused, anything in `dependencies` that belongs in `devDependencies` or the reverse, versions that are end-of-life.
- TypeScript: strictness settings, errors from `tsc --noEmit`, places where `any` or a cast hides a possible runtime error.
- Storage: every read and write of localStorage or IndexedDB is wrapped so that a full disk, private mode, a disabled storage or corrupt JSON cannot crash the app or silently lose progress; there is a version field and a migration path; two tabs open at once do not overwrite each other's progress without notice; import validates the file before replacing data and export contains everything needed to restore (settings, progress, SRS, mistakes, streak).
- PWA: service worker strategy and scope with the `/jlpt-study/` base, what is precached (size), how an update reaches a user who has the old version open, behaviour offline for a level that was never opened, the manifest (names, icons with maskable, `lang`, `start_url`, `scope`).
- Speech (`speech.ts`): voice selection (a `ja` voice), voices loading late, no voice at all, rate, cancel on navigation, iOS quirks (speech must start from a user gesture).
- Furigana parsing and romaji conversion: edge cases (nested or malformed markup, small っ, long vowels, ん before vowels, particles は／へ／を, katakana ー).
- Search: normalisation (kana, romaji, kanji, Chinese, English), performance on the full word list, loading of level data.
- CI: the workflow runs validate, tests and build before deploying, pins major versions, and has sensible permissions.
- Security and privacy: no secrets in the repository, no third-party trackers, external links, Content-Security-Policy if any.
- Tests: for each important piece of logic say whether a test exists; a missing test for scoring, scheduling, unlocking, import/export or the pass rule is major.

Severity for code: critical = a feature is broken, data is lost, or a vulnerability ships to users; major = an error that is swallowed and loses the user's work, a missing test for core logic, a build or type error, an update or offline path that leaves users stuck; minor = everything else.

Use `item` = a short name (file or package), and `location` = `file:line` or the package name. In `fix`, say exactly what to change.
