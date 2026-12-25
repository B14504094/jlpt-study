import { expect, test, type Browser, type Page } from './test.ts'
import { unfold } from './builder.ts'
import { trace, traceAll } from './handsOn.ts'

// The hands-on kinds, one test each: tracing a kanji (stroke order and direction, mouse and keys), tracing kana in
// the kana drill, building a kanji from its parts, memory pairs and the speed round. Each checks the feedback, the
// Mistakes list (with the kind of question), the page width and the keyboard; the phone tests run in light English,
// the desktop tests in dark Chinese.

interface Setup {
  lang?: 'en' | 'zh-Hant'
  theme?: 'light' | 'dark'
  offTypes?: string[]
}

async function start(page: Page, { lang = 'en', theme = 'light', offTypes = [] }: Setup = {}) {
  await page.addInitScript(
    ({ lang, theme, offTypes }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, theme, offTypes }, version: 1 }))
    },
    { lang, theme, offTypes },
  )
}

const quiz = (src: string, type: string, n = 2, seed = 7) => `./#/quiz/take/${seed}?src=${src}&types=${type}&n=${n}&order=mixed&mode=practice&seed=${seed}`

async function openQuiz(page: Page, url: string) {
  await page.goto(url)
  await page.getByTestId('quiz-begin').click()
}

const savedMistakes = (page: Page) =>
  page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('jlpt.progress.v1') ?? '{}') as { state?: { mistakes?: Record<string, { t?: string }> } }
    return Object.fromEntries(Object.entries(raw.state?.mistakes ?? {}).map(([k, v]) => [k, v.t]))
  })

async function noSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
}

async function question(page: Page, type: string) {
  const q = page.getByTestId('question')
  await expect(q).toBeVisible()
  await expect(q).toHaveAttribute('data-type', type)
  await noSideways(page)
  return q
}

/** Open the same link in a fresh browser (same seed, same questions). */
async function twin(browser: Browser, setup: Setup, viewport: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport })
  const page = await ctx.newPage()
  await start(page, setup)
  return { page, close: () => ctx.close() }
}

