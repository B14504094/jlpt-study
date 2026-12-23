import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { PRACTICE_TYPES } from '../src/lib/practiceTypes.ts'

// The practice screen on manuscript paper: one question on a still page. Nothing moves when it is answered, the squares
// give nothing away, and right and wrong never depend on colour alone.
const PHONE = { width: 390, height: 844 }
const DESKTOP = { width: 1440, height: 900 }
const start = (page: Page, reader: 'chinese' | 'other' = 'chinese', lang: 'en' | 'zh-Hant' = 'zh-Hant') =>
  page.addInitScript(
    ([lang, reader]) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader }, version: 1 }))
    },
    [lang, reader],
  )
async function open(page: Page, src: string, types: string, { n = 8, mode = 'practice', reader = 'chinese' } = {}) {
  await page.goto(`./#/quiz/take/5?src=${src}&types=${types}&n=${n}&order=lesson&mode=${mode}&v=3&rd=${reader}&seed=5`)
  const begin = page.getByTestId('quiz-begin')
  await begin.or(question(page)).first().waitFor()
  if (await begin.count()) await begin.click()
  await expect(question(page)).toBeVisible()
}
const question = (page: Page) => page.getByTestId('question')

/** Where every part of the question is: rows and squares, the sentence, the answers, the field. */
const places = (page: Page) =>
  page.locator('.stage-group').evaluate((group) =>
    [...group.querySelectorAll('.q-do, .sheet, .sheet-line, .sq, .q-text, .blank-box, .answer, .typed, .spot-part')].map((el) => {
      const r = el.getBoundingClientRect()
      return `${el.className.toString().split(' ')[0]} ${[r.x, r.y + window.scrollY, r.width, r.height].map((v) => Math.round(v)).join(' ')}`
    }),
  )

async function answer(page: Page) {
  if ((await question(page).getAttribute('data-kind')) === 'type') {
    await page.getByTestId('reading-input').fill('たべる')
    const typing = await places(page)
    await page.getByTestId('reading-input').press('Enter')
    await expect(page.getByTestId('feedback')).toBeVisible()
    return typing
  }
  const before = await places(page)
  await page.getByTestId('option-1').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  return before
}

for (const [name, size] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test(`${name}: nothing moves when a question is answered @live`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page)
    for (const [src, types] of [
      ['grammar:N5:2', 'grammarFill'],
      ['grammar:N1:3', 'grammarFill'],
      ['vocab:N3:4', 'kanjiReading'],
      ['vocab:N4:4', 'typedReading'],
      ['grammar:N4:4', 'order'],
    ]) {
      await open(page, src, types)
      for (let i = 0; i < 3; i++) {
        const before = await answer(page)
        expect(await places(page), `${types} ${i + 1}`).toEqual(before)
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
    }
  })
}

test('a phone shows the whole question without scrolling, with the answers in the lower half and Next at the thumb', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await start(page)
  await open(page, 'grammar:N5:2', 'grammarFill')
  await expect(page.getByRole('navigation', { name: '主選單' })).toBeHidden()
  const last = (await page.locator('.answer').last().boundingBox())!
  expect(last.y + last.height).toBeLessThanOrEqual(PHONE.height)
  expect(last.y + last.height).toBeGreaterThan(PHONE.height / 2)
  await page.getByTestId('option-0').click()
  // The panel has risen.
  await expect.poll(() => page.locator('.panel').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  const next = (await page.getByTestId('next').boundingBox())!
  expect(next.y + next.height).toBeLessThanOrEqual(PHONE.height)
  expect(next.y).toBeGreaterThan(PHONE.height - 100)
  expect(next.width).toBeGreaterThan(300)
  // The result and the reason are in sight, above the button.
  const verdict = (await page.locator('.verdict').boundingBox())!
  expect(verdict.y + verdict.height).toBeLessThanOrEqual(next.y)
})

