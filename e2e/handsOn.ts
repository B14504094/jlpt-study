import { ready } from './taps.ts'
import { expect, type Page } from './test.ts'

// Answering the hands-on kinds (tracing, building a kanji, memory pairs) in e2e tests.

/** Draw stroke `i` of the outline on the pad with the mouse, along its path (backwards when asked). */
export async function trace(page: Page, i: number, backwards = false) {
  await ready(page)
  const pts = await page.getByTestId('write-pad').evaluate((pad, i) => {
    // The first path is the guide cross; the strokes follow.
    const p = pad.querySelectorAll('svg path')[i + 1] as SVGPathElement
    const len = p.getTotalLength()
    return Array.from({ length: 16 }, (_, k) => {
      const at = p.getPointAtLength((len * k) / 15)
      return { x: at.x, y: at.y }
    })
  }, i)
  if (backwards) pts.reverse()
  const box = (await page.getByTestId('write-canvas').boundingBox())!
  const at = (p: { x: number; y: number }) => [box.x + (p.x / 109) * box.width, box.y + (p.y / 109) * box.height] as const
  await page.mouse.move(...at(pts[0]))
  await page.mouse.down()
  for (const p of pts.slice(1)) await page.mouse.move(...at(p))
  await page.mouse.up()
}

/** Trace every stroke left, in order. */
export async function traceAll(page: Page) {
  const pad = page.getByTestId('write-pad')
  const total = Number(await pad.getAttribute('data-strokes'))
  for (let done = Number(await pad.getAttribute('data-done')); done < total; done++) {
    await trace(page, done)
    await expect(pad).toHaveAttribute('data-done', String(done + 1))
  }
}

/** Find every pair of a memory game, without a slip. */
export async function solveMemory(page: Page) {
  const cards = page.locator('[data-testid^="memory-card-"]')
  const pairs = await cards.evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-pair'))))
  const done = new Set<number>()
  for (let i = 0; i < pairs.length; i++) {
    if (done.has(pairs[i])) continue
    const j = pairs.findIndex((p, k) => k !== i && p === pairs[i])
    await page.getByTestId(`memory-card-${i}`).click()
    await page.getByTestId(`memory-card-${j}`).click()
    await expect(page.getByTestId(`memory-card-${i}`)).toBeDisabled()
    done.add(pairs[i])
  }
  await expect(page.getByTestId('memory-done')).toBeVisible()
}

/**
 * Answer a hands-on question and move on: tracing is traced cleanly (right), memory pairs are all found, a kanji is
 * built from `parts` (tile numbers) or else from the first tile. Returns the parts answer of a building question
 * (so a test can give it the next time), '' for the other hands-on kinds, undefined for any other kind.
 */
export async function answerHandsOn(page: Page, kind: string | null, parts?: string): Promise<string | undefined> {
  if (kind === 'write') {
    await traceAll(page)
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
    return ''
  }
  if (kind === 'parts') {
    for (const i of parts ? parts.split(',') : ['0']) await page.getByTestId(`part-${i}`).click()
    await page.getByTestId('parts-check').click()
    await expect(page.getByTestId('feedback')).toBeVisible()
    const answer = (await page.getByTestId('parts-tiles').getAttribute('data-answer'))!
    await page.getByTestId('next').click()
    return answer
  }
  if (kind === 'memory') {
    await solveMemory(page)
    await page.getByTestId('next').click()
    return ''
  }
  return undefined
}
