# AUDIT

The strictest review of the site. To go on after a break: read "Where to continue", then the table, then the open findings.

## Where to continue

(kept current at every commit)

- Setting up: two throw-away copies in `.judge/` (not in git): `rv` for the reviewers (60 hidden mistakes, list sealed in
  `.judge/audit/sealed/planted.json`, not to be read before an area is finished), `mut` for breaking the code.
- Live version at the start: `87270f1c`.
- Working files are in `.judge/audit/` (not in git): `briefs/` what each reviewer is told; `export.sh <copy> <out>` writes the texts and questions
  they read; `gen.sh` makes every question the program can make (71,023) and checks them by rules, `genrules.py` against JMdict; `words/jm.py` all
  words against JMdict; `sound/same.py` every recording against a new synthesis; `use/crawl.mjs` presses every control, `use/walk.mjs` taps at random,
  `use/learn.mjs` a learner who walks a whole path; `mut/run.mjs` the 100 code breaks; `exam/` the official facts.

## Areas

| | Area | Checked | Hidden mistakes found | Real findings (fixed / proven / open) |
|---|---|---|---|---|
| 0 | Reviewers and tests tested | – | – | – |
| 1 | Language | 0 of 8,102 words, 605 grammar points, 2,211 kanji, 39 topics | | |
| 2 | Questions | 0 of 11,193 written questions; made by the program: 0 | | |
| 3 | Teaching | – | | |
| 4 | Sound | 0 of 26,391 texts | | |
| 5 | Exam | – | | |
| 6 | Use | – | | |
| 7 | Look | – | | |
| 8 | Learning | – | | |
| 9 | Rest | – | | |
| 10 | Code | – | | |

## Findings

State: **open** (found), **proven** (a second reviewer could not disprove it, and it is so on the live version), **fixed** (with the test that fails
without it), **not a mistake**, **taste** (listed for the owner, not changed).

(none yet)

## Official exam facts (for area 5)

The pages of jlpt.jp are closed for maintenance; its PDF files open: "Purposes of test items" for each level (n5_e_revised.pdf … n1_e_revised.pdf), and the
guidebook. With the page of JEES for the second test of 2026 (times) and the official results page (pass marks) they give:

- **N5** 20 / 40 / 30 min. Kanji reading, orthography, context, paraphrase | sentence grammar 1 and 2, text grammar, short text (~80 characters),
  middle text (~250), information (~250) | task, key points, verbal expressions, quick response. Total 80 of 180; 38 of 120, 19 of 60.
- **N4** 25 / 55 / 35 min. … and usage | short (100–200), middle (~450), information (~400) | the same four. 90; 38, 19.
- **N3** 30 / 70 / 40 min. Kanji reading, orthography, context, paraphrase, usage | grammar 1, 2, text; short (150–200), middle (~350), long (~550),
  information (~600) | task, key points, outline, verbal expressions, quick response. 95; 19 each.
- **N2** 105 / 50 min. Kanji reading, orthography, word formation, context, paraphrase, usage, grammar 1, 2, text, short (~200), middle (~500),
  integrated (~600), theme (~900), information (~700) | task, key points, outline, quick response, integrated. 90; 19 each.
- **N1** 110 / 55 min. Kanji reading, context, paraphrase, usage, grammar 1, 2, text, short (~200), middle (~500), long (~1,000), integrated (~600),
  theme (~1,000), information (~700) | as N2. 100; 19 each.
- The number of questions of each type is not published any more.

## Decisions made without asking

- Reviewers work on the copy with the hidden mistakes, so one reading both finds real mistakes and measures the reviewer.
- "The strongest model" is Claude Fable 5.2 (reading and solving Japanese, proving findings); Sonnet for the rest.

## The request (2026-12-31, verbatim)

