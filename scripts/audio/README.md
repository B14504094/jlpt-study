# The recordings

Everything the site says aloud is recorded with [VOICEVOX Nemo](https://voicevox.hiroshiba.jp/nemo/): one small MP3 (mono,
24 kHz, 32 kbit/s) for each line, word and sentence, under `audio/`. A text without a recording is read by the voice of the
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
`fugashi` and `faster-whisper`, and the dictionary folder of UniDic (`unidic-lite`). None of it is in this project.

1. Start the engine: `run.exe --host 127.0.0.1 --port 50121 --use_gpu` (another address: the variable `VOICEVOX`).
2. `npm run audio:list` writes the texts to `.audio/texts.json`.
3. `python -I scripts/audio/readings.py <dicdir>` compares every reading with our furigana and writes
   `content/audio/corrections.json`. What it prints has to be decided by a person, in `content/audio/accents.json`
   (word|reading → accent, or "engine") or `content/audio/phrases.json` ([the text has, the engine says, it should be]); then again.
4. `python -I scripts/audio/record.py` makes the files that are missing, and only those. `--tidy` removes those of texts that are gone.
5. `python -I scripts/audio/hear.py <dicdir> 200` turns some back into text and compares.

The name of a file comes from its speaker, text and reading (`src/lib/recordings.ts`), so a file is committed once and never
changes. To replace one that is published already, give its key the next number in `src/data/retakes.json`
(`{ "N|橋|はし": 2 }`): it gets a new name, and nobody keeps the old sound.

`npm run validate` says how many texts have no recording.
