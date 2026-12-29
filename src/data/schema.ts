import { KANJI_TAGS } from '../lib/readerPath.ts'
import { z } from 'zod'
import type { CheckedGrammar, CheckedKanji, CheckedVocab } from '../lib/checked.ts'
import { ADJ_FORMS, VERB_FORMS } from '../lib/conjugate.ts'

export const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
export const LevelSchema = z.enum(LEVELS)
export type Level = (typeof LEVELS)[number]

/** Simplified part-of-speech codes (mapped from JMdict tags at import time). */
export const POS = [
  'n', 'pn', 'num', 'ctr',
  'v1', 'v5', 'vk', 'vs', 'vz', 'vi', 'vt',
  'adj-i', 'adj-na', 'adj-no', 'adj-pn',
  'adv', 'prt', 'conj', 'int', 'exp', 'aux', 'pref', 'suf',
] as const
export type Pos = (typeof POS)[number]

/** Topic tags for vocabulary. */
export const TAGS = [
  'basic', 'greetings', 'question', 'people', 'family', 'body', 'health',
  'food', 'home', 'clothing', 'school', 'work', 'travel', 'transport',
  'places', 'nature', 'weather', 'animals', 'time', 'numbers', 'colors',
  'shopping', 'hobbies', 'communication', 'feelings', 'daily', 'describing',
  'position', 'technology', 'society', 'culture', 'abstract',
] as const
export type Tag = (typeof TAGS)[number]

const text = z.string().min(1).refine((s) => s.trim() === s && s.trim().length > 0, {
  message: 'must be non-empty with no leading/trailing spaces',
})

export const LocalizedSchema = z.strictObject({ en: text, zhHant: text })
export type Localized = z.infer<typeof LocalizedSchema>

export const ExampleSchema = z.strictObject({
  ja: text,
  furigana: text,
  en: text,
  zhHant: text,
})
export type Example = z.infer<typeof ExampleSchema>

export const VocabExampleSchema = ExampleSchema.extend({
  /** The word exactly as it appears (possibly inflected) inside `ja`. */
  target: text,
})

export const VocabItemSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-v-\d{4}$/),
  level: LevelSchema,
  lesson: z.number().int().positive(),
  word: text,
  reading: text,
  alt: z.array(text).optional(),
  /**
   * Other accepted readings of the same word with the same meaning (kana, different from
   * `reading`), hand-made in content/vocab/readings.json. Accepted when typing, never offered
   * as a wrong option.
   */
  readings: z.array(text).optional(),
  /**
   * Readings of other vocabulary items (any level) written the same way: different words
   * (人気 にんき / ひとけ). Derived by the merge; not accepted when typing, but never offered as a
   * wrong reading in a sentence.
   */
  homographs: z.array(text).optional(),
  /**
   * Typing the reading of the word shown alone with its meaning (content/vocab/typed.json, judged): `also` are readings of
   * the same characters that fit that meaning as well (in a sentence only one of them may be right); `others` belong to
   * another word or meaning: they are not counted as wrong, the learner tries again.
   */
  also: z.array(text).optional(),
  others: z.array(text).optional(),
  /** Where the word is said in another way after a number or another word: 三歩 さんぽ (furigana markup), shown on its card. */
  after: z.array(text).optional(),
  /**
   * Other written forms (any level) that have the same reading as this word and are other
   * vocabulary items, e.g. 測る / 計る / 量る. Derived by the merge; never offered as wrong spellings.
   */
  spellings: z.array(text).optional(),
  /**
   * For readers of Chinese (derived by the merge): `same` when the word, written in Traditional characters, is
   * its own Chinese meaning (学生 → 學生); `false` when it is a false friend (手紙). Kana words have neither.
   */
  zh: z.enum(['same', 'false']).optional(),
  pos: z.array(z.enum(POS)).min(1),
  /** Required on every verb: 1 = 五段, 2 = 一段, 3 = する / 来る (also nouns that take する). */
  verbGroup: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  /** Required on every adjective: い-adjective or な-adjective. */
  adjType: z.enum(['i', 'na']).optional(),
  meanings: z.strictObject({
    en: z.array(text).min(1),
    zhHant: z.array(text).min(1),
  }),
  example: VocabExampleSchema,
  tags: z.array(z.enum(TAGS)).min(1),
})
/** Where the old words of a level stand among its vocabulary lessons: in none (src/data/index.ts `loadOldWords`). */
export const OLD_LESSON = 0
/** A word people no longer say (content/vocab/old.json): on the level's list of old words, never practised or tested. */
export const OldWordSchema = VocabItemSchema.extend({
  lesson: z.literal(OLD_LESSON),
  /** What people say now, with furigana; empty when the thing itself is gone. */
  now: z.array(text),
  note: LocalizedSchema,
})
export type OldWord = z.infer<typeof OldWordSchema>

/** `checked`: the judged wrong options (src/lib/checked.ts), put on by `loadOptions` (src/data/options.ts) before practising or testing. */
export type VocabItem = z.infer<typeof VocabItemSchema> & { checked?: CheckedVocab }

export const BLANK = '（　）'

export const GrammarFillSchema = z.strictObject({
  kind: z.enum(['form', 'particle']),
  /** Sentence containing exactly one blank written as （　）. */
  ja: text,
  furigana: text,
  /** Four choices (furigana markup allowed). */
  options: z.array(text).length(4),
  answer: z.number().int().min(0).max(3),
  en: text,
  zhHant: text,
})
export type GrammarFill = z.infer<typeof GrammarFillSchema>

export const GrammarOrderSchema = z.strictObject({
  /** Text before the four blanks (furigana markup; may be empty). */
  prefix: z.string(),
  /** The four pieces in their one correct order (furigana markup). */
  pieces: z.array(text).length(4),
  /** Text after the four blanks (furigana markup; may be empty). */
  suffix: z.string(),
  en: text,
  zhHant: text,
})
export type GrammarOrder = z.infer<typeof GrammarOrderSchema>

