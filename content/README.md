# Content authoring guide

Everything a learner reads is authored here and then built into `src/data/`.
Run all commands from the repository root.

```
content/
  vocab/<level>/base.json        imported word list (ids are frozen, never edit by hand)
  vocab/<level>/todo/batch-NN.json   exported batches waiting for translation
  vocab/<level>/done/batch-NN.json   authored batches (source of truth)
  vocab/overrides.json           fixes for odd rows in the source word lists
  grammar/<level>/outline.json   the list of grammar points (id, lesson, pattern)
  grammar/<level>/lessons.json   lesson titles
  grammar/<level>/lesson-NN.json authored grammar points (source of truth)
  checkpoint/<level>.json        paraphrase questions and reading passages
  conjugation/reference.json     text of the Verb conjugation page (all levels)
```

## Getting the sources (only needed for `data:import`)

`raw/` is not committed. Put the files here:

- `raw/open-anki-jlpt-decks/n5.csv … n1.csv` from <https://github.com/jamsinclair/open-anki-jlpt-decks> (`src/`)
- `raw/jmdict/jmdict-eng-<version>.json` from the latest release of <https://github.com/scriptin/jmdict-simplified> (`jmdict-eng-*.json.zip`, unzipped)

## Workflow for one level

1. `npm run data:import -- n4` builds `content/vocab/n4/base.json` (word, reading, part of speech, English glosses from JMdict). Fix anything listed under "needs attention" in `content/vocab/overrides.json` and re-run.
   The import also writes `verbGroup` (1 = 五段, 2 = 一段, 3 = する / 来る) on every verb and `adjType` (`i` / `na`) on every adjective, from the part of speech. After correcting a part of speech by hand, run `npm run data:class -- n4` to re-derive them; validation fails when a verb or adjective lacks its field.
2. `npm run data:export -- n4` writes `todo/batch-NN.json` (60 words each).
3. For each batch, write `done/batch-NN.json` following "Vocabulary batches" below, then run
   `npm run data:check -- vocab content/vocab/n4/done/batch-NN.json` until it prints ✓.
4. Write `content/grammar/n4/outline.json` and `lessons.json`, then each `lesson-NN.json` following "Grammar lessons" below; check with
   `npm run data:check -- grammar content/grammar/n4/lesson-NN.json`.
5. Write `content/checkpoint/n4.json`; check with `npm run data:check -- checkpoint content/checkpoint/n4.json`.
6. Add the new grammar points that use a conjugated form to that form's `grammar` list in `content/conjugation/reference.json` (see "Conjugation reference" below).
7. **Kanji.** `npm run data:kanji -- n4` writes `content/kanji/n4/base.json` from KANJIDIC2; `npm run data:strokes` writes the
   stroke files for every level that has a base file. Write `content/kanji/n4/notes.json` (see "Kanji" below); check with
   `npm run data:check -- kanji content/kanji/n4/notes.json`.
8. **Topics.** For every topic whose `levels` in `content/topics/index.json` include N4, write `content/topics/<topic>/n4.json`
   (see "Topics" below); check each with `npm run data:check -- topic <file>`. At N2 and N1 this includes `yojijukugo`.
9. **Reading and listening.** Write passages and cloze texts for every reading format of the level and scripts for every
   listening format (the formats per level are in the coverage table); check with `data:check -- reading|cloze|listening`.
10. **Mock exam.** The mock draws on everything above; from N4 on it also needs `usage` items (N4–N1, in the checkpoint
    file) and at N2 `wordFormation` items (see "Word formation" below). `npm run coverage` shows whether every item type
    has questions.
11. **Study path.** Write `content/path/n4.json`: stages of steps that go through every lesson, topic, reading and
    listening format, the guide, the mock and the checkpoint (see "Study path" below).
12. `npm run data:merge -- n4` builds `src/data/…`. Add `"N4"` to `content/levels.json`, then run `npm run check`
    (validate, coverage, test, build) and `npm run e2e`.

## Rules for all text

