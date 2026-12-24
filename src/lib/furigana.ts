/**
 * Furigana markup used across all content: `{漢字|かんじ}` marks a ruby group,
 * everything else is plain text. Stripping the markup must give back the
 * plain sentence exactly.
 */
export interface Seg {
  base: string
  rt?: string
}

const RUBY = /\{([^{}|]+)\|([^{}|]+)\}/g

export const KANJI_RE = /[㐀-䶿一-鿿豈-﫿々〆]/
const KANA_ONLY_RE = /^[぀-ゟ゠-ヿー]+$/

export function parseFurigana(markup: string): Seg[] {
  const segs: Seg[] = []
  let last = 0
  for (const m of markup.matchAll(RUBY)) {
    const at = m.index ?? 0
    if (at > last) segs.push({ base: markup.slice(last, at) })
    segs.push({ base: m[1], rt: m[2] })
    last = at + m[0].length
  }
  if (last < markup.length) segs.push({ base: markup.slice(last) })
  return segs
}

/** Plain text with the readings removed. */
export function stripFurigana(markup: string): string {
  return markup.replace(RUBY, '$1')
}

/** Kana reading of the whole string (ruby bases replaced by their readings). */
export function readingOf(markup: string): string {
  return markup.replace(RUBY, '$2')
}

export function hasKanji(text: string): boolean {
  return KANJI_RE.test(text)
}

/** Problems that make a furigana string unusable. Empty array means it is fine. */
export function furiganaProblems(ja: string, markup: string): string[] {
  const problems: string[] = []
  const stripped = stripFurigana(markup)
  if (/[{}|]/.test(stripped)) problems.push('malformed furigana braces')
  if (stripped !== ja) problems.push(`furigana does not match text: "${stripped}" vs "${ja}"`)
  for (const seg of parseFurigana(markup)) {
    if (seg.rt !== undefined) {
      if (!KANA_ONLY_RE.test(seg.rt)) problems.push(`reading is not kana: {${seg.base}|${seg.rt}}`)
      // Words in Latin letters (SNS, ICカード) show how they are read too.
      if (!hasKanji(seg.base) && !/[A-Z]/.test(seg.base)) problems.push(`ruby base has no kanji: {${seg.base}|${seg.rt}}`)
    } else if (hasKanji(seg.base)) {
      problems.push(`kanji without furigana in "${seg.base}"`)
    }
  }
  return problems
}

/**
 * Split segments around the plain-text range [start, end). Ruby groups that
 * overlap the range go to `mid` whole; plain runs are cut at the boundaries.
 */
export function splitAt(
  segs: Seg[],
  start: number,
  end: number,
): { before: Seg[]; mid: Seg[]; after: Seg[] } {
  const before: Seg[] = []
  const mid: Seg[] = []
  const after: Seg[] = []
  let pos = 0
  for (const seg of segs) {
    const s = pos
    const e = pos + seg.base.length
    pos = e
    if (e <= start) before.push(seg)
    else if (s >= end) after.push(seg)
    else if (seg.rt !== undefined) mid.push(seg)
    else {
      const a = Math.max(start - s, 0)
      const b = Math.min(end - s, seg.base.length)
      if (a > 0) before.push({ base: seg.base.slice(0, a) })
      mid.push({ base: seg.base.slice(a, b) })
      if (b < seg.base.length) after.push({ base: seg.base.slice(b) })
    }
  }
  return { before, mid, after }
}

export function segsToMarkup(segs: Seg[]): string {
  return segs.map((s) => (s.rt !== undefined ? `{${s.base}|${s.rt}}` : s.base)).join('')
}

/** Replace the plain-text range [start, end) of a marked-up sentence with `replacement`. */
export function replaceRange(markup: string, start: number, end: number, replacement: string): string {
  const { before, after } = splitAt(parseFurigana(markup), start, end)
  return segsToMarkup(before) + replacement + segsToMarkup(after)
}

const KANA_CHAR = /[぀-ゟ゠-ヿー]/

/**
 * Furigana markup for a single word from its dictionary reading, keeping
 * okurigana outside the ruby: 食べ物 + たべもの → {食|た}べ{物|もの}.
 * Falls back to one ruby over the whole word when the kana do not line up.
 */
export function wordFurigana(word: string, reading: string): string {
  if (!hasKanji(word)) return word
  const prefix = word.startsWith('〜') ? '〜' : ''
  const suffix = word.endsWith('〜') ? '〜' : ''
  const core = word.slice(prefix.length, word.length - suffix.length)
  // Split the word into kana runs and non-kana (kanji, digits …) runs.
  const parts: { text: string; kana: boolean }[] = []
  for (const ch of core) {
    const kana = KANA_CHAR.test(ch)
    const last = parts[parts.length - 1]
    if (last && last.kana === kana) last.text += ch
    else parts.push({ text: ch, kana })
  }
  const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
  const pattern = '^' + parts.map((p) => (p.kana ? escapeRe(toHira(p.text)) : '(.+?)')).join('') + '$'
  const m = toHira(reading).match(new RegExp(pattern))
  if (!m) return `${prefix}{${core}|${reading}}${suffix}`
  let g = 1
  let offset = 0
  let out = ''
  for (const p of parts) {
    if (p.kana) {
      out += p.text
      offset += p.text.length
    } else {
      const len = m[g++].length
      out += `{${p.text}|${reading.slice(offset, offset + len)}}`
      offset += len
    }
  }
  return prefix + out + suffix
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function segsReading(segs: Seg[]): string {
  return segs.map((s) => s.rt ?? s.base).join('')
}

export function segsText(segs: Seg[]): string {
  return segs.map((s) => s.base).join('')
}