export const GrammarPointSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-g-\d{3}$/),
  level: LevelSchema,
  lesson: z.number().int().positive(),
  pattern: text,
  formation: text,
  meaning: LocalizedSchema,
  explanation: LocalizedSchema,
  notes: LocalizedSchema,
  /** Regular expressions; every example must match at least one. */
  keys: z.array(text).min(1),
  examples: z.array(ExampleSchema).min(3),
  similar: z.array(z.string().regex(/^n[1-5]-g-\d{3}$/)),
  fill: z.array(GrammarFillSchema).min(2),
  order: z.array(GrammarOrderSchema).min(1),
})
/** `near`: the names of its similar points of other levels, put on by the build (scripts/vite-lesson-data.ts). */
export type GrammarPoint = z.infer<typeof GrammarPointSchema> & { checked?: CheckedGrammar; near?: readonly NearPoint[] }
export type NearPoint = Pick<z.infer<typeof GrammarPointSchema>, 'id' | 'pattern' | 'meaning'>

export const GrammarFileSchema = z.strictObject({
  level: LevelSchema,
  lessons: z.array(z.strictObject({ lesson: z.number().int().positive(), title: LocalizedSchema })).min(1),
  points: z.array(GrammarPointSchema).min(1),
})
export type GrammarFile = z.infer<typeof GrammarFileSchema>

const refId = z.string().regex(/^n[1-5]-[vg]-\d{3,4}$/)

export const ParaphraseSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-p-\d{3}$/),
  ja: text,
  furigana: text,
  /** Four candidate sentences (furigana markup); one means the same as `ja`. */
  options: z.array(text).length(4),
  answer: z.number().int().min(0).max(3),
  explain: LocalizedSchema,
  refs: z.array(refId),
})
export type Paraphrase = z.infer<typeof ParaphraseSchema>

export const PassageSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-r-\d{3}$/),
  title: LocalizedSchema,
  /** Paragraphs in furigana markup. */
  paragraphs: z.array(text).min(1),
  translation: LocalizedSchema,
  questions: z
    .array(
      z.strictObject({
        q: text,
        options: z.array(text).length(4),
        answer: z.number().int().min(0).max(3),
        explain: LocalizedSchema,
      }),
    )
    .min(2),
  refs: z.array(refId),
})
export type Passage = z.infer<typeof PassageSchema>

/** 用法 (N4–N1): four sentences that all contain the word; only one uses it correctly. */
export const UsageSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-u-\d{3}$/),
  /** The vocabulary item whose use is tested. */
  word: z.string().regex(/^n[1-5]-v-\d{4}$/),
  /** Four sentences in furigana markup. */
  options: z.array(text).length(4),
  answer: z.number().int().min(0).max(3),
  /** Translation of the correct sentence. */
  translation: LocalizedSchema,
  /** Why the answer is right and what is wrong with each other sentence. */
  explain: LocalizedSchema,
})
export type Usage = z.infer<typeof UsageSchema>

/**
 * 語形成 (N2): a sentence with the prefix or suffix of a word left out (（　）責任, 国際（　）);
 * the learner picks the affix. Drafted by `npm run data:wordform`, which checks the wrong
 * options against JMdict; the writer adds the sentence, translation and explanation.
 */
export const WordFormationSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-wf-\d{3}$/),
  /** The whole word (無責任) and its reading. */
  word: text,
  reading: text,
  /** The affix tested and its reading in this word. */
  affix: text,
  affixReading: text,
  position: z.enum(['prefix', 'suffix']),
  /** Vocabulary id of the stem (責任). */
  stem: z.string().regex(/^n[1-5]-v-\d{4}$/),
  /** Four affixes; the wrong ones make no word with the stem. */
  options: z.array(text).length(4),
  answer: z.number().int().min(0).max(3),
  /** A sentence in furigana markup that contains the word once, as {word|reading}. */
  sentence: text,
  translation: LocalizedSchema,
  /** What the affix adds, and why the other affixes do not fit. */
  explain: LocalizedSchema,
})
export type WordFormation = z.infer<typeof WordFormationSchema>

export const CheckpointDataSchema = z.strictObject({
  level: LevelSchema,
  paraphrase: z.array(ParaphraseSchema).min(6),
  passages: z.array(PassageSchema).min(2),
  /** 用法 items, from N4 on. */
  usage: z.array(UsageSchema).optional(),
  /** 語形成 items (N2), merged in from `content/word-formation/<level>.json`. */
  wordFormation: z.array(WordFormationSchema).optional(),
})
export type CheckpointData = z.infer<typeof CheckpointDataSchema>


// ---------- conjugation reference ----------

const grammarId = z.string().regex(/^n[1-5]-g-\d{3}$/)

/** A word in its dictionary form, as written and in kana. */
export const ConjWordSchema = z.strictObject({ word: text, reading: text })
export type ConjWord = z.infer<typeof ConjWordSchema>

export const ConjGlossedWordSchema = ConjWordSchema.extend({ meaning: LocalizedSchema })
export type ConjGlossedWord = z.infer<typeof ConjGlossedWordSchema>

const verbGroupSchema = z.union([z.literal(1), z.literal(2), z.literal(3)])

/**
 * The conjugation lessons of the study path, in teaching order: N5 from the verb groups to the た-form,
 * N4 from the potential to the causative-passive (src/lib/conjLessons.ts says what each one drills).
 */
export const CONJ_LESSONS = [
  'groups',
  'masu',
  'adj',
  'te',
  'nai',
  'dict',
  'ta',
  'potential',
  'volitional',
  'ba',
  'imperative',
  'passive',
  'causative',
  'causativePassive',
] as const
export type ConjLessonId = (typeof CONJ_LESSONS)[number]

