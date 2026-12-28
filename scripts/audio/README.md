# The recordings

Everything the site says aloud is recorded with [VOICEVOX Nemo](https://voicevox.hiroshiba.jp/nemo/): one small MP3 (mono,
22.05 kHz, 32 kbit/s) for each line, word and sentence, under `audio/`. A text without a recording is read by the voice of the
device, so nothing breaks when these scripts are not run after a change of the content.

Its terms (https://voicevox.hiroshiba.jp/nemo/term/) allow any use, commercial or not, with the credit "VOICEVOX Nemo" (it
is on the About page and in the listening player). Not allowed: use without the credit, passing the voices off as somebody's,
indecent or illegal content, and **use for machine learning**.

| Part | Voice | Style |
| --- | --- | --- |
| N, narrator, words, sentences | 女声4 | 10003 |
| F | 女声1 | 10005 |
| F2 | 女声3 | 10004 |
| M | 男声2 | 10000 |
| M2 | 男声1 | 10001 |

## After new or changed texts

Once: the engine from https://github.com/VOICEVOX/voicevox_nemo_engine/releases, a Python environment with `numpy`, `lameenc`,
`fugashi`, `faster-whisper` and `praat-parselmouth` (the program Praat as a library), and the dictionary folder of UniDic (`unidic-lite`). None of it is in this project.

1. Start the engine: `run.exe --host 127.0.0.1 --port 50121 --use_gpu` (another address: the variable `VOICEVOX`).
2. `npm run audio:list` writes the texts to `.audio/texts.json`.
3. `python -I scripts/audio/readings.py <dicdir>` compares every reading with our furigana and writes
   `content/audio/corrections.json`. What it prints has to be decided by a person, in `content/audio/accents.json`
   (word|reading → accent, or "engine") or `content/audio/phrases.json` ([the text has, the engine says, it should be]); then again.
4. `python -I scripts/audio/record.py` makes the files that are missing, and only those. `--tidy` removes those of texts that are gone.
   Each new recording is measured at once (see "The melody"); a wrong one is said again with another melody until it is right.
   It names those it found no right melody for.
5. **`python -I scripts/audio/melody.py`, always, after every recording**: measures every word on its own and every very short line,
   and ends with an error when more than 1 in 100 is wrong, or any word of N5 or N4. `--sentences 500` does a sample of the longer lines.
6. `python -I scripts/audio/hear.py <dicdir> 200` turns some back into text and compares.

The name of a file comes from its speaker, text and reading (`src/lib/recordings.ts`), so a file is committed once and never
changes. To replace one that is published already, give its key the next number in `src/data/retakes.json`
(`{ "N|橋|はし": 2 }`): it gets a new name, and nobody keeps the old sound.

`npm run validate` says how many texts have no recording.

## The melody

A word has to fall after the right mora and nowhere else; a flat word does not fall. The accent in the query can be right and the
sound still wrong, so `melody.py` measures the finished file with Praat, never the settings.

**What goes wrong.** The voice of the narrator (10003) is often not sure whether the last vowel before a silence has a voice. Then the
engine gives the average of a pitch and of none: 駅 キ 4.0 (55 Hz), 荷物 ツ 0.4 (its pitch is the logarithm of the frequency, a
right one is 4.7 to 5.8). No voice is that low, so the sound squeaks up or disappears, and only the rising part of the word is left.
Some short words also rise after the first mora (涙). Inside a sentence the same words are right.

**How it is put right** (`takes` in `record.py`): the impossible value is replaced by a natural low one (`end`); if that is not enough,
the word gets the melody that it has before 「が」 (`ga`) or after 「この」 (`this`), then the same with a clearer fall (`ga 0.3`), a longer
last vowel, or a whispered one. The first that the check finds right is taken, and its name is written to
`content/audio/melodies.json`, so the same recording can be made again. The voice stays the same.

**To repair published files**: `melody.py --repair` looks for a right melody for every wrong one and raises its number in
`src/data/retakes.json`; then `npm run audio:list` and `record.py --tidy`. Files that are right are not touched.

**Is the check itself right?** `melody.py --test`: 30 words that are surely right have to pass, and 30 that the engine says wrong
by itself have to be found. Run it after every change of the rules. What it takes care of: a pitch read an octave too high or low
(the harmonics decide), a creaky or whispered end (no fall by itself; but the voice has to be on its way down before it), the late
fall in ン, ー and long vowels, the dip on る and つ, and the slow sinking of a flat word (only a step of 4 semitones is a fall). It also
looks inside the last mora, where a word can jump back up to the height of its accent (握手, 移る). In longer lines a
small or lost fall is normal speech: only a clear rise after the accent and a squeak at the end count there.
