
{{lists}}
## Tools

- Dictionary lookup (JMdict, KANJIDIC2, the site's own word lists). Put several words in one call, it loads slowly:
  `npx tsx scripts/review/lookup.ts 重ねる 他大学 噛 < /dev/null`
- How a tokenizer reads a sentence (it makes mistakes, use it as a hint only):
  `npx tsx scripts/review/lookup.ts --tok "今日は一日中雨だった。" < /dev/null`
- The built data the app uses: `src/data/vocab/<level>.json`, `src/data/grammar/<level>.json`, `src/data/kanji/<level>.json` (large: search them with grep, do not read them whole).
- Before you call a reading, a part of speech or a meaning wrong, look it up. Many words have more than one accepted reading (明日 あした/あす, 私 わたし/わたくし, 十分 じゅっぷん/じっぷん, 日本 にほん/にっぽん): report a reading only when it is wrong in that sentence.

## Already known: do not report these again

The automated checks have already recorded the following for the whole site, so leave them out:
- Chinese grammar terms that vary between pages (第一類動詞／第Ⅰ類動詞／五段動詞, 辭書形／原形／字典形, 普通體／常體, 禮貌體／禮貌形, 「て」形／て形, 他動詞／及物動詞, 讀解／閱讀, 聽解／聽力, 單字／詞彙).
- English spelling and term variants (UK/US spelling, te form/て-form, ます-stem/ます-form, email/e-mail).
- Broken id links, stroke counts, missing translation keys (all checked by script).
Do report a term that is actually wrong, mainland Chinese wording, or Simplified characters.

## Severity

- **critical**: wrong Japanese shown to a learner (wrong reading or furigana, ungrammatical sentence, wrong formation rule, wrong meaning), a wrong answer key, a question with two correct options or none, a correct typed answer that would be rejected, or a broken feature. Report as critical only what you have checked and are sure of.
- **major**: Japanese that is grammatical but that a teacher would correct (unnatural wording, mixed politeness, wrong register for the context); a misleading or incomplete explanation; a translation that changes the meaning; wrong part of speech, verb group or transitivity; mainland Chinese terms or Simplified characters; Chinese a Taiwanese editor would have to rewrite to be understood correctly; a question that cannot be answered from its passage; content clearly above the level with no gloss in an N5/N4 item.
- **minor**: style, slightly stiff wording, small inconsistencies, cosmetic points, level-fit remarks at N3 and above. If you suspect a problem but cannot confirm it, report it as minor and start `problem` with "Second opinion:".

## Output

Write `scripts/review/out/findings/{{id}}.json` (UTF-8) in exactly this shape:

```json
{
  "unit": "{{id}}",
  "module": "{{module}}",
  "level": "{{level}}",
  "checked": {{checked}},
  "findings": [
    {
      "severity": "critical",
      "item": "n3-g-031",
      "location": "content/grammar/n3/lesson-04.json › n3-g-031 › examples[2].furigana",
      "category": "japanese",
      "problem": "今日 is read こんにち, but the sentence means 'today'.",
      "fix": "Change {今日|こんにち} to {今日|きょう}."
    }
  ]
}
```

- `checked`: the number of items you actually read ({{checkedHint}}).
- `item`: the id of the item the finding belongs to (one id per finding; several findings may share an item).
- `location`: the source file to edit, the id, and the field. For data shown from a sample file, use the `file` given in the entry.
- `category`: one of `japanese`, `chinese`, `english`, `exercise`, `level-fit`, `other`.
- `problem`: what is wrong and why, in one or two sentences, quoting the text.
- `fix`: the exact change, quoting old and new text.
- Write `problem` and `fix` in English; quote Japanese and Chinese as they are.

Then check the file: `npx tsx scripts/review/check-findings.ts {{id}} < /dev/null` and correct it until it passes.

Your final answer is the result of that check: the unit id, how many items you checked, the number of critical, major and minor findings, and the number of different items that have at least one critical or major finding (`errorItems`).