- **Original writing only.** Never copy sentences, explanations or examples from textbooks, Bunpro, JLPT Sensei, Tae Kim, Tatoeba or any other source. Write every sentence yourself.
- **Traditional Chinese = Taiwan usage (zh-Hant-TW).** Use Taiwan vocabulary (計程車, 腳踏車, 公車, 捷運, 便利商店, 馬鈴薯, 番茄, 影片, 電腦, 網路, 簡訊, 原子筆, 冷氣, 洗手間/廁所, 早安). Never Simplified characters, never Japanese kanji forms (学, 気, 駅, 楽, 広, 図 … are wrong in Chinese text; write 學, 氣, 站, 樂, 廣, 圖).
- In Chinese **explanations** every Japanese word or pattern must be inside 「 」 (e.g. 「は」是主題助詞). The checker rejects kana outside 「 」. Chinese **meanings and translations** of words/sentences contain no Japanese at all.
- English: plain, friendly, learner-oriented.
- Example sentences: natural, everyday Japanese a native speaker would say; polite style (です／ます) unless the grammar point is about plain style. Use vocabulary and grammar from the same level or easier whenever possible. Keep N5 sentences short (roughly 8–25 characters).
- Do not put spaces inside Japanese sentences. Use Japanese punctuation 。、？！ and end every sentence with 。？or ！.

## Furigana markup

`furigana` repeats the sentence with a reading on **every** kanji run: `{漢字|かんじ}`.

```
ja:        毎朝、七時に起きます。
furigana:  {毎朝|まいあさ}、{七時|しちじ}に{起|お}きます。
```

- Removing the markup must give back `ja` exactly.
- Readings are hiragana (katakana only for words normally read that way). Okurigana stays outside: `{食|た}べます`, not `{食べ|たべ}ます`.
- Group a compound when its reading cannot be split by kanji (`{今日|きょう}`, `{大人|おとな}`, `{一人|ひとり}`, `{二十歳|はたち}`); otherwise per word (`{図書館|としょかん}`).
- Numbers written with digits need no furigana, but a kanji counter after them does: `3{時|じ}`. Mind the sound changes: `{一本|いっぽん}`, `{三本|さんぼん}`, `{六時|ろくじ}`, `{四時|よじ}`, `{九時|くじ}`, `{七時|しちじ}`, `{一日|ついたち}` (date) / `{一日|いちにち}` (duration), `{二十日|はつか}`.
- The reading must be the one actually used in that sentence (`{人|ひと}` vs `{日本人|にほんじん}`, `{何|なに}` vs `{何|なん}`).

## Vocabulary batches

Input: `content/vocab/<level>/todo/batch-NN.json`, an array of

```json
{ "id": "n5-v-0301", "word": "死ぬ", "reading": "しぬ", "pos": ["v5", "vi"], "en": ["to die", "to pass away"], "hint": "to die" }
```

`en` are the English glosses (from JMdict); `hint` is the meaning given in the JLPT word list and tells you which sense is intended. `alt` lists other written forms. A word shown as `〜円` or `お〜` is a suffix/prefix/counter.

Output: `content/vocab/<level>/done/batch-NN.json`, an array with one entry per input word, same order:

```json
{
  "id": "n5-v-0301",
  "zh": ["死", "去世"],
  "ex": {
    "ja": "去年、犬が死にました。",
    "furigana": "{去年|きょねん}、{犬|いぬ}が{死|し}にました。",
    "target": "死にました",
    "en": "Our dog died last year.",
    "zh": "去年我們家的狗死了。"
  },
  "tags": ["daily"],
  "freq": 2
}
```