test.describe('phone, light, English', () => {
  test.use({ viewport: { width: 375, height: 760 } })

  test('handwriting: a stroke drawn backwards is caught and its start shown; a clean trace is right', { tag: '@live' }, async ({ page }) => {
    await start(page)
    await openQuiz(page, quiz('kanji:N5:2', 'write'))
    await question(page, 'write')
    await expect(page.getByTestId('write-prompt')).toBeVisible()
    const pad = page.getByTestId('write-pad')
    // The longest first stroke: drawn backwards, it is a direction slip.
    await trace(page, 0, true)
    await expect(page.getByTestId('write-status')).toHaveAttribute('data-why', 'direction')
    await expect(page.getByTestId('write-start')).toBeVisible()
    await expect(pad).toHaveAttribute('data-done', '0')
    await traceAll(page)
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
    expect(Object.values(await savedMistakes(page))).toContain('write')
    await page.keyboard.press('Enter')

    await question(page, 'write')
    await traceAll(page)
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('quiz-results')).toBeVisible()
  })

  test('handwriting: a later stroke drawn first is out of order; H shows the next stroke', async ({ page }) => {
    await start(page)
    await openQuiz(page, quiz('kanji:N5:2', 'write', 1, 11))
    await question(page, 'write')
    const total = Number(await page.getByTestId('write-pad').getAttribute('data-strokes'))
    if (total >= 2) {
      await trace(page, total - 1)
      await expect(page.getByTestId('write-status')).toHaveAttribute('data-why', 'order')
    }
    // Three slips on a stroke draw it in; the H key counts as one.
    await page.keyboard.press('h')
    await page.keyboard.press('h')
    await page.keyboard.press('h')
    await expect(page.getByTestId('write-pad')).not.toHaveAttribute('data-done', '0')
    await traceAll(page)
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
  })

  test('kana drill: the Write mode traces kana', async ({ page }) => {
    await start(page)
    await page.goto('./#/kana/drill')
    await page.getByRole('radio', { name: 'Write', exact: true }).click()
    await noSideways(page)
    await page.getByTestId('kana-drill-start').click()
    await question(page, 'write')
    await traceAll(page)
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    // The kana drill does not track items: nothing goes to Mistakes.
    expect(await savedMistakes(page)).toEqual({})
  })

  test('memory pairs: turn two cards at a time; a pair missed after it was seen goes to Mistakes', { tag: '@live' }, async ({ page }) => {
    // Only the plain kinds and memory pairs, so the session is quick to answer.
    const off = ['listen', 'typedReading', 'flash', 'match', 'dictation', 'odd', 'synonym', 'minimalPair', 'typedCloze', 'order', 'build', 'spot', 'transform', 'pattern', 'reply', 'numbers']
    await start(page, { offTypes: off })
    await page.goto('./#/practice/N5/vocab/1')
    for (;;) {
      const q = page.getByTestId('question')
      await expect(q).toBeVisible()
      if ((await q.getAttribute('data-type')) === 'memory') break
      await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.getByTestId('next').click()
    }
    await noSideways(page)
    const cards = page.locator('[data-testid^="memory-card-"]')
    const n = await cards.count()
    const pairOf = async (i: number) => Number(await page.getByTestId(`memory-card-${i}`).getAttribute('data-pair'))
    const pairs: number[] = []
    for (let i = 0; i < n; i++) pairs.push(await pairOf(i))
    const partner = (i: number) => pairs.findIndex((p, j) => j !== i && p === pairs[i])
    // Turn 0 and a card of another pair: a first guess, not a slip. They turn back.
    const other = pairs.findIndex((p) => p !== pairs[0])
    await page.getByTestId('memory-card-0').click()
    await page.getByTestId(`memory-card-${other}`).click()
    await expect(page.getByTestId('memory-card-0')).toHaveAttribute('data-face', 'false')
    // Now card 0's partner, then a wrong card: card 0 was seen, so its pair is missed.
    const p0 = partner(0)
    const wrong = pairs.findIndex((p, j) => p !== pairs[0] && j !== other)
    await page.getByTestId(`memory-card-${p0}`).click()
    await page.getByTestId(`memory-card-${wrong}`).click()
    await expect(page.getByTestId(`memory-card-${p0}`)).toHaveAttribute('data-face', 'false')
    // The keyboard: Arrow keys move between cards, Enter turns one.
    await page.getByTestId('memory-card-0').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('memory-card-1')).toBeFocused()
    // Match every pair.
    const done = new Set<number>()
    for (let i = 0; i < n; i++) {
      if (done.has(pairs[i])) continue
      await page.getByTestId(`memory-card-${i}`).focus()
      await page.keyboard.press('Enter')
      const place = () => page.getByTestId(`memory-card-${i}`).locator('> :first-child').evaluate((e) => [(e as HTMLElement).offsetLeft, (e as HTMLElement).offsetWidth])
      const before = await place()
      await page.getByTestId(`memory-card-${partner(i)}`).click()
      await expect(page.getByTestId(`memory-card-${i}`)).toBeDisabled()
      // The check stands in the corner: it takes no room from the words, which would break into single characters.
      expect(await place()).toEqual(before)
      done.add(pairs[i])
    }
    await expect(page.getByTestId('memory-done')).toBeVisible()
    await page.getByTestId('next').click()
    await expect(page.getByTestId('session-summary')).toBeVisible()
    expect(Object.values(await savedMistakes(page))).toContain('memory')
  })
})

