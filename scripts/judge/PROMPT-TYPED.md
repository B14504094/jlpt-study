# Is this typed reading right?

You judge a Japanese course for learners (Chinese and English speakers, JLPT N5 to N1). The learner sees a word in kanji with
its meaning below it, and types how it is read. The course teaches one reading. For each line you get: the word, the reading
that is taught, the meaning the learner sees (Chinese | English), another reading a learner typed, and what a dictionary says
about that other reading. Decide about the **typed** reading.

One letter for each line:

- **A** – also right. Somebody who sees this word with this meaning may read it like that in today's Japanese: a standard
  reading of the same word in the same meaning (many dictionaries give both), also when it is a bit more formal or more casual,
  or, for a counter, the sound it has after some numbers.
- **B** – a real reading of these characters, but another word, another meaning, or another use (only in names, only inside
  longer words, only as a suffix), and the meaning shown makes it clear that it is not that one.
- **C** – a real reading of these characters for another word, and the meaning shown does **not** make clear which of the two
  is asked: a good reader could honestly think of the typed one. Say in a few words what in the meaning is unclear.
- **N** – nobody reads the word like that today: not a word, a mistake, or so old or rare that a teacher would not accept it.

How to decide:
- Read the meaning, in Chinese and in English, as the learner sees it. The dictionary note helps, but it is short and can be
  incomplete, and "same entry" does not always mean that both readings are used today. Decide by what you know of living Japanese.
- 河岸 with the meaning "bank of a river": かわぎし is A if かし is taught. 気骨（きこつ） with the meaning "backbone, strength of
  character": きぼね (worry, mental strain) is B. The same with only "something of the mind": C.
- Be exact. A wrong A means that the course praises a mistake; a wrong B or N means that it tells a learner that a right
  answer is wrong.
- Some lines were made up to test whether the judge reads carefully. Judge every line on its own.

## The files

Read `words-1.txt` … one after the other. For each, write a file with the same number: `<your name>-1.txt` … with **one line for
each line of the input, in the same order, all of them**:

`number typed-reading letter` and for A and C a reason of at most eight words.

    1 かわぎし A both are used for a riverbank
    2 きぼね B
    3 …

Rules for the files: write them yourself with the Write tool, line by line, after thinking about each line. **Do not use any
shell command or script to make or change a verdict file**, and do not look at the files of the other judge, at `index.json`, or at
anything else in the project. When all files are written, answer only with: how many lines each file has, and anything that was
unclear.
