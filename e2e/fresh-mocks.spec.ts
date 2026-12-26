import { readFile } from 'node:fs/promises'
import en from '../src/i18n/en.json' with { type: 'json' }
import { expect, test, type Page } from './test.ts'

// A mock exam takes the reading texts and recordings the learner has never met first (src/lib/seenTexts.ts). They are
// remembered when they are on the screen, on their own page or in a test.
type Reading = { passages: { id: string; format: string }[]; cloze: { id: string }[] }
const data = async <T>(f: string) => JSON.parse(await readFile(`src/data/${f}`, 'utf8')) as T

const open = (page: Page, texts: Record<string, number>, done: Record<string, { at: number }> = {}) =>
  page.addInitScript(
    ([asked, progress]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', unlockAll: true }, version: 1 }))
      localStorage.setItem('jlpt.asked.v1', asked)
      localStorage.setItem('jlpt.progress.v1', progress)
      Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
    },
    [JSON.stringify({ state: { map: {}, texts }, version: 1 }), JSON.stringify({ state: { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: ['N5'], conj: {}, done, skipped: {}, speed: {} }, version: 8 })] as const,
  )
const met = (page: Page): Promise<Record<string, number>> => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.asked.v1')!).state.texts ?? {})

/** Ends the section that is open without answering. */
async function endSection(page: Page) {
  await page.getByTestId('test-list').click()
  await page.getByTestId('test').getByLabel(en['checkpoint.sections']).locator('button').last().click()
  await page.getByTestId('finish').click()
}

test('a text counts as met once its page was open', async ({ page }) => {
  await open(page, {})
  await page.goto('./#/reading/n5-rd-002')
  await expect(page.getByTestId('reading-page')).toBeVisible()
  await expect.poll(async () => Object.keys(await met(page))).toEqual(['n5-rd-002'])
  await page.goto('./#/listening/n5-ls-003')
  await expect(page.getByTestId('listening-page')).toBeVisible()
  await expect.poll(async () => Object.keys(await met(page))).toEqual(['n5-rd-002', 'n5-ls-003'])
})

test('a mock exam shows the texts written for it, and remembers only those it has shown', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  const { passages, cloze } = await data<Reading>('reading/n5.json')
  const { sets } = await data<{ sets: Reading[] }>('mock/n5.json')
  // Everything of the study path was read; half of it before the app kept a list. The first exam was taken, too.
  const read = [...passages, ...cloze].map((p) => p.id)
  const taken = [...sets[0].passages, ...sets[0].cloze].map((p) => p.id)
  const fresh = [...sets[1].passages, ...sets[1].cloze].map((p) => p.id)
  await open(page, Object.fromEntries([...read.slice(0, 4), ...taken].map((id) => [id, 29_000_000])), Object.fromEntries(read.slice(4).map((id) => [id, { at: 1_700_000_000_000 }])))
  await page.goto('./#/mock/N5')
  await page.getByTestId('mock-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  await endSection(page)
  await page.getByTestId('mock-continue').click()
  const next = page.getByTestId('test-next')
  await expect(next).toBeVisible()
  while (await next.count()) await next.click()
  await expect.poll(async () => Object.keys(await met(page)).filter((id) => !read.includes(id) && !taken.includes(id)).sort()).toEqual([...fresh].sort())
  // The recordings of the last section were not played: they are still new.
  expect(Object.keys(await met(page)).filter((id) => /-(ls|xl)-/.test(id))).toEqual([])
})