test.describe('desktop, dark, Chinese', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  const setup: Setup = { lang: 'zh-Hant', theme: 'dark' }

  test('kanji building: number keys pick the tiles, Enter checks, any order of the right parts is right', async ({ page, browser }) => {
    await start(page, setup)
    const url = quiz('kanji:N5:3', 'parts', 1, 5)
    await openQuiz(page, url)
    await question(page, 'parts')
    await expect(page.getByTestId('parts-check')).toBeDisabled()
    await page.keyboard.press('1')
    await expect(page.getByTestId('part-0')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('feedback')).toBeVisible()
    const answer = (await page.getByTestId('parts-tiles').getAttribute('data-answer'))!.split(',').map(Number)
    await expect(page.getByTestId('parts-result')).toBeVisible()
    if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'false') expect(Object.values(await savedMistakes(page))).toContain('parts')

    // The same question in a fresh browser: the right parts, picked backwards and by tapping, are right.
    const other = await twin(browser, setup, { width: 1280, height: 800 })
    await openQuiz(other.page, url)
    await question(other.page, 'parts')
    for (const i of [...answer].reverse()) await other.page.getByTestId(`part-${i}`).click()
    await other.page.getByTestId('parts-check').click()
    await expect(other.page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await other.close()
  })

  test('Settings: handwriting, kanji building and memory pairs can be switched off', async ({ page }) => {
    await start(page, setup)
    await page.goto('./#/settings')
    await unfold(page, 'type-switches')
    for (const name of ['手寫', '組合漢字', '翻牌配對']) {
      const sw = page.getByRole('switch', { name, exact: true })
      await expect(sw).toHaveAttribute('aria-checked', 'true')
      await sw.click()
      await expect(sw).toHaveAttribute('aria-checked', 'false')
    }
    await page.goto('./#/practice/N5/kanji/2')
    for (;;) {
      const done = page.getByTestId('session-summary')
      const q = page.getByTestId('question')
      await expect(done.or(q)).toBeVisible()
      if (await done.isVisible()) break
      expect(['write', 'parts', 'memory']).not.toContain(await q.getAttribute('data-type'))
      if ((await q.getAttribute('data-kind')) === 'type') {
        await q.locator('input').fill('あ')
        await page.keyboard.press('Enter')
      } else await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.getByTestId('next').click()
    }
  })

  test('speed round: 60 seconds of quick questions from the lesson page, the best score kept', async ({ page }) => {
    await start(page, setup)
    await page.clock.install()
    await page.goto('./#/level/N5/vocab/1')
    await page.getByTestId('speed-open').click()
    await expect(page.getByTestId('speed')).toHaveAttribute('data-phase', 'ready')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('speed')).toHaveAttribute('data-phase', 'run')
    await noSideways(page)
    // Keys answer: 1 or ← the left answer (yes), 2 or → the right one (no); S skips.
    const keys = ['1', 'ArrowRight', '2', 'ArrowLeft', 's', '1', '1', '2', '2', '1']
    for (const k of keys) {
      const before = await page.getByTestId('speed-item').innerText()
      await page.keyboard.press(k)
      await expect(page.getByTestId('speed-item')).not.toHaveText(before)
    }
    // Tapping answers too.
    await page.getByTestId('speed-choice-0').click()
    await page.clock.fastForward(61_000)
    await expect(page.getByTestId('speed')).toHaveAttribute('data-phase', 'over')
    const score = page.getByTestId('speed-score')
    const right = Number(await score.getAttribute('data-right'))
    const wrong = Number(await score.getAttribute('data-wrong'))
    expect(right + wrong).toBe(keys.length) // nine answers by key, one skipped, one tapped
    if (right > 0) await expect(page.getByTestId('speed-new-best')).toBeVisible()
    if (wrong > 0) expect(Object.values(await savedMistakes(page))).toContain('speed')
    const best = await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state.speed)
    expect(best['N5:vocab:1']).toBe(right)
    // Again: the best is shown before the round.
    await page.getByTestId('speed-again').click()
    await expect(page.getByTestId('speed')).toHaveAttribute('data-phase', 'run')
  })
})
