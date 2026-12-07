
## What to check: the study paths

Files to read in full: `content/path/n5.json`, `n4.json`, `n3.json`, `n2.json`, `n1.json` (the guided study path of each level: stages made of steps that point at vocabulary lessons, grammar lessons, kanji lessons, topic pages, reading and listening sets, conjugation drills, checkpoint and mock exam), and `src/lib/path.ts` and `src/pages/Path.tsx` (how a path is shown, how a step becomes done, how stages unlock). The format is described in `content/README.md` from line 453.

Useful data: lesson titles are in `content/grammar/<level>/lessons.json` and in the built data under `src/data/` (search with grep, the files are large).

Check
- Every step points at something that exists and is of the right level (a script has already checked ids, so concentrate on sense): the order is teachable. Grammar that needs a conjugation form comes after that form; a topic page comes near the lessons it supports; reading and listening come after the grammar and words they need; the checkpoint and the mock exam come at the end.
- Nothing of the level is left out of its path (every vocabulary lesson, grammar lesson, kanji lesson, topic, reading set and listening set of the level appears once), and nothing appears twice without a reason.
- Stage and step titles and descriptions (both languages) say what the step really contains; Chinese is natural Taiwan Mandarin with Taiwan terms; English is natural; both say the same.
- The workload of stages is reasonably even, and the first stage of N5 is possible for a real beginner (kana first).
- Code: a step is marked done by the right event, progress survives a reload, a stage unlocks when it should, the "unlock all" setting works, and a missing or renamed item cannot crash the page. Report a code problem with file and line.
