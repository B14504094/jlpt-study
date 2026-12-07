
## What to check: word-formation items (語形成)

Each item shows a sentence in which a prefix or suffix of one word is replaced by a blank, with four affixes to choose from. `content/word-formation/affixes.json` lists the affixes; read it for reference only.

- The word (`word`, `reading`) exists, is read as given (check sound changes and rendaku of the affix: 不〜 ふ／ぶ, 〜中 ちゅう／じゅう, 〜風 ふう, 大〜 だい／おお and so on), and `affixReading` is the reading of the affix inside this word.
- Exactly one option is correct. For each of the three wrong affixes, ask whether affix + stem (or stem + affix) is a word a native speaker would accept in this sentence (for example 再開発／未開発, 不安定／非安定). Look each candidate up. If one is acceptable, that is critical.
- `answer` is the 0-based index of the right affix.
- The sentence is natural N2-level Japanese, contains the word once, has correct furigana in context, and makes the word the obvious fit.
- `translation` says what the sentence says. `explain` is right about what the affix adds and about why the others do not fit.
- Chinese (zh-Hant): natural written Taiwan Mandarin, Traditional characters, Taiwan vocabulary. English: natural and correct.
