import { expect, test, type Page } from '@playwright/test'
import { toRomaji } from 'wanakana'
import vocab from '../src/data/vocab/n5.json' with { type: 'json' }
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }

/** Answer whatever question is on screen; returns false once the summary is showing. */
async function answerOne(page: Page): Promise<boolean> {
  const question = page.getByTestId('question')
  const summary = page.getByTestId('session-summary')
  await expect(question.or(summary)).toBeVisible()
  if (await summary.isVisible()) return false

  const kind = await question.getAttribute('data-kind')
  if (kind === 'mc' || kind === 'order') {
    await page.getByTestId('option-0').click()
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  } else if (kind === 'type') {
    await page.getByTestId('reading-input').fill('taberu')
    await page.getByTestId('reading-input').press('Enter')
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  } else if (kind === 'flash') {
    await page.getByTestId('flash-flip').click()
    await page.getByTestId('grade-4').click()
  } else if (kind === 'match') {
    const lefts = page.locator('[data-testid^="match-left-"]')
    const ids = await lefts.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.replace('match-left-', '')))
    for (const id of ids) {
      await page.getByTestId(`match-left-${id}`).click()
      await page.getByTestId(`match-right-${id}`).click()
    }
    await page.getByTestId('next').click()
  } else {
    throw new Error(`unknown question kind: ${kind}`)
  }
  return true
}

test('a learner can pick a language, study a lesson and practise on a phone', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  // First visit: the language picker, with Traditional Chinese preselected for a zh-TW browser.
  await page.goto('./')
  const picker = page.getByRole('dialog')
  await expect(picker.getByRole('heading', { name: zh['welcome.title'] })).toBeVisible()
  await expect(picker.getByRole('radio', { name: /繁體中文/ })).toHaveAttribute('aria-checked', 'true')
  await picker.getByRole('button', { name: zh['welcome.start'] }).click()
  await expect(picker).toBeHidden()

  // Home dashboard in Chinese; the header toggle switches to English at once, and back.
  await expect(page.getByText(zh['home.levels'], { exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  await page.getByTestId('lang-toggle').click()
  await expect(page.getByText(en['home.levels'], { exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByTestId('lang-toggle').click()
  await expect(page.getByText(zh['home.levels'], { exact: true })).toBeVisible()

  // The choice survives a reload.
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(zh['home.levels'], { exact: true })).toBeVisible()

  // N5 → vocabulary lesson 1: twenty words, Japanese marked up as Japanese with furigana.
  await page.getByTestId('level-N5').click()
  await page.getByTestId('lesson-1').click()
  await expect(page.locator('[id^="n5-v-"]')).toHaveCount(20)
  await expect(page.locator('[id^="n5-v-"] [lang="ja"]').first()).toBeVisible()
  expect(await page.locator('[id^="n5-v-"] ruby rt').count()).toBeGreaterThan(0)
  // Chinese meanings carry lang="zh-Hant".
  await expect(page.locator('[id^="n5-v-"] [lang="zh-Hant"]').first()).toBeVisible()

  // Nothing overflows sideways on a phone.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  // Practise the lesson to the end: 10–15 questions of mixed types.
  await page.getByTestId('practice').first().click()
  const kinds = new Set<string>()
  let answered = 0
  for (; answered < 20; answered++) {
    const kind = await page
      .getByTestId('question')
      .getAttribute('data-kind', { timeout: 2000 })
      .catch(() => null)
    if (kind) kinds.add(kind)
    if (!(await answerOne(page))) break
  }
  expect(answered).toBeGreaterThanOrEqual(10)
  expect(answered).toBeLessThanOrEqual(15)
  expect(kinds.size).toBeGreaterThanOrEqual(3)
  await expect(page.getByTestId('session-summary')).toBeVisible()

  // Back home, the answers are counted: a one-day streak and words learned.
  await page.getByRole('link', { name: zh['practice.summary.done'] }).click()
  await page.getByRole('link', { name: zh['nav.home'] }).first().click()
  await expect(page.getByTestId('stat-streak')).toContainText('1')
  await expect(page.getByTestId('stat-words')).not.toHaveText(new RegExp(`^0${zh['home.learnedWords']}$`))

  // Search by romaji finds the word.
  await page.getByRole('link', { name: zh['nav.search'] }).first().click()
  await page.getByTestId('search-input').fill('taberu')
  await expect(page.getByTestId('search-results').getByText('食', { exact: false }).first()).toBeVisible()

  // A grammar lesson opens and its practice starts.
  await page.goto('./#/level/N5/grammar/1')
  await page.getByRole('link', { name: /です/ }).first().click()
  await expect(page.getByText(zh['grammar.examples'], { exact: true })).toBeVisible()
  await page.getByTestId('practice').click()
  await expect(page.getByTestId('question')).toBeVisible()

  // The checkpoint starts and shows its first question.
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('test').getByTestId('question')).toBeVisible()

  expect(errors).toEqual([])
})

test('typing a reading in romaji converts to kana and is accepted', async ({ page }) => {
  // A returning learner: the language is already chosen.
  await page.addInitScript(() => {
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
  const lesson = 7
  await page.goto(`./#/practice/N5/vocab/${lesson}`)
  for (let i = 0; i < 15; i++) {
    const question = page.getByTestId('question')
    await expect(question).toBeVisible()
    if ((await question.getAttribute('data-kind')) !== 'type') {
      expect(await answerOne(page)).toBe(true)
      continue
    }
    const word = (await question.locator('[lang="ja"]').first().textContent()) ?? ''
    const item = vocab.find((v) => v.lesson === lesson && v.word === word)
    expect(item, `word on screen: ${word}`).toBeTruthy()
    const input = page.getByTestId('reading-input')
    await input.pressSequentially(toRomaji(item!.reading))
    await expect(input).toHaveValue(item!.reading)
    await input.press('Enter')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    return
  }
  throw new Error('no typing question appeared in the session')
})
