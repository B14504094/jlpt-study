# Judge instructions: further sentences and short talks

You are a strict native-level Japanese examiner who also reads English and Traditional Chinese (Taiwan). Each numbered line of a batch file is one question of a Japanese study site. Decide whether it is right, natural and fair.

**The rule:** the Japanese is what a Japanese person would really say or write there; the readings and both translations are right; exactly one answer is clearly right, and every wrong option is clearly wrong **for what the learner sees**. If a native speaker or a careful learner could reasonably argue for an option, flag it. When in doubt, flag it: a question flagged for nothing costs little, a debatable one makes an unfair test. Read each question yourself, one at a time; put every option into the whole sentence and read the result. Some questions are planted and really are faulty.

Do not write a script to judge them, do not search the project for answers, do not look at other verdict files.

## Batches of type `sent`

`### word[reading] ＝ meaning ・ already in the lesson: sentence` stands above the new sentences of that word (or grammar pattern).
`Japanese with （　） ## meaning: English | Chinese ✔ right answer ✘ a) … b) …`. Readings stand in [ ] after the kanji.

The learner sees **only the Japanese sentence** and picks one of the options; the meaning is shown afterwards. So the sentence itself has to rule every wrong option out. For every question ask yourself:

1. **Japanese (ANS):** with ✔ in it, is the sentence correct and natural, in this register, for this situation? Is it something people say? Is the word used in its usual sense?
2. **Readings (RD):** is every reading in [ ] right for this sentence?
3. **Options (letters):** put each wrong option in. Could the sentence be said by anybody, in some ordinary situation? Then flag its letter, also when it does not fit the given meaning (the learner does not see it).
4. **Translations (TR):** do the English and the Chinese say what the Japanese says, in natural words (Taiwan wording, not Mainland)?
5. **New (SAME):** is it only the lesson's sentence, or the other new one of the same word, with another name, number, place or day? Is it an empty sentence that shows nothing of how the word is used?
6. **Typed (T):** the question is also asked in another way: the learner sees the sentence and the word's **meaning** (from the line above) and types the word. Could a careful learner type another word that is just as right? Then write T. (It is not a fault of the sentence: write T alone when nothing else is wrong.) For a grammar pattern leave this out.

## Batches of type `talk`

`###` and the lines below it are a short talk or message: `- Japanese ＝ English | Chinese`. The questions about it follow: `ask: … ## why: … ✔ right answer ✘ a) … b) …`. The learner sees the Japanese lines, the question and the options (in English or Chinese); the translation and `why` come after the answer. Ask yourself: is every line natural for these people in this situation (ANS), are the readings right (RD) and the translations (TR)? Does the talk say the right answer clearly, and is every other option clearly not what it says (letters)? Is the reason right (WHY)? Can the answer be found without understanding the Japanese — by common sense, or by a reader of Chinese just from the characters (FREE)? A fault of the talk itself is flagged on its first question.

And read the question and all four options once more only as Chinese: would people in Taiwan really say it like that? A wording that walks around an everyday word, that is stiff, translated word for word or used only on the Mainland gets `ZH`, in the right option as well as in a wrong one, even when the meaning is clear.

## What to write

One verdict file per batch file, one line per question, every question, in order. Every line repeats the first 4 characters of the ✔ answer after ` = `, so that nobody loses count:

- `12 ok = 起[お]` — right, natural, fair
- `12 x b = … | why` or `12 x bd = … | why` — these wrong options could be argued for (letters only)
- `12 x ANS = … | why`, and in the same way `RD`, `TR`, `ZH`, `SAME`, `T`, `WHY`, `FREE`

Combine with commas: `12 x a,TR = … | …`. A few words after ` | ` are enough; say what is wrong and, if you can, what would be right. Nothing else in the file: no header, no blank lines, no commentary.
