import { expect, test, type Page } from '@playwright/test'

// Custom quiz (自訂測驗): build a quiz from any sources, take it in Practice or Test mode, see the score per source and
// type, retry the wrong ones, save it as a preset, and share a link that gives a friend exactly the same questions.
const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

/** Pick sources by key on the builder, switching level tabs as needed. */
async function pick(page: Page, keys: string[]) {
  for (const key of keys) {
    const level = key.split(':')[1]
    await page.getByRole('radiogroup', { name: /Level|級別/ }).getByRole('radio', { name: new RegExp(`^${level}`) }).click()
    const chip = page.getByTestId(`src-${key}`)
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
  }
}

/** Only multiple-choice types that need no voice or typing, so a script can answer every question. */
async function choiceOnly(page: Page) {
  for (const type of ['wordListen', 'typedReading', 'conjTyped', 'dictation', 'minimalPair', 'typedCloze', 'build', 'transform', 'numbers', 'parts', 'write']) {
    const box = page.getByTestId(`type-${type}`)
    if ((await box.count()) && (await box.isChecked())) await box.uncheck()
  }
}

/** The Japanese text of the question on the screen (the same in either language). */
const questionText = async (page: Page) => (await page.getByTestId('question').locator('[lang="ja"]').allInnerTexts()).join(' | ')

/** Answer every question of a practice quiz with the first option (keyboard), skipping the ones listed. */
async function answerPractice(page: Page, skip: number[] = []) {
  for (let i = 0; ; i++) {
    const done = page.getByTestId('quiz-results')
    const question = page.getByTestId('question')
    await expect(done.or(question)).toBeVisible()
    if (await done.isVisible()) return i
    if (skip.includes(i)) {
      await page.keyboard.press('s')
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
      await page.getByTestId('next').click()
    } else {
      await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.keyboard.press('Enter')
    }
    await expect(question.or(done)).toBeVisible()
  }
}

test('build a quiz from Learn, take it with the keyboard, skip, see results per source and type, retry the wrong ones', { tag: '@live' }, async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/learn')
  await page.getByTestId('quiz-link').click()
  await expect(page.getByRole('heading', { name: 'Custom quiz' })).toBeVisible()

  // Quick clicks all count (each click adds to the latest selection, not to the one of the last render).
  await page.getByRole('radiogroup', { name: 'Level' }).getByRole('radio', { name: /^N5/ }).click()
  await page.evaluate(() => {
    for (const k of ['vocab:N5:5', 'vocab:N5:6', 'kanji:N5:1', 'conj:N5:te']) document.querySelector<HTMLElement>(`[data-testid="src-${k}"]`)!.click()
  })
  await expect(page.getByTestId('selected-count')).toHaveText('4 sources selected')
  await page.getByTestId('quick-clear').click()

  await pick(page, ['vocab:N5:3', 'topic:N5:particles', 'grammar:N5:1'])
  await expect(page.getByTestId('selected-count')).toHaveText('3 sources selected')
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: '10', exact: true }).click()
  await expect(page.getByTestId('available')).toContainText('available in your selection')
  await expect(page.getByTestId('quiz-start')).toHaveText('Start: 10 questions')
  await page.getByTestId('quiz-start').click()

  // Practice mode: feedback after each question; S skips.
  await expect(page.getByTestId('skip')).toBeVisible()
  expect(await answerPractice(page, [1])).toBe(10)
  await expect(page.getByTestId('quiz-score')).toContainText('of 10 correct')
  await expect(page.getByTestId('quiz-score')).toContainText('1 skipped')
  // Three sources, spread evenly: 4 + 3 + 3.
  const rows = page.getByTestId('by-source').locator('li')
  await expect(rows).toHaveCount(3)
  const totals = (await rows.allInnerTexts()).map((t) => Number(t.match(/\d+\/(\d+)/)![1])).sort()
  expect(totals).toEqual([3, 3, 4])
  await expect(page.getByTestId('by-type').locator('li').first()).toBeVisible()

  // Retry the wrong (and skipped) ones: only those questions again.
  const retry = page.getByTestId('quiz-retry-wrong')
  await expect(retry).toBeVisible()
  const n = Number((await retry.innerText()).match(/\((\d+)\)/)![1])
  expect(n).toBeGreaterThanOrEqual(1)
  await retry.click()
  expect(await answerPractice(page)).toBe(n)
  await expect(page.getByRole('heading', { name: 'Retry results' })).toBeVisible()

  // The quiz is in Recent quizzes, with its score.
  await page.goto('./#/quiz')
  await expect(page.getByTestId('recent')).toContainText('of 10 correct')
})

