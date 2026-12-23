import { expect, test, type Page } from '@playwright/test'

// Skip (the button, or S) in every kind of practice: the answer is shown, nothing is marked wrong, and spaced repetition,
// the mistakes list and the day's count stay exactly as they were.
const question = (page: Page) => page.getByTestId('question')
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
const card = (due: number) => ({ ef: 2.5, iv: 1, reps: 1, due, lapses: 0 })
const IDS = ['n5-v-0001', 'n5-v-0058', 'n5-v-0191', 'n5-v-0317', 'n5-g-001', 'n5-g-002']

async function start(page: Page, lang: 'zh-Hant' | 'en' = 'zh-Hant') {
  await page.addInitScript(
    ([lang, progress]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: 'other' }, version: 1 }))
      localStorage.setItem('jlpt.progress.v1', progress)
      // A device that can speak: heard questions are asked too.
      Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
    },
    [
      lang,
      JSON.stringify({
        version: 2,
        state: { cards: Object.fromEntries(IDS.map((id) => [id, card(today - 1)])), mistakes: Object.fromEntries(IDS.map((id) => [id, { n: 1, at: 1 }])) },
      }),
    ] as const,
  )
}
/** Everything that answering changes. */
const saved = (page: Page) =>
  page.evaluate(() => {
    const { cards, mistakes, days, conj, done } = JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state
    return { cards, mistakes, days: days ?? {}, conj: conj ?? {}, done: done ?? {} }
  })

/** Is the answer of the question on the screen? */
async function showsAnswer(page: Page, kind: string) {
  const q = question(page)
  const panel = page.getByTestId('feedback')
  if (kind === 'mc' || kind === 'order' || kind === 'spot') await expect(q.locator('[data-testid^="option-"][data-correct="true"]')).toHaveCount(1)
  else if (kind === 'type') await expect(panel.getByTestId('type-answer').or(q.locator('.blank-words')).first()).toBeVisible()
  else if (kind === 'build') await expect(q.locator('[data-testid^="placed-"]').first()).toBeVisible()
  else if (kind === 'parts') await expect(panel.getByTestId('parts-result')).toBeVisible()
  else if (kind === 'match' || kind === 'memory') expect(await panel.getByTestId('pairs').locator('dt').count()).toBeGreaterThan(2)
  else if (kind === 'write') await expect(q.getByTestId('write-pad')).toBeVisible()
  else expect((await panel.innerText()).split('\n').length).toBeGreaterThan(2) // a card: the word and its meaning
}

/** Skip every question of the session, by S and by the button in turn; gives the kinds that came up. */
async function skipAll(page: Page) {
  const kinds: string[] = []
  await expect(question(page)).toBeVisible()
  for (let i = 0; i < 60 && (await question(page).count()); i++) {
    const kind = (await question(page).getAttribute('data-kind'))!
    kinds.push(kind)
    // (While an answer is typed, S is a letter of it.)
    if (kind === 'type' || i % 2) await page.getByTestId('skip').click()
    else await page.keyboard.press('s')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
    await expect(page.locator('.verdict')).toHaveText('已跳過')
    await expect(question(page).locator('[data-state="wrong"]')).toHaveCount(0)
    await expect(page.getByTestId('skip')).toHaveCount(0)
    await showsAnswer(page, kind)
    // Nothing can be answered any more.
    await page.keyboard.press('1')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  return kinds
}

for (const [name, open] of Object.entries<(page: Page) => Promise<void>>({
  vocabulary: async (page) => void (await page.goto('./#/practice/N5/vocab/2')),
  grammar: async (page) => void (await page.goto('./#/practice/N5/grammar/2')),
  kanji: async (page) => void (await page.goto('./#/practice/N5/kanji/2')),
  topic: async (page) => void (await page.goto('./#/topic/particles/drill/N5')),
  conjugation: async (page) => void (await page.goto('./#/level/N5/conjugation/te/drill')),
  review: async (page) => {
    await page.goto('./#/review')
    await page.getByTestId('review-start').click()
  },
  mistakes: async (page) => {
    await page.goto('./#/mistakes')
    await page.getByTestId('mistakes-practice').click()
  },
  kana: async (page) => {
    await page.goto('./#/kana/drill')
    await page.getByRole('radio', { name: '10', exact: true }).click()
    await page.getByTestId('kana-drill-start').click()
  },
}))
  test(`skip in practice: ${name}`, { tag: name === 'vocabulary' || name === 'review' ? '@live' : undefined }, async ({ page }) => {
    await start(page)
    await open(page)
    await expect(question(page)).toBeVisible()
    const before = await saved(page)
    const kinds = await skipAll(page)
    expect(kinds.length).toBeGreaterThan(3)
    const summary = page.getByTestId('session-summary')
    await expect(summary).toContainText(`跳過 ${kinds.length} 題`)
    // No list of mistakes, no "all right".
    await expect(summary).not.toContainText('值得再看一次')
    await expect(summary).not.toContainText('全部答對')
    expect(await saved(page)).toEqual(before)
  })

test('one skipped question among answered ones: only the answers count, and a reload keeps the skipped one', async ({ page }) => {
  await start(page)
  await page.goto('./#/kana/drill')
  await page.getByRole('radio', { name: '10', exact: true }).click()
  await page.getByTestId('kana-drill-start').click()
  await page.keyboard.press('s')
  await expect(page.locator('.verdict')).toHaveText('已跳過')
  // The answer stays on the screen after a reload; Enter goes on.
  await page.goto('./#/practice/N5/grammar/1')
  await expect(question(page)).toBeVisible()
  await page.getByTestId('skip').click()
  await expect(page.locator('.verdict')).toHaveText('已跳過')
  await page.reload()
  await expect(page.locator('.verdict')).toHaveText('已跳過')
  const first = await question(page).innerText()
  await page.waitForTimeout(200) // Enter goes on a moment after the feedback came
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('feedback')).toHaveCount(0)
  expect(await question(page).innerText()).not.toBe(first)
})

test('a wrong answer says 答錯了', async ({ page }) => {
  await start(page)
  await page.goto('./#/quiz/take/5?src=grammar:N5:2&types=grammarFill&n=6&order=lesson&mode=practice&v=3&rd=other&seed=5')
  await page.getByTestId('quiz-begin').click()
  let wrong = 0
  for (let i = 0; i < 6; i++) {
    await page.getByTestId('option-1').click()
    if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'false') {
      wrong += 1
      await expect(page.locator('.verdict')).toHaveText('答錯了')
    }
    await expect(page.locator('body')).not.toContainText('差一點')
    await page.getByTestId('next').click()
  }
  expect(wrong).toBeGreaterThan(0)
})
