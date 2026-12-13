t='''
## J-01 Questions with more than one defensible answer — major, fixed

- **Reported:** 「（　）は日本の車です」 marked あれ but これ fits too; 「（　）はお元気ですか」 marked お母さん but 友達 makes sense too.
- **Cause:** wrong options were drawn at random from the taught words, with nothing checking that they were wrong in that sentence.
- **Rule now:** exactly one answer is clearly right and every wrong option is clearly wrong. When in doubt, the option or the question goes.
- **How every question was judged:**
  - Two judges read each question separately, without seeing each other's verdict. An option stays only if neither flagged it. Control questions with a known fault were mixed in.
  - Word-in-a-sentence blanks, the weakest kind, got a third, stricter reading: every one of their 21,749 options has been read at least three times.
  - Conjugation questions are judged per verb class and form, not word by word, because the generator builds them from the same rule.
- **What is stored:** `src/data/checked/<level>.json` holds the wrong options of each question, and `content/judged/<level>.json` holds its "two judges passed" mark: a fingerprint of the question and its options.
- **Guards:**
  - The generators only use the stored options. A question without a mark is not asked.
  - `npm run validate` fails when a mark is missing, or when a question or its options changed after judging.
  - The fuzzer fails on any option outside the checked set (`tests/judged.ts`, `tests/judged.test.ts`, `tests/fuzz-questions.test.ts`).
  - これ/それ/あれ, people words and other interchangeable words are never options for the same blank.
- **Counts per level:**

  | | N5 | N4 | N3 | N2 | N1 | Total |
  |---|---|---|---|---|---|---|
  | Written questions judged | 723 | 710 | 671 | 730 | 656 | 3,490 |
  | … rewritten | 34 | 24 | 12 | 17 | 14 | 101 |
  | … deleted | 0 | 0 | 0 | 0 | 0 | 0 |
  | Generated questions kept, with a weak option removed or an answer added | 530 | 434 | 1,089 | 813 | 864 | 3,730 |
  | Generated questions deleted | 93 | 120 | 329 | 310 | 394 | 1,246 |

  Deleted, by kind (N5/N4/N3/N2/N1):
  - odd one out: 47/46/235/235/318
  - find the mistake: 20/26/23/11/4
  - rewrite the sentence: 3/27/23/28/11
  - kanji reading and writing: 11/5/21/20/26
  - closest meaning: 1/6/9/7/21
  - word in a sentence: 10/5/7/0/1
  - typed blank: 1/4/3/4/5
  - sounds alike: 0/1/7/5/3
  - build the kanji: 0/0/1/0/5
- **Found on the way and fixed in the code, each with a regression test:**
  - typed blanks could show the wrong word to change (かかる for 書かせました, 18 cases);
  - conjugation offered forms nobody says (食べらせる, なさります, 問って) and drilled nouns such as 原因;
  - kanji writing questions could have wrong spellings that never touched the drilled kanji.
- **Report this question:** every question has a "回報此題 / Report this question" button. It saves the question, its options, the chosen answer and an optional note; Settings has "Export reports" (JSON). Tests: `tests/reports.test.ts`, `e2e/report-question.spec.ts`.
- **Cost:** a word lesson now carries its options, so the N1 word data grew from about 1.0 MB to 1.6 MB gzipped. Each lesson still loads only its own part.
'''
b=open('BUGS.md','rb').read(); nl=b'\r\n' if b'\r\n' in b else b'\n'
open('BUGS.md','wb').write(b.rstrip()+nl+t.encode().replace(b'\n',nl))
p='''
## One right answer: every question judged

Wrong options are no longer drawn at random. Each question has a stored set of wrong options (`src/data/checked/`) and a mark that two judges passed it (`content/judged/`); the generators use nothing else, and `npm run validate` fails when a question or its options change without being judged again. Counts and the method are in BUGS.md, J-01.

To change or add a question: edit the content, run `npx tsx scripts/judge/rows.ts <set>` to write the batches, have two judges read them (`scripts/judge/PROMPT.md`), then `npx tsx scripts/judge/apply.ts <every set, in the order given in .judge/STATE.md>`. `.judge/` keeps all verdicts, so a later round can build on them.
'''
b=open('PROGRESS.md','rb').read(); nl=b'\r\n' if b'\r\n' in b else b'\n'
open('PROGRESS.md','wb').write(b.rstrip()+nl+p.encode().replace(b'\n',nl))
