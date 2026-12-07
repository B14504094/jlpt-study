import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }

// Leaving a test or a practice session that is under way asks first (a data router with useBlocker).
// A plain 375 px window, so the bottom navigation bar is on screen.
test.use({ isMobile: false, viewport: { width: 375, height: 812 } })

async function englishUi(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
}

const bottomLink = (page: Page, name: string) => page.locator('nav').last().getByRole('link', { name })

/** Answers the question on screen, whatever its kind, and moves on. */
async function answerOne(page: Page) {
  const q = page.getByTestId('question')
  const kind = await q.getAttribute('data-kind')
  if (kind === 'flash') {
    await page.getByTestId('flash-flip').click()
    await page.getByTestId('grade-4').click()
  } else if (kind === 'type') {
    await page.getByTestId('reading-input').fill('x')
    await page.getByTestId('reading-input').press('Enter')
    await page.getByTestId('next').click()
  } else if (kind === 'match') {
    // A matching game: tap one word and its own meaning.
    const id = (await page.locator('[data-testid^="match-left-"]').first().getAttribute('data-testid'))!.slice('match-left-'.length)
    await page.getByTestId('match-left-' + id).click()
    await page.getByTestId('match-right-' + id).click()
  } else {
    await page.getByTestId('option-0').click()
    await page.getByTestId('next').click()
  }
}

/** Clicks `target`, answers the confirm dialog with `accept`, and returns the dialog's message. */
async function leave(page: Page, target: () => Promise<void>, accept: boolean): Promise<string> {
  const dialog = page.waitForEvent('dialog')
  const click = target()
  const d = await dialog
  const message = d.message()
  if (accept) await d.accept()
  else await d.dismiss()
  await click
  return message
}

test('a practice session asks before leaving once something is answered, and Quit does not ask', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/practice/N5/vocab/1')
  await expect(page.getByTestId('question')).toBeVisible()

  // Nothing answered yet: leaving does not ask.
  let asked = false
  page.on('dialog', (d) => {
    asked = true
    void d.dismiss()
  })
  await bottomLink(page, en['nav.learn']).click()
  await expect(page).toHaveURL(/#\/learn/)
  expect(asked).toBe(false)
  page.removeAllListeners('dialog')

  await page.goto('./#/practice/N5/vocab/1')
  await expect(page.getByTestId('question')).toBeVisible()
  await answerOne(page)

  // Stay: the session is still there.
  expect(await leave(page, () => bottomLink(page, en['nav.learn']).click(), false)).toBe(en['practice.leaveConfirm'])
  await expect(page).toHaveURL(/#\/practice\/N5\/vocab\/1/)
  await expect(page.getByTestId('question')).toBeVisible()

  // The browser's Back button asks too.
  await leave(page, () => page.goBack().then(() => undefined), false)
  await expect(page).toHaveURL(/#\/practice\/N5\/vocab\/1/)

  // Quit is a deliberate exit: no question.
  page.on('dialog', (d) => {
    asked = true
    void d.dismiss()
  })
  await page.getByRole('link', { name: en['practice.quit'] }).click()
  await expect(page).not.toHaveURL(/#\/practice\//)
  expect(asked).toBe(false)
})

test('a checkpoint test asks before leaving; leaving after confirming goes there', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('question')).toBeVisible()

  expect(await leave(page, () => bottomLink(page, en['nav.home']).click(), false)).toBe(en['checkpoint.quitConfirm'])
  await expect(page).toHaveURL(/#\/checkpoint\/N5/)
  await expect(page.getByTestId('test')).toBeVisible()

  await leave(page, () => bottomLink(page, en['nav.home']).click(), true)
  await expect(page).not.toHaveURL(/#\/checkpoint\//)
})

test('a mock exam asks before leaving, in a section and between sections', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/mock/N5')
  await page.getByTestId('mock-start').click()
  await expect(page.getByTestId('question')).toBeVisible()

  expect(await leave(page, () => bottomLink(page, en['nav.review']).click(), false)).toBe(en['checkpoint.quitConfirm'])
  await expect(page).toHaveURL(/#\/mock\/N5/)

  // Finish the first section (blank answers are confirmed), then try to leave from the pause screen.
  await page.getByRole('group', { name: en['checkpoint.sections'] }).getByRole('button').last().click()
  page.once('dialog', (d) => void d.accept())
  await page.getByTestId('finish').click()
  await expect(page.getByTestId('mock-continue')).toBeVisible()
  expect(await leave(page, () => bottomLink(page, en['nav.review']).click(), false)).toBe(en['checkpoint.quitConfirm'])
  await expect(page.getByTestId('mock-continue')).toBeVisible()
})
