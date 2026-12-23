import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// 回報此題: every question has a report button. The report keeps the question, its options, the chosen answer and the
// note on this device, and Settings exports them all as one file.
test('report a question, with a note, and export the reports from Settings', { tag: '@live' }, async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 }))
  })
  await page.goto('./#/settings')
  // Nothing reported yet: Settings does not have an empty part for it.
  await expect(page.getByTestId('export')).toBeVisible()
  await expect(page.getByTestId('reports')).toHaveCount(0)

  await page.goto('./#/topic/kosoado/drill/N5')
  const question = page.getByTestId('question')
  await expect(question).toBeVisible()
  const id = await page.getByTestId('report').getAttribute('data-report-id')
  expect(id).toMatch(/^topic:/)
  await page.getByTestId('report-open').click()
  // Typing the note does not answer, skip or move on: the session's keys stay out of the text box.
  await page.getByTestId('report-note').pressSequentially('1 s 2: これ也可以')
  await expect(page.getByTestId('feedback')).toHaveCount(0)
  await expect(page.getByTestId('report')).toHaveAttribute('data-report-id', id!)
  await page.getByTestId('report-send').click()
  await expect(page.getByTestId('report-done')).toContainText('已儲存回報')

  // The next question has its own button, and a report after answering holds the choice.
  await page.getByTestId('option-0').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('report')).not.toHaveAttribute('data-report-id', id!)
  await expect(page.getByTestId('report-note')).toHaveCount(0)
  const chosen = await page.getByTestId('option-1').innerText()
  await page.getByTestId('option-1').click()
  await page.getByTestId('report-open').click()
  await page.getByTestId('report-send').click()
  await expect(page.getByTestId('report-done')).toContainText('已儲存回報')

  await page.goto('./#/settings')
  await page.reload()
  await expect(page.getByTestId('reports-count')).toHaveText('2 題')
  const download = page.waitForEvent('download')
  await page.getByTestId('export-reports').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^jlpt-study-reports-\d{4}-\d\d-\d\d\.json$/)
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'))
  expect(data).toMatchObject({ app: 'jlpt-study', kind: 'question-reports', version: 1 })
  expect(data.reports).toHaveLength(2)
  expect(data.reports[0]).toMatchObject({ id, chosen: null, note: '1 s 2: これ也可以' })
  expect(data.reports[0].options.length).toBeGreaterThanOrEqual(3)
  expect(data.reports[0].options).toContain(data.reports[0].answer)
  expect(data.reports[1].options).toContain(data.reports[1].chosen)
  expect(chosen).toContain(data.reports[1].chosen.slice(0, 1))
})