/**
 * Explanations for the conjugation reference page, the drill feedback and the
 * checkpoint explanations. Prose may contain furigana markup; every conjugated
 * example is produced by `conjugate()` from the dictionary forms listed here.
 */
export const ConjReferenceSchema = z.strictObject({
  intro: LocalizedSchema,
  groups: z
    .array(
      z.strictObject({
        group: verbGroupSchema,
        /** Japanese name of the group (五段動詞 …). */
        ja: text,
        /** Short label used in rules and answer choices (Group 1 / 第Ⅰ類). */
        short: LocalizedSchema,
        name: LocalizedSchema,
        about: LocalizedSchema,
        examples: z.array(ConjWordSchema).min(2),
      }),
    )
    .length(3),
  /** How to tell which group a verb belongs to: the steps, in the order they are applied. */
  identify: z.strictObject({
    /** する, 来る and noun + する */
    group3: LocalizedSchema,
    /** not ending in る → Group 1 */
    notRu: LocalizedSchema,
    /** あ / う / お row + る → Group 1 */
    otherRu: LocalizedSchema,
    /** い / え row + る → usually Group 2 */
    ieRu: LocalizedSchema,
    /** working from the ます-form */
    fromMasu: LocalizedSchema,
  }),
  /** Group 1 verbs that look like Group 2. */
  lookalikes: z.strictObject({
    intro: LocalizedSchema,
    verbs: z.array(ConjGlossedWordSchema).min(13),
    /** Verbs that sound the same but belong to different groups. */
    pairs: z.array(z.strictObject({ g1: ConjGlossedWordSchema, g2: ConjGlossedWordSchema })).min(1),
  }),
  forms: z
    .array(
      z.strictObject({
        form: z.enum(VERB_FORMS),
        use: LocalizedSchema,
        rules: z.strictObject({ g1: LocalizedSchema, g2: LocalizedSchema, g3: LocalizedSchema }),
        examples: z.strictObject({ g1: ConjWordSchema, g2: ConjWordSchema }),
        /** Grammar points that use the form. */
        grammar: z.array(grammarId),
      }),
    )
    .length(VERB_FORMS.length),
  /** て / た sound changes of Group 1, one row per set of endings. */
  teTa: z.strictObject({
    intro: LocalizedSchema,
    rows: z
      .array(z.strictObject({ endings: z.array(text).min(1), te: text, ta: text, examples: z.array(ConjWordSchema).min(1) }))
      .min(5),
  }),
  /** One note per `ConjException`, shown wherever the exceptional form appears. */
  exceptions: z.strictObject({
    iku: LocalizedSchema,
    tou: LocalizedSchema,
    aru: LocalizedSchema,
    honorific: LocalizedSchema,
    kureru: LocalizedSchema,
    ii: LocalizedSchema,
    kanjiSuru: LocalizedSchema,
    zuru: LocalizedSchema,
  }),
  irregular: z.strictObject({ intro: LocalizedSchema, suru: LocalizedSchema, kuru: LocalizedSchema, aru: LocalizedSchema }),
  honorific: z.strictObject({ intro: LocalizedSchema, verbs: z.array(ConjGlossedWordSchema).min(4) }),
  adjectives: z.strictObject({
    intro: LocalizedSchema,
    types: z.strictObject({
      i: z.strictObject({ ja: text, name: LocalizedSchema, about: LocalizedSchema, example: ConjWordSchema }),
      na: z.strictObject({ ja: text, name: LocalizedSchema, about: LocalizedSchema, example: ConjWordSchema }),
    }),
    forms: z
      .array(
        z.strictObject({
          form: z.enum(ADJ_FORMS),
          rules: z.strictObject({ i: LocalizedSchema, na: LocalizedSchema }),
          grammar: z.array(grammarId),
        }),
      )
      .length(ADJ_FORMS.length),
    notes: z.array(LocalizedSchema),
  }),
  /** The study path's conjugation lessons: a title and the one-line rule shown above the table. */
  lessons: z
    .array(
      z.strictObject({
        id: z.enum(CONJ_LESSONS),
        title: LocalizedSchema,
        rule: LocalizedSchema,
        /** How to tell each verb group (the groups lesson; the other lessons take the rules of their forms). */
        table: z.strictObject({ g1: LocalizedSchema, g2: LocalizedSchema, g3: LocalizedSchema }).optional(),
      }),
    )
    .length(CONJ_LESSONS.length),
})
export type ConjReference = z.infer<typeof ConjReferenceSchema>

// =====================================================================
// Modules beyond vocabulary and grammar. In all of them Japanese text is
// written in furigana markup ({学校|がっこう}に{行|い}きます。): one field,
// every kanji with its reading.
// =====================================================================

/** A Japanese sentence (furigana markup) with its translations. */
export const JaLineSchema = z.strictObject({ ja: text, en: text, zhHant: text })
export type JaLine = z.infer<typeof JaLineSchema>

// ---------- topics: reference pages with a drill ----------

export const TOPICS = [
  'pronunciation',
  'pitch-accent',
  'onyomi',
  'sentence-basics',
  'polite-plain',
  'particles',
  'particles-place',
  'particles-linking',
  'numbers',
  'counters',
  'kosoado',
  'kosoado-places',
  'question-words',
  'question-how',
  'conjunctions',
  'conjunctions-contrast',
  'ending-particles',
  'ending-combinations',
  'giving-receiving',
  'transitivity',
  'keigo',
  'keigo-situations',
  'casual',
  'casual-register',
  'onomatopoeia',
  'onomatopoeia-forms',
  'idioms',
  'set-phrases',
  'proverbs',
  'proverbs-compared',
  'yojijukugo',
  'loanwords',
  'confusables',
  'near-synonyms',
  'noun-clauses',
  'done-and-change',
  'if-forms',
  'seems-heard',
  'be-let-make',
] as const
export type TopicId = (typeof TOPICS)[number]
export const TopicIdSchema = z.enum(TOPICS)