test('the blank of a short sentence has the squares of the longest option, before and after', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await start(page)
  await open(page, 'grammar:N5:2,grammar:N5:3', 'grammarFill', { n: 12 })
  const lengths = new Set<number>()
  let squares = 0
  for (let i = 0; i < 12; i++) {
    const options = await page.locator('.answer .answer-text').evaluateAll((els) =>
      els.map((el) => {
        const copy = el.cloneNode(true) as HTMLElement
        copy.querySelectorAll('rt').forEach((rt) => rt.remove())
        return [...copy.textContent!.trim()].length
      }),
    )
    const blank = page.locator('.sq-blank')
    // (A longer sentence is plain text: its blank is one box, below.)
    const inSquares = (await page.locator('.q-sentence').count()) > 0
    if (inSquares) {
      squares += 1
      await expect(blank).toHaveCount(Math.max(...options))
      lengths.add(new Set(options).size)
    }
    await page.getByTestId('option-0').click()
    if (inSquares) await expect(blank).toHaveCount(Math.max(...options))
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  expect(squares).toBeGreaterThan(3)
  // Some of these questions really have options of different lengths.
  expect(Math.max(...lengths)).toBeGreaterThan(1)
})

test('long options: one wide blank with room for each of them, then the words of the answer with their readings @live', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await start(page)
  await open(page, 'grammar:N1:7,grammar:N1:8,grammar:N1:9,grammar:N1:10,grammar:N2:5,grammar:N3:8', 'grammarFill', { n: 60 })
  let long = 0
  let read = 0
  for (let i = 0; i < 60 && (await question(page).count()) && (long < 3 || read < 3); i++) {
    const box = page.getByTestId('question').locator('.blank-box')
    const options = await page.locator('.answer .answer-text').evaluateAll((els) =>
      els.map((el) => {
        const copy = el.cloneNode(true) as HTMLElement
        copy.querySelectorAll('rt').forEach((rt) => rt.remove())
        return { text: copy.textContent!.trim(), rt: [...el.querySelectorAll('rt')].map((x) => x.textContent) }
      }),
    )
    if (await box.count()) {
      const before = (await box.boundingBox())!
      // Room for every option: none is wider than the box (its padding included: a reading may hang a little over its word).
      const rooms = await box.locator('.blank-room').evaluateAll((els) => els.map((el) => el.scrollWidth - el.parentElement!.clientWidth))
      expect(rooms).toHaveLength(options.length)
      expect(Math.max(...rooms)).toBeLessThanOrEqual(1)
      await page.getByTestId('option-0').click()
      expect(await box.boundingBox()).toEqual(before)
      const right = options[Number((await page.locator('.answer[data-correct="true"]').getAttribute('data-testid'))!.slice(-1))]
      const words = box.locator('.blank-words')
      await expect(words).toBeVisible()
      expect(await words.evaluate((el) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('rt').forEach((rt) => rt.remove()); return c.textContent })).toBe(right.text)
      await expect(words.locator('rt')).toHaveText(right.rt as string[])
      for (const rt of await words.locator('rt').all()) await expect(rt).toBeVisible()
      if (right.rt.length) read += 1
      if (Math.max(...options.map((o) => [...o.text].length)) > 7) long += 1
    } else await page.getByTestId('option-0').click()
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  expect(long).toBeGreaterThan(0)
  expect(read).toBeGreaterThan(0)
})

test('a typed answer starts with one square and grows with it, so its length stays unknown @live', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await start(page)
  await open(page, 'vocab:N4:4', 'typedReading')
  const squares = page.getByTestId('typed-squares').locator('> *')
  const input = page.getByTestId('reading-input')
  for (let i = 0; i < 3; i++) {
    await expect(squares).toHaveCount(1)
    await input.fill('た')
    await expect(squares).toHaveCount(2)
    await input.fill('たべま')
    await expect(squares).toHaveCount(4)
    await input.press('Enter')
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
})

