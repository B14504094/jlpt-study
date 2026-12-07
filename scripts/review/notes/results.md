## Measurements

| Check | Result |
|---|---|
| Lighthouse mobile (simulated 4G, language chosen) | Home: Performance 92, Accessibility 96, Best Practices 100, SEO 100 · Level N5: 75 / 96 / 100 / 100 · N1 vocabulary lesson: 74 / 96 / 100 / 100 · Grammar point: 75 / 100 / 100 / 100 · Kana chart: 71 / 100 / 100 / 100. LCP 11–21 s on content pages (1.2 s on home). |
| Bundle | Entry 293 KB gzip (3 files); 65 JS chunks, routes and level data lazy-loaded; CSS 86 KB gzip; fonts 229 subsets (9.5 MB, loaded on demand). |
| First visit | Home: 29 requests, 1.58 MB transferred (fonts 1.03 MB, N5 data 255 KB). |
| PWA / offline | Precache 71 files, 5.3 MB gzip, complete in about 1 s; 26 of 26 routes work offline, including every level's data, stroke order and search. |
| Deployment update | The page reloads by itself about 1.3 s after a new version is found: in-progress checkpoint and mock exams restart (critical finding). |
| axe-core (WCAG 2 A/AA, 211 screens × 2 themes) | 3 rules fail: progressbar without a name (110 screens), colour contrast (27 light / 11 dark), scrollable region without keyboard access (2). |
| Keyboard | 10 screens × 2 themes: every control reachable, visible focus outline, no trap. |
| TTS without a Japanese voice | Play buttons disabled with a message, transcripts available, vocabulary sessions drop listening questions; the mock exam does not warn on its start page. |
| Layout | Horizontal overflow on 16 routes at 375 px (lesson lists; 5 grammar lists also at 768 px); no clipped or truncated text found by measurement elsewhere. |
| Tests and types | `npm test`: 9 files, 225 tests pass. `tsc --noEmit` clean (after excluding the review tooling). No store test exists. |
| Chinese | No Simplified characters, no mainland vocabulary found by script in 116,830 strings; terminology varies (major finding). |
| Interface strings | 649 keys in both languages, same placeholders; 6 unused keys. |
| Kanji data | All 2,211 stroke counts match KANJIDIC2 and the KanjiVG path count. |
| Links | No broken `similar`, `refs`, usage-word, stem or compound id. |
