import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// With "show both languages" on, a Loc adds the other language in grey (.loc-other). Inside a filled
// primary button that grey was nearly invisible (1.2:1 on indigo, the path's "Continue" button);
// there it is white at 80 %. axe's colour-contrast rule checks every page below, in both languages and
// both themes, with the path's next step on a topic so that "Continue" carries a subtitle.
const ROUTES = ['#/', '#/path/N5', '#/level/N5', '#/learn', '#/path/N1']

async function start(page: Page, lang: 'en' | 'zh-Hant', theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme })
  await page.addInitScript(
    ([lang, theme]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, theme, showBoth: true, unlockAll: true }, version: 1 }))
      // Kana done: the next N5 step is the pronunciation topic, a title with a subtitle.
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards: {}, done: { kana: { at: 1 } } }, version: 1 }))
    },
    [lang, theme] as const,
  )
}

for (const lang of ['zh-Hant', 'en'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`subtitles inside filled buttons are readable (${lang}, ${theme})`, async ({ page }) => {
      await start(page, lang, theme)
      await page.goto('./#/path/N5')
      const next = page.getByTestId('path-next')
      await expect(next.locator('.loc-other')).toHaveText(lang === 'en' ? '發音' : 'Pronunciation')
      // White at 80 %, not the grey used on the page.
      const rgba = await next.locator('.loc-other').evaluate((e) => {
        const c = document.createElement('canvas').getContext('2d')!
        c.fillStyle = getComputedStyle(e).color
        c.fillRect(0, 0, 1, 1)
        return [...c.getImageData(0, 0, 1, 1).data]
      })
      expect(rgba.slice(0, 3)).toEqual([255, 255, 255])
      expect(Math.abs(rgba[3] - 204)).toBeLessThanOrEqual(1)

      for (const route of ROUTES) {
        await page.goto(`./${route}`)
        await expect(page.locator('main')).toBeVisible()
        await page.waitForLoadState('networkidle')
        const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
        const nodes = violations.flatMap((v) => v.nodes.map((n) => `${route}: ${n.target.join(' ')} ${n.any[0]?.message ?? ''}`))
        expect(nodes, `${lang} ${theme}`).toEqual([])
      }
    })
  }
}
