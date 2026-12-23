/**
 * Which questions a reader of Chinese is asked. A question is "free" when someone with no Japanese can answer it by
 * matching characters (scripts/lib/free.ts has the test); its mark is stored with the judged options (`free`), and
 * `npm run validate` checks the marks. Everybody else is asked every kind.
 */
import type { GrammarPoint, Kanji, VocabItem } from '../data/schema.ts'
import type { Reader } from './readerPath.ts'

type Word = Pick<VocabItem, 'zh' | 'checked'>

/** Kinds of word question a rule applies to; every other kind (readings, listening, sentences) is for everybody. */
export type RuledKind = 'meaning' | 'flash' | 'synonym' | 'odd' | 'kanjiWriting'

/** Written like a Chinese word that means something else: its meaning is always asked. */
export const falseFriend = (v: Pick<VocabItem, 'zh'>, reader: Reader | undefined) => reader === 'chinese' && v.zh === 'false'

/** The meaning is no news to a reader of Chinese: the word means what its kanji mean, or its meaning shows them. */
export const meaningObvious = (v: Word, reader: Reader | undefined) =>
  reader === 'chinese' && v.zh !== 'false' && (v.zh === 'same' || !!v.checked?.free?.includes('m'))

/** May this kind of question be asked about the word? */
export function vocabKindFits(kind: string, v: Word, reader: Reader | undefined): boolean {
  if (reader !== 'chinese') return true
  switch (kind as RuledKind) {
    case 'meaning':
    case 'flash':
      return !meaningObvious(v, reader)
    case 'synonym':
      return !v.checked?.free?.includes('s')
    // Kana words only: the kanji of the others show which one does not belong.
    case 'odd':
      return !!v.checked?.odk
    // Only where Japan writes it otherwise, or real words that sound the same compete.
    case 'kanjiWriting':
      return !!v.checked?.kz
    default:
      return true
  }
}

/** "What does this pattern mean?", when the pattern does not show it. */
export const patternFits = (p: Pick<GrammarPoint, 'checked'>, reader: Reader | undefined) => reader !== 'chinese' || !p.checked?.free

/** A kanji's meaning (`m`), or the kanji missing in a word whose meaning is shown (`f`). */
export const kanjiKindFits = (kind: 'm' | 'f', k: Pick<Kanji, 'checked'>, reader: Reader | undefined) => reader !== 'chinese' || !k.checked?.free?.includes(kind)
