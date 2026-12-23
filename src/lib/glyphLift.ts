/**
 * How far a kanji sits from the middle of its line box, in em. Japanese fonts differ (Hiragino 0, UD Digi Kyokasho
 * -0.02, Noto Sans CJK 0.06), so a glyph in a square would sit high on one phone and low on another. Measured once from
 * the font in use and set as --lift for styles/squares.css.
 */
export function setGlyphLift(): void {
  try {
    const probe = document.createElement('span')
    probe.lang = 'ja'
    probe.style.cssText = 'position:absolute;visibility:hidden;font-family:var(--font-kyo)'
    probe.textContent = '国'
    document.body.append(probe)
    const family = getComputedStyle(probe).fontFamily
    probe.remove()
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return
    if ('lang' in ctx) (ctx as { lang: string }).lang = 'ja'
    ctx.font = `500 100px ${family}`
    const m = ctx.measureText('国')
    const lift = ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 200
    if (Number.isFinite(lift) && Math.abs(lift) < 0.3) document.documentElement.style.setProperty('--lift', lift.toFixed(3))
  } catch {
    // The glyphs stay where the font puts them.
  }
}