- `zh`: 1–3 short dictionary-style Traditional Chinese meanings that match the intended sense(s) in `en`/`hint`. For verbs do not add 「去／來」 unless needed; for counters and affixes describe them briefly (e.g. `"（計算扁平物的量詞）張、片"`). No Japanese, no romanisation.
- `ex.ja`: one original sentence that contains the word (inflected forms are fine). For suffixes/counters use it attached to another word (`百円`, `三枚`). Avoid kanji compounds far above the level.
- `ex.target`: the word **exactly as it appears in the sentence**, including its inflection ending (`死にました`, `高くない`, `勉強します`, `円`). It must be a substring of `ex.ja`.
- `ex.en`, `ex.zh`: natural translations of the sentence (not word-for-word).
- `tags`: 1–3 of
  `basic greetings question people family body health food home clothing school work travel transport places nature weather animals time numbers colors shopping hobbies communication feelings daily describing position technology society culture abstract`
  (`basic` = function words such as これ, そして, particles, counters; `daily` = everyday actions and objects; `describing` = adjectives/adverbs of quality or degree; `position` = location and direction words.)
- `freq`: how early a learner needs the word. `1` = core survival words met in the first weeks (私, 行く, 水, 大きい, 今日, numbers 1–10 …), about a third of a level; `2` = common everyday words; `3` = the remaining, less frequent or more specialised words of the level.
- `en` (optional): add **only** when the given English glosses are wrong or misleading for the JLPT sense; give 1–4 short glosses in the same dictionary style. Otherwise leave it out.
- `note` (optional): anything a maintainer should know (e.g. "list reading looks wrong").

Check: `npm run data:check -- vocab content/vocab/<level>/done/batch-NN.json`

## Grammar lessons

`content/grammar/<level>/outline.json` fixes each point's `id`, `lesson` and exact `pattern` text. A lesson file `lesson-NN.json` is an array of the lesson's points in outline order:

```json
{
  "id": "n5-g-041",
  "level": "N5",
  "lesson": 7,
  "pattern": "〜てもいい",
  "formation": "Vて形 + もいい（です）",
  "meaning": { "en": "may; it is all right to …", "zhHant": "可以…；…也沒關係" },
  "explanation": {
    "en": "Attach もいい to the て-form of a verb to give or ask for permission. …",
    "zhHant": "動詞「て」形加上「もいい」，表示許可或徵求同意。…"
  },
  "notes": {
    "en": "Nuance, formality, and common mistakes. …",
    "zhHant": "語感、禮貌程度與常見錯誤。…"
  },
  "keys": ["て(も)?いい", "で(も)?いい"],
  "examples": [
    { "ja": "…", "furigana": "…", "en": "…", "zhHant": "…" }
  ],
  "similar": ["n5-g-042", "n5-g-045"],
  "fill": [
    {
      "kind": "form",
      "ja": "ここで写真を（　）もいいですか。",
      "furigana": "ここで{写真|しゃしん}を（　）もいいですか。",
      "options": ["{撮|と}って", "{撮|と}る", "{撮|と}り", "{撮|と}った"],
      "answer": 0,
      "en": "May I take a photo here?",
      "zhHant": "可以在這裡拍照嗎？"
    }
  ],
  "order": [
    {
      "prefix": "この",
      "pieces": ["{部屋|へや}で", "{昼|ひる}ご{飯|はん}を", "{食|た}べても", "いい"],
      "suffix": "ですか。",
      "en": "May I eat lunch in this room?",
      "zhHant": "可以在這個房間吃午餐嗎？"
    }
  ]
}
```

Field rules:

