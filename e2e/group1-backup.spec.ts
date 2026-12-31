import { expect, test } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }

test('export and import keeps conjugation drill allVerbs across reload', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) {
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', unlockAll: true }, version: 1 }))
    }
  })
  await page.goto('./#/conjugation/drill')
  const allVerbs = page.getByTestId('all-verbs')
  await expect(allVerbs).not.toBeChecked()
  await allVerbs.check()
  await expect(allVerbs).toBeChecked()

  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByTestId('export').click()
  const file = await (await download).path()

  // Reset drill setting in localStorage, reload, then import the backup.
  await page.evaluate(() => localStorage.removeItem('jlpt.drill.v1'))
  await page.reload()
  page.once('dialog', (d) => void d.accept())
  await page.getByTestId('import-input').setInputFiles(file!)
  await expect(page.getByText(en['settings.import.ok'])).toBeVisible()

  await page.reload()
  await page.goto('./#/conjugation/drill')
  await expect(page.getByTestId('all-verbs')).toBeChecked()
})

test('importing a backup when progress write fails but settings/drill writes succeed warns it was not saved', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) {
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other' }, version: 1 }))
    }
    const real = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      if ((window as unknown as { __failProgress?: boolean }).__failProgress && this === window.localStorage && k === 'jlpt.progress.v1') {
        throw new DOMException('full', 'QuotaExceededError')
      }
      return real.call(this, k, v)
    }
  })
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByTestId('export').click()
  const file = await (await download).path()

  await page.evaluate(() => ((window as unknown as { __failProgress: boolean }).__failProgress = true))
  page.once('dialog', (d) => void d.accept())
  await page.getByTestId('import-input').setInputFiles(file!)
  await expect(page.getByText(en['settings.import.unsaved'])).toBeVisible()
  await expect(page.getByText(en['settings.import.ok'])).toHaveCount(0)
})
