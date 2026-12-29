import { ready } from './taps.ts'
import { expect, test, type Page } from './test.ts'

// Handwriting on a touch screen (iPhone size: run with E2E_BROWSERS=all --project webkit-375; the default Android
// project runs it too). Tracing must not scroll or zoom the page, a stroke must count from the very first touch,
// and the pad must fit a 375 px screen.
//
// Playwright can only tap with real touch input. So: the first-touch and double-tap checks use real taps in every
// browser; a real touch drag (CDP) runs in Chromium, where a page that let the drag scroll would cancel the stroke
// and move the page; WebKit and Firefox get the same drag as touch pointer events, and the CSS that stops Safari
// from scrolling or zooming (touch-action: none) is checked there.

test.skip(({ hasTouch }) => !hasTouch, 'touch only')

/** 高: its first stroke is a dot, so one tap draws it. A quiz of that one kanji, as a link with its id. */
const TAKA = './#/quiz/take/7?src=mistakes&mistakes=n5-k-031&types=write&n=1&order=mixed&mode=practice&seed=7'

async function open(page: Page, url = TAKA) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
  await page.goto(url)
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByTestId('write-pad')).toBeVisible()
}

/** Points of stroke `i` (0-based) of the outline, in page (CSS) pixels. */
async function strokePoints(page: Page, i: number, n = 14) {
  await ready(page)
  const pts = await page.getByTestId('write-pad').evaluate(
    (pad, [i, n]) => {
      const p = pad.querySelectorAll('svg path')[i + 1] as SVGPathElement
      const len = p.getTotalLength()
      return Array.from({ length: n }, (_, k) => {
        const at = p.getPointAtLength((len * k) / (n - 1))
        return { x: at.x, y: at.y }
      })
    },
    [i, n] as const,
  )
  const box = (await page.getByTestId('write-canvas').boundingBox())!
  return pts.map((p) => ({ x: box.x + (p.x / 109) * box.width, y: box.y + (p.y / 109) * box.height }))
}

const view = (page: Page) => page.evaluate(() => ({ x: window.scrollX, y: window.scrollY, scale: window.visualViewport?.scale ?? 1 }))

/** Drag a finger along the points: real touch input in Chromium (CDP), touch pointer events elsewhere. */
async function touchDrag(page: Page, pts: { x: number; y: number }[], browser: string) {
  if (browser === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    const at = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(pts[0]) })
    for (const p of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(p) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
    return
  }
  await page.getByTestId('write-canvas').evaluate((c, pts) => {
    const fire = (type: string, p: { x: number; y: number }) =>
      c.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, buttons: type === 'pointerup' ? 0 : 1 }))
    fire('pointerdown', pts[0])
    for (const p of pts.slice(1)) fire('pointermove', p)
    fire('pointerup', pts.at(-1)!)
  }, pts)
}

test('the pad fits 375 px and tells the browser that touches on it are for drawing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const box = (await page.getByTestId('write-canvas').boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  expect(box.width).toBeGreaterThanOrEqual(260) // big enough to write on
  // No panning, pinching or double-tap zoom starts on the pad (Safari honours touch-action for all three).
  expect(await page.getByTestId('write-canvas').evaluate((c) => getComputedStyle(c).touchAction)).toBe('none')
})

test('the first touch counts: a tap draws the dot that starts 高', async ({ page }) => {
  await open(page)
  const pad = page.getByTestId('write-pad')
  await expect(pad).toHaveAttribute('data-done', '0')
  const dot = await strokePoints(page, 0, 3)
  await page.touchscreen.tap(dot[1].x, dot[1].y)
  await expect(pad).toHaveAttribute('data-done', '1')
  await expect(page.getByTestId('write-status')).toHaveAttribute('data-why', '')
})

test('a double tap on the pad neither zooms nor scrolls the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 520 })
  await open(page)
  await page.getByTestId('write-canvas').scrollIntoViewIfNeeded()
  // The app scrolls smoothly: wait until the page stops.
  let last = -1
  await expect.poll(async () => { const y = await page.evaluate(() => window.scrollY); const still = y === last; last = y; return still }).toBe(true)
  const before = await view(page)
  const box = (await page.getByTestId('write-canvas').boundingBox())!
  // An empty corner of the pad, twice quickly.
  await ready(page)
  await page.touchscreen.tap(box.x + 8, box.y + 8)
  await page.touchscreen.tap(box.x + 8, box.y + 8)
  await page.waitForTimeout(400)
  expect(await view(page)).toEqual(before)
  // Both taps were taken as tries at the dot (too far from it).
  await expect(page.getByTestId('write-status')).toHaveAttribute('data-why', 'shape')
})

test('tracing with a finger draws the strokes and never moves the page', async ({ page, browserName }) => {
  // Short enough that the page can scroll, so a drag that leaked to the page would move it.
  await page.setViewportSize({ width: 375, height: 520 })
  await open(page)
  const pad = page.getByTestId('write-pad')
  expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)).toBe(true)
  // Scrolled part way, so the page could move either way (the app scrolls smoothly: wait until it stops).
  await page.evaluate(() => window.scrollTo({ top: 60, behavior: 'instant' }))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  const before = await view(page)
  const total = Number(await pad.getAttribute('data-strokes'))
  for (let i = 0; i < total; i++) {
    const pts = await strokePoints(page, i)
    // A dot is a tap; the other strokes are drags, mostly downwards or sideways, as a scroll or swipe would be.
    if (i === 0) await page.touchscreen.tap(pts[7].x, pts[7].y)
    else await touchDrag(page, pts, browserName)
    await expect(pad).toHaveAttribute('data-done', String(i + 1))
    // (After the last stroke the result shows and its Next button is scrolled into view, as for any answer.)
    if (i < total - 1) expect(await view(page)).toEqual(before)
  }
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
  // The mouse still works after touch (a laptop with a touch screen).
  await page.getByTestId('next').click()
})

test('the kana drill traces with a finger too', async ({ page, browserName }) => {
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 })))
  await page.goto('./#/kana/drill')
  await page.getByRole('radio', { name: 'Write', exact: true }).click()
  await page.getByTestId('kana-drill-start').click()
  const pad = page.getByTestId('write-pad')
  await expect(pad).toBeVisible()
  const total = Number(await pad.getAttribute('data-strokes'))
  for (let i = 0; i < total; i++) {
    await touchDrag(page, await strokePoints(page, i), browserName)
    await expect(pad).toHaveAttribute('data-done', String(i + 1))
  }
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
})
