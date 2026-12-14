/**
 * Long topic pages that were split: part of the sections (and their questions) moved to a new topic, later on
 * the study path. Saved progress, old links and saved quizzes still use the old places; everything that
 * translates them reads this table (movedIds.ts, pages/Topic.tsx, store/quizzes.ts).
 *
 * [level, old topic, new topic, old numbers of the moved questions in their new order (0 = a new question),
 * sections that moved]
 */
import type { Level, TopicId } from './schema.ts'

type Split = readonly [level: Level, from: TopicId, to: TopicId, quiz: readonly number[], sections: readonly string[]]

export const TOPIC_SPLITS: readonly Split[] = [
  ['N5', 'numbers', 'counters', [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 27, 0, 29, 30], ['tsu-counter', 'people', 'choosing-counters', 'counters-h', 'counters-k-s', 'ages', 'counter-word-order']],
  ['N4', 'numbers', 'counters', [3, 4, 5, 8, 9, 10, 11, 12], ['more-counters', 'ordinal-me', 'zutsu-oki']],
  ['N3', 'numbers', 'counters', [1, 2, 0, 7, 8, 9, 10, 11], ['approximations', 'limits-miman', 'buri-dai-rank']],
  ['N5', 'pronunciation', 'pitch-accent', [10, 11, 0, 12, 13, 14, 0, 0], ['devoicing', 'pitch-accent']],
  ['N5', 'particles', 'particles-place', [9, 10, 11, 12, 13, 14, 15, 16, 22], ['ni-uses', 'he-direction', 'de-uses', 'ni-vs-de', 'kara-made']],
  ['N5', 'particles', 'particles-linking', [17, 18, 25, 19, 20, 23, 24, 26, 27, 28, 29], ['to-and-ya', 'mo-also', 'kara-reason', 'yori-comparison', 'dake-kurai', 'ka-or']],
  ['N4', 'particles', 'particles-linking', [5, 6, 0, 7, 8, 9, 10, 11], ['shika-bakari', 'amount-degree', 'toka-demo']],
  ['N3', 'particles', 'particles-linking', [7, 8, 0, 9, 10, 0, 11, 0], ['nado-nanka-nante', 'kurai-hodo-degree', 'yara-list']],
  ['N1', 'particles', 'particles-linking', [1, 2, 3, 4, 0, 5, 6, 7], ['classical-survivals', 'literary-lists', 'even-not-even']],
  ['N5', 'kosoado', 'kosoado-places', [5, 6, 0, 7, 8, 0, 11, 12], ['koko-soko', 'kochira-kocchi', 'sou-desu']],
  ['N5', 'question-words', 'question-how', [7, 8, 9, 10, 11, 12, 13, 14, 15, 16], ['how-why', 'how-much-many', 'ka-and-mo']],
  ['N4', 'conjunctions', 'conjunctions-contrast', [3, 4, 5, 6, 7, 8, 9, 0], ['suruto', 'contrast-more', 'reasons-in-speech']],
  ['N1', 'conjunctions', 'conjunctions-contrast', [3, 4, 5, 10, 11, 12, 13, 14], ['literary-contrast', 'essay-claim', 'reading-blank-strategy']],
  ['N5', 'ending-particles', 'ending-combinations', [9, 10, 0, 11, 0, 12, 13, 0], ['yone', 'intonation', 'heard-not-used']],
  ['N3', 'ending-particles', 'ending-combinations', [7, 8, 9, 10, 0, 11, 12, 0], ['tte-tteba', 'wa-zo-ze-sa', 'stacking-endings']],
  ['N5', 'keigo', 'keigo-situations', [4, 5, 6, 7, 8, 12, 13, 14], ['san-sama-sensei', 'family-words', 'set-phrases']],
  ['N1', 'keigo', 'keigo-situations', [3, 4, 0, 7, 8, 0, 9, 10], ['written-keigo-words', 'formal-letters', 'announcements-speeches']],
  ['N5', 'casual', 'casual-register', [9, 10, 11, 12, 0, 13, 14, 0], ['casual-phrases', 'who-not', 'spoken-written']],
  ['N2', 'casual', 'casual-register', [9, 10, 11, 12, 0, 13, 14, 0], ['speaker-voices', 'kansai-basics', 'casual-at-work']],
  ['N3', 'onomatopoeia', 'onomatopoeia-forms', [7, 8, 9, 10, 11, 12, 13, 14], ['one-word-many-jobs', 'to-or-ni', 'voicing-pairs']],
  ['N2', 'onomatopoeia', 'onomatopoeia-forms', [8, 9, 0, 10, 11, 12, 13, 0], ['news-and-novels', 'one-root-shapes', 'more-sound-pairs']],
  ['N5', 'idioms', 'set-phrases', [1, 2, 7, 8, 9, 10, 13, 14], ['word-for-word', 'daily-actions', 'wearing-verbs']],
  ['N2', 'idioms', 'set-phrases', [9, 10, 0, 0, 11, 12, 13, 0], ['office-phrases', 'false-friends-chinese']],
  ['N3', 'proverbs', 'proverbs-compared', [1, 2, 0, 3, 4, 5, 13, 0], ['same-picture', 'different-picture', 'quoting-proverbs']],
  ['N2', 'proverbs', 'proverbs-compared', [10, 11, 12, 0, 0, 13, 14, 0], ['from-chinese-classics', 'half-a-proverb']],
  ['N5', 'confusables', 'near-synonyms', [5, 6, 7, 8, 9, 10, 11, 12, 13, 14], ['lookalike-kanji', 'similar-verbs', 'similar-adjectives']],
  ['N3', 'confusables', 'near-synonyms', [1, 0, 2, 3, 4, 8, 9, 0], ['lately-words', 'certainty-adverbs', 'finally-words']],
  ['N1', 'confusables', 'near-synonyms', [4, 5, 0, 9, 10, 0, 13, 14], ['rules-and-objections', 'money-building-outcomes', 'manner-will-making']],
]

/** Sections that were merged into another one or renamed. */
const RENAMED_SECTIONS: Readonly<Record<string, string>> = { 'ka-or': 'to-and-ya', 'ages-money': 'money' }

const two = (n: number) => String(n).padStart(2, '0')

/** Old question id → its id now. New questions never reuse an old number. */
export const MOVED_QUIZ_IDS: Readonly<Record<string, string>> = Object.fromEntries(
  TOPIC_SPLITS.flatMap(([level, from, to, quiz]) => {
    const lv = level.toLowerCase()
    return quiz.flatMap((n, i) => (n ? [[`${lv}-q-${from}-${two(n)}`, `${lv}-q-${to}-${two(i + 1)}`]] : []))
  }),
)

/** The topics that took over a part of `topic` at this level. */
export const splitParts = (topic: string, level: string): TopicId[] => TOPIC_SPLITS.filter((s) => s[0] === level && s[1] === topic).map((s) => s[2])

/** Is this topic, at this level, a part that was split off an older page? */
export const isSplitPart = (topic: string, level: string): boolean => TOPIC_SPLITS.some((s) => s[0] === level && s[2] === topic)

/** Where an old link to a section of a topic page leads now; undefined when it still works. */
export function movedSection(topic: string, level: string, section: string): { topic: string; section: string } | undefined {
  const name = RENAMED_SECTIONS[section] ?? section
  const to = TOPIC_SPLITS.find((s) => s[0] === level && s[1] === topic && s[4].includes(section))?.[2] ?? topic
  return to === topic && name === section ? undefined : { topic: to, section: name }
}
