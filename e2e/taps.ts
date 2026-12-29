import { expect, type Locator, type Page } from './test.ts'

// A real finger and a real keyboard: a tap goes to a point on the screen, wherever that lands, and text is typed one key
// at a time. (click() and fill() look for the element themselves and pass over things that a learner would run into.)

/** A question that has just come takes no taps for a moment (components/tapGuard.ts): wait until it does. */
export const ready = (page: Page) => expect(page.locator('[data-fresh]')).toHaveCount(0)

/** Tap in the middle of what can be seen of an element. Fails when something else lies on top of it there (but the see-through typing field over its squares). */
export async function tap(page: Page, target: Locator): Promise<void> {
  await ready(page)
  // (A page that is still arriving may draw the element anew between finding and measuring it: look again.)
  const at = await middleOf(target).catch((e) => (/not attached|detached/.test(String(e)) ? middleOf(target) : Promise.reject(e)))
  expect(at.hit, `${target} is covered by ${at.over}`).toBe(true)
  await page.touchscreen.tap(at.x, at.y)
}

async function middleOf(target: Locator) {
  await expect(target).toBeVisible()
  await target.scrollIntoViewIfNeeded()
  return target.evaluate(async (el) => {
    // Scrolling and opening have to come to rest first.
    const box = () => {
      const r = el.getBoundingClientRect()
      return [r.left, r.top, r.right, r.bottom] as const
    }
    for (let last = '', n = 0; n < 60 && last !== (last = box().join()); n++) await new Promise(requestAnimationFrame)
    const over = (e: Element | null) => (e ? `${e.tagName} ${e.className} "${(e.textContent ?? '').trim().slice(0, 30)}"` : 'nothing')
    const middle = () => {
      const [l, t, r, b] = box()
      const x = (Math.max(l, 0) + Math.min(r, innerWidth)) / 2
      const y = (Math.max(t, 0) + Math.min(b, innerHeight)) / 2
      const top = document.elementFromPoint(x, y)
      return { x, y, hit: !!top && (el.contains(top) || (top.matches('[data-testid="reading-input"]') && top.parentElement!.contains(el))), over: over(top) }
    }
    const first = middle()
    if (first.hit) return first
    // Under the bars of the page: a learner scrolls on a little.
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    await new Promise(requestAnimationFrame)
    return middle()
  })
}

/** Type a text one key at a time, into whatever has the focus. */
export async function type(page: Page, keys: string): Promise<void> {
  for (const key of keys) await page.keyboard.press(key)
}

/** Answer the question on the screen by touch (or skip it) and go on. Returns its kind, or null when there is none. */
export async function answerByTouch(page: Page, option = 0): Promise<string | null> {
  const question = page.getByTestId('question')
  await expect(question.or(page.getByTestId('session-summary'))).toBeVisible()
  if (!(await question.isVisible())) return null
  const kind = await question.getAttribute('data-kind')
  const here = (await question.elementHandle())!
  // The next question is a new element: only when this one is gone can anything be tapped.
  const gone = () => here.waitForElementState('hidden').catch(() => {})
  if (kind === 'mc' || kind === 'order' || kind === 'spot') await tap(page, page.getByTestId(`option-${option % (await page.locator('[data-testid^="option-"]').count())}`))
  else if (kind === 'type') {
    await tap(page, page.locator('.typed-squares .sq-now'))
    await expect(page.getByTestId('reading-input')).toBeFocused()
    const digits = (await page.getByTestId('reading-input').getAttribute('inputmode')) === 'numeric'
    await type(page, digits ? '12' : 'ka')
    await page.keyboard.press('Enter')
  } else if (kind === 'build') {
    for (const id of await page.locator('[data-testid^="tile-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!))) await tap(page, page.getByTestId(id))
    await tap(page, page.getByTestId('build-check'))
  } else if (kind === 'flash') {
    await tap(page, page.getByTestId('flash-flip'))
    await tap(page, page.getByTestId('grade-4'))
    await gone()
    return kind
  } else if (kind === 'match') {
    const ids = await page.locator('[data-testid^="match-left-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(11)))
    for (const id of ids) {
      await tap(page, page.getByTestId(`match-left-${id}`))
      await tap(page, page.getByTestId(`match-right-${id}`))
    }
  } else await tap(page, page.getByTestId('skip'))
  if (kind !== 'match') await expect(page.getByTestId('feedback')).toBeVisible()
  await tap(page, page.getByTestId('next'))
  await gone()
  return kind
}