/** A table cell: a string is Japanese (furigana markup), an object is text in both languages. */
const cell = z.union([text, LocalizedSchema])

const PairWordSchema = z.strictObject({ ja: text, meaning: LocalizedSchema })

export const TopicBlockSchema = z.discriminatedUnion('type', [
  /** A paragraph of explanation. */
  z.strictObject({
    type: z.literal('text'),
    /** Written for one kind of reader only: the comparison with Chinese (lib/topicReader.ts). */
    for: z.enum(['chinese', 'other']).optional(),
    text: LocalizedSchema,
  }),
  /** Example sentences. */
  z.strictObject({
    type: z.literal('examples'),
    items: z.array(JaLineSchema.extend({ note: LocalizedSchema.optional() })).min(1),
  }),
  z.strictObject({
    type: z.literal('table'),
    caption: LocalizedSchema.optional(),
    head: z.array(LocalizedSchema).min(2),
    rows: z.array(z.array(cell).min(2)).min(1),
  }),
  /** A list of words or expressions with their meaning. */
  z.strictObject({
    type: z.literal('terms'),
    items: z.array(z.strictObject({ ja: text, meaning: LocalizedSchema, note: LocalizedSchema.optional() })).min(1),
  }),
  /** Two words or forms that are easily taken for each other, side by side, each with its sound. */
  z.strictObject({
    type: z.literal('pairs'),
    items: z.array(z.strictObject({ a: PairWordSchema, b: PairWordSchema })).min(1),
  }),
  z.strictObject({
    type: z.literal('dialogue'),
    lines: z.array(JaLineSchema.extend({ speaker: text })).min(2),
  }),
  /** Pitch accent: `accent` is the mora after which the pitch falls (0 = it never falls). */
  z.strictObject({
    type: z.literal('pitch'),
    items: z
      .array(z.strictObject({ word: text, reading: text, accent: z.number().int().min(0), meaning: LocalizedSchema }))
      .min(1),
  }),
])
export type TopicBlock = z.infer<typeof TopicBlockSchema>

export const TopicQuizSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-q-[a-z-]+-\d{2}$/),
  /** The question in the learner's language. At least one of `ask` and `ja` is needed. */
  ask: LocalizedSchema.optional(),
  /** A word that is heard (kana, one of the options): only asked in the chapter's own practice, with a Japanese voice. */
  hear: text.optional(),
  /** A Japanese sentence; it may contain one blank （　）. */
  ja: text.optional(),
  /** Two to four choices: all Japanese (strings) or all in both languages (objects). */
  options: z.union([z.array(text).min(2).max(4), z.array(LocalizedSchema).min(2).max(4)]),
  answer: z.number().int().min(0).max(3),
  /** Translation of the complete Japanese sentence. */
  translation: LocalizedSchema.optional(),
  /** Words not taught yet, shown with their meaning under the question: kana only, for the first steps (and 診る, scripts/lib/checks.ts). */
  gloss: z.array(z.strictObject({ ja: text, meaning: LocalizedSchema })).min(1).optional(),
  /** The part of `ja` whose reading is asked: it is underlined, without furigana. */
  read: text.optional(),
  /**
   * true: anybody who reads Chinese answers it without Japanese, so a reader of Chinese is not asked it
   * (lib/topicReader.ts). false: the kanji match the answer, but they do not give it away (checked by hand).
   */
  free: z.boolean().optional(),
  explain: LocalizedSchema,
})
export type TopicQuiz = z.infer<typeof TopicQuizSchema>

export const TopicSectionSchema = z.strictObject({
  /** Unique within the topic (all levels). */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: LocalizedSchema,
  /** Written for one kind of reader only (lib/topicReader.ts). */
  for: z.enum(['chinese', 'other']).optional(),
  blocks: z.array(TopicBlockSchema).min(1),
  quiz: z.array(TopicQuizSchema),
})
export type TopicSection = z.infer<typeof TopicSectionSchema>

/** content/topics/<topic>/<level>.json */
export const TopicLevelSchema = z.strictObject({
  topic: TopicIdSchema,
  level: LevelSchema,
  sections: z.array(TopicSectionSchema).min(1),
})
export type TopicLevel = z.infer<typeof TopicLevelSchema>

/** src/data/topics/<topic>.json: every level of one topic. */
export const TopicFileSchema = z.strictObject({
  id: TopicIdSchema,
  levels: z.array(z.strictObject({ level: LevelSchema, sections: z.array(TopicSectionSchema).min(1) })).min(1),
})
export type TopicFile = z.infer<typeof TopicFileSchema>

// ---------- written questions (content/drills) ----------

/** 中文式日文, 搭配, 用法, 相似文法, 同字不同音, 生活日語 (src/lib/drills.ts). */
export const DRILL_KINDS = ['mistake', 'partner', 'usage', 'similar', 'sameKanji', 'life'] as const
export type DrillKind = (typeof DRILL_KINDS)[number]

export const DrillSchema = z.strictObject({
  /** Lasting: a mistake or a report names it. */
  id: z.string().regex(/^n[1-5]-d-\d{4}$/),
  kind: z.enum(DRILL_KINDS),
  /** The lesson (`vocab:3`, `grammar:12`) after which every word and pattern in it is taught: scripts/drills.ts. */
  step: z.string().regex(/^(vocab|grammar):\d+$/),
  /** The words and grammar points it is about; an answer counts for the first. */
  items: z.array(z.string()).min(1).max(4),
  /** The situation or the question, in the learner's language. */
  ask: LocalizedSchema.optional(),
  /** Daily life: heard, read, or said by the learner. */
  mode: z.enum(['hear', 'read', 'say']).optional(),
  /** The sentence (with one （　） for a blank), the text that is heard or read, or the word whose use is asked. */
  ja: text.optional(),
  /** The part of `ja` whose reading is asked. */
  read: text.optional(),
  /** A mistake: the sentence in parts, and which one is wrong. */
  parts: z.array(text).min(2).max(7).optional(),
  bad: z.number().int().min(0).optional(),
  right: z.union([text, LocalizedSchema]),
  wrong: z.union([z.array(text).min(1).max(5), z.array(LocalizedSchema).min(1).max(5)]),
  /** What the right sentence means. */
  mean: LocalizedSchema.optional(),
  /** Daily life: words of a real announcement or sign that no lesson has taught yet, shown with their meaning. */
  gloss: z.array(z.strictObject({ ja: text, meaning: LocalizedSchema })).min(1).max(3).optional(),
  /** Why, in one line. */
  why: LocalizedSchema,
  /** Checked by hand: its kanji match the right option, but do not give it away. */
  free: z.literal(false).optional(),
})
export type Drill = z.infer<typeof DrillSchema>