test('Test mode from a level page: timer, no answers until the end, wrong answers go to Mistakes', { tag: '@live' }, async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/level/N5')
  await page.getByTestId('level-quiz-link').click()
  await expect(page).toHaveURL(/#\/quiz\?level=N5/)
  await pick(page, ['grammar:N5:2', 'vocab:N5:4'])
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()
  // Typed answers can be in a test too (checked at the end); this script answers by choice only.
  await expect(page.getByTestId('type-typedReading')).toBeEnabled()
  await expect(page.getByText('Typed or tapped: checked at the end with the rest.').first()).toBeVisible()
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: 'Custom' }).click()
  await page.getByTestId('count-input').fill('6')
  await page.getByRole('radiogroup', { name: 'Timer' }).getByRole('radio', { name: 'Whole quiz', exact: true }).click()
  await page.getByTestId('minutes-input').fill('5')
  await page.getByTestId('quiz-start').click()

  await expect(page.getByRole('timer')).toHaveText(/^[45]:\d\d$/)
  for (let i = 0; i < 6; i++) {
    await page.getByTestId('option-1').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    if (i < 5) await page.getByTestId('test-next').click()
  }
  await page.getByTestId('finish').click()
  await expect(page.getByTestId('quiz-score')).toContainText('of 6 correct')
  // Every question again, with the right answer.
  await page.getByText('Review every question').click()
  await expect(page.locator('details[open] [data-testid="option-0"]').first()).toBeVisible()
  const correct = Number((await page.getByTestId('quiz-score').innerText()).match(/^(\d+)/)![1])
  if (correct < 6) {
    await page.goto('./#/mistakes')
    await expect(page.getByTestId('mistakes-list')).toBeVisible()
  }
})

test('a shared link gives a friend the same questions; presets are saved; the quiz runs offline once loaded', { tag: '@live' }, async ({ page, browser }) => {
  await start(page, 'en')
  await page.goto('./#/quiz?level=N4')
  await pick(page, ['vocab:N4:3', 'kanji:N4:2', 'conj:N4:passive', 'reading:N5:short'])
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()

  // Save it as a preset.
  await page.getByTestId('preset-name').fill('Weekend mix')
  await page.getByTestId('preset-save').click()

  await page.getByTestId('quiz-share').click()
  const link = await page.getByTestId('share-link').inputValue()
  expect(link).toMatch(/#\/quiz\/take\/\d+\?src=/)
  expect(link).toContain('fp=')

  // The sharer takes it.
  await page.getByTestId('quiz-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  const mine = await questionText(page)
  await page.getByTestId('test-next').click()
  const mineSecond = await questionText(page)

  // A friend opens the link on another device (fresh storage), in Chinese.
  const friend = await browser.newContext({ locale: 'zh-TW', serviceWorkers: 'block' })
  const other = await friend.newPage()
  await other.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 })))
  await other.goto(link)
  await expect(other.getByRole('heading', { name: '朋友分享的測驗' })).toBeVisible()
  await expect(other.getByTestId('quiz-differs')).toHaveCount(0)
  await other.getByTestId('quiz-begin').click()
  expect(await questionText(other)).toBe(mine)
  await other.getByTestId('test-next').click()
  expect(await questionText(other)).toBe(mineSecond)
  await friend.close()

  // A link that was changed by hand is refused, not half-run.
  await page.goto('./#/quiz/take/12?src=vocab:N9:1&types=meaning&n=10&seed=12')
  await expect(page.getByTestId('quiz-bad-link')).toBeVisible()

  // The preset is listed and starts a quiz; once the quiz has loaded it runs without a connection.
  await page.goto('./#/quiz')
  await expect(page.getByTestId('presets')).toContainText('Weekend mix')
  await page.getByTestId('preset-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  await page.context().setOffline(true)
  await page.getByTestId('option-0').click()
  // Finish early: the test asks before ending with questions unanswered.
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('test-list').click()
  await page.getByTestId('finish-early').click()
  await expect(page.getByTestId('quiz-results')).toBeVisible()
  await expect(page.getByTestId('quiz-score')).toContainText('skipped')
  await page.context().setOffline(false)
})

