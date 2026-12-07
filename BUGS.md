# Bug hunt, December 2026

Scope: the live app, tested as real learners trying to break it. Content was already reviewed, so it is out of scope here.

How it was tested:
- **e2e suite:** the whole suite ran in Playwright in six combinations: WebKit (iPhone Safari), Firefox and Chromium, each at 375 px and 1280 px. Run them with `$env:E2E_BROWSERS='all'; npx playwright test`.
- **Journeys:** three journeys in all six combinations:
  - a new visitor: pick a language, take the placement test, then 14 steps of the N5 path;
  - a returning learner with 30 words learned, who does a review and the mistakes session;
  - a learner who imports a backup made by an older version.
- **Break-it runs:** in all three engines:
  - rapid taps and double taps on every answer, Next, grade and start button;
  - Back/Forward in the middle of a session, and a reload on every route;
  - two tabs open at once, going offline, and switching language or theme in the middle of a test;
  - long, zero-width, IME and XSS input;
  - time-zone and clock jumps, a full or blocked storage, 45 hostile backup files, about 60 broken deep links, and random monkey clicking.
- **Fuzzing:** `npx tsx scripts/review/fuzz.ts` makes 15.6 million checks:
  - every question generator, the SRS, scoring, streaks in 15 time zones, the path, and the backup parser;
  - invariants: exactly one right answer, no NaN or undefined, scores 0–100, valid due dates, and a streak that is never negative.

Severity:
- **Critical:** lost progress, a blank page or crash on a normal path, or a wrong score.
- **Major:** a broken flow, or a wrong result that a learner can hit.
- **Minor:** everything else.

No critical bugs were found. All major bugs and most minor ones are fixed, each with a regression test that failed before the fix.

## Fixed

### B-01 Flash-card grade buttons hidden under the bottom bar on short phones — major
- **Browser and size:** Safari/WebKit 320×568; Chromium 320×568 and 375×600; Firefox 320×568 and 360×640. An iPhone SE in Safari, with its toolbars showing, is about 375×553.
- **Steps to reproduce:**
  1. Open `#/practice/N5/vocab/1` and answer until a flash card appears.
  2. Tap "Flip".
  3. The Again/Hard/Good/Easy buttons are under the fixed bottom bar, and nothing scrolls them up. Tapping where they show hits the bar and leaves the session.
- **Fix:** after the flip, the grade row scrolls into view, with a bottom margin that keeps it clear of the bar (`FlashView`, `src/components/questions.tsx`).
- **Test:** `e2e/bughunt.spec.ts`, which flips a card at 375×553.

### B-02 A saved session in an unreadable shape crashes the page until the tab is closed — major
- **Browser and size:** all engines, all sizes.
- **Steps to reproduce:**
  1. Start a practice session.
  2. Change the saved session `jlpt.resume:/practice/N5/vocab/1:session` in sessionStorage: set `index` to -1, or remove `options` or `itemIds` from the questions.
  3. Reload. The error page appears. "Reload" and "Back to home" then reopening the lesson show it again, until the tab is closed.
- **Real-world cause:** a release that changes the question shape while a tab still holds a session. "Reload to apply the update" resumes that session.
- **Fix:**
  - Session checks the saved shape before resuming it.
  - After a crash, the error boundary forgets every saved test and session in the tab and renders the page once more from scratch (`src/components/ErrorBoundary.tsx`, `src/lib/resume.ts`).
- **Test:** `e2e/bughunt.spec.ts`.

### B-03 Topic pages scroll sideways in Firefox on phones — major
- **Browser and size:** Firefox at 375 px.
- **Steps to reproduce:** open `#/topic/kosoado?level=N3` in Firefox at 375 px. The page is 151 px too wide. Other pages:

  | Page | Too wide by |
  |---|---|
  | sentence-basics N5 | 116 px |
  | conjunctions N3 | 76 px |
  | transitivity | 43 px |
  | particles N5 | 4 px |

- **Fix:**
  - Short Japanese phrases now keep their words together with `word-break: keep-all` instead of `white-space: nowrap`, which Firefox would not shrink (`src/components/Loc.tsx`).
  - The topic section grid has an explicit single column (`src/pages/Topic.tsx`).
- **Test:** `e2e/no-sideways-scroll.spec.ts`, which covers every topic at N5, N3 and N1, in all six browser and size combinations.

### B-04 A long or repetitive typed answer freezes the page — major
- **Browser and size:** all engines, all sizes.
- **Steps to reproduce:** in a typed-reading question, paste `おーおーおー…` (28 pairs). The check takes about a minute; more pairs run out of memory. Pasting 20 000 letters takes about 1 s.
- **Cause:** every ー after an お/え-row kana doubled the list of spellings checked.
- **Fix:**
  - Long-vowel spellings are compared position by position, in linear time.
  - An answer far longer than the reading is rejected before it is converted.
  - The answer box takes at most 60 characters (`src/lib/kana.ts`, `src/components/questions.tsx`).