/**
 * One more sentence for a word or a grammar point (content/extra/<level>.json, scripts/extra.ts). It is for practice
 * only: no page shows it before it is asked.
 */
export const ExtraSentenceSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-s-\d{4}$/),
  /** The word or the grammar point. */
  item: z.string().regex(/^n[1-5]-[vg]-\d{3,4}$/),
  /** The lesson after which everything in it is taught: it is not asked before the learner has come that far. */
  step: z.string().regex(/^(vocab|grammar):\d+$/),
  /** The sentence with one （　）, what stands there, and what cannot. */
  ja: text,
  right: text,
  wrong: z.array(text).min(3).max(5),
  en: text,
  zhHant: text,
  /** Given its meaning, another word could be typed there too: it is only asked with options. */
  typed: z.literal(false).optional(),
})
export type ExtraSentence = z.infer<typeof ExtraSentenceSchema>

/** A short talk or message for one lesson, with questions about what it means. */
export const DialogueSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-t-\d{3}$/),
  /** The lesson it belongs to, and the lesson after which everything in it is taught. */
  lesson: z.string().regex(/^(vocab|grammar):\d+$/),
  step: z.string().regex(/^(vocab|grammar):\d+$/),
  /** Who talks to whom, where. */
  scene: LocalizedSchema,
  lines: z.array(z.strictObject({ ja: text, en: text, zhHant: text })).min(4).max(6),
  questions: z.array(z.strictObject({ ask: LocalizedSchema, right: LocalizedSchema, wrong: z.array(LocalizedSchema).min(2).max(4), why: LocalizedSchema })).min(1).max(2),
})
export type Dialogue = z.infer<typeof DialogueSchema>

export const ExtraFileSchema = z.strictObject({ sentences: z.array(ExtraSentenceSchema), dialogues: z.array(DialogueSchema) })
export type ExtraFile = z.infer<typeof ExtraFileSchema>

export const TOPIC_GROUPS = ['foundations', 'core', 'expressions'] as const
export type TopicGroup = (typeof TOPIC_GROUPS)[number]

/** content/topics/index.json: titles and the levels at which each topic is taught. */
export const TopicIndexSchema = z
  .array(
    z.strictObject({
      id: TopicIdSchema,
      group: z.enum(TOPIC_GROUPS),
      /** Number of the module in the project brief (2–13). */
      module: z.number().int().min(1).max(19),
      ja: text,
      title: LocalizedSchema,
      summary: LocalizedSchema,
      /** Only for readers of Chinese: the lists of the other profile leave it out (lib/topicReader.ts). */
      for: z.literal('chinese').optional(),
      /** Levels at which the topic must have content. */
      levels: z.array(LevelSchema).min(1),
    }),
  )
  .length(TOPICS.length)
export type TopicIndex = z.infer<typeof TopicIndexSchema>

// ---------- kanji ----------

const vocabId = z.string().regex(/^n[1-5]-v-\d{4}$/)

export const KanjiSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-k-\d{3,4}$/),
  level: LevelSchema,
  lesson: z.number().int().positive(),
  char: z.string().min(1).max(2),
  /** On readings in katakana, kun readings in hiragana (`.` before okurigana, `-` for affixes), as in KANJIDIC2. */
  on: z.array(text),
  kun: z.array(text),
  meanings: z.strictObject({ en: z.array(text).min(1), zhHant: z.array(text).min(1) }),
  strokes: z.number().int().positive(),
  radical: z.strictObject({ char: text, number: z.number().int().min(1).max(214) }),
  /** The form used in Taiwan when it differs from the Japanese one (気 → 氣). */
  tw: text.optional(),
  /** How it differs from Chinese, for a reader of Chinese (lib/readerPath.ts); empty: the same as in Chinese. */
  tags: z.array(z.enum(KANJI_TAGS)),
  /** No word in the app uses it: an optional lesson after the others, on no study path (scripts/lib/kanjiLayout.ts). */
  extra: z.literal(true).optional(),
  /** How the form or the meaning differs from Chinese. */
  note: LocalizedSchema.optional(),
  /** Words written with this kanji alone whose reading is not among `on` and `kun`: right as well when a reading is typed. */
  alone: z.array(text).optional(),
  /** Words of this level that contain the kanji. */
  compounds: z.array(vocabId),
})
/** `words`: the words under it, as the kanji pages show them, put on by the build (scripts/vite-lesson-data.ts). */
export type Kanji = z.infer<typeof KanjiSchema> & { checked?: CheckedKanji; words?: readonly KanjiWord[] }
/** A word under a kanji: how it is written, read and what it means, and the lesson that has the rest. */
export type KanjiWord = Pick<VocabItem, 'id' | 'level' | 'lesson' | 'word' | 'reading' | 'alt' | 'meanings' | 'zh'>
/**
 * What a question on the kanji uses of the word beside that: its sentence, its other readings, and the judged readings and
 * spellings. A word with the kanji that its page does not show has everything here.
 */
