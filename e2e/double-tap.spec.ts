import { SWITCHABLE } from '../src/lib/practiceTypes.ts'
import { expect, test, type Page } from './test.ts'

// A quick second tap on 「下一題」 landed on whatever had come up in its place: an answer of the next question, which counted
// as wrong. For about 300 ms a question that has just come takes no taps, of any kind; keys work at once.

test.use({ hasTouch: true })

type Q = Record<string, unknown> & { kind: string; qid: string }
interface Saved {
  questions: Q[]
  index: number
  [key: string]: unknown
}
const start = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', unlockAll: true }, version: 1 }))
    Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
  })
const question = (page: Page) => page.getByTestId('question')
const sessionOf = (page: Page, route: string) => page.evaluate((k) => sessionStorage.getItem(k), `jlpt.resume:/${route}:session`)
async function open(page: Page, route: string): Promise<Saved> {
  // (A new page and a new exercise, not the one an earlier part of the test left.)
  await page.goto('about:blank')
  await page.goto('./#/about')
  await page.evaluate((k) => sessionStorage.removeItem(k), `jlpt.resume:/${route}:session`)
  await page.goto(`./#/${route}`)
  await expect(question(page)).toBeVisible()
  await expect.poll(() => sessionOf(page, route)).not.toBeNull()
  return JSON.parse((await sessionOf(page, route))!) as Saved
}
/** The session with these questions, as a reload finds it. */
async function run(page: Page, route: string, questions: Q[], more: object = {}) {
  const saved = await open(page, route)
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [`jlpt.resume:/${route}:session`, JSON.stringify({ ...saved, questions, index: 0, ...more })])
  await page.reload()
  await expect(question(page)).toBeVisible()
}

/** What can be pressed in a question of each kind. */
const TARGET: Record<string, string> = {
  mc: '[data-testid^="option-"]',
  order: '[data-testid^="option-"]',
  spot: '[data-testid^="option-"]',
  build: '[data-testid="tile-0"]',
  parts: '[data-testid^="part-"]',
  match: '[data-testid^="match-"]:is(button)',
  memory: '[data-testid^="memory-card-"]',
  write: '[data-testid="write-canvas"]',
  type: '[data-testid="type-check"]',
}

/** Presses that arrive at something in the question or under it, counted in the page. */
const count = (page: Page) =>
  page.evaluate(() => {
    const w = window as { pressed?: string[] }
    w.pressed = []
    addEventListener(
      'pointerdown',
      (e) => {
        const at = (e.target as Element).closest('.stage-group button, [data-testid="write-canvas"], .stage-under button')
        if (at) w.pressed!.push(at.getAttribute('data-testid') ?? at.className)
      },
      true,
    )
  })
const pressed = (page: Page) => page.evaluate(() => (window as { pressed?: string[] }).pressed!)
const middle = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((e) => {
    const at = () => ((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }))(e.getBoundingClientRect())
    // Out of sight, or under the menu at the bottom.
    const over = document.elementFromPoint(at().x, at().y)
    if (!over || over.closest('nav')) e.scrollIntoView({ block: 'center', behavior: 'instant' })
    return at()
  })

test('the second tap of a double tap on 「下一題」 answers nothing, in every kind of question', async ({ page }) => {
  await start(page)
  // One question of each kind, from the exercises of a few lessons.
  const found = new Map<string, { q: Q; route: string }>()
  const routes = [2, 3, 4, 5, 6, 7, 8].flatMap((n) => [`practice/N5/kanji/${n}`, `practice/N5/grammar/${n + 4}`, `practice/N5/vocab/${n}`, `practice/N4/grammar/${n}`])
  const wanted = ['mc', 'order', 'spot', 'build', 'parts', 'match', 'memory', 'write', 'type']
  for (const route of routes) {
    if (wanted.every((k) => found.has(k))) break
    for (const q of (await open(page, route)).questions) if (!found.has(q.kind)) found.set(q.kind, { q, route })
  }
  const fallback: Record<string, [string, (typeof SWITCHABLE)[number]]> = {
    order: ['practice/N5/grammar/6', 'order'],
    spot: ['practice/N5/grammar/6', 'spot'],
    build: ['practice/N5/grammar/6', 'build'],
    type: ['practice/N5/grammar/6', 'typedCloze'],
    parts: ['practice/N5/kanji/2', 'parts'],
    write: ['practice/N5/kanji/2', 'write'],
    match: ['practice/N5/vocab/2', 'match'],
    memory: ['practice/N5/vocab/2', 'memory'],
  }
  let usedFallback = false
  for (const k of wanted) {
    if (found.has(k) || !fallback[k]) continue
    usedFallback = true
    const [route, onlyType] = fallback[k]
    await page.evaluate(
      (off) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', unlockAll: true, kinds: { off } }, version: 1 })),
      SWITCHABLE.filter((t) => t !== onlyType),
    )
    for (const q of (await open(page, route)).questions) if (q.kind === k && !found.has(k)) found.set(k, { q, route })
  }
  if (usedFallback) {
    await page.evaluate(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', unlockAll: true }, version: 1 })))
  }
  expect([...found.keys()]).toEqual(expect.arrayContaining(wanted))
  found.delete('flash')
  for (const [kind, { q, route }] of found) {
    // The same question twice: what is tapped stands in the same place in the second one.
    await run(page, route, [q, { ...q, qid: `${q.qid}-again` }])
    await count(page)
    const spot = await middle(page, TARGET[kind])
    await page.getByTestId('skip').click()
    await page.waitForTimeout(400)
    const next = await middle(page, '[data-testid="next"]')
    await page.evaluate(() => ((window as { pressed?: string[] }).pressed = []))
    await page.touchscreen.tap(next.x, next.y)
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    await page.touchscreen.tap(spot.x, spot.y)
    expect(await pressed(page), kind).toEqual(['next'])
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    // A moment later the question takes taps as ever.
    await page.waitForTimeout(400)
    await page.touchscreen.tap(spot.x, spot.y)
    await expect.poll(async () => (await pressed(page)).length, { message: kind }).toBe(2)
  }
})

test('a real double tap on the same place: the next question is there, not answered, and nothing is a mistake', async ({ page }) => {
  await start(page)
  const saved = await open(page, 'practice/N5/vocab/2')
  const mc = saved.questions.filter((q) => q.kind === 'mc')
  await run(page, 'practice/N5/vocab/2', mc)
  for (let i = 1; i < Math.min(mc.length, 6); i++) {
    await page.locator('[data-testid^="option-"]').nth(i % 4).tap()
    // (The panel with the button has come to rest.)
    await page.waitForTimeout(400)
    const { x, y } = await middle(page, '[data-testid="next"]')
    const answers = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('jlpt.resume:/practice/N5/vocab/2:session')!) as { results: unknown[] }).results.length)
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(80)
    await page.touchscreen.tap(x, y)
    await expect(page.getByText(`${i + 1} / ${mc.length}`)).toBeVisible()
    await page.waitForTimeout(100)
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    expect(await page.evaluate(() => (JSON.parse(sessionStorage.getItem('jlpt.resume:/practice/N5/vocab/2:session')!) as { results: unknown[] }).results.length)).toBe(answers)
  }
})

