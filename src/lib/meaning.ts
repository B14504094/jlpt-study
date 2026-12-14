/** A word's meaning as questions show it. */
import type { Localized, VocabItem } from '../data/schema.ts'

export function meaningText(v: Pick<VocabItem, 'word' | 'reading' | 'alt' | 'meanings'>): Localized {
  // A Chinese gloss that is just the Japanese word again (午後: 下午；午後) gives the answer away in a
  // meaning-to-word question and teaches nothing: leave it out when another gloss remains.
  const own = new Set([v.word, v.reading, ...(v.alt ?? [])])
  const zh = v.meanings.zhHant.filter((m) => !own.has(m))
  return { en: v.meanings.en.join('; '), zhHant: (zh.length > 0 ? zh : v.meanings.zhHant).join('；') }
}

const firstGloss = (ms: readonly string[]) =>
  (ms[0] ?? '')
    .replace(/[(（][^)）]*[)）]/g, '')
    .split(/[;；,，、]/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)

/** The main meaning two words share in both languages (父 and お父さん: "father"), if they do. */
export function closeMeaning(a: VocabItem, b: VocabItem): Localized | undefined {
  const share = (x: readonly string[], y: readonly string[]) => {
    const ys = firstGloss(y)
    return firstGloss(x).find((m) => ys.includes(m))
  }
  const en = share(a.meanings.en, b.meanings.en)
  const zh = share(a.meanings.zhHant, b.meanings.zhHant)
  return en && zh ? { en, zhHant: zh } : undefined
}