test('right and wrong are an icon and a word on the answers, not only a colour @live', async ({ page }) => {
  await start(page, 'other', 'en')
  await open(page, 'grammar:N5:2', 'grammarFill', { reader: 'other' })
  let wrong = 0
  for (let i = 0; i < 6; i++) {
    await page.getByTestId('option-1').click()
    const right = page.locator('.answer[data-state="correct"]')
    await expect(right).toContainText('Right')
    await expect(right.locator('.mark svg')).toBeVisible()
    if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'false') {
      wrong += 1
      const mine = page.locator('.answer[data-state="wrong"]')
      await expect(mine).toContainText('Yours')
      await expect(mine.locator('.mark svg')).toBeVisible()
      await expect(page.locator('.verdict')).toHaveText('Incorrect')
    } else await expect(page.locator('.verdict')).toHaveText('Correct!')
    await page.getByTestId('next').click()
  }
  expect(wrong).toBeGreaterThan(0)
})

test('spelling pairs: large characters, then the Japanese and the Taiwan form side by side', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await start(page)
  await open(page, 'vocab:N4:6', 'kanjiWriting', { n: 12 })
  let compared = 0
  for (let i = 0; i < 12 && (await question(page).count()); i++) {
    for (const size of await page.locator('.answer .answer-text [lang="ja"]').evaluateAll((els) => els.map((el) => Math.max(...[el, ...el.querySelectorAll('.sq-ch')].map((x) => parseFloat(getComputedStyle(x).fontSize))))))
      expect(size).toBeGreaterThanOrEqual(36)
    await page.getByTestId('option-0').click()
    const versus = page.getByTestId('versus')
    if (await versus.count()) {
      compared += 1
      await expect(versus.locator('dt')).toHaveText(['日本寫法', '台灣寫法'])
      const [ja, tw] = await versus.locator('.sheet .sr-only').allTextContents()
      expect(ja).not.toBe(tw)
      expect([...ja].length).toBe([...tw].length)
      await expect(versus.locator('.sheet').nth(0)).toHaveAttribute('lang', 'ja')
      await expect(versus.locator('.sheet').nth(1)).toHaveAttribute('lang', 'zh-Hant')
    }
    if ((await page.getByTestId('next').innerText()) !== '下一題') break
    await page.getByTestId('next').click()
  }
  expect(compared).toBeGreaterThan(0)
})

test('a false friend: the Japanese and the Chinese meaning side by side after answering', async ({ page }) => {
  await start(page)
  await open(page, 'vocab:N4:5,vocab:N4:6,vocab:N4:7,vocab:N4:8,vocab:N4:9,vocab:N4:10,vocab:N4:11,vocab:N4:12', 'meaning', { n: 200 })
  let seen = false
  for (let i = 0; i < 199 && !seen; i++) {
    await page.getByTestId('option-0').click()
    const versus = page.getByTestId('versus')
    if (await versus.count()) {
      seen = true
      await expect(versus.locator('dt')).toHaveText(['日文', '中文'])
      const [ja, zh] = await versus.locator('dd').allInnerTexts()
      expect(ja.trim()).not.toBe('')
      expect(zh.trim()).not.toBe(ja.trim())
    } else await page.getByTestId('next').click()
  }
  expect(seen).toBe(true)
})

test('a test lists its questions in a dialog: jump to one, or close it with Escape', async ({ page }) => {
  await start(page, 'other', 'en')
  await open(page, 'vocab:N5:3', 'kanjiReading', { n: 5, mode: 'test', reader: 'other' })
  const list = page.getByRole('dialog')
  await expect(list).toBeHidden()
  await page.getByTestId('test-list').click()
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(page.getByTestId('test-list')).toBeFocused()
  await page.getByTestId('test-list').click()
  await list.getByRole('button', { name: /3/ }).first().click()
  await expect(list).toBeHidden()
  await expect(page.locator('.stage-bar')).toContainText('3 / 5')
})

