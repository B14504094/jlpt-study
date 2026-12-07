import { expect, test, type Page } from '@playwright/test'

// Steps teach before they use: Sentence basics is polite style only, plain forms come after the lessons that
// teach them, and a sentence that still uses something taught later says so, with a link to the lesson.
const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

/** The path's step keys in order. */
const order = async (page: Page, level: string) => {
  await page.goto(`./#/path/${level}`)
  await expect(page.getByTestId('path')).toBeVisible()
  const ids = await page.locator('[data-testid^="step-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(5)))
  return (key: string) => {
    expect(ids, key).toContain(key)
    return ids.indexOf(key)
  }
}

test('N5: Sentence basics is polite only; Polite and plain comes after the plain-form lessons', async ({ page }) => {
  await start(page, 'en')
  const at = await order(page, 'N5')
  expect(at('topic:sentence-basics')).toBe(2)
  for (const g of ['grammar:7', 'grammar:8', 'grammar:9']) expect(at('topic:polite-plain')).toBeGreaterThan(at(g))
  expect(at('topic:ending-particles')).toBeGreaterThan(at('topic:polite-plain'))

  await page.goto('./#/topic/sentence-basics?level=N5')
  await expect(page.getByTestId('topic-sentence-basics')).toContainText('ません')
  await expect(page.getByTestId('topic-sentence-basics')).not.toContainText('かなかった')
  await page.goto('./#/topic/polite-plain?level=N5')
  await expect(page.getByTestId('topic-polite-plain')).toContainText('かなかった')
})

test('N4: the conjugation drill and the early reading and listening steps come after what they use', async ({ page }) => {
  await start(page, 'en')
  const at = await order(page, 'N4')
  expect(at('conjugation')).toBeGreaterThan(at('grammar:8'))
  expect(at('reading:short')).toBeGreaterThan(at('grammar:6'))
  expect(at('listening:utterance')).toBeGreaterThan(at('grammar:8'))
  expect(at('listening:quick')).toBeGreaterThan(at('reading:medium'))
})

test('a sentence that uses a later form says so and links to the lesson that teaches it', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/level/N5/vocab/2')
  const note = page.getByTestId('ahead-note').filter({ hasText: 'ないから' }).first()
  await expect(note).toContainText('之後會學到：')
  await expect(note).toContainText('N5 文法第 9 課')
  await note.getByRole('link', { name: 'N5 文法第 9 課' }).click()
  await expect(page).toHaveURL(/#\/level\/N5\/grammar\/9$/)
})

test('the drill linked from the path drills only the forms that level has taught', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/conjugation/drill?level=N5')
  await expect(page.getByTestId('pick-te')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('pick-potential')).toHaveAttribute('aria-checked', 'false')
  await page.goto('./#/conjugation/drill?level=N4')
  await expect(page.getByTestId('pick-passive')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('pick-te')).toHaveAttribute('aria-checked', 'true')
})
