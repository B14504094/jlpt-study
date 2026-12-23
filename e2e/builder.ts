import { expect, type Page } from '@playwright/test'

// The quiz builder (#/quiz) keeps its lists folded: the lessons of each kind, the question types, the order, and saving
// or sharing. A quiz is chosen from the start, so a test that wants its own lessons clears those first.

/** Open a folded part, if there is one and it is not open yet. */
export async function unfold(page: Page, id: string) {
  const fold = page.getByTestId(id)
  // (Pages that are not redesigned yet have the same controls in the open.)
  await fold.waitFor({ timeout: 4000 }).catch(() => {})
  if (!(await fold.count())) return
  if ((await fold.getAttribute('open')) === null) await fold.locator('summary').first().click()
  await expect(fold).toHaveAttribute('open', '')
}

export async function clearSources(page: Page) {
  await expect(page.getByTestId('start-bar')).toBeVisible()
  if (await page.getByTestId('quick-clear').count()) await page.getByTestId('quick-clear').click()
  await expect(page.getByTestId('quiz-start')).toBeDisabled()
}

/** Tick these lessons (`vocab:N5:3`) and nothing else, changing the level as needed. */
export async function pick(page: Page, keys: string[]) {
  await clearSources(page)
  for (const key of keys) {
    const [kind, level] = key.split(':')
    await page.getByRole('radiogroup', { name: /^(Level|級別)$/ }).getByRole('radio', { name: level, exact: true }).click()
    await expect(page.getByTestId(`sources-${level}`)).toBeVisible()
    await unfold(page, `group-${kind}`)
    const source = page.getByTestId(`src-${key}`)
    await source.click()
    await expect(source.getByRole('checkbox')).toBeChecked()
  }
}

/** Only multiple-choice types that need no voice or typing, so a script can answer every question. */
export async function choiceOnly(page: Page) {
  await unfold(page, 'quiz-types')
  for (const type of ['wordListen', 'typedReading', 'conjTyped', 'dictation', 'minimalPair', 'typedCloze', 'build', 'transform', 'numbers', 'parts', 'write']) {
    const box = page.getByTestId(`type-${type}`)
    if ((await box.count()) && (await box.isChecked())) await box.uncheck()
  }
}

/** What the line beside Start says is about to be asked: "10 questions". */
export const expectCount = (page: Page, text: string | RegExp) => expect(page.getByTestId('quiz-summary').locator('.start-count')).toContainText(text)