- `formation` (接続): how to build it, using labels such as N, V辞書形, Vます形, Vて形, Vた形, Vない形, い形容詞, な形容詞, 普通形.
- `meaning`: a short gloss in each language.
- `explanation`: 2–4 sentences for a learner: what it expresses, how to form it, when to use it. English explains in English; Chinese explains in Traditional Chinese with Japanese inside 「 」.
- `notes`: nuance, formality level, and typical mistakes (think about what trips up Chinese speakers and English speakers; contrast with easily confused points). 1–3 sentences.
- `keys`: one or more regular expressions; **every** example sentence must match at least one. Keep them simple (`"てください|でください"`). They are also used to highlight the pattern in examples, so match the pattern itself, not the whole sentence.
- `examples`: 4 original sentences (minimum 3) showing varied use: different words, at least one question or negative where it makes sense. Fields `ja`, `furigana`, `en`, `zhHant`.
- `similar`: ids (from any outline of this level or easier) of points that are easy to confuse or closely related. May be empty.
- `fill`: 2–3 multiple-choice blanks. The sentence contains exactly one `（　）` (full-width brackets around one full-width space). `kind` is `"particle"` when the blank is a particle, otherwise `"form"`. Give 4 `options` (furigana markup allowed), exactly one of which is correct **and all the others clearly wrong** in that sentence; put the correct one at varying positions and set `answer` to its index (0–3). `en`/`zhHant` translate the completed sentence.
- `order`: 1–2 JLPT ★-style sentences. `pieces` are exactly four chunks **in the correct order**; `prefix` and `suffix` are the fixed text before/after (at least one must be non-empty; sentence punctuation goes in the suffix, never in a piece). Design the pieces so that **only this one order is grammatical** — split inside phrases (noun｜particle, modifier｜noun, て-form｜helping verb) rather than between freely movable phrases like time and place. All are furigana markup. A particle ends a piece or stands alone (`先生は`, `の`; never `の先生`), and a verb keeps its ending (`行きます`, never `行き` / `ます`); only the pattern of the point itself may begin with a particle (`に限ります`). Only one order may be possible.

Check: `npm run data:check -- grammar content/grammar/<level>/lesson-NN.json`

## Checkpoint file

`content/checkpoint/<level>.json`:

```json
{
  "level": "N5",
  "paraphrase": [
    {
      "id": "n5-p-001",
      "ja": "…", "furigana": "…",
      "options": ["…", "…", "…", "…"],
      "answer": 2,
      "explain": { "en": "…", "zhHant": "…" },
      "refs": ["n5-v-0123", "n5-g-041"]
    }
  ],
  "passages": [
    {
      "id": "n5-r-001",
      "title": { "en": "…", "zhHant": "…" },
      "paragraphs": ["{furigana|ふりがな} markup …"],
      "translation": { "en": "…", "zhHant": "…" },
      "questions": [
        { "q": "…", "options": ["…", "…", "…", "…"], "answer": 1, "explain": { "en": "…", "zhHant": "…" } }
      ],
      "refs": ["n5-g-061"]
    }
  ]
}
```

- `paraphrase` (at least 12): a sentence and four candidate sentences; exactly one has nearly the same meaning.
- `passages` (at least 3): short original texts with 2–3 questions each. `refs` list the vocabulary/grammar ids a learner should review if they miss the question.
- `usage` (用法, N4–N1, at least 12): one word of the level and four sentences that all contain it; exactly one uses it
  correctly. Used by the checkpoint ("Usage" section) and by the mock exam.

  ```json
  {
    "id": "n4-u-001",
    "word": "n4-v-0123",
    "options": ["…sentence in furigana markup…", "…", "…", "…"],
    "answer": 2,
    "translation": { "en": "…of the correct sentence…", "zhHant": "…" },
    "explain": { "en": "why the answer is right and what is wrong with each other sentence", "zhHant": "…" }
  }
  ```

  Every sentence contains the word (inflected forms are fine; the checker looks for its stem). The wrong sentences must be
  wrong because of the word itself — wrong meaning, wrong collocation, wrong situation or wrong grammar around it — and
  each would become correct with a different word, as in the real test. Never test the same word twice.

### Word formation (語形成, N2): `content/word-formation/<level>.json`

The JLPT N2 item where a prefix or suffix is left out of a word in a sentence: （　）{責任|せきにん}, {国際|こくさい}（　）.

1. `npm run data:wordform -- n2` drafts items into `content/word-formation/n2-todo.json`. It takes kanji nouns of the level
   and the easier levels as stems, finds common JMdict words made of an affix from `content/word-formation/affixes.json`
   and the stem (無 + 責任 → 無責任), and picks three wrong affixes that make no word with the stem: from the same group
   first, never an `open` affix (新〜, 〜中, 〜的 … combine with almost anything), never an `openWithVs` affix for a する noun
   (未提出, 再検討, 編集者). `realWords` lists words missing from JMdict that must not become wrong options; `skipWords`
   lists words not worth testing.
