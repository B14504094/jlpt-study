import { expect, test, type Page } from './test.ts'

// What no browser test looked at: these places were broken on purpose, one at a time, and nothing failed (AUDIT.md, step 0).

type Q = Record<string, unknown> & { kind: string; qid: string }
const start = (page: Page, settings: object = {}) =>
  page.addInitScript((settings) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', unlockAll: true, ...settings }, version: 1 }))
    Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
  }, settings)

/** An exercise that begins with this kind of question. */
async function open(page: Page, route: string, kind: string) {
  const key = `jlpt.resume:/${route}:session`
  await page.goto(`./#/${route}`)
  await expect(page.getByTestId('question')).toBeVisible()
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k), key)).not.toBeNull()
  await page.evaluate(
    ([k, kind]) => {
      const s = JSON.parse(sessionStorage.getItem(k)!) as { questions: Q[] }
      sessionStorage.setItem(k, JSON.stringify({ ...s, questions: s.questions.filter((q) => q.kind === kind), index: 0 }))
    },
    [key, kind] as const,
  )
  await page.reload()
  await expect(page.getByTestId('question')).toHaveAttribute('data-kind', kind)
}

test('the matching game is played to its end: a wrong pair comes back, the right ones stay', async ({ page }) => {
  await start(page, { offTypes: ['memory'] })
  await open(page, 'practice/N5/vocab/2', 'match')
  const ids = await page.locator('[data-testid^="match-left-"]').evaluateAll((all) => all.map((e) => e.getAttribute('data-testid')!.slice('match-left-'.length)))
  expect(ids.length).toBeGreaterThanOrEqual(4)
  const [left, right] = (['left', 'right'] as const).map((side) => (id: string) => page.getByTestId(`match-${side}-${id}`))
  // One side alone decides nothing.
  await left(ids[0]).click()
  await expect(left(ids[0])).toHaveAttribute('data-state', 'on')
  await expect(right(ids[1])).toBeEnabled()
  await right(ids[1]).click()
  await expect(left(ids[0])).toHaveAttribute('data-state', 'wrong')
  await expect(right(ids[1])).toHaveAttribute('data-state', 'wrong')
  await expect(left(ids[0])).not.toHaveAttribute('data-state', /./)
  await expect(left(ids[0])).toBeEnabled()
  for (const id of ids) {
    // Either side first.
    const [a, b] = ids.indexOf(id) % 2 ? [right(id), left(id)] : [left(id), right(id)]
    await a.click()
    await b.click()
    await expect(left(id)).toHaveAttribute('data-state', 'right')
    await expect(left(id)).toBeDisabled()
  }
  await expect(page.getByText('All matched!')).toBeVisible()
  await expect(page.getByText('2 pairs to review')).toBeVisible()
  await page.getByTestId('next').click()
  const missed = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state.mistakes))
  expect(missed.sort()).toEqual([ids[0], ids[1]].sort())
})

test('a speed round asks before it is left, and S skips without counting', async ({ page }) => {
  await start(page)
  await page.goto('./#/level/N5/vocab/2')
  await page.getByTestId('speed-open').click()
  await page.getByTestId('speed-start').click()
  const item = page.getByTestId('speed-item')
  for (const key of ['s', 'S']) {
    const before = await item.innerText()
    await page.keyboard.press(key)
    await expect(item).not.toHaveText(before)
  }
  const asked: string[] = []
  page.once('dialog', (d) => {
    asked.push(d.message())
    void d.dismiss()
  })
  await page.goBack().catch(() => {})
  await expect.poll(() => asked.length).toBe(1)
  await expect(page.getByTestId('speed')).toHaveAttribute('data-phase', 'run')
})

test('the word list offers the lessons by their own numbers', async ({ page }) => {
  await start(page)
  await page.goto('./#/list/kanji?level=N5')
  await page.getByTestId('list-filters').locator('summary').click()
  const lessons = await page.getByTestId('list-from').locator('option').evaluateAll((all) => all.map((o) => Number((o as HTMLOptionElement).value)).filter(Boolean))
  expect(lessons).toEqual(lessons.map((_, i) => i + 1))
  await page.getByTestId('list-from').selectOption(String(lessons.at(-1)))
  await expect(page.locator('tbody tr').first()).toBeVisible()
  const last = await page.locator('tbody tr').count()
  // The last lesson of the list is the last lesson there is, with all its kanji.
  await page.goto(`./#/level/N5/kanji/${lessons.at(-1)}`)
  await expect(page.locator('[data-testid^="kanji-"]').first()).toBeVisible()
  expect(await page.locator('main a[href*="/kanji/n5-k-"]').count()).toBe(last)
  await page.goto(`./#/level/N5/kanji/${lessons.length + 1}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page does not exist.')
})

test('weak points of a checkpoint: the button adds them once and says so', async ({ page }) => {
  await start(page)
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('question')).toBeVisible()
  // The first section right, the others left out.
  const end = page.getByTestId('test-next').or(page.getByTestId('finish'))
  while (!(await page.getByTestId('finish').isVisible())) {
    await page.getByTestId('option-0').click()
    await end.first().click()
  }
  page.on('dialog', (d) => void d.accept())
  await page.getByTestId('finish').click()
  const add = page.getByRole('button', { name: /Mistakes/ })
  await expect(add).toHaveText('Add these to my Mistakes list')
  await add.click()
  await expect(add).toHaveText('Added to Mistakes')
  await expect(add).toBeDisabled()
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state.mistakes).length)).toBeGreaterThan(10)
})