> Do the strictest review this site has ever had, then fix what you find. I am asleep: do not stop to ask me anything. If something is unclear, choose the safer way and write it down.
>
> HOW TO THINK
> Assume serious mistakes are left that every earlier check missed. Each of these was once reported as fine:
> - 1,785 recordings had the wrong melody. The settings were right, the finished sound was not.
> - Right readings were marked wrong. The answer key was right, the question was unclear.
> - Every lesson opened with the same question, but only with few cards due.
> - Offline failed, but only on the first visit.
> - Raw code was visible, in only 5 texts.
> - Search showed N1 first. Labels copied from a dictionary were wrong.
> So: check what the learner really sees and hears, check every item and not a sample, try unusual situations, and compare with a source that is not our own data. "All tests pass" proves nothing here.
>
> STEP 0: TEST THE REVIEWERS
> In a separate copy that is never pushed, hide 60 mistakes of all kinds: wrong reading, wrong translation, two right answers, unnatural Japanese, wrong sound file, broken button, layout fault, lost progress. Reviewers do not know about them. An area where fewer than 9 in 10 are found is reviewed again with a better method. Also break the code in 100 small ways and see if our tests notice. Where they do not, write a better test.
>
> STEP 1: REVIEW
> Every reviewer starts fresh and does not see PROGRESS.md, old reports or judged.json.
> 1. LANGUAGE: all 8,102 words, all grammar points, 2,211 kanji and 39 topics. Reading, meaning, level, label, example, Chinese (as written in Taiwan) and English. Is the Japanese what a careful native speaker would say? Is the explanation true, also in the exceptions?
> 2. QUESTIONS: solve every written question (lessons, topics, reading, listening, checkpoints, mocks) without seeing the key. Compare afterwards. Then a second reviewer tries to prove that another choice is right too, or that the answer can be guessed without knowing Japanese. For questions made by the program: check all of them by rules, and solve at least 30 of each type in each level.
> 3. TEACHING: go through all of N5 in path order as a Chinese reader who knows nothing, then as someone who cannot read Chinese. Note every place where something is used before it is taught, is not clear, is too much at once, or repeats too much. Then the start, middle and end of N4 to N1.
> 4. SOUND: every recording. The words match the text on the screen, the reading, the melody, the right man or woman, the same loudness, nothing cut off, no long silence.
> 5. EXAM: compare question types, order, numbers and times of the mocks with the official JLPT site. Do not copy official questions.
> 6. USE: press every button on every page. Let a robot tap at random for thousands of steps and check that nothing breaks. Mix: new, half finished, all finished, 0 / 3 / 300 cards due, old and damaged saves, both reader versions, both languages, every setting, two tabs, back button, reload, midnight, no network, bad network, storage full. Chrome, Firefox and Safari's engine.
> 7. LOOK: every kind of page at 320, 360, 390, 820 and 1452 wide, light and dark, and with large text. Look at the pictures with your eyes, do not only measure. Is it calm and clear for a tired beginner?
> 8. LEARNING: do the reviews come at good times, can every lesson, step and level be finished, is every word, point and kanji really asked, and are the progress numbers true?
> 9. REST: keyboard, screen reader, contrast, speed on a slow phone, privacy, and the licences and credits of all data, voices and pictures.
> 10. CODE: read all of src/lib, src/store and src/components fresh, looking for mistakes in thinking.
>
> STEP 2: PROVE IT
> A finding counts only when a second reviewer tried to disprove it and could not, and it was reproduced on the live version. Then look for the same mistake everywhere else, and find out why no check caught it.
>
> STEP 3: FIX
> Serious first: a right answer marked wrong, wrong Japanese, lost progress, something that does not open. Every fix gets a test that fails without it. New or changed text goes through the two judges with planted mistakes, new recordings through scripts/audio/melody.py. Matters of taste are not changed: list them for me.
>
> STEP 4: AGAIN
> New reviewers check a random fifth of everything. If they find one serious mistake, that whole area is reviewed again. Stop only when two rounds in a row find nothing serious.
>
> RULES
> - No new features and no new lessons. Keep the site calm: no countdowns and no numbers of waiting reviews. No speaking exercises, no controversial topics. Do not change the study buddy.
> - Keep all ids and everyone's saved progress working.
> - Tag before each deploy. All tests pass, run the live smoke suite, roll back if it fails. Never force-push.
> - Offline copy under 10 MB, whole site under 500 MB.
> - At most 2 subagents at a time. Use the strongest model for the Japanese, for solving questions and for proving findings, Sonnet for the rest.
> - Keep AUDIT.md: every area, how much of it is done, every finding and its state. Commit often. If tokens run out, nothing half-finished may be live, and "continue" must be enough to go on.
>
> FINAL REPORT, short and in plain words
> - For each of the 10 areas: how much was really checked (for example 8,102 of 8,102), how many of the hidden mistakes were found, how many real ones were found and fixed. If something was only sampled or not checked, say so.
> - The 10 worst findings, each with before and after.
> - What only a person can check, and the matters of taste for me to decide.
