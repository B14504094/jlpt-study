/** Is a word read in its own example as it is taught? 〜沿い was taught as そい, beside 川沿い（かわぞい）. */
import type { VocabItem } from '../../src/data/schema.ts'
import { toHiragana } from 'wanakana'
import { readingOf, segsReading, segsText } from '../../src/lib/furigana.ts'
import { findTarget } from '../../src/lib/target.ts'

const kana = (s: string) => toHiragana(s.replace(/〜/g, ''), { convertLongVowelMark: false })

/** The part of a reading that every form keeps: たべ of たべる, あい of あいする. 来る keeps none. */
function stems(v: VocabItem, reading: string): string[] {
  if (v.pos.includes('vk')) return ['き', 'こ', 'く']
  if (reading === 'する') return ['し', 'さ', 'す', 'でき']
  if (v.pos.includes('vs') && /[すず]る$/.test(reading)) return [reading, reading.slice(0, -2)]
  return v.verbGroup || v.adjType === 'i' ? [reading, reading.slice(0, -1)] : [reading]
}

/** Another reading in the example is right only when the card says so (`after`: 三歩 さんぽ beside 〜歩 ほ). */
export function exampleReadingProblem(v: VocabItem): string | undefined {
  const t = findTarget(v)
  // (A mark such as × has no reading there.)
  if (!t || !/[぀-ヿ]/.test(segsReading(t.mid))) return undefined
  const read = kana(segsReading(t.mid))
  // The example may have the word inside a longer one (朝市, お祝い); but っぽく beside 〜ぽい is a part of the word.
  const shown = segsText(t.mid)
  const longer = !shown.startsWith(v.word.replace(/〜/g, '')[0]) && !(v.word.includes('〜') && /^[ぁ-ん]/.test(shown))
  if ([v.reading, ...(v.readings ?? [])].some((r) => stems(v, kana(r)).some((s) => s && (longer ? read.includes(s) : read.startsWith(s))))) return undefined
  if (v.after?.some((x) => kana(readingOf(x)).endsWith(read))) return undefined
  return `taught as ${v.reading}, but its example says ${read}: correct one of them, or show the change on the card (content/vocab/after.json)`
}
