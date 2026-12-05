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
7. `npm run data:merge -- n4` builds `src/data/…`. Then `npm run validate && npm test && npm run build`.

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
- `order`: 1–2 JLPT ★-style sentences. `pieces` are exactly four chunks **in the correct order**; `prefix` and `suffix` are the fixed text before/after (at least one must be non-empty; sentence punctuation goes in the suffix, never in a piece). Design the pieces so that **only this one order is grammatical** — split inside phrases (noun｜particle+…, modifier｜noun, verb stem｜ending) rather than between freely movable phrases like time and place. All are furigana markup.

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

## Conjugation reference

`content/conjugation/reference.json` holds the explanations of the Verb conjugation page; `data:merge` copies it to `src/data/conjugation.json`. It contains only prose and lists: every conjugated form shown on the site is produced by `conjugate()` in `src/lib/conjugate.ts`, never typed by hand.

- `groups`, `identify`, `lookalikes`, `teTa`, `exceptions`, `irregular`, `honorific`, `adjectives`: text in both languages. The sentences under `identify`, `lookalikes.intro` and `exceptions` are also shown as feedback after a wrong answer in the drill, so they must read well on their own (no "see the list below").
- `forms`: one entry per verb form, in teaching order, with `use`, a rule for each group (`rules.g1` / `g2` / `g3`), a Group 1 and a Group 2 example verb, and `grammar`: the ids of grammar points that use the form. The level a form is taught at is fixed in code (`VERB_FORM_LEVEL`).
- Japanese inside the prose carries furigana markup on every kanji ({書|か}く) and, in Chinese text, sits inside 「 」. Quote Chinese glosses with 『 』, not 「 」.
- `npm run validate` checks the file against the engine: the forms are complete and in order, every example verb conjugates, each look-alike verb really is a Group 1 verb that looks like Group 2, the て / た table agrees with the engine, every grammar id exists, and both languages carry the same furigana.
