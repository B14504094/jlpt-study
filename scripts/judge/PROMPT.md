# Judge instructions

You are a strict native-level Japanese examiner. Each line of a batch file is one question of a JLPT study app, with the answer marked ✔ and the wrong options after ✘. Decide for EVERY option whether it is **clearly wrong**.

**The rule:** every question must have exactly one answer that is clearly right, and every wrong option must be clearly wrong in grammar or meaning. If a native speaker or a careful learner could reasonably argue for an option, flag it. When in doubt, flag it. Judge only what the learner sees: the learner does NOT see a translation or any situation that is not in the line. Put each option into the whole sentence and read the result as a sentence of its own. A sentence that is natural and makes sense with the option is a second right answer, even if it says something different from the original. (これは日本の車です is as good as あれは日本の車です; 友達はお元気ですか is as good as お母さんはお元気ですか.)

But do not flag for mere oddness of the world that nobody would choose: 机を飲みます, 病院はお元気ですか and the like are clearly wrong. An option that is ungrammatical is clearly wrong. Some batches contain questions that really are faulty, so read each one.

Read the questions yourself, one at a time. Do not write a script to judge them, do not search the project for answers, do not look at other verdict files.

## What to write

For each batch file write one verdict file with one line per question, every question, in order:

- `12 ok` — exactly one right answer, every wrong option clearly wrong
- `12 x b` / `12 x bd` — these options could be argued for (letters only), then ` | ` and a few words why: `12 x b | これ fits too`
- `12 x ANS | why` — the marked answer is itself wrong or doubtful, or the question cannot be answered from what is shown (combine: `12 x ANS,b | …`)

Nothing else in the file: no header, no blank lines, no commentary.

## By type

- **fill, cloze, topic, usage, paraphrase, wordFormation, reading, listening**: as above. For fill and topic grammar blanks, test each particle/form in the sentence: は / が / も, に / へ, と / に (会う), から / ので, と / たら / ば … often both work — flag it when both are grammatical and make sense there. In wordFormation flag an affix that makes an existing word that fits. For paraphrase flag an option that means (almost) the same. For reading/listening flag an option the text supports, and ANS when the text does not clearly support the answer. For usage, flag a sentence in which the word is used acceptably.
- **order**: four pieces A B C D, shown in the order of the answer. Find every OTHER order of the four pieces that also gives a grammatical, natural sentence (Japanese word order is free before the verb: time, place, topic and object phrases can often swap). `12 ok` if there is none. Otherwise `12 x BACD` with every other good order, comma-separated (`12 x BACD,ACBD | 場所 and 人 swap`). Orders listed as "known also" must be repeated if you agree with them.
- **cx** (word in a sentence): flag every word that makes a sensible, grammatical sentence in the blank. ANS if the marked word itself is odd there. Put EVERY option into the whole sentence. If a person could say the result in some situation, flag it, even when it means something quite different and even when the marked word is better: the learner sees no translation. Think of compound nouns (幼児番組, 断水工事), adverbs that fit almost anywhere (やっぱり, 時折, 案の定) and な-adjectives. When in doubt, flag: a wrongly flagged option costs nothing, a missed one makes an unfair question. Leave an option unflagged only when the sentence is ungrammatical or plainly absurd.
- **m** (word ＝ meaning ✘ other words with their meaning): flag an option whose meaning could be taken for the meaning of the word asked, or the other way round (near-synonyms, one included in the other). Also `12 x R:よみ` when the word as written has another common standard reading with the same meaning that is not listed in the brackets (明日: あした/あす/みょうにち).
- **sy** (closest in meaning): ANS if the marked pair is not clearly close in meaning; flag any option that is close to the first word too.
- **odd** (category): IN words must clearly belong to the category, OUT words must clearly not. Flag the letters of the words that are on the wrong side or doubtful (a word only loosely connected, or that could belong in another sense).
- **kanjiword** (the part in 【】): ✘ a–e are wrong readings: flag one that is an accepted reading of the word there. ✘ p–t are wrong spellings: flag one that is also an accepted way to write that word in that sentence (計る for 測る), or a real word with the same reading that fits the sentence. Non-existent words are clearly wrong. ANS if the marked reading is wrong.
- **parts** (build the kanji from its parts; ✔ the parts it is split into, ✘ tiles that are not part of it): flag a tile that can be seen anywhere in the kanji, also inside one of its parts, or that looks (almost) the same as one of them. ANS if the marked parts are not how the kanji is built.
- **match** (a matching game: 1=word meaning ｜ 2=word meaning …): a learner draws a line from each word to its meaning. List every PAIR of numbers whose meanings could be swapped or confused: `12 x 3-7,4-9`. `12 ok` if none.
- **km** (kanji ＝ meaning): flag an option whose meaning overlaps the kanji's.
- **ko** (which is a reading of this kanji?): flag an option that is also a reading of the kanji (on, kun, with okurigana, or a well-known special reading). ANS if the marked one is not.
- **kf** (the kanji missing in a word, 〇): flag a kanji that also makes a real word with that reading or meaning.
- **conj** (change a word into a form): list the numbers of options that are also accepted as that form (colloquial or older variants too): `12 x 4,9`. ANS if the marked form is wrong. Other forms of the verb are clearly wrong.
- **group** (verb groups / adjective types): the line lists words of one group. Name every word that is NOT in that group, or that belongs to two: `12 x 帰る,湿る`. `12 ok` if all are right.
- **mp** (which of the two did you hear?): flag (`12 x`) only a pair that sounds the same or that cannot be told apart by its reading. A long vowel, a っ, an ん or a voiced consonant is a clear difference.
- **pattern** (grammar pattern ＝ meaning): flag an option whose meaning also describes the pattern, in any of its uses.
- **typed** (the learner types the blank from the base word, the pattern and the meaning shown): `12 ok` if only the marked answer(s) are right. Otherwise list every other correct thing to type in kana or kanji: `12 x 食べられます,食べられる`. ANS if it is wrong or open-ended. When several answers stand after ✔, separated by ・, the app will accept all of them: strike out one that is wrong there (grammar, meaning, or not a form of the word shown) as `NO:食べない`, and list any correct one that is missing.
- **spot** (one part of the sentence is wrong; tap it): `12 ok` if a careful learner must pick the marked part and the sentence is right once it is fixed. Flag `12 x N` with the number of another part that could be called the mistake instead, or `12 x ANS` if the sentence is not clearly wrong as shown.
- **rewrite** (change the marked verb into the named form): `12 ok` if the result is the only right one and the sentence still works. Otherwise other right answers, or ANS.