test('the answers are never broken inside a word where the page is narrower: the review of a test', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await start(page)
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('option-0').click()
  await page.getByTestId('test-list').click()
  await page.getByTestId('finish-early').click()
  await page.locator('main details summary').last().click()
  const short = page.locator('.answers[data-size="short"] .answer-text')
  await expect(short.first()).toBeVisible()
  const broken = await short.evaluateAll((all) =>
    all
      .filter((el) => {
        // The letters themselves, without their readings, stand on one line.
        const lines = new Set<number>()
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (n.parentElement!.closest('rt, .sr-only')) continue
          const range = document.createRange()
          range.selectNodeContents(n)
          for (const r of range.getClientRects()) if (r.width > 0) lines.add(Math.round(r.bottom / 12))
        }
        return Math.max(...lines) - Math.min(...lines) > 1
      })
      .map((el) => el.textContent),
  )
  expect(broken).toEqual([])
  expect(await short.count()).toBeGreaterThan(20)
})

test('a drill with wrong answers does not end with "no mistakes"', async ({ page }) => {
  await start(page, 'other', 'en')
  await page.goto('./#/kana/drill')
  await page.getByRole('radio', { name: '10', exact: true }).click()
  await page.getByTestId('kana-drill-start').click()
  let wrong = 0
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('option-0').click()
    if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'false') wrong += 1
    await page.getByTestId('next').click()
  }
  expect(wrong).toBeGreaterThan(0)
  await expect(page.getByTestId('session-summary')).toContainText(`${(10 - wrong) * 10}%`)
  await expect(page.getByTestId('session-summary')).not.toContainText('No mistakes')
})

test('a flashcard shows a word written in kana once', async ({ page }) => {
  await page.addInitScript(
    (off) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', offTypes: off }, version: 1 })),
    PRACTICE_TYPES.filter((t) => t !== 'flash'),
  )
  await page.goto('./#/practice/N5/vocab/1')
  let kana = 0
  for (let i = 0; i < 40 && kana < 2; i++) {
    if ((await question(page).getAttribute('data-kind')) !== 'flash') break
    const word = (await question(page).locator('.sheet .sr-only, .q-text').first().textContent())!
    await page.getByTestId('flash-flip').click()
    if (!/\p{Script=Han}/u.test(word)) {
      kana += 1
      // Its squares and its name for a screen reader are one copy; there is no line with the reading under them.
      await expect(question(page).locator('.feedback > div').first()).toHaveText('')
    }
    await page.getByTestId('grade-4').click()
    if (await page.getByTestId('session-summary').count()) break
  }
  expect(kana).toBeGreaterThan(0)
})

test('what was typed is still there when the page is loaded again on the feedback', async ({ page }) => {
  await page.addInitScript(
    (off) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', offTypes: off }, version: 1 })),
    PRACTICE_TYPES.filter((t) => t !== 'typedReading'),
  )
  await page.goto('./#/practice/N5/vocab/3')
  const input = page.getByTestId('reading-input')
  await input.fill('たべる')
  await input.press('Enter')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('feedback')).toBeVisible()
  await expect(input).toHaveValue('たべる')
  await expect(page.getByTestId('typed-squares')).toHaveText('たべる')
  // The next question starts empty.
  await page.getByTestId('next').click()
  await expect(input).toHaveValue('')
  await expect(page.getByTestId('typed-squares')).toHaveText('')
})

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: axe finds nothing in a question, its answer, a test and the results`, async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await start(page)
    const check = async (where: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes[0].target}`), where).toEqual([])
    }
    await open(page, 'vocab:N4:6', 'kanjiWriting', { n: 1 })
    await check('question')
    await page.getByTestId('option-1').click()
    await check('answered')
    await page.getByTestId('next').click()
    await expect(page.getByTestId('quiz-results')).toBeVisible()
    await check('results')
    await open(page, 'vocab:N4:4', 'typedReading')
    await page.getByTestId('reading-input').fill('たべる')
    await page.getByTestId('reading-input').press('Enter')
    await check('typed')
    await open(page, 'vocab:N5:3', 'kanjiReading', { n: 5, mode: 'test' })
    await page.getByTestId('test-list').click()
    await check('list of questions')
  })
}
