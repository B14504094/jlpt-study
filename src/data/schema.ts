import { z } from 'zod'
import { ADJ_FORMS, VERB_FORMS } from '../lib/conjugate.ts'

export const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
export const LevelSchema = z.enum(LEVELS)
export type Level = (typeof LEVELS)[number]

/** Simplified part-of-speech codes (mapped from JMdict tags at import time). */
export const POS = [
  'n', 'pn', 'num', 'ctr',
  'v1', 'v5', 'vk', 'vs', 'vi', 'vt',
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
export type VocabItem = z.infer<typeof VocabItemSchema>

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
export type GrammarPoint = z.infer<typeof GrammarPointSchema>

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

export const CheckpointDataSchema = z.strictObject({
  level: LevelSchema,
  paraphrase: z.array(ParaphraseSchema).min(6),
  passages: z.array(PassageSchema).min(2),
})
export type CheckpointData = z.infer<typeof CheckpointDataSchema>

export const ManifestSchema = z.strictObject({
  generatedAt: z.string(),
  sources: z.strictObject({ jmdictVersion: z.string(), jmdictDate: z.string() }),
  levels: z.array(
    z.strictObject({
      level: LevelSchema,
      vocab: z.number().int(),
      vocabLessons: z.number().int(),
      grammar: z.number().int(),
      grammarLessons: z.number().int(),
      checkpoint: z.boolean(),
    }),
  ),
})
export type Manifest = z.infer<typeof ManifestSchema>

// ---------- conjugation reference ----------

const grammarId = z.string().regex(/^n[1-5]-g-\d{3}$/)

/** A word in its dictionary form, as written and in kana. */
export const ConjWordSchema = z.strictObject({ word: text, reading: text })
export type ConjWord = z.infer<typeof ConjWordSchema>

export const ConjGlossedWordSchema = ConjWordSchema.extend({ meaning: LocalizedSchema })
export type ConjGlossedWord = z.infer<typeof ConjGlossedWordSchema>

const verbGroupSchema = z.union([z.literal(1), z.literal(2), z.literal(3)])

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
})
export type ConjReference = z.infer<typeof ConjReferenceSchema>