export type KanjiWordRest = Pick<VocabItem, 'example' | 'readings' | 'also' | 'others' | 'checked'> & Partial<KanjiWord>

/** A word written with the same characters as a Chinese word but meaning something else. */
export const FalseFriendSchema = z.strictObject({
  /** The word in furigana markup. */
  ja: text,
  /** What it means in Japanese. */
  meaning: LocalizedSchema,
  /** What the same characters mean in Chinese, and how to remember the difference. */
  note: LocalizedSchema,
})
export type FalseFriend = z.infer<typeof FalseFriendSchema>

export const KanjiFileSchema = z.strictObject({
  level: LevelSchema,
  kanji: z.array(KanjiSchema).min(1),
  falseFriends: z.array(FalseFriendSchema),
})
export type KanjiFile = z.infer<typeof KanjiFileSchema>

/** Stroke paths (KanjiVG, 109 × 109 units) per character, in writing order. */
export const StrokeFileSchema = z.record(z.string(), z.array(text).min(1))
export type StrokeFile = z.infer<typeof StrokeFileSchema>

// ---------- reading ----------

/** Reading formats of the JLPT; which ones a level has is listed in `READING_FORMATS_BY_LEVEL`. */
export const READING_FORMATS = ['short', 'medium', 'long', 'integrated', 'thematic', 'info'] as const
export type ReadingFormat = (typeof READING_FORMATS)[number]

const choiceQuestion = z.strictObject({
  q: text,
  options: z.array(text).length(4),
  answer: z.number().int().min(0).max(3),
  explain: LocalizedSchema,
})

export const ReadingPassageSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-(rd|xr)-\d{3}$/),
  format: z.enum(READING_FORMATS),
  title: LocalizedSchema,
  /** Paragraphs. For information retrieval this is the short lead-in before the notice (may be empty). */
  text: z.array(text),
  /** Integrated comprehension: the second text. */
  textB: z.array(text).optional(),
  /** Information retrieval: the notice, timetable or price list to search. */
  notice: z
    .strictObject({
      title: text,
      lines: z.array(text),
      table: z.strictObject({ head: z.array(text).min(2), rows: z.array(z.array(text).min(2)).min(1) }).optional(),
    })
    .optional(),
  translation: LocalizedSchema,
  glossary: z.array(z.strictObject({ ja: text, meaning: LocalizedSchema })).min(2),
  questions: z.array(choiceQuestion).min(1),
})
export type ReadingPassage = z.infer<typeof ReadingPassageSchema>

/** Text grammar (文章の文法): a passage with numbered blanks （１）（２）… */
export const ClozeSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-(cz|xc)-\d{3}$/),
  title: LocalizedSchema,
  text: z.array(text).min(1),
  translation: LocalizedSchema,
  blanks: z
    .array(z.strictObject({ options: z.array(text).length(4), answer: z.number().int().min(0).max(3), explain: LocalizedSchema }))
    .min(3),
})
export type Cloze = z.infer<typeof ClozeSchema>

export const ReadingFileSchema = z.strictObject({
  level: LevelSchema,
  passages: z.array(ReadingPassageSchema).min(1),
  cloze: z.array(ClozeSchema),
})
export type ReadingFile = z.infer<typeof ReadingFileSchema>

// ---------- listening ----------

export const LISTENING_FORMATS = ['task', 'point', 'summary', 'utterance', 'quick', 'integrated'] as const
export type ListeningFormat = (typeof LISTENING_FORMATS)[number]

/** N = narrator, M / F = man / woman, M2 / F2 = a second man / woman. */
export const SPEAKERS = ['N', 'M', 'F', 'M2', 'F2'] as const
export type Speaker = (typeof SPEAKERS)[number]

export const ListeningItemSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-(ls|xl)-\d{3}$/),
  format: z.enum(LISTENING_FORMATS),
  title: LocalizedSchema,
  /** Read by the narrator first: the situation (and for 発話表現 the question 何と言いますか). */
  setup: text.optional(),
  /** The question, read before and after the conversation. */
  question: text.optional(),
  script: z.array(z.strictObject({ speaker: z.enum(SPEAKERS), ja: text })),
  /** Printed on the page for task / point / integrated; only heard for the other formats. */
  options: z.array(text).min(3).max(4),
  answer: z.number().int().min(0).max(3),
  /**
   * N3–N1: words of the question or the choices that no earlier step has taught, shown with their meaning above the
   * choices (like the 注 notes of the real test). N5 and N4 use taught words only.
   */
  gloss: z.array(z.strictObject({ ja: text, meaning: LocalizedSchema })).min(1).optional(),
  /** Translation of everything that is spoken, lines separated by a line break. */
  translation: LocalizedSchema,
  explain: LocalizedSchema,
})
export type ListeningItem = z.infer<typeof ListeningItemSchema>

export const ListeningFileSchema = z.strictObject({ level: LevelSchema, items: z.array(ListeningItemSchema).min(1) })
export type ListeningFile = z.infer<typeof ListeningFileSchema>

// ---------- texts for mock exams only, and extra practice (content/texts) ----------

const textSet = { passages: z.array(ReadingPassageSchema), cloze: z.array(ClozeSchema), items: z.array(ListeningItemSchema) }
/** Texts and recordings that only mock exams show, in sets of one exam each. In a file of their own: practice never loads it. */
export const MockTextsSchema = z.strictObject({ level: LevelSchema, sets: z.array(z.strictObject(textSet)).min(1) })
export type MockTexts = z.infer<typeof MockTextsSchema>
/** More to practise (「再練一組」), beside the texts of the study path. */
export const MoreTextsSchema = z.strictObject({ level: LevelSchema, ...textSet })
export type MoreTexts = z.infer<typeof MoreTextsSchema>
export type TextSet = Omit<MoreTexts, 'level'>

// ---------- JLPT guide ----------

