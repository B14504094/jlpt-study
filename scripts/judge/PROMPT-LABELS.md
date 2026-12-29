# Is it a verb, and which kind?

You judge the word labels of a Japanese course (JLPT N5 to N1, for Chinese and English speakers). A wrong label is taught to
many people, so be exact. Decide by what is said and written in **today's Japanese**; dictionaries mark many nouns as 「する verb」
that nobody uses like that, so do not lean on them. Every line stands on its own. Some lines were made up to test whether the
judge reads carefully.

## Files `suru-N.txt` : does the noun become a verb with する?

Each line: number, word（reading） | meaning in Chinese | meaning in English (what the course teaches).

- **Y** – 「<word>する」 is an ordinary verb of today's Japanese (spoken or written, also formal, technical or in the news), in one
  of the meanings shown or as the plain action or event of the noun. A teacher would show its verb forms (〜します, 〜した, 〜して).
- **N** – it is not: nobody would say or write it; or people say 「<word>をする / になる / だ / がある」 but not 「<word>する」 directly;
  or 「<word>する」 is only a rarity, or slang, or means something that is not in the meanings shown.

Ask yourself for each word: can I say a natural sentence with 「<word>した」 or 「<word>して」, without を? If you have to search for
one, it is N.

## Files `verb-N.txt` : with を or without?

Each line: a verb in its dictionary form with the meaning shown. Which label is right **for that meaning**?

- **T** – transitive only (他動詞): it takes what is acted on with を (窓を閉める).
- **I** – intransitive only (自動詞): no object with を. A を of the place one passes or leaves (道を歩く, 家を出る) is not an object:
  such a verb is I. So is one whose partner stands with に or と.
- **B** – both are ordinary in the meaning shown: 「Xを<verb>」 and 「Xが<verb>」 where X is the same kind of thing (店を開く, 店が開く);
  or the verb takes を for an object in one of the meanings shown and has no object in another.

## What to write

For each input file one file with the same number, in this folder: `<your name>-suru-1.txt` …, `<your name>-verb-1.txt` …, with
**one line for each line of the input, in the same order, all of them**: the number, a space, the letter. For N, and for B, add a
reason of at most eight words.

    1 Y
    2 N people say 〜をする only
    3 Y

Rules: write the files yourself with the Write tool, after thinking about each line. **Do not use any shell command or script to
make or change a verdict file**, and do not look at the files of the other judge or at anything else in the project. When all
files are written, answer only with how many lines each file has, and anything that was unclear.
