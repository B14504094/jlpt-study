import { expect, test } from '@playwright/test'

// The top bar at 768 px in English, with reviews due: "JLPT Study", the count beside "Review" and 中文 each broke onto two lines.
const DAY = Math.floor(Date.now() / 86_400_000)
const cards = Object.fromEntries(Array.from({ length: 1200 }, (_, i) => [`n2-v-${String(i + 1).padStart(4, '0')}`, { ef: 2.5, iv: 6, reps: 2, due: DAY - 1, lapses: 0 }]))

for (const lang of ['en', 'zh-Hant'])
  test(`the top bar stays on one line at every width, with counts (${lang})`, async ({ page }) => {
    await page.addInitScript(
      ([lang, cards]) => {
        if (localStorage.getItem('jlpt.settings.v1')) return
        localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: 'other' }, version: 1 }))
        localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards, mistakes: Object.fromEntries(Object.keys(cards).map((id) => [id, { n: 1, at: 1 }])) }, version: 5 }))
      },
      [lang, cards] as const,
    )
    await page.goto('./#/')
    await expect(page.getByTestId('next-step')).toBeVisible()
    for (const width of [320, 360, 390, 640, 700, 768, 900, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const found = await page.locator('header').evaluate((header) => {
        const lines = (e: Element) => {
          const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
          const tops: number[] = []
          while (walk.nextNode()) {
            // The name of the app is there for screen readers only on a tablet.
            if (walk.currentNode.parentElement!.getBoundingClientRect().width <= 1) continue
            const r = document.createRange()
            r.selectNode(walk.currentNode)
            tops.push(...[...r.getClientRects()].map((x) => x.top + x.height / 2))
          }
          return Math.max(...tops) - Math.min(...tops)
        }
        const parts = [...header.querySelectorAll('a, button')].filter((e) => e.checkVisibility())
        const boxes = parts.map((e) => e.getBoundingClientRect())
        return {
          broken: parts.filter((e) => e.textContent && lines(e) > 12).map((e) => e.textContent),
          overlap: boxes.some((b, i) => i > 0 && b.left < boxes[i - 1].right - 0.5),
          wide: document.documentElement.scrollWidth > innerWidth || boxes.at(-1)!.right > innerWidth,
        }
      })
      expect(found, `${width} px`).toEqual({ broken: [], overlap: false, wide: false })
    }
  })
