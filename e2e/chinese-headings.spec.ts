import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from './test.ts'

// A heading in Chinese ends its lines after a mark or a space, never inside a word (文法 第 10 課 ‧ 能|力、想法與打算).
/** Lines of the headings on the page that end inside a word, as the browser's own dictionary cuts the words. */
const cut = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const words = new Intl.Segmenter('zh', { granularity: 'word' })
    const range = document.createRange()
    const out: string[] = []
    for (const h of document.querySelectorAll(selector)) {
      if (h.closest('.sr-only') || !h.checkVisibility()) continue
      const text = h.textContent!
      const starts = new Set([...words.segment(text)].map((s) => s.index))
      let at = 0
      let last: DOMRect | undefined
      const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT)
      for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
        const japanese = n.parentElement!.closest('[lang="ja"]')
        for (let i = 0; i < n.data.length; i++, at++) {
          range.setStart(n, i)
          range.setEnd(n, i + 1)
          const r = range.getBoundingClientRect()
          if (!r.width || japanese) continue
          if (last && r.top > last.top + 8 && !starts.has(at)) out.push(`${text.slice(0, at)}|${text.slice(at)}`)
          last = r
        }
      }
    }
    return out
  }, selector)

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true }, version: 1 }))))

for (const width of [320, 360, 390])
  test(`the next step on Home, with the title of every grammar lesson, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    await page.goto('./#/')
    const heading = page.locator('.home-step')
    await expect(heading).toBeVisible()
    const wrong: string[] = []
    let two = 0
    for (const level of ['n5', 'n4', 'n3', 'n2', 'n1']) {
      const { lessons } = JSON.parse(await readFile(`src/data/grammar/${level}.json`, 'utf8')) as { lessons: { lesson: number; title: { zhHant: string } }[] }
      expect(lessons.length).toBeGreaterThan(10)
      for (const l of lessons) {
        // (A title that quotes Japanese is more than text on the page: the pages below.)
        if (/[ぁ-ヿ{]/.test(l.title.zhHant)) continue
        const text = `文法 第 ${l.lesson} 課 ‧ ${l.title.zhHant}`
        await heading.evaluate((h, text) => (h.textContent = text), text)
        if ((await heading.boundingBox())!.height > 50) two++
        wrong.push(...(await cut(page, '.home-step')))
      }
    }
    expect(two).toBeGreaterThan(width < 390 ? 15 : 0)
    expect(wrong).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })

// (Safari would cut the Japanese in a heading that quotes some, so the rule leaves those alone there: src/index.css.)
test('the headings of pages', async ({ page, browserName }) => {
  const headings = `main :is(h1, h2, h3)${browserName === 'webkit' ? ':not(:has([lang="ja"]))' : ''}`
  await page.setViewportSize({ width: 360, height: 640 })
  for (const route of ['topic/question-words?level=N5', 'topic/transitivity?level=N4', 'level/N4/grammar/9', 'level/N2/grammar/17', 'about', 'settings', 'progress', 'learn']) {
    await page.goto(`./#/${route}`)
    await expect(page.locator('main h1').first()).toBeVisible()
    expect(await cut(page, headings), route).toEqual([])
  }
})
