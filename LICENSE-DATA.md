# Licence of the study content

Everything in `content/` and `src/data/` (vocabulary, kanji, grammar points,
the conjugation reference, the topic pages, example sentences, translations,
exercises, reading passages, listening scripts and the test guide) is licensed
under **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**:
<https://creativecommons.org/licenses/by-sa/4.0/>

The one exception is the stroke order data (`src/data/strokes/`), which is
derived from KanjiVG and stays under **CC BY-SA 3.0**:
<https://creativecommons.org/licenses/by-sa/3.0/>

You may copy, redistribute and adapt it, including commercially, as long as
you give credit, link to the licence, say what you changed, and share your
version under the same licence.

## Sources and attribution

**JMdict.** Readings, parts of speech and English glosses of the vocabulary
come from the JMdict dictionary file, via
[jmdict-simplified](https://github.com/scriptin/jmdict-simplified). JMdict is
the property of the
[Electronic Dictionary Research and Development Group](https://www.edrdg.org/)
(EDRDG) and is used in conformance with the Group's
[licence](https://www.edrdg.org/edrdg/licence.html) (CC BY-SA 4.0). The
vocabulary files here are derived from it and are therefore shared under the
same licence. The JMdict version used is recorded in
`content/vocab/sources.json`. Changes: only the words of the JLPT level lists
were kept; fields were reduced to reading, part of speech and English glosses
(some glosses and labels corrected or shortened), and Traditional Chinese meanings and
example sentences were added.

**KANJIDIC2.** Kanji readings (on and kun), English meanings, stroke counts
and radicals come from the KANJIDIC2 file, via
[jmdict-simplified](https://github.com/scriptin/jmdict-simplified). KANJIDIC2
is the property of the EDRDG and is used in conformance with the Group's
[licence](https://www.edrdg.org/edrdg/licence.html) (CC BY-SA 4.0). The kanji
files are derived from it and shared under the same licence. The version used
is recorded in `content/kanji/sources.json`. Changes: only the kanji of the JLPT
level lists were kept, some readings and meanings were trimmed or corrected,
and Traditional Chinese meanings, Taiwan forms and notes were added.

**OpenCC.** The Taiwan forms of the kanji (気 → 氣) are checked against the
Japanese shinjitai → Taiwan conversion table of
[OpenCC](https://github.com/BYVoid/OpenCC) (© Carbo Kuo and contributors,
[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)), through the
[opencc-js](https://github.com/nk2028/opencc-js) package. It is used when the
data is built (the kanji tags for readers of Chinese and the words that mean
the same in Chinese); no part of the table is copied into the app.

**KanjiVG.** Stroke order of kana and kanji comes from
[KanjiVG](https://kanjivg.tagaini.net/), © Ulrich Apel, licensed under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The stroke
path files in `src/data/strokes/` keep only the path data of each stroke, in
writing order; they are shared under CC BY-SA 3.0. The release used is
recorded in `content/kanji/sources.json`.

**Kanji level lists.** Which kanji belong to which level follows the JLPT
kanji lists compiled by Jonathan Waller at tanos.co.uk (Creative Commons BY),
as included in the `jlpt_new` field of
[davidluzgouveia/kanji-data](https://github.com/davidluzgouveia/kanji-data)
(MIT licence). The lists are stored in `content/kanji/levels.json`.

**The JLPT.** Facts about the test (sections, timing, scoring scales, pass
marks and item types) are taken from the official site,
[jlpt.jp](https://www.jlpt.jp/), and each fact links to the page it comes
from. No test questions are reproduced; all practice and mock-test items were
written for this project.

**Word lists.** Which words belong to which level follows
[Open Anki JLPT Decks](https://github.com/jamsinclair/open-anki-jlpt-decks)
by Jamie Sinclair (MIT licence, © 2020 Jamie Sinclair), which are based on the
JLPT vocabulary lists compiled by Jonathan Waller at tanos.co.uk (Creative
Commons BY).

**Original material.** The Traditional Chinese meanings, all example sentences
and their translations, the grammar and topic explanations, the kanji notes,
the exercises, the reading passages, the listening scripts and the test
strategies were written for this project. They are not taken from
textbooks or other websites.

## About the level lists

The JLPT has published no official vocabulary or grammar lists since the test
was revised in 2010. Levels here follow widely used community lists.
