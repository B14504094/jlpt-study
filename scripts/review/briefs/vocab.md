
## What to check: vocabulary entries

Your file is a list of entries taken from the built word list of the level. `file` is the source file to edit for that entry. Check every entry completely.

- `word`, `reading`, `alt`: the reading is the usual one for this word at this level; the kana and kanji spellings are right; `alt` spellings are real variants of the same word.
- `pos`, `verbGroup`, `adjType`: part of speech is right (noun, する noun, い-adjective, な-adjective, adverb, transitive or intransitive verb). The verb group is right: watch group-1 verbs that end in いる／える (帰る, 切る, 走る, 入る, 知る, 要る, 減る, 滑る, 喋る, 蹴る, 焦る, 握る, 混じる, 限る…), する compounds and 来る. The adjective type is right: きれい, 嫌い, 有名 are な-adjectives.
- `meanings.en` and `meanings.zhHant`: they give the main sense(s) of the word at this level, both languages agree, and a verb's meaning shows whether it is transitive or intransitive (開く "to open (by itself)" vs 開ける "to open (something)"). The Chinese is what a Taiwanese speaker would say (Taiwan vocabulary, Traditional characters), and is not just the same kanji copied when the Chinese word means something else (false friends: 勉強, 丈夫, 大丈夫, 手紙, 新聞, 床, 湯, 娘, 走る, 怪我…).
- `example.ja`, `example.furigana`: the sentence is natural Japanese, keeps one politeness level, uses this word in the sense given, and suits the level (no clearly harder words or grammar than the level, unless needed). The furigana text is the same sentence as `ja` and every reading is right in context. `example.target` is the form of the word that appears in the sentence.
- `example.en`, `example.zh`: the translations say what the sentence says; the Chinese is natural Taiwan Mandarin.
- `tags` (if present): a tag such as a topic or a part-of-speech hint fits the word.
