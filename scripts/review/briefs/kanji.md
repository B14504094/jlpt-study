
## What to check: kanji entries and false-friend notes

Your file has `kanji` (entries from the built kanji data of the level) and `falseFriends` (Japanese words whose characters mean something else in Chinese). The source to edit is `content/kanji/<level>/notes.json` for readings, meanings, Taiwan form and notes. Stroke counts and stroke-order data were already checked by script against KANJIDIC2 and KanjiVG. Check every entry completely.

Kanji
- `on` and `kun`: these are real readings of the character, written correctly (okurigana after the dot, as in あ.げる), and they are the readings a learner of this level needs. A reading that does not exist is critical; an important common reading that is missing is major; rare extra readings are minor. Look each character up.
- `meanings.en` and `meanings.zhHant`: the core meanings in Japanese use. The Chinese gives the meaning in Chinese words; where the Japanese meaning differs from the meaning of the same character in Chinese, the entry should not suggest they are the same.
- `tw` (if present): the Traditional form used in Taiwan that corresponds to this Japanese character (価→價, 図→圖, 広→廣, 駅→驛／站 is a meaning, not a form). A wrong form is major.
- `note` (if present): what it says about shape differences between the Japanese and the Taiwan form, about meaning differences, and about the example words is true. Example words in the note exist, are read as written, and mean what the note says. The Chinese text is natural Taiwan Mandarin; the English is natural.
- `compounds`: these are words from the site's list that contain the character, shown as word（reading）: the reading shown must be right.

False friends
- `ja` with its reading, `meaning`: the Japanese meaning is right.
- `note`: what the same characters mean in Chinese (as used in Taiwan) is stated correctly. A claim such as "in Chinese these characters mean X" must be true for Taiwan Mandarin; if the word does not exist in Chinese at all, the note should say so and not invent a meaning.
