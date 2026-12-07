
## What to check: checkpoint test items

These items are used by the level's checkpoint test and by its mock exam. Read every item, every option and every explanation.

- `paraphrase`: a sentence and four candidates. Exactly one candidate means nearly the same. If a second candidate is also close enough to be accepted, or the keyed one changes the meaning, that is critical.
- `passages`: short texts with questions. The text is natural, correct Japanese with correct furigana. Each question can be answered from the text, the keyed option is right, and no other option can be defended. The translation says what the text says.
- `usage` (用法): one word and four sentences containing it. Exactly one sentence uses the word correctly. Check all four: if a "wrong" sentence is in fact acceptable Japanese, or the keyed sentence is unnatural, that is critical. The wrong sentences should be wrong because of the word itself. The word referred to by `word` can be looked up with the lookup tool or in `src/data/vocab/`.
- `explain`: the reason given is right, and what it says about the wrong options is right.
- `answer` is a 0-based index into `options`.
- All sentences: natural Japanese, one politeness level, correct furigana in context, suitable for the level.
- Chinese (zh-Hant): natural written Taiwan Mandarin, Traditional characters, Taiwan vocabulary, full-width punctuation. English: natural and correct. Both say the same thing.