test('a link shared from the results carries the score: the friend sees it first and how they compare at the end', async ({ page, browser }) => {
  await start(page, 'en')
  await page.goto('./#/quiz/take/7?src=vocab:N5:2&types=meaning&n=5&order=mixed&mode=practice&seed=7')
  await page.getByTestId('quiz-begin').click()
  await answerPractice(page)
  const mine = Number((await page.getByTestId('quiz-score').innerText()).match(/^(\d+)/)![1])
  // Shared from the builder or before taking it, a link has no score.
  await expect(page.getByTestId('quiz-vs-result')).toHaveCount(0)
  await page.getByTestId('result-share').click()
  await expect(page.getByTestId('share-panel')).toContainText(`You got ${mine} of 5`)
  const link = await page.getByTestId('share-link').inputValue()
  expect(link).toContain(`vs=${mine}-5`)

  const friend = await browser.newContext({ serviceWorkers: 'block' })
  const other = await friend.newPage()
  await other.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 })))
  await other.goto(link)
  await expect(other.getByTestId('quiz-vs')).toHaveText(`朋友答對 ${mine} 題，共 5 題。你能超越嗎？`)
  await other.getByTestId('quiz-begin').click()
  // The friend skips the first question, so they score at most 4.
  await answerPractice(other, [0])
  const theirs = Number((await other.getByTestId('quiz-score').innerText()).match(/(\d+)/)![1])
  const verdict = theirs > mine ? 'ahead' : theirs === mine ? 'tie' : 'behind'
  await expect(other.getByTestId('quiz-vs-result')).toHaveAttribute('data-verdict', verdict)
  await expect(other.getByTestId('quiz-vs-result')).toContainText(`朋友 ${mine * 20}% ‧ 你 ${theirs * 20}%`)
  // Their own share link carries their score, not the first one.
  await other.getByTestId('result-share').click()
  expect(await other.getByTestId('share-link').inputValue()).toContain(`vs=${theirs}-5`)
  await friend.close()
})

test('the builder and results fit a 375 px phone and use two columns on a computer, in dark mode too', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => {
    const raw = localStorage.getItem('jlpt.settings.v1')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 1 }
    saved.state.theme = 'dark'
    localStorage.setItem('jlpt.settings.v1', JSON.stringify(saved))
  })
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('./#/quiz?level=N5')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await pick(page, ['vocab:N5:2', 'topic:N5:sentence-basics'])
  const noSideways = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await noSideways()
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: '題數' }).getByRole('radio', { name: '10', exact: true }).click()
  await page.getByTestId('quiz-start').click()
  await answerPractice(page)
  await expect(page.getByTestId('quiz-results')).toBeVisible()
  await expect(page.getByTestId('quiz-score')).toContainText('共 10 題')
  await noSideways()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./#/quiz?level=N5')
  await pick(page, ['vocab:N5:2'])
  // On a computer the options sit beside the sources.
  const sources = await page.getByTestId('sources-N5').boundingBox()
  const startButton = await page.getByTestId('quiz-start').boundingBox()
  expect(startButton!.x).toBeGreaterThan(sources!.x + sources!.width)
})
