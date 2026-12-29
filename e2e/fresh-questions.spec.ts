import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import en from '../src/i18n/en.json' with { type: 'json' }
import { answerHandsOn } from './handsOn.ts'
import { expect, test, type Page } from './test.ts'

// Practising a lesson again asks other questions (src/lib/asked.ts keeps which ones were asked); when all of them were,
// the result page says so.
const question = (page: Page) => page.getByTestId('question')
const start = (page: Page, asked: Record<string, number> = {}, lang = 'en') =>
  page.addInitScript(
    ([lang, asked]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: 'other' }, version: 1 }))
      localStorage.setItem('jlpt.asked.v1', asked)
      Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
    },
    [lang, JSON.stringify({ state: { map: asked }, version: 1 })] as const,
  )
const saved = (page: Page): Promise<Record<string, number>> => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.asked.v1') ?? '{"state":{"map":{}}}').state.map)

/** Skip through the session to its result; gives how many questions there were. */
async function skipAll(page: Page): Promise<number> {
  let n = 0
  await expect(question(page)).toBeVisible()
  for (; n < 40 && (await question(page).count()); n++) {
    await page.getByTestId('skip').click()
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  await expect(page.getByTestId('session-summary')).toBeVisible()
  return n
}

test('a second round of a lesson has none of the questions of the first', async ({ page }) => {
  await start(page)
  await page.goto('./#/practice/N5/vocab/6')
  await skipAll(page)
  const first = await saved(page)
  expect(Object.keys(first).length).toBeGreaterThanOrEqual(10)
  await expect(page.locator('[data-all]')).toHaveCount(0)
  await page.reload()
  await skipAll(page)
  const both = await saved(page)
  // Nothing of the first round was asked again: its entries are as they were (the game at the end leaves its words, which can come back).
  const again = Object.keys(first).filter((k) => both[k] !== first[k])
  expect(again.length).toBeLessThanOrEqual(3)
  expect(Object.keys(both).length).toBeGreaterThanOrEqual(Object.keys(first).length + 10)
})

for (const lessons of ['grammar', 'kanji'])
  test(`every question of a lesson asked, and some wrong (${lessons}): the result page says what is left, with another round and the mistakes`, async ({ page }) => {
    const keys = JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'scripts/lesson-keys.ts', 'N5', lessons, '2', 'other'], { encoding: 'utf8' })) as string[]
    const all = Object.fromEntries(keys.map((k) => [k, 4 * 1000 + 1]))
    await start(page, all, 'zh-Hant')
    await page.goto(`./#/practice/N5/${lessons}/2`)
    // Practising again works, and an answer keeps it done; a skipped question would be left to do.
    await expect(question(page)).toBeVisible()
    for (let i = 0; i < 40 && (await question(page).count()); i++) {
      const kind = await question(page).getAttribute('data-kind')
      if ((await answerHandsOn(page, kind)) === undefined) {
        if (kind === 'mc' || kind === 'spot' || kind === 'order') await page.keyboard.press('1')
        else if (kind === 'type') {
          await question(page).locator('input').fill('あ')
          await page.keyboard.press('Enter')
        } else if (kind === 'build') {
          const n = await page.locator('[data-testid^="tile-"]').count()
          for (let k = 0; k < n; k++) await page.getByTestId(`tile-${k}`).click()
          await page.getByTestId('build-check').click()
        } else throw new Error(`cannot answer ${kind}`)
        await expect(page.getByTestId('feedback')).toBeVisible()
        await page.getByTestId('next').click()
      }
      await expect(page.getByTestId('feedback')).toHaveCount(0)
    }
    await expect(page.getByTestId('lesson-left')).toHaveText(/^這一課還有 \d+ 個需要再練。$/)
    await expect(page.getByTestId('session-summary').locator('a, button').first()).toHaveText('再練一輪')
    await page.getByTestId('to-mistakes').click()
    await expect(page).toHaveURL(/#\/mistakes/)
  })