export const TEST_SECTIONS = ['vocab', 'grammarReading', 'languageReading', 'listening'] as const
export type TestSection = (typeof TEST_SECTIONS)[number]
export const SCORING_SECTIONS = ['language', 'reading', 'languageReading', 'listening'] as const

/** Types of test items, in the order of the official "Composition of test items" table. */
export const ITEM_TYPES = [
  'kanjiReading',
  'orthography',
  'wordFormation',
  'context',
  'paraphrase',
  'usage',
  'grammarForm',
  'sentenceOrder',
  'textGrammar',
  'readShort',
  'readMedium',
  'readLong',
  'readIntegrated',
  'readThematic',
  'readInfo',
  'listenTask',
  'listenPoint',
  'listenSummary',
  'listenUtterance',
  'listenQuick',
  'listenIntegrated',
] as const
export type ItemType = (typeof ITEM_TYPES)[number]

export const GuideSchema = z.strictObject({
  /** Where the facts come from and when they were read. */
  source: z.strictObject({
    retrieved: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: LocalizedSchema,
    pages: z.array(z.strictObject({ title: text, url: z.string().url(), snapshot: z.string().url().optional() })).min(1),
  }),
  levels: z
    .array(
      z.strictObject({
        level: LevelSchema,
        /** Test sections with their time in minutes, in test order. */
        sections: z.array(z.strictObject({ id: z.enum(TEST_SECTIONS), minutes: z.number().int().positive() })).min(2),
        /** Scoring sections with the range of scores and the sectional pass mark. */
        scoring: z
          .array(z.strictObject({ id: z.enum(SCORING_SECTIONS), max: z.number().int().positive(), pass: z.number().int().positive() }))
          .min(2),
        total: z.strictObject({ max: z.number().int().positive(), pass: z.number().int().positive() }),
        /** Number of questions per item type in this site's mock exam (not an official figure). */
        mock: z.partialRecord(z.enum(ITEM_TYPES), z.number().int().positive()),
      }),
    )
    .length(LEVELS.length),
  itemTypes: z
    .array(
      z.strictObject({
        id: z.enum(ITEM_TYPES),
        section: z.enum(['vocab', 'grammar', 'reading', 'listening']),
        ja: text,
        name: LocalizedSchema,
        /** Levels whose test has this type of item (official table). */
        levels: z.array(LevelSchema).min(1),
        what: LocalizedSchema,
        /** Official approximate length of the text in characters, per level. */
        length: z.partialRecord(LevelSchema, text).optional(),
        strategy: z.array(LocalizedSchema).min(2),
      }),
    )
    .length(ITEM_TYPES.length),
  general: z.array(z.strictObject({ title: LocalizedSchema, body: LocalizedSchema })).min(3),
})
export type Guide = z.infer<typeof GuideSchema>

// ---------- study path ----------

export const PathStepSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('kana') }),
  /** `reader`: only on the path of readers of Chinese (an aid such as Mandarin → on'yomi patterns). */
  z.strictObject({ kind: z.literal('topic'), topic: TopicIdSchema, reader: z.literal('chinese').optional() }),
  z.strictObject({ kind: z.literal('vocab'), lesson: z.number().int().positive() }),
  z.strictObject({ kind: z.literal('grammar'), lesson: z.number().int().positive() }),
  /**
   * A kanji lesson. `readWith`: on the path of readers of Chinese, this lesson is taught with a later kanji lesson
   * (lib/readerPath.ts). `to`, `read` and `set` are set only on that derived path: the kanji of lessons
   * `lesson`–`to` that differ from Chinese, as step number `set` of them.
   */
  z.strictObject({
    kind: z.literal('kanji'),
    lesson: z.number().int().positive(),
    readWith: z.number().int().positive().optional(),
    to: z.number().int().positive().optional(),
    read: z.literal(true).optional(),
    set: z.number().int().positive().optional(),
  }),
  /** A conjugation lesson (N5, N4), or without a lesson the review drill of every form (N3–N1). */
  z.strictObject({ kind: z.literal('conjugation'), lesson: z.enum(CONJ_LESSONS).optional() }),
  z.strictObject({ kind: z.literal('reading'), format: z.enum([...READING_FORMATS, 'cloze']) }),
  z.strictObject({ kind: z.literal('listening'), format: z.enum(LISTENING_FORMATS) }),
  z.strictObject({ kind: z.literal('guide') }),
  z.strictObject({ kind: z.literal('mock') }),
  z.strictObject({ kind: z.literal('checkpoint') }),
  /** A short quiz on the steps since the previous review, numbered from 1 within the level. */
  z.strictObject({ kind: z.literal('review'), n: z.number().int().positive() }),
])
export type PathStep = z.infer<typeof PathStepSchema>

export const PathFileSchema = z.strictObject({
  level: LevelSchema,
  stages: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]+$/),
        title: LocalizedSchema,
        about: LocalizedSchema,
        /** The stage's line of the level's text (furigana markup). Each step writes its share of the characters (lib/sheet.ts). */
        sheet: text,
        steps: z.array(PathStepSchema).min(1),
      }),
    )
    .min(1),
})
export type PathFile = z.infer<typeof PathFileSchema>

/**
 * content/path/before.json: the paths as former versions of the saved progress knew them, where they were others: the keys
 * of the steps in order, and what the lessons held where that changed (lib/movedPath.ts).
 */
export const FormerPathsSchema = z.partialRecord(
  LevelSchema,
  z.record(
    z.string().regex(/^\d+$/),
    z.strictObject({
      steps: text,
      items: z.record(z.string(), z.array(z.string()).min(1)).optional(),
      /** Topic pages that have new sections since, for one kind of reader or for all. */
      grown: z.record(z.string(), z.enum(['chinese', 'other', 'all'])).optional(),
    }),
  ),
)
export type FormerPaths = z.infer<typeof FormerPathsSchema>

// ---------- notes on grammar a sentence uses before the path teaches it ----------

