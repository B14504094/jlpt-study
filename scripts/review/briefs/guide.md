
## What to check: the JLPT guide, the mock exam layout and the kana foundations

Files to read in full:
- `content/guide/guide.json` (the JLPT guide shown at `#/guide/<level>`: what each level's test contains, timing, scoring, pass marks, item types, study advice)
- `src/pages/Guide.tsx` and `src/lib/mock.ts` (how the guide is shown, and how a mock exam is put together: sections, number of items of each type, time limits, scoring and pass rule)
- `content/foundations/kana.json`, `src/lib/kanaChart.ts`, `src/lib/kana.ts` (kana tables, romaji, notes for beginners)
- The guide and mock strings in `src/i18n/en.json` and `src/i18n/zh-Hant.json` (keys starting with `guide.`, `mock.`, `kana.`, `learn.`)

Reference material (official JLPT pages and item-composition sheets saved from jlpt.jp, data only): `raw/jlpt-official/` (`wb_e_guideline_testsections.html`, `wb_e_guideline_results.html`, `wb_e_about_levelsummary.html`, `wb_e_about_points.html`, `wb_e_faq_index.html`, and the PDFs `n1_e_revised.pdf` … `n5_e_revised.pdf`). Read the HTML with grep or a small script that strips tags; read the PDFs with the Read tool.

Check
- Every fact about the real test: sections and their names in Japanese, time per section for each level, scoring sections and ranges (0–60 per section, total 0–180; N4 and N5 have two scoring sections of 0–120 and 0–60), overall pass marks (N1 100, N2 90, N3 95, N4 90, N5 80) and sectional pass marks (19 of 60, or 38 of 120 for the combined N4/N5 section), item types (大問) of each section and level and what each one tests. Compare each number and name with the official material; a wrong number, time or name is critical.
- Whether the mock exam in `src/lib/mock.ts` matches what the guide says and what the official composition says for each level (item types present, rough number of items, time limits), and whether the pass rule applied is the real one (overall mark and every sectional minimum). The site may simplify; a simplification that the guide does not mention and that would mislead a learner is major.
- Statements about how results are calculated: the real test uses scaled scores, so a site that reports a raw percentage as "your JLPT score" without saying it is an estimate is major.
- Kana: every kana, its romaji (the site's romanisation should be consistent Hepburn: し shi, ち chi, つ tsu, ふ fu, じ ji, を o/wo, ん n), dakuten and handakuten rows, yōon (きゃ…), small っ and long vowels, and the beginner notes. A wrong kana or romaji is critical.
- Japanese terms and example text: readings and furigana are right.
- Chinese (zh-Hant) is natural Taiwan Mandarin with Taiwan terms (日本語能力試驗, 言語知識（文字・語彙・文法）, 讀解, 聽解 as section names are fine as proper names); English is natural; both say the same thing.
- Study advice is sensible and not misleading. No claim that the site is official or endorsed.
