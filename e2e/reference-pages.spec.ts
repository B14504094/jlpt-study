import { expect, test } from '@playwright/test'

/** The pages to look things up in: topics, conjugation. */
const settings = (lang: 'en' | 'zh-Hant') => [
  { key: 'jlpt.settings.v1', value: JSON.stringify({ state: { lang, reader: 'chinese' }, version: 1 }) },
]
async function open(page: import('@playwright/test').Page, url: string, lang: 'en' | 'zh-Hant' = 'en') {
  await page.addInitScript((items) => items.forEach((i) => localStorage.setItem(i.key, i.value)), settings(lang))
  await page.goto(url)
}

// Smooth scrolling took up to a second on these long pages, and longer than the 200 ms any motion here may take;
// it also ignored the setting for less motion.
test('a link to a part of the page arrives at once', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await open(page, './#/conjugation')
  await expect(page.locator('#conj-irregular')).toBeAttached()
  const top = await page.evaluate(() => {
    document.querySelector('#conj-irregular')!.scrollIntoView()
    return document.querySelector('#conj-irregular')!.getBoundingClientRect().top
  })
  expect(top).toBeLessThan(120)

  await page.goto('./#/topic/particles?level=N5')
  const link = page.locator('.topic-contents a').nth(3)
  await expect(link).toBeVisible()
  await link.click()
  expect(await page.locator('.page-part').nth(3).evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(120)
})

test('a topic says its name once: in Chinese only the reading follows a name written the same way', async ({ page }) => {
  await open(page, './#/topic/particles?level=N5', 'zh-Hant')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('助詞')
  await expect(page.locator('h1').locator('xpath=../following-sibling::p[1]')).toHaveText('じょし')
})

test('the window of a kana shows the kana larger than its romaji', async ({ page }) => {
  await open(page, './#/kana')
  await page.getByTestId('kana-し').click()
  const size = (text: string) => page.getByTestId('kana-detail').locator('h2').getByText(text, { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  expect(await size('し')).toBeGreaterThan(await size('shi'))
})

test('the transcript keeps the name of the speaker clear of the words', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page, './#/listening/n5-ls-001')
  await page.getByTestId('transcript-toggle').click()
  const line = page.getByTestId('transcript').locator('li').first()
  await expect(line).toContainText('Narrator')
  const gap = await line.evaluate((li) => {
    const range = document.createRange()
    range.selectNodeContents(li.children[0])
    return li.children[1].getBoundingClientRect().left - range.getBoundingClientRect().right
  })
  expect(gap).toBeGreaterThanOrEqual(8)
})

test('a text without a word list is followed by one line, not two', async ({ page }) => {
  await open(page, './#/reading/n3-cz-001')
  const lines = await page.getByTestId('reading-page').evaluate((el) => {
    const passage = el.querySelector('[data-testid="passage"]')!
    const first = el.querySelector('section')!
    return [getComputedStyle(passage).borderBottomWidth, getComputedStyle(first).borderTopWidth]
  })
  expect(lines).toEqual(['1px', '0px'])
})

test('the level page leads to its lessons, with the study path in two rows and not as a second Home', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await open(page, './#/level/N5')
  await expect(page.getByTestId('next-step')).toBeVisible()
  await expect(page.getByTestId('path-link')).toHaveAttribute('href', '#/path/N5')
  // The name of the first lesson is in sight without scrolling, above the bar at the bottom.
  const lesson = (await page.locator('[data-testid^="lesson-"]').first().boundingBox())!
  expect(lesson.y + 36).toBeLessThan(664 - 56)
})

test('the first words of a lesson are never cut in two', async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 664 })
    for (const tab of ['', '?tab=grammar']) {
      await open(page, `./#/level/N5${tab}`)
      const lists = page.locator('main .rows a > span > span:last-child > [lang="ja"]')
      await expect(lists.first()).toBeVisible()
      const cut = await lists.evaluateAll((els) =>
        els.flatMap((el) => {
          // The line of every character, then of every word.
          const chars: { c: string; top: number }[] = []
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
          for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null)
            for (let i = 0; i < n.length; i++) {
              const r = document.createRange()
              r.setStart(n, i)
              r.setEnd(n, i + 1)
              chars.push({ c: n.data[i], top: Math.round(r.getBoundingClientRect().top) })
            }
          const words: (typeof chars)[] = [[]]
          for (const x of chars) if (x.c === '、') words.push([]); else words[words.length - 1].push(x)
          return words.filter((w) => w.length <= 12 && new Set(w.map((x) => x.top)).size > 1).map((w) => w.map((x) => x.c).join(''))
        }),
      )
      expect(cut, `${width} ${tab}`).toEqual([])
    }
  }
})

test('the five tabs of a level stay on one line on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await open(page, './#/level/N5')
  const tabs = page.getByRole('radiogroup').getByRole('radio')
  await expect(tabs).toHaveCount(5)
  const boxes = await tabs.evaluateAll((els) => els.map((e) => ({ top: Math.round(e.getBoundingClientRect().top), right: e.getBoundingClientRect().right, height: e.getBoundingClientRect().height, cut: e.scrollWidth > e.clientWidth })))
  expect(new Set(boxes.map((b) => b.top)).size).toBe(1)
  for (const b of boxes) {
    expect(b.right).toBeLessThanOrEqual(360)
    expect(b.height).toBeGreaterThanOrEqual(44)
    expect(b.cut).toBe(false)
  }
})

// Empty tick boxes, scroll bars and the list of a drop-down stayed white in the dark theme.
test('what the browser draws itself follows the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page, './#/list/vocab')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
})