for (const lessons of ['grammar', 'kanji'])
  test(`every question of a lesson asked, and nothing left (${lessons}): the result page says so, and the next step comes first`, async ({ page }) => {
    const keys = JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'scripts/lesson-keys.ts', 'N5', lessons, '2', 'other'], { encoding: 'utf8' })) as string[]
    await start(page, Object.fromEntries(keys.map((k) => [k, 4 * 1000 + 1])), 'zh-Hant')
    const data = JSON.parse(await readFile(`src/data/${lessons}/n5.json`, 'utf8')) as Record<string, { id: string; lesson: number }[]>
    const ids = data[lessons === 'grammar' ? 'points' : 'kanji'].filter((x) => x.lesson === 2).map((x) => x.id)
    await page.addInitScript(
      (ids) => localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards: Object.fromEntries(ids.map((id) => [id, { ef: 2.5, iv: 30, reps: 2, due: 40_000, lapses: 0 }])), mistakes: {} }, version: 2 })),
      ids,
    )
    await page.goto(`./#/practice/N5/${lessons}/2`)
    await skipAll(page)
    // (Skipping leaves everything as it was: learned.)
    const end = page.getByTestId('lesson-finished')
    await expect(end).toHaveText(/^這一課練完了/)
    await expect(page.getByTestId('lesson-left')).toHaveCount(0)
    await expect(page.getByTestId('session-summary').locator('a, button').first()).toHaveAttribute('data-testid', 'to-next-step')
  })

// The new quiz has a random seed. With most seeds it would ask some question again, so the link says which to ask instead
// (`pick`); with a few, such as the second one here, all of its questions are new anyway and the link stays short.
for (const [seed, listed] of [[12345, true], [1592988041, false]] as const) {
  test(`a new quiz of a number of questions asks others; the same link stays the same quiz (${listed ? 'chosen' : 'all new anyway'})`, async ({ page }) => {
    await start(page)
    await page.goto('./#/quiz/take/7?src=vocab:N5:6&types=meaning,kanjiReading,context&n=10&order=mixed&mode=practice&v=3&rd=other&seed=7')
    await page.getByTestId('quiz-begin').click()
    await skipAllQuiz(page)
    const first = await saved(page)
    // (lib/rng.ts randomSeed: the time, mixed with a random number.)
    await page.evaluate((seed) => {
      const now = Date.now
      let last = 0
      Date.now = () => (last = now())
      Math.random = () => (((last ^ seed) >>> 0) + 0.5) / 0xffffffff
    }, seed)
    await page.getByTestId('quiz-new').click()
    await expect(question(page)).toBeVisible()
    if (listed) await expect(page).toHaveURL(/&pick=[0-9a-z]{60}\b/)
    await expect(page).toHaveURL(new RegExp(`/take/${seed}\\?`))
    expect(page.url().includes('pick=')).toBe(listed)
    await skipAllQuiz(page)
    const both = await saved(page)
    expect(Object.keys(first).filter((k) => both[k] !== first[k])).toEqual([])
    expect(Object.keys(both)).toHaveLength(20)
  })
}
async function skipAllQuiz(page: Page) {
  await expect(question(page)).toBeVisible()
  for (let n = 0; n < 40 && (await question(page).count()); n++) {
    await page.getByTestId('skip').click()
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  await expect(page.getByTestId('quiz-new')).toBeVisible()
}

test('the export file has the questions asked, and an import brings them back', async ({ page }) => {
  await start(page, { abc12: 4001, xyz: 4006 })
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: en['settings.export'] }).click()
  const path = await (await download).path()
  const file = JSON.parse(await readFile(path, 'utf8'))
  expect(file.asked).toEqual({ abc12: 4001, xyz: 4006 })
  page.on('dialog', (d) => void d.accept())
  await page.evaluate(() => localStorage.setItem('jlpt.asked.v1', JSON.stringify({ state: { map: { other: 4002 } }, version: 1 })))
  await page.reload()
  await page.locator('input[type="file"]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await expect.poll(() => saved(page)).toEqual({ abc12: 4001, xyz: 4006 })
})