test('keys are as fast as ever: Enter, and at once the number of an answer', async ({ page }) => {
  await start(page)
  const saved = await open(page, 'practice/N5/vocab/2')
  const mc = saved.questions.filter((q) => q.kind === 'mc').slice(0, 4)
  await run(page, 'practice/N5/vocab/2', mc)
  await page.keyboard.press('1')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.waitForTimeout(200)
  await page.keyboard.press('Enter')
  await page.keyboard.press('2')
  // Answered long before the 300 ms are over.
  await expect(page.getByTestId('feedback')).toBeVisible({ timeout: 250 })
  await expect(page.getByText(`2 / ${mc.length}`)).toBeVisible()
})

test('the grades of a card do not take the second tap on 「顯示答案」', async ({ page }) => {
  await start(page)
  const saved = await open(page, 'practice/N5/vocab/2')
  const word = saved.questions.flatMap((q) => q.itemIds as string[]).find((id) => id.startsWith('n5-v-'))!
  const card = { kind: 'flash', qid: 'card', itemIds: [word], key: 'card' } as unknown as Q
  await run(page, 'practice/N5/vocab/2', [card, ...saved.questions.slice(0, 2)])
  const flip = page.getByTestId('flash-flip')
  await expect(flip).toBeVisible()
  await page.waitForTimeout(400)
  const at = await middle(page, '[data-testid="flash-flip"]')
  await page.touchscreen.tap(at.x, at.y)
  const again = page.getByTestId('grade-1')
  await expect(again).toBeVisible()
  const grade = await middle(page, '[data-testid="grade-1"]')
  await page.touchscreen.tap(grade.x, grade.y)
  await page.waitForTimeout(100)
  await expect(again).toBeVisible()
  await page.waitForTimeout(350)
  await page.touchscreen.tap(grade.x, grade.y)
  await expect(question(page)).not.toHaveAttribute('data-kind', 'flash')
})

test('a test, a speed round and a recording: the second tap chooses nothing', async ({ page }) => {
  await start(page)
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await expect(question(page)).toBeVisible()
  for (let i = 0; i < 3; i++) {
    const { x, y } = await middle(page, '[data-testid="test-next"]')
    await page.waitForTimeout(350)
    await page.touchscreen.tap(x, y)
    const option = await middle(page, '[data-testid^="option-"]')
    await page.touchscreen.tap(option.x, option.y)
    await page.waitForTimeout(100)
    await expect(question(page).locator('[aria-pressed="true"], [data-state="selected"]')).toHaveCount(0)
  }

  // A speed round: the answers of the next question stand where the last one was tapped.
  await page.goto('./#/speed/N5/vocab/2')
  await page.getByTestId('speed-start').click()
  await expect(page.getByTestId('speed-item')).toBeVisible()
  await page.waitForTimeout(350)
  const asked = () =>
    page.evaluate(() => Object.values((JSON.parse(localStorage.getItem('jlpt.progress.v1')!) as { state: { days?: Record<string, number> } }).state.days ?? {}).reduce((a, b) => a + Number(b), 0))
  const before = await asked().catch(() => 0)
  const choice = await middle(page, '[data-testid="speed-choice-0"]')
  await page.touchscreen.tap(choice.x, choice.y)
  await page.waitForTimeout(60)
  await page.touchscreen.tap(choice.x, choice.y)
  await page.waitForTimeout(150)
  await expect(page.getByTestId('speed-flash')).toBeVisible()
  expect((await asked()) - before).toBeLessThanOrEqual(1)

  // The next recording of a list: one tap would be the answer.
  await page.goto('./#/listening/n5-ls-001')
  await expect(page.getByTestId('listening-page')).toBeVisible()
  await page.locator('[data-testid^="option-"]').first().click()
  const next = await middle(page, '[data-testid="listening-next"]')
  await page.waitForTimeout(350)
  await page.touchscreen.tap(next.x, next.y)
  await expect(page.getByTestId('listening-next')).toHaveCount(0)
  const option = await middle(page, '[data-testid^="option-"]')
  await page.touchscreen.tap(option.x, option.y)
  await page.waitForTimeout(100)
  await expect(page.getByTestId('feedback')).toHaveCount(0)
})
