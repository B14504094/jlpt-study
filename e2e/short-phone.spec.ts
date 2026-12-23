import { expect, test, type Page } from '@playwright/test'

// The screens of real phones: an iPhone in Safari with its bars (390×664) and a small Android phone (360×640). Answering
// leaves the question where it is, and the result, the comparison and the translation are in sight without scrolling.
const SIZES = [
  { width: 390, height: 664 },
  { width: 360, height: 640 },
]
const question = (page: Page) => page.getByTestId('question')
const start = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 }))
  })
async function open(page: Page, src: string, types: string, n = 6) {
  await page.goto(`./#/quiz/take/5?src=${src}&types=${types}&n=${n}&order=lesson&mode=practice&v=3&rd=chinese&seed=5`)
  const begin = page.getByTestId('quiz-begin')
  await begin.or(question(page)).first().waitFor()
  if (await begin.count()) await begin.click()
  await expect(question(page)).toBeVisible()
}

/** Where the parts of the question are on the screen (not on the page: a page that scrolls has moved them). */
const places = (page: Page) =>
  question(page).evaluate((q) =>
    [...q.querySelectorAll('.q-do, .sheet, .sheet-line, .q-text, .blank-box, .answer, .typed, .spot-part, .tile')]
      .filter((el) => !el.closest('.invisible'))
      .map((el) => {
        const r = el.getBoundingClientRect()
        return `${el.className.toString().split(' ')[0]} ${[r.x, r.y, r.width, r.height].map(Math.round).join(' ')}`
      }),
  )