2. A writer turns each draft into a finished item in `content/word-formation/n2.json` (an array): keep `id`, `word`,
   `reading`, `affix`, `affixReading`, `position`, `stem`, `options`, `answer`; write `sentence`, `translation`, `explain`;
   drop `note`. Leave out a draft whose wrong options a native speaker might accept, and report it (then add the word to
   `realWords` and draft again).

   ```json
   {
     "id": "n2-wf-001", "word": "無責任", "reading": "むせきにん", "affix": "無", "affixReading": "む",
     "position": "prefix", "stem": "n3-v-0287", "options": ["不", "無", "未", "非"], "answer": 1,
     "sentence": "{客|きゃく}の{前|まえ}で{部下|ぶか}のせいにするなんて、{無責任|むせきにん}だ。",
     "translation": { "en": "…", "zhHant": "…" },
     "explain": { "en": "what the affix adds, and why each other affix does not fit", "zhHant": "…" }
   }
   ```

   The sentence contains the word exactly once, written as one furigana group `{word|reading}`; the app replaces it with
   the blank and the stem. Write a natural N2-level sentence where the word is the obvious fit, and end it with 。, ？ or ！.
3. `npm run data:check -- wordform content/word-formation/n2.json` checks the items, and checks the wrong options against
   JMdict again. `data:merge` adds them to the level's checkpoint data, where the checkpoint (語形成 section) and the mock
   exam use them.

## Conjugation reference

`content/conjugation/reference.json` holds the explanations of the Verb conjugation page; `data:merge` copies it to `src/data/conjugation.json`. It contains only prose and lists: every conjugated form shown on the site is produced by `conjugate()` in `src/lib/conjugate.ts`, never typed by hand.

- `groups`, `identify`, `lookalikes`, `teTa`, `exceptions`, `irregular`, `honorific`, `adjectives`: text in both languages. The sentences under `identify`, `lookalikes.intro` and `exceptions` are also shown as feedback after a wrong answer in the drill, so they must read well on their own (no "see the list below").
- `forms`: one entry per verb form, in teaching order, with `use`, a rule for each group (`rules.g1` / `g2` / `g3`), a Group 1 and a Group 2 example verb, and `grammar`: the ids of grammar points that use the form. The level a form is taught at is fixed in code (`VERB_FORM_LEVEL`).
- Japanese inside the prose carries furigana markup on every kanji ({書|か}く) and, in Chinese text, sits inside 「 」. Quote Chinese glosses with 『 』, not 「 」.
- `npm run validate` checks the file against the engine: the forms are complete and in order, every example verb conjugates, each look-alike verb really is a Group 1 verb that looks like Group 2, the て / た table agrees with the engine, every grammar id exists, and both languages carry the same furigana.

# Modules beyond vocabulary and grammar

Every level also has kanji, topic pages with drills, reading, listening, a JLPT guide, a mock exam and a study path.
`npm run coverage` prints the count of every module per level and fails when a level listed in `content/levels.json`
has an empty one.

```
content/
  levels.json                    { "done": ["N5", …] } — levels that must pass `npm run coverage`
  topics/index.json              the 18 topics: title, summary and the levels each one is taught at
  topics/<topic>/<level>.json    one topic at one level: sections (explanation blocks) and quiz questions
  kanji/levels.json              which kanji belong to which level (community list; written by data:kanji)
  kanji/<level>/base.json        imported from KANJIDIC2 (ids are frozen, never edit by hand)
  kanji/<level>/notes.json       readings to learn, meanings, Taiwan forms, notes, false friends
  reading/<level>/passages-NN.json   reading passages with questions
  reading/<level>/cloze-NN.json      text-grammar passages (文章の文法)
  listening/<level>/<name>.json  listening scripts
  guide/guide.json               JLPT facts (from jlpt.jp) and strategies, all levels
  path/<level>.json              the study path
  foundations/kana.json          notes for the kana charts
```

