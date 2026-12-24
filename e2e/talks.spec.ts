import { readFileSync } from 'node:fs'
import type { ExtraFile } from '../src/data/schema.ts'
import { unfold } from './builder.ts'
import { expect, test, type Page } from './test.ts'

// A short talk in the practice of a lesson (content/extra): the reading screen, two questions at most, one talk a round.
const talks = (JSON.parse(readFileSync('src/data/extra/n5.json', 'utf8')) as ExtraFile).dialogues.filter((d) => d.step === d.lesson)
const start = (page: Page, settings: object) =>
  page.addInitScript((s) => {
    if (localStorage.getItem('jlpt.settings.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: s, version: 1 }))
    Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
  }, settings)
const question = (page: Page) => page.getByTestId('question')

/** Through the round by skipping; what a talk's questions did on the way. */
async function round(page: Page, onTalk: (n: number) => Promise<void>): Promise<number> {
  let n = 0
  await expect(question(page)).toBeVisible()
  for (let i = 0; i < 40 && (await question(page).count()); i++) {
    if (await page.getByTestId('passage').count()) await onTalk(n++)
    else {
      await page.getByTestId('skip').click()
      await page.getByTestId('next').click()
    }
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  await expect(page.getByTestId('session-summary')).toBeVisible()
  return n
}

test('a lesson has a short talk: read it, answer, skip and report', async ({ page }) => {
  const talk = talks[0]
  await start(page, { lang: 'en', reader: 'other' })
  await page.goto(`./#/practice/N5/${talk.lesson.replace(':', '/')}`)
  const n = await round(page, async (i) => {
    await expect(page.getByTestId('passage')).toContainText(talk.scene.en)
    await expect(page.getByTestId('option-3')).toBeVisible()
    await expect(page.getByTestId('report')).toHaveAttribute('data-report-id', new RegExp(`talk:${talk.id}`))
    // Nothing of its meaning before the answer.
    await expect(question(page)).not.toContainText(talk.lines[0].en)
    if (i === 0) await page.getByTestId('option-0').click()
    else await page.getByTestId('skip').click()
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  })
  expect(n).toBe(talk.questions.length)
})

test('no talk with the switch for daily life off, or with JLPT questions only', async ({ browser }) => {
  const choices = [
    async (page: Page) => {
      await unfold(page, 'type-switches')
      await page.getByRole('switch', { name: '生活日語', exact: true }).click()
    },
    (page: Page) => page.getByRole('radio', { name: '只有 JLPT 題型' }).click(),
  ]
  for (const choose of choices) {
    const context = await browser.newContext()
    const page = await context.newPage()
    await start(page, { lang: 'zh-Hant', reader: 'chinese' })
    await page.goto('./#/settings')
    await choose(page)
    await page.goto(`./#/practice/N5/${talks[0].lesson.replace(':', '/')}`)
    expect(await round(page, async () => {
      await page.getByTestId('skip').click()
      await page.getByTestId('next').click()
    })).toBe(0)
    await context.close()
  }
})
