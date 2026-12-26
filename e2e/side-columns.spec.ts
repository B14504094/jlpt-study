import { expect, test, type Page } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }

// Every page is one column. Only a topic, the one long page, has its contents beside it on a computer; that sidebar
// collapses to a strip with one button, the page takes the room, and the browser remembers it. Names are in one language
// even with "show both".

const start = (page: Page, settings: object = {}) =>
  page.addInitScript((settings) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', ...settings }, version: 1 }))
  }, settings)
const width = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!.width

test.describe('computer', () => {
  test.use({ viewport: { width: 1600, height: 900 }, isMobile: false, hasTouch: false })

  test('the contents of a topic collapse to a strip, the page widens, and a reload keeps it', { tag: '@live' }, async ({ page }) => {
    await start(page)
    await page.goto('./#/topic/particles?level=N5')
    await expect(page.getByTestId('side-contents')).toBeVisible()
    const before = await width(page, 'main')

    const left = page.getByTestId('toggle-left')
    await expect(left).toHaveAccessibleName(en['shell.side.hide'])
    await expect(left).toHaveAttribute('aria-expanded', 'true')
    await left.click()
    await expect(page.getByTestId('side-contents')).toBeHidden()
    await expect(left).toHaveAccessibleName(en['shell.side.show'])
    await expect(left).toHaveAttribute('aria-expanded', 'false')
    expect(await width(page, '[data-testid="column-left"]')).toBeLessThan(45)
    expect(await width(page, 'main')).toBeGreaterThanOrEqual(before)

    await page.reload()
    await expect(page.locator('main h1')).toBeVisible()
    await expect(left).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('side-contents')).toBeHidden()
    // Another topic, and open again.
    await page.goto('./#/topic/numbers?level=N5')
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page.getByTestId('side-contents')).toBeHidden()
    await left.click()
    await expect(page.getByTestId('side-contents')).toBeVisible()
    // Its links go to the parts of the page.
    await page.getByTestId('side-contents').getByRole('link').or(page.getByTestId('side-contents').getByRole('button')).last().click()
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
  })

  test('the [ key toggles the contents, but not while typing or with a modifier, and does nothing on a page without them', async ({ page }) => {
    await start(page)
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.layout.v1') ?? '{"state":{"sideCollapsed":false}}').state.sideCollapsed)
    await page.goto('./#/topic/particles?level=N5')
    const left = page.getByTestId('toggle-left')
    await expect(left).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('[')
    await expect(left).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Control+[')
    await expect(left).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('[')
    await expect(left).toHaveAttribute('aria-expanded', 'true')
    await page.goto('./#/search')
    await page.getByTestId('search-input').press('[')
    await expect(page.getByTestId('search-input')).toHaveValue('[')
    for (const route of ['level/N5', 'practice/N5/vocab/1']) {
      await page.goto(`./#/${route}`)
      await expect(page.locator('main h1').first()).toBeAttached()
      await page.keyboard.press('[')
    }
    expect(await saved()).toBe(false)
  })

  test('no page but a topic has a side column', async ({ page }) => {
    await start(page)
    for (const route of ['', 'path/N5', 'learn', 'level/N5', 'level/N5/vocab/1', 'level/N5/grammar/1', 'level/N5/kanji/1', 'level/N5/conjugation/te', 'grammar/n5-g-001', 'word/n5-v-0390', 'kanji/n5-k-020', 'quiz', 'review', 'mistakes', 'search', 'progress', 'settings', 'about', 'kana', 'conjugation', 'conjugation/drill', 'guide/N5', 'mock/N5', 'checkpoint/N5', 'list/vocab', 'topic/particles/drill/N5']) {
      await page.goto(`./#/${route}`)
      await expect(page.locator('main h1').first(), route).toBeAttached()
      for (const id of ['column-left', 'toggle-left']) await expect(page.getByTestId(id), `${route} ${id}`).toHaveCount(0)
    }
  })

  for (const showBoth of [false, true])
    test(`Chinese: titles, menus and the sidebar show no English (show both languages: ${showBoth})`, async ({ page }) => {
      await start(page, { lang: 'zh-Hant', showBoth, unlockAll: true })
      const routes = ['', 'path/N5', 'path/N1', 'learn', 'level/N5?tab=grammar', 'level/N5?tab=kanji', 'level/N4?tab=conjugation', 'level/N5/grammar/1', 'level/N5/reading/short', 'level/N5/listening/task', 'level/N5/reading/info/more', 'level/N5/listening/point/more', 'level/N5/conjugation/masu', 'grammar/n5-g-001', 'word/n5-v-0323', 'search?q=%E5%8A%A9%E8%A9%9E', 'kana', 'kana/drill', 'topic/numbers?level=N5', 'topic/particles/drill/N5', 'guide/N5', 'conjugation', 'quiz?level=N5']
      for (const route of routes) {
        await page.goto(`./#/${route}`)
        await expect(page.locator('main h1').first()).toBeAttached()
        await page.waitForLoadState('networkidle')
        const english = await page.evaluate(() => {
          const out: string[] = []
          for (const e of document.querySelectorAll('[data-testid="column-left"], aside h2, main h1, main h2, main h3, main nav, main th, main caption')) {
            const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
            while (walk.nextNode()) {
              const at = walk.currentNode.parentElement!
              if (at.closest('[lang="ja"], rt') || !at.checkVisibility()) continue
              // Names that have no Chinese form (Enter: the key).
              for (const w of walk.currentNode.textContent!.match(/[A-Za-z]{3,}/g) ?? []) if (!/^(JLPT|PDF|Enter)$/i.test(w)) out.push(`${e.tagName} ${w}`)
            }
          }
          return out
        })
        expect(english, route).toEqual([])
      }
      if (showBoth) {
        // Meanings still come in both.
        await page.goto('./#/grammar/n5-g-001')
        await expect(page.locator('main .loc-other').first()).toBeVisible()
      }
    })
})

for (const [name, size] of [['phone', { width: 375, height: 812 }], ['tablet', { width: 800, height: 1100 }]] as const)
  test(`${name}: no side column, no toggle, and [ does nothing`, async ({ page }) => {
    await page.setViewportSize(size)
    // Collapsed on a computer before, when there were two: nothing here depends on it.
    await page.addInitScript(() => localStorage.setItem('jlpt.layout.v1', JSON.stringify({ state: { sideCollapsed: true, railCollapsed: true }, version: 1 })))
    await start(page)
    await page.goto('./#/topic/particles?level=N5')
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page.getByTestId('toggle-left')).toBeHidden()
    const main = await width(page, 'main')
    await page.keyboard.press('[')
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.layout.v1')!).state.sideCollapsed)).toBe(true)
    expect(await width(page, 'main')).toBe(main)
    expect(main).toBeGreaterThan(size.width - 40)
  })
