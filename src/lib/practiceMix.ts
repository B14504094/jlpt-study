/**
 * What a lesson's practice is made of: the shares its questions may take (lib/practiceSession.ts keeps to them,
 * scripts/practice-mix.ts and the tests count them).
 */
import { hasKanji, stripFurigana } from './furigana.ts'
import type { Question } from './types.ts'
import { practiceType, type PracticeType } from './practiceTypes.ts'

/**
 * - `typedKanji`: 「輸入這個漢字的一個讀音」, a single kanji
 * - `reading`: how a word is read
 * - `written`: the written questions (lib/drills.ts)
 * - `sentence`: a word or a pattern in a sentence
 * - `game`: matching and memory pairs
 * - `talk`: a short talk or message with a question (lib/extra.ts)
 */
export type MixGroup = 'typedKanji' | 'reading' | 'written' | 'sentence' | 'game' | 'talk' | 'other'

/** Kinds that ask how a word is read. */
export const READING_KINDS: readonly PracticeType[] = ['kanjiReading', 'typedReading']

/** Kinds that show a word in a sentence and do not ask how it is read. */
export const SENTENCE_KINDS: readonly PracticeType[] = ['context', 'typedCloze', 'kanjiWriting', 'fill', 'order', 'build', 'spot', 'transform']

/** Words in kanji to match with their readings. */
const readingGame = (q: Question) =>
  (q.kind === 'match' || q.kind === 'memory') && q.pairs.every((p) => p.left.t === 'ja' && p.right.t === 'ja' && hasKanji(stripFurigana(p.left.furi)) && !hasKanji(stripFurigana(p.right.furi)))

const asked = (q: Question): unknown => {
  switch (q.kind) {
    case 'type':
      return q.sentence ?? q.word
    case 'mc':
      return [q.variant, q.prompt]
    case 'build':
      return [...q.tiles].sort()
    case 'order':
      return [...q.pieces].sort()
    case 'spot':
      return [q.fix, q.parts]
    default:
      return ''
  }
}
/** What makes two questions the same one, whatever number they got: the same kind, item and sentence. */
export const signature = (q: Question): string =>
  // (A judged conjugation is judged for every verb of its kind: here each verb is a question of its own.)
  (q.key?.startsWith('conj:') ? `${q.key}|${q.itemIds.join()}|${q.kind === 'mc' ? q.variant : q.kind}` : q.key) ??
  `${practiceType(q)}|${(q.kind === 'match' || q.kind === 'memory' ? [...q.itemIds].sort() : q.itemIds).join()}|${JSON.stringify(asked(q))}`

/** The group of a question, and whether it asks for a reading in any way (also a written one or a game). */
export function mixOf(q: Question): { group: MixGroup; reading: boolean } {
  const type = practiceType(q)
  if (q.key?.startsWith('talk:')) return { group: 'talk', reading: false }
  if (q.drill) return { group: 'written', reading: q.drill === 'sameKanji' }
  if (q.kind === 'match' || q.kind === 'memory') return { group: 'game', reading: readingGame(q) }
  if (q.kind === 'type' && q.variant === 'kanjiReading') return { group: 'typedKanji', reading: true }
  if (READING_KINDS.includes(type)) return { group: 'reading', reading: true }
  return { group: SENTENCE_KINDS.includes(type) ? 'sentence' : 'other', reading: false }
}
