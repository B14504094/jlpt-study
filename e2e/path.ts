import { expect, type Page } from '@playwright/test'

/** On the path page only the stage a learner is in is open: open the others too, to find any step. */
export async function openStages(page: Page): Promise<void> {
  const folded = page.locator('[data-testid^="stage-toggle-"][aria-expanded="false"]')
  await expect(page.locator('[data-testid^="stage-toggle-"]').first()).toBeVisible()
  for (let n = await folded.count(); n > 0; n = await folded.count()) await folded.first().click()
}

/** Skip or unskip a step from its menu. */
export async function fromMenu(page: Page, step: string, action: 'skip' | 'unskip'): Promise<void> {
  const row = page.getByTestId(`step-${step}`).locator('xpath=ancestor-or-self::li[1]')
  await row.getByTestId(`menu-${step}`).click()
  await row.getByTestId(`${action}-${step}`).click()
}
