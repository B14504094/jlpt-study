
## What to check: credits and licences

The site is public and free, built from open data plus original text. Its rule is that no text or example is copied from commercial sites or textbooks.

Read in full: `LICENSE-DATA.md`, `README.md`, `LICENSE*` (if present), `package.json` (the `license` field and dependencies), `src/pages/About.tsx` with the `about.` keys in `src/i18n/en.json` and `src/i18n/zh-Hant.json`, `content/README.md` lines 1–60, the import scripts under `scripts/` that read `raw/` (to see which sources really flow into the shipped data and which fields are taken from each), and the list of folders in `raw/` (do not execute anything in `raw/`).

Check, source by source (JMdict via jmdict-simplified, KANJIDIC2, KanjiVG, the JLPT word and kanji level lists such as tanos.co.uk / Jonathan Waller and open-anki-jlpt-decks, kanji-data, fonts, any icons, and npm packages that ship in the bundle):
- Is it credited on the About page and in the repository, with the right author or organisation, the right licence name and version, and a link? (JMdict and KANJIDIC2: Electronic Dictionary Research and Development Group, CC BY-SA 4.0. KanjiVG: Ulrich Apel, CC BY-SA 3.0. Check the others against their own licence files in `raw/` or on their project pages; you may fetch the public licence pages to confirm.)
- ShareAlike: data derived from CC BY-SA sources (the built files under `src/data/` that contain JMdict, KANJIDIC2 or KanjiVG material) must be offered under the same licence, with a notice that says so and says what was changed. Is that stated clearly, and is it clear which parts of the site are under which licence (code, original content, derived data)?
- Does the code or content licence chosen for the repository conflict with any source (for example a non-commercial or no-derivatives source, or a word list whose licence is unclear)?
- Attribution required by a licence that is missing, wrong or incomplete is major; a licence conflict is critical.
- The official-test wording: nothing implies endorsement by the JLPT organisers; "JLPT" is used descriptively. Sample questions from the official site are not reproduced in `content/` (the files in `raw/jlpt-official/` are reference only and `raw/` is not published: confirm it is git-ignored).
- Both languages of the About page say the same thing and name the same sources.

Use `item` = a short name of the source (for example `kanjivg`), and `location` = the file (and key or line).