**One field for Japanese.** In all of these files a Japanese sentence is written once, in furigana markup, in a field
called `ja` (or `q`, `options`, `text`…): `{学校|がっこう}に{行|い}きます。` There is no separate plain-text field.
Every kanji needs its reading; kana, digits and punctuation stay outside the braces.

**Quoting inside explanations.** Explanations (`text`, `explain`, `note`, `ask`, `meaning`…) are `{ "en": …, "zhHant": … }`.
- Japanese inside English text is written directly: `Use は for the topic: {私|わたし}は…`. Kanji always carry furigana markup.
- Japanese inside Chinese text goes in 「」: `用「は」表示主題：「{私|わたし}は…」`. Kana outside 「」 is an error (write 「て」形, not て形).
- A Chinese word in quotation marks uses 『』, never 「」: `意思是『郵票』`.
- Chinese is Taiwan Traditional Chinese with Taiwan wording (影片, 軟體, 計程車, 腳踏車; 捷運 for a metro), never Simplified
  characters and never Japanese-only forms (気 → 氣, 国 → 國) outside 「」.

**Write for the level.** Sentences use the vocabulary and grammar of the level (for N5: `src/data/vocab/n5.json`,
`content/grammar/n5/outline.json`); a harder word is fine when the page is about that word. Everything is original:
nothing is copied or adapted from textbooks, JLPT past papers or other sites.

**Teach before use.** A question, an option or an exercise of a study-path step (grammar `fill` and `order`, topic quiz
questions, reading and listening questions, the checkpoint) may only use the words, kanji and forms that steps at or
before it teach: earlier vocabulary lessons (and every lower level), the patterns of earlier grammar lessons, the lists
of earlier topic pages, and the question's own word list (a topic `gloss`, kana words only). Furigana alone does not teach a word.
Reading and listening are natural like the real test from N3 on: a word of a question or an option that no earlier step has
taught is accepted when the passage `glossary` (reading) or the item's `gloss` (listening) explains it, as the test's 注 notes
do. At N5 and N4 a glossary does not excuse anything: use taught words. Vocabulary, grammar, conjugation, kanji, topic and
checkpoint questions are strict at every level. A common word that is on no list (メール, アプリ, 社員) is added to the level's
vocabulary instead of being rewritten out: append it to `content/vocab/<level>/base.json` with a new id, author it in a new
`done/batch-NN.json`, and list its id in `content/vocab/pinned.json` for that level (one extra named lesson, after the numbered
ones), then put that lesson's number as a `vocab` step early in `content/path/<level>.json`.
`npm run audit:taught` lists what breaks the rule, and `npm run audit:taught -- --known N5 grammar:3` prints every word a
learner knows right after that step, to rewrite with. N5 must be clean; the N4–N1 questions that broke the rule when the
check was added are listed in `content/taught-words-baseline.json` and may only leave it (`-- --shrink` after a fix).

## Topics (`content/topics/<topic>/<level>.json`)

A complete example: `content/topics/pronunciation/n5.json`. Schema: `TopicLevelSchema` in `src/data/schema.ts`.

```jsonc
{
  "topic": "particles",
  "level": "N5",
  "sections": [
    {
      "id": "wa-ga",                       // lower-case slug, unique within the topic across all levels
      "title": { "en": "は and が", "zhHant": "「は」和「が」" },
      "blocks": [ … ],                     // the explanation, in reading order
      "quiz": [ … ]                        // questions about this section
    }
  ]
}
```

Blocks (use whichever fit; a section normally has a short `text`, then a `table` or `examples`, sometimes a closing `text`):

| `type` | Fields | For |
| --- | --- | --- |
| `text` | `text` | one paragraph of explanation; keep it to 2–5 sentences |
| `examples` | `items[]`: `ja`, `en`, `zhHant`, optional `note` | example sentences |
| `table` | optional `caption`, `head[]` (both languages), `rows[][]` | comparisons, charts of forms; a cell that is a string is Japanese (markup), a cell that is `{en, zhHant}` is explanation; every row has as many cells as `head` |
| `terms` | `items[]`: `ja`, `meaning`, optional `note` | lists of words or expressions |
| `dialogue` | `lines[]`: `speaker` (A, B, 店員…), `ja`, `en`, `zhHant` | short conversations |
| `pitch` | `items[]`: `word`, `reading` (kana), `accent` (0 = flat, n = falls after beat n), `meaning` | pitch-accent diagrams |

