## Limits

What this review did not cover, or covered only in part:

- **Vocabulary and kanji were sampled, not read in full.** Each level had a seeded random 10 % sample plus every reading the automated check flagged. The confirmed critical-or-major error rate per sample, against the 3 % threshold:
  - Vocabulary: N5 0/72, N4 0/66, N3 3/211 (1.4 %), N2 1/173 (0.6 %), N1 0/269.
  - Kanji: N5 0/32, N4 0/32, N3 2/53 (3.8 %), N2 1/53 (1.9 %), N1 0/148.
  
  Only N3 kanji passed 3 %, so the rest of the N3 kanji was reviewed in full as well (330 more kanji, 2 more major findings). The other levels' unsampled 90 % was checked only by the automated scripts (readings, JMdict gloss match, stroke counts, links, level fit).
- **Kanji readings are a selection by design.** Many entries list no on or no kun reading even where KANJIDIC2 has one (N3: 43 with no on reading, e.g. 顔, 猫, 寒). This looks deliberate: only readings used at that level are listed (`scripts/review/kanji-empty-on.ts` prints the list). It is reported only where the entry's own word list uses the missing reading (割 in 分割, 側 in 側面).
- **Two-step judging.** Sonnet reviewers did the first pass on each unit with a checklist. The main reviewer then judged every critical and major finding against the source: confirmed, downgraded or rejected (rejections are mostly duplicates of the same root cause found on several screens). Minor findings were not re-checked one by one and are listed as reported.
- **Order exercises.** The site scores only the piece in the starred slot, as the real test does. A second grammatical order counts here only when it puts a different piece in that slot, which most of the reported ones do. Equally natural alternatives are critical. Grammatical but clearly less natural ones are major.
- **Conjugation tables in tests.** `conjugate()` was checked against a hand-written reference of 87 words in every form and run over every vocabulary verb and adjective. Every page that shows a table was not opened one by one.
- **Screenshots** cover 211 screens in fixed states (empty progress, seeded progress, one answered state per question type). They do not cover every lesson or every question. The kana drill crashes after Start, so its question and answer states could not be captured or reviewed. Those blank captures account for most of the gap between the images taken and the images opened (the shots-15 reviewer opened 40 of 72). Two units whose first reviewers opened only 10 and 9 of 72 images (shots-20, shots-33) were reviewed again in full.
- **Lighthouse** used simulated mobile throttling on a local production build, not a field measurement. It was run on 5 representative pages.
- **Accessibility** was checked with axe-core, a keyboard walk on 10 screens and code reading. No screen reader was used.
- **Originality was barely checked.** Of the 87 sampled entries, only 12 were searched on the web: 11 distinctive N3–N1 sentences and 1 English explanation. None matched a study site, textbook companion or example dictionary. The other ~75, mostly short, generic N5/N4 sentences, were skipped, and the 10 explanations were not compared with public pages. This is a spot check, not evidence that the whole site is original.
- **Not tested:** real iOS/Android devices and their browsers (Chromium only), real network conditions, storage quota limits on devices, and installing the PWA from a store-like prompt.
