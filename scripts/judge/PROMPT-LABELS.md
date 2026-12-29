# Word labels: is it a verb, and which kind? な or の before a noun?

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

## Files `na-N.txt` : な, の, both, or neither before a noun?

Each line: number, word（reading） | meaning in Chinese | meaning in English. **How does a careful speaker of today's Japanese put
it in front of a noun, with the meaning shown?** Careful means: what a newspaper, a textbook or a good teacher would write, not
advertising, the internet, jokes, rare or old uses. A 〜 stands for another word: judge the whole.

- **N** – な: 「Xな＋noun」 is the ordinary way (瀟洒な建物). 「Xの＋noun」 in the same describing sense is wrong or odd.
- **B** – both are ordinary in the meaning shown, both describing the noun. If one of the two is clearly rare, choose N or O.
- **O** – の: careful speakers do not say 「Xな＋noun」, but 「Xの＋noun」 is an ordinary way to **describe** the noun. The noun *is* X:
  名門の学校 → その学校は名門だ.
- **X** – neither: a plain noun, whose の only links it to another noun (会議の時間: the time is not a meeting), or an adverb, a
  verb-like word, an expression that does not describe a following noun. A noun that names a thing, a person, an event or a
  feeling is X, also when 「〜だ」 can follow it in some sentence.

Test な with an ordinary noun after it (人, 話, 場所, 考え …): 「なので」「なのに」「なの」「なんです」「なわけ」 follow every noun and prove nothing.
If you have to search for a phrase, or would correct it in a learner's essay, it is not N or B.

After N and O write the phrase you had in mind, after B both with a / between them, after X nothing.

    1 N 瀟洒な建物
    2 X
    3 O 名門の学校

(How the answers are used: N goes to the list `na` of content/vocab/labels.json, B to `naNo`, O to `no`, X to `neither`. Where the two
judges differ, or a word is hard, two fresh judges answer 「is Xな ordinary?」 and 「is Xの ordinary as a description?」 separately, and
the majority of the four decides.)

## What to write

For each input file one file with the same number, in this folder: `<your name>-suru-1.txt` …, `<your name>-verb-1.txt` …, `<your name>-na-1.txt` …, with
**one line for each line of the input, in the same order, all of them**: the number, a space, the letter. In the `suru` and
`verb` files add a reason of at most eight words for N and for B.

    1 Y
    2 N people say 〜をする only
    3 Y

Rules: write the files yourself with the Write tool, after thinking about each line. **Do not use any shell command or script to
make or change a verdict file**, and do not look at the files of the other judge or at anything else in the project. When all
files are written, answer only with how many lines each file has, and anything that was unclear.