Quiz questions:

```jsonc
{
  "id": "n5-q-particles-01",               // <level>-q-<topic>-NN, numbered through the whole file
  "ask": { "en": "…", "zhHant": "…" },     // optional instruction or question in the learner's language
  "ja": "{私|わたし}（　）{学生|がくせい}です。",  // optional Japanese sentence; at most one blank （　）
  "options": ["は", "を", "に", "で"],       // 2–4 choices: all strings (Japanese) or all { en, zhHant }
  "answer": 0,                             // index of the right choice (the app shuffles the order)
  "translation": { "en": "I am a student.", "zhHant": "我是學生。" },   // optional, of the complete sentence
  "gloss": [{ "ja": "がくせい", "meaning": { "en": "student", "zhHant": "學生" } }],  // optional: kana words not taught yet, shown with the question
  "explain": { "en": "…", "zhHant": "…" }  // why the answer is right and why the tempting wrong ones are wrong
}
```

- At least 8 questions per topic and level; aim for 10–14, spread over the sections.
- Exactly one option may be correct. Check every wrong option: if it could also be right in some reading, change it.
- With no `ask`, the learner sees "Choose the right answer"; a sentence with a blank needs no `ask`.
- Vary the question types: fill the blank, choose the natural reply, choose the meaning, spot the correct sentence.

Check: `npm run data:check -- topic content/topics/particles/n5.json`.

## Kanji (`content/kanji/<level>/notes.json`)

`npm run data:kanji -- n4` writes `base.json` from KANJIDIC2 (needs `raw/kanjidic2/kanjidic2-en-<version>.json` from the
jmdict-simplified releases). `notes.json` then chooses what a learner at this level should learn:

```jsonc
{
  "kanji": [                       // every kanji of base.json exactly once, in teaching order (10 per lesson)
    {
      "char": "気",
      "on": ["キ"],                // readings to learn at this level, copied exactly from base.json
      "kun": [],
      "en": ["spirit", "air"],     // 1–4 of the English meanings in base.json
      "zh": ["氣", "精神"],         // 1–4 meanings in Taiwan Traditional Chinese
      "tw": "氣",                  // required when the Taiwan form of the character differs
      "note": { "en": "…", "zhHant": "…" }   // required with "tw"; otherwise only when the meaning differs from Chinese
    }
  ],
  "falseFriends": [                // words of this level whose characters mean something else in Chinese
    { "ja": "{手紙|てがみ}", "meaning": { "en": "letter", "zhHant": "信" }, "note": { "en": "…", "zhHant": "…" } }
  ]
}
```

Order the kanji so that each lesson of ten has a theme where possible (numbers, time, people, directions, nature, actions…).
Check: `npm run data:check -- kanji content/kanji/n5/notes.json`. Stroke order comes from KanjiVG: `npm run data:strokes`.

## Reading (`content/reading/<level>/passages-NN.json`, `cloze-NN.json`)

Each file is a JSON array. Formats and lengths follow the official test description; the checker enforces the formats a
level has and a length between 60 % and 150 % of the official figure.

| Level | Formats (approximate characters) |
| --- | --- |
| N5 | `short` 80 · `medium` 250 · `info` 250 |
| N4 | `short` 100–200 · `medium` 450 · `info` 400 |
| N3 | `short` 150–200 · `medium` 350 · `long` 550 · `info` 600 |
| N2 | `short` 200 · `medium` 500 · `integrated` 600 in two texts · `thematic` 900 · `info` 700 |
| N1 | `short` 200 · `medium` 500 · `long` 1000 · `integrated` 600 · `thematic` 1000 · `info` 700 |