/** Answer the question on the screen (right or wrong) and give the places from just before. */
async function answer(page: Page) {
  const kind = await question(page).getAttribute('data-kind')
  let before: string[]
  if (kind === 'type') {
    await page.getByTestId('reading-input').fill('たべる')
    before = await places(page)
    await page.getByTestId('type-check').click()
  } else if (kind === 'build') {
    const tiles = page.getByTestId('build-tiles').locator('button')
    for (let i = 0; i < (await tiles.count()); i++) await tiles.nth(i).click()
    before = await places(page)
    await page.getByTestId('build-check').click()
  } else {
    before = await places(page)
    await page.getByTestId('option-1').click()
  }
  await expect(page.getByTestId('feedback')).toBeVisible()
  await expect.poll(() => page.locator('.panel').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  return before
}

for (const size of SIZES)
  for (const [name, asked] of Object.entries({
    choices: [
      ['grammar:N5:2', 'grammarFill'],
      ['grammar:N1:3', 'grammarFill'],
      ['vocab:N3:4', 'kanjiReading'],
      ['vocab:N2:5', 'context'],
      ['vocab:N4:6', 'kanjiWriting'],
    ],
    typed: [
      ['vocab:N4:4', 'typedReading'],
      ['grammar:N4:3', 'typedCloze'],
    ],
    parts: [
      ['grammar:N4:4', 'order'],
      ['grammar:N3:5', 'spot'],
      ['grammar:N4:3', 'build'],
    ],
  }))
    test(`${size.width}×${size.height}: nothing moves, and the result and the translation are in sight (${name})`, async ({ page }) => {
      await page.setViewportSize(size)
      await start(page)
      for (const [src, types] of asked) {
        await open(page, src, types)
        for (let i = 0; i < 4 && (await question(page).count()); i++) {
          const where = `${src} ${types} ${i + 1}`
          const before = await answer(page)
          const after = await places(page)
          // (The tiles of a sentence that was built are taken away.)
          expect(after, where).toEqual(before.slice(0, after.length))
          expect(await page.evaluate(() => window.scrollY), where).toBe(0)
          const next = (await page.getByTestId('next').boundingBox())!
          expect(next.y + next.height, where).toBeLessThanOrEqual(size.height)
          for (const part of await page.locator('.verdict, .panel [data-needed]').all()) {
            const r = (await part.boundingBox())!
            expect(r.y, where).toBeGreaterThan(56)
            expect(r.y + r.height, where).toBeLessThanOrEqual(next.y)
          }
          // The sentence (and what was typed) stays in sight above the panel.
          const panel = (await page.locator('.panel').boundingBox())!
          const sentence = question(page).locator('.q-sentence, .q-text, .spot, .typed, [data-testid="build-answer"]').last()
          const s = (await sentence.boundingBox())!
          expect(s.y + s.height, where).toBeLessThanOrEqual(panel.y + 8)
          await page.getByTestId('next').click()
          await expect(page.getByTestId('feedback')).toHaveCount(0)
        }
      }
    })

for (const size of SIZES)
  test(`${size.width}×${size.height}: a false friend is compared directly under the result, before the translation`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page)
    // 丈夫, 変, 結構 … as single words and in sentences.
    let compared = 0
    let translated = 0
    for (const types of ['meaning', 'context']) {
      await open(page, 'vocab:N5:35,vocab:N5:26,vocab:N5:27,vocab:N4:24', types, 60)
      for (let i = 0; i < 60 && (await question(page).count()); i++) {
        const trap = /n5-v-0317|n5-v-0279|n5-v-0235|n5-v-0112|n4-v-0223|n4-v-0304/.test((await question(page).getAttribute('data-items'))!)
        if (!trap) {
          await page.keyboard.press('s')
          await page.getByTestId('next').click()
          await expect(page.getByTestId('feedback')).toHaveCount(0)
          continue
        }
        await answer(page)
        const versus = page.getByTestId('versus')
        await expect(versus.locator('dt')).toHaveText(['日文', '中文'])
        compared += 1
        // Directly under the result.
        expect(await versus.evaluate((el) => el.previousElementSibling!.classList.contains('verdict'))).toBe(true)
        const [v, r, n] = [(await page.locator('.verdict').boundingBox())!, (await versus.boundingBox())!, (await page.getByTestId('next').boundingBox())!]
        expect(r.y - (v.y + v.height)).toBeLessThanOrEqual(12)
        expect(r.y + r.height).toBeLessThanOrEqual(n.y)
        const translation = page.getByTestId('translation')
        if (await translation.count()) {
          translated += 1
          expect((await translation.boundingBox())!.y).toBeGreaterThanOrEqual(r.y + r.height)
        }
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
    }
    expect(compared).toBeGreaterThan(5)
    expect(translated).toBeGreaterThan(2)
  })

for (const size of [...SIZES, { width: 1440, height: 900 }])
  test(`${size.width}×${size.height}: 找錯 — the numbers and the marks never cover a reading or another part`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page)
    const covered = () =>
      page.getByTestId('spot-parts').evaluate((spot) => {
        const hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
        const box = (el: Element) => el.getBoundingClientRect()
        const labels = [...spot.querySelectorAll('.spot-n, .spot-mark')].filter((el) => box(el).width > 0)
        return {
          labels: labels.length,
          over: labels.flatMap((l) =>
            [...spot.querySelectorAll('rt, .spot-part, .spot-n, .spot-mark')].filter((el) => el !== l && hit(box(l), box(el))).map((el) => `${l.textContent} over ${el.textContent}`),
          ),
        }
      })
    let readings = 0
    for (const src of ['grammar:N4:3,grammar:N4:4', 'grammar:N1:5']) {
      await open(page, src, 'spot', 8)
      for (let i = 0; i < 8 && (await question(page).count()); i++) {
        readings += await page.getByTestId('spot-parts').locator('rt').count()
        const before = await covered()
        expect(before.over).toEqual([])
        // (Numbers are for the keyboard: a phone has none.)
        expect(before.labels > 0).toBe(size.width >= 1024)
        await answer(page)
        const after = await covered()
        expect(after.over).toEqual([])
        expect(after.labels).toBeGreaterThan(0)
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
    }
    expect(readings).toBeGreaterThan(10)
  })