/**
 * A form or grammar point that a sentence uses before the study path teaches it (scripts/lib/taught.ts):
 * the words, what they are, and the lesson or topic page that teaches it.
 */
export const AheadNoteSchema = z.strictObject({
  at: text,
  what: LocalizedSchema,
  where: LocalizedSchema,
  to: text.regex(/^\//),
})
export type AheadNote = z.infer<typeof AheadNoteSchema>

/** Level → sentence (without furigana) → its notes. Built by data:merge from content/ahead.json. */
export const AheadFileSchema = z.partialRecord(LevelSchema, z.record(text, z.array(AheadNoteSchema).min(1)))
export type AheadFile = z.infer<typeof AheadFileSchema>

/** Reading and listening formats each level's test has (official "Composition of test items" table). */
export const READING_FORMATS_BY_LEVEL: Record<Level, readonly ReadingFormat[]> = {
  N5: ['short', 'medium', 'info'],
  N4: ['short', 'medium', 'info'],
  N3: ['short', 'medium', 'long', 'info'],
  N2: ['short', 'medium', 'integrated', 'thematic', 'info'],
  N1: ['short', 'medium', 'long', 'integrated', 'thematic', 'info'],
}
export const LISTENING_FORMATS_BY_LEVEL: Record<Level, readonly ListeningFormat[]> = {
  N5: ['task', 'point', 'utterance', 'quick'],
  N4: ['task', 'point', 'utterance', 'quick'],
  N3: ['task', 'point', 'summary', 'utterance', 'quick'],
  N2: ['task', 'point', 'summary', 'quick', 'integrated'],
  N1: ['task', 'point', 'summary', 'quick', 'integrated'],
}
/** Listening formats whose choices are only heard, never printed. */
export const SPOKEN_OPTIONS: readonly ListeningFormat[] = ['summary', 'utterance', 'quick']

// ---------- kana ----------

export const KANA_GROUPS = ['seion', 'dakuon', 'handakuon', 'yoon', 'sokuon', 'choon', 'extended'] as const
export type KanaGroup = (typeof KANA_GROUPS)[number]

/** content/foundations/kana.json → src/data/kana.json: the text around the kana charts (the charts are built in code). */
export const KanaNotesSchema = z.strictObject({
  intro: LocalizedSchema,
  groups: z
    .array(
      z.strictObject({
        id: z.enum(KANA_GROUPS),
        /** Japanese name of the group (清音, 濁音…) in furigana markup. */
        ja: text,
        title: LocalizedSchema,
        about: LocalizedSchema,
        /** Words that show the group, in furigana markup. */
        examples: z.array(JaLineSchema).min(2),
      }),
    )
    .length(KANA_GROUPS.length),
  /** Kana that are easy to confuse, with a tip to tell them apart. */
  lookAlike: z.array(z.strictObject({ chars: z.array(text).min(2), tip: LocalizedSchema })).min(4),
  /** How to type kana with a romaji keyboard. */
  typing: z.array(z.strictObject({ keys: text, kana: text, note: LocalizedSchema })).min(4),
})
export type KanaNotes = z.infer<typeof KanaNotesSchema>

// ---------- manifest ----------

const count = z.number().int().min(0)
export const MANIFEST_READING = [...READING_FORMATS, 'cloze'] as const
export type ManifestReading = (typeof MANIFEST_READING)[number]

/** content/levels.json: the level phases that are finished. Every module of such a level must have content. */
export const LevelsFileSchema = z.strictObject({ done: z.array(LevelSchema) })

export const ManifestSchema = z.strictObject({
  generatedAt: z.string(),
  sources: z.strictObject({
    jmdictVersion: z.string(),
    jmdictDate: z.string(),
    kanjidicVersion: z.string().optional(),
    kanjidicDate: z.string().optional(),
    kanjivgRelease: z.string().optional(),
  }),
  /** Finished level phases (content/levels.json). */
  done: z.array(LevelSchema),
  levels: z.array(
    z.strictObject({
      level: LevelSchema,
      vocab: count,
      vocabLessons: count,
      /**
       * Vocabulary lessons shown by a name instead of a number, by lesson number (content/vocab/pinned.json).
       * Their numbers come after all others. The first of them opens the list and the path; the others stand on the
       * path where their words are useful, and at the end of the list.
       */
      vocabNames: z.record(z.string(), LocalizedSchema).optional(),
      /** The ids of the words people no longer say, on a list of their own (src/data/old). */
      oldWords: z.array(z.string()),
      /** Topic questions that a reader is never asked (lib/topicReader.ts). */
      notAsked: z.strictObject({ chinese: z.array(z.string()), other: z.array(z.string()) }),
      grammar: count,
      grammarLessons: count,
      checkpoint: z.boolean(),
      kanji: count,
      /** Kanji lessons on the study path, numbered from 1. */
      kanjiLessons: count,
      /** Optional lessons after them, of the kanji that no word in the app uses. */
      extraKanjiLessons: count,
      /** Passages per reading format, plus text-grammar (cloze) passages. */
      reading: z.partialRecord(z.enum(MANIFEST_READING), count),
      listening: z.partialRecord(z.enum(LISTENING_FORMATS), count),
      /** Passages and recordings beside those of the path, for 「再練一組」. */
      more: z.strictObject({ reading: z.partialRecord(z.enum(MANIFEST_READING), count), listening: z.partialRecord(z.enum(LISTENING_FORMATS), count) }).optional(),
      topics: z.partialRecord(TopicIdSchema, z.strictObject({ sections: count, quiz: count })),
      /** Steps on the path of each kind of reader (lib/readerPath.ts): how much work a level is, without its files. */
      steps: z.strictObject({ other: count, chinese: count }),
      /** Steps on the study path. */
      path: count,
    }),
  ),
})
export type Manifest = z.infer<typeof ManifestSchema>