```jsonc
{
  "id": "n5-rd-001",
  "format": "short",
  "title": { "en": "A note to a classmate", "zhHant": "給同學的便條" },
  "text": ["…paragraph in furigana markup…"],
  // "textB": […]                      integrated only: the second text
  // "notice": { "title": "…", "lines": ["…"], "table": { "head": ["…"], "rows": [["…"]] } }   info only
  "translation": { "en": "…", "zhHant": "…" },
  "glossary": [{ "ja": "{宿題|しゅくだい}", "meaning": { "en": "homework", "zhHant": "作業" } }],   // 2+ words, written as in the text
  "questions": [
    { "q": "…", "options": ["…", "…", "…", "…"], "answer": 0, "explain": { "en": "…", "zhHant": "…" } }
  ]
}
```

Short passages have one question, medium two, long three or four, information retrieval one or two. Questions follow the
test's style (what the writer will do, why, what 「それ」 refers to, which option matches the notice). Wrong options must
be wrong because of something in the text. Text grammar (`cloze-NN.json`): `text` contains numbered blanks （１）（２）…
(full-width digits), `blanks[i]` has four `options`, `answer` and `explain` for blank i+1; four or five blanks.

Check: `npm run data:check -- reading content/reading/n5/passages-01.json`, `npm run data:check -- cloze …`.

## Listening (`content/listening/<level>/<name>.json`)

Each file is a JSON array of scripts, read aloud by the device's Japanese voice.

| `format` | Test item | Shape |
| --- | --- | --- |
| `task` | 課題理解 | `setup`, `question`, `script` (2+ lines), 4 printed options: what will the person do next? |
| `point` | ポイント理解 | same shape: a detail (when, why, which, how many) |
| `summary` | 概要理解 (N3–N1) | same shape, but the question is heard only after the talk and the options are only heard; `translation` follows that order |
| `utterance` | 発話表現 (N5–N3) | `setup` only (situation + 「何と言いますか。」), empty `script`, 3 spoken options |
| `quick` | 即時応答 | no `setup` / `question`; `script` is the one line to answer; 3 spoken replies |
| `integrated` | 統合理解 (N2, N1) | like `task`, with a long conversation |

```jsonc
{
  "id": "n5-ls-001",
  "format": "task",
  "title": { "en": "At the bakery", "zhHant": "在麵包店" },
  "setup": "パン{屋|や}で{女|おんな}の{人|ひと}と{店|みせ}の{人|ひと}が{話|はな}しています。",
  "question": "{女|おんな}の{人|ひと}は{何|なに}を{買|か}いますか。",
  "script": [{ "speaker": "F", "ja": "…" }, { "speaker": "M", "ja": "…" }],   // M, F, M2, F2
  "options": ["…", "…", "…", "…"],
  "answer": 2,
  // "gloss": [{ "ja": "{筆者|ひっしゃ}", "meaning": { "en": "the writer", "zhHant": "作者" } }],   N3–N1 only: words of the question or the choices not taught yet, shown above the choices
  "translation": { "en": "line by line, separated by \n", "zhHant": "…" },
  "explain": { "en": "…", "zhHant": "…" }
}
```

Write for the ear: short sentences, natural spoken Japanese of the level, the answer never stated in the first line, and
at least one option that is mentioned but then rejected or changed. Check: `npm run data:check -- listening <file>`.

## Study path (`content/path/<level>.json`)

`{ "level": "N4", "stages": [{ "id", "title", "about", "steps": [...] }] }`. A step is one of
`{ "kind": "kana" }`, `{ "kind": "topic", "topic": "particles" }`, `{ "kind": "vocab" | "grammar" | "kanji", "lesson": 3 }`,
`{ "kind": "conjugation" }`, `{ "kind": "reading", "format": "short" }` (or `cloze`), `{ "kind": "listening", "format": "task" }`,
`{ "kind": "guide" }`, `{ "kind": "mock" }` and `{ "kind": "checkpoint" }`. Interleave words, grammar and kanji with the
topics that use them; put reading and listening after the lessons they need, and the mock and checkpoint last. Validation
checks that every lesson, topic and format of the level appears exactly once, that nothing else appears,
and that the checkpoint is the last step.