- **Test:** `tests/bughunt.test.ts`. It ran out of memory before the fix.

### B-05 The kana of a different word was accepted as the reading — major
- **Browser and size:** all.
- **Steps to reproduce:** in a typed-reading question for 禁煙 (きんえん), type `kinen`. The box turns it into きねん (記念), and it was marked correct. The same happened for 単位 (たに), 安易 (あに), 信用, 金融, 勧誘 and ファン (ふあん).
- **Fix:** the shown romaji without the ' after ん is accepted only while it is still romaji, never as kana (`src/lib/kana.ts`).
- **Test:** `tests/bughunt.test.ts`. The fuzz check `typing.apostropheRomajiIsAnotherWord` also runs it over the whole vocabulary.

### B-06 Wrong romaji for loanwords with small kana — minor
- **Browser and size:** all, with romaji turned on.
- **Steps to reproduce:** look up ファン, パーティー or フォーク with romaji on. They showed `fuan`, `paateii` and `fuooku`; 21 words were affected.
- **Fix:** ファ/フィ/フェ/フォ, ティ/ディ, ウィ/ウェ/ウォ and ヴ are written as one sound (fan, paatii, fooku), including after ッ and before ー (`romaji()`, `src/lib/kana.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-07 A percentage rounded down one point too far — minor (not reachable today)
- **Where:** checkpoint and placement scores.
- **Steps to reproduce:** score 29 of 50. It showed 57 % instead of 58 %, because `0.58 * 100` is 57.999… The tests today have 38–43 or 10 questions, so it never showed.
- **Fix:** `Math.floor(100 * correct / total)` (`src/lib/checkpoint.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-08 A hand-edited ease factor turns a card into NaN — minor
- **Steps to reproduce:** import a backup with a card whose `ef` is 1e308, then review it. `ef` became Infinity, and the interval and due date became NaN. The card was then dropped on the next load.
- **Fix:** the ease is capped at 10 before scheduling (`src/lib/srs.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-09 The guide table is too wide on a 320 px phone — minor
- **Browser and size:** WebKit at 320 px, which is the original iPhone SE.
- **Steps to reproduce:** open `#/guide/N5`. The pass-mark column did not wrap, and the page scrolled sideways.
- **Fix:** the column may wrap (`src/pages/Guide.tsx`).
- **Test:** `e2e/no-sideways-scroll.spec.ts`.

### B-10 An answer of only zero-width characters counted as wrong — minor
- **Browser and size:** all.
- **Steps to reproduce:** in a typed question, paste U+200B U+200D U+FEFF and press Enter. It was recorded as a wrong answer and added to Mistakes; spaces alone are ignored.
- **Fix:** zero-width characters are removed before checking, so the answer is blank and ignored (`src/lib/kana.ts`, `src/components/questions.tsx`).
- **Test:** `tests/bughunt.test.ts`.

### B-11 "Progress imported." shown when storage refused the import — minor
- **Browser and size:** all.
- **Steps to reproduce:**
  1. Fill the browser storage.
  2. Import a backup in Settings. It said "Progress imported."
  3. Reload: the import is gone. The earlier progress stays intact.
- **Fix:** when the save fails, the message says the import is only in memory and asks the learner to free space and import again (`src/pages/Settings.tsx`).
- **Test:** `e2e/bughunt.spec.ts`.

### B-12 Thousands of letters in Search crash the page — minor
- **Browser:** Chromium at about 8 000 letters; Firefox and WebKit at about 20 000.
- **Steps to reproduce:** paste a very long Latin text into `#/search`. wanakana's recursive conversion overflows the stack, and the error page appears.
- **Fix:** the query is cut to 100 characters (`src/lib/search.ts`).
- **Test:** `tests/bughunt.test.ts`.

### B-13 A long query without spaces widens the Search page — minor
- **Browser:** Firefox at 60 characters; Chromium and WebKit at about 200 characters.
- **Steps to reproduce:** type `xxxx…` into Search at 375 px. The "No results for …" line ran off the screen.
- **Fix:** that line may break anywhere (`src/pages/Search.tsx`).
- **Test:** `e2e/bughunt.spec.ts`.

### B-14 iPhone Safari may delete progress after 7 days without a visit — major (data safety)
- **Browser:** Safari on iPhone and iPad, when the site is not on the home screen.
- **Fix:**
  - The app asks for persistent storage (`navigator.storage.persist()`) once there is progress.
  - When storage is not persistent, the home page shows a gentle tip: add the site to the home screen (Share → Add to Home Screen), plus an "Export backup" button. "Got it" hides the tip for 30 days.
  - Settings shows whether storage is persistent (`src/lib/persist.ts`, `src/components/PersistTip.tsx`).
- **Tests:** `tests/persist.test.ts` and `e2e/persist-tip.spec.ts`.

### B-18 Romaji of particle は / へ / を written as spelled — minor
- **Where:** the romaji under a word (Settings → Show romaji). The site shows no romaji for sentences.
- **Steps to reproduce:** turn romaji on and open こんにちは (`#/word/n5-v-0714`). It showed `konnichiha`; Hepburn writes `konnichiwa`. 11 words were affected: こんにちは, こんばんは, では, それでは, または, 実は, あるいは, もしくは, ひいては, それはいけませんね, 気を付ける.
- **Fix:**
  - `npm run data:particles` runs the tokenizer of the furigana checks (kuromoji, IPADIC) over every word. It records where a は / へ / を is a particle, or is said わ / え / お inside a set phrase, in `src/data/particles.json`. `npm run validate` fails when that file is stale.
  - The romaji under a word uses it: konnichiwa, jitsuwa, kiotsukeru.
  - Search finds the word by either spelling (konnichiwa or konnichiha).
  - Unchanged: the kana charts still write は as ha, and a typed answer must still be spelled こんにちは, not こんにちわ.
- **Tests:** `tests/particles.test.ts` and `e2e/particles-kana-drill.spec.ts`.

### B-19 The kana drill could start an empty session — minor
- **Steps to reproduce:** in `#/kana/drill`, choose Hiragana with only the extended group, or the extended group in Type mode. Start opened an empty session.
- **Fix:** the page builds the session for the current choices. When it is empty, Start is disabled and a message asks for another group, script or drill type (`src/pages/Kana.tsx`).
- **Tests:** `tests/particles.test.ts` and `e2e/particles-kana-drill.spec.ts`.

## Not fixed (minor)

### B-15 Editing the address bar by hand leaves a test without asking
- **Browser and size:** desktop browsers, all engines.
- **Steps to reproduce:**
  1. In `#/checkpoint/N5`, answer 3 questions.
  2. Type `#/learn` in the address bar. The test is left without the "leave?" prompt and its answers are lost.
- **Console:** react-router warns, "You are trying to use a blocker on a POP navigation to a location that was not created by @remix-run/router". This was the only console warning in the journeys, 54 times, all from the test scripts' own address changes.
- **Not affected:** the in-app links, the bottom bar and the Back button all ask correctly.
- **Possible fix:** a `hashchange` guard. Left as is, because react-router cannot block these navigations and phones have no such address-bar edit mid-test.

### B-16 Nav badges count ids that no longer exist
- **Steps to reproduce:** import a backup with cards or mistakes for ids that were later removed. The Review and Mistakes badges show a number, but those pages say nothing is due.
- **Possible fix:** filter the badge counts by known ids. That needs all content loaded in the layout, which every page would pay for. Moved ids are already migrated, so today only a hand-edited file gets here.

### B-17 Two tabs answering in the same millisecond lose answers
- **Steps to reproduce:** two tabs answer 12 questions each, both inside the same event-loop turn. Only 16–17 of the 24 answers are kept.
- **Not affected:** tabs 30 ms apart or more lost nothing, so a person cannot trigger this.

### B-20 Calendar edge cases
- **Day skipped by a zone:** zones that skipped a whole date (Kiritimati in 1994, Apia in 2011) can make a past streak count off by one.
- **Impossible dates in a backup:** a hand-edited backup can hold impossible day keys such as `2026-02-31`. They are counted as real dates.
- **Impact:** past dates or crafted files only.

## Console errors, warnings and failed requests

- **App runs:** none of the e2e suite, the journeys or the break-it runs logged a console error or an HTTP response of 400 or above.
- **Errors from the bugs above:** the only page errors came from B-02 (the TypeError) and B-12 (Maximum call stack size exceeded).
- **Warnings:**
  - The only warning was B-15's react-router warning.
  - React Router also warned about deep links with broken percent encoding, such as `#/kanji/%`. Those links show the friendly not-found page.
- **Failed requests:** all were chunk loads aborted by the test scripts' own navigation (`net::ERR_ABORTED`, `NS_BINDING_ABORTED`, `Load request cancelled`), or the deliberate offline runs before the service worker had installed. Those offline pages show "could not be loaded" with a Try again button.
- **Observation (not a bug):** without the service-worker cache, Search, Placement, Review, Mistakes and the conjugation drill fetch about 746 chunk files (2.8 MB) on each visit. The service worker precaches them on the first visit.
