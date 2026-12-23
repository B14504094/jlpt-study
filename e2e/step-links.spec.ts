import { expect, test } from '@playwright/test'
import n5 from '../src/data/path/n5.json' with { type: 'json' }
import n4 from '../src/data/path/n4.json' with { type: 'json' }
import n3 from '../src/data/path/n3.json' with { type: 'json' }
import n1 from '../src/data/path/n1.json' with { type: 'json' }
import type { Level, PathFile } from '../src/data/schema.ts'
import { stepLink } from '../src/lib/path.ts'
import { readerPath, type Reader } from '../src/lib/readerPath.ts'

// Previous and next follow the study path: from its first step a learner can go through the whole level with the links at
// the end of each page, whatever kind of step comes next. Only the first and the last step have one neighbour.
const PATHS = { N5: n5, N4: n4, N3: n3, N1: n1 } as unknown as Record<Level, PathFile>
const plain = (hash: string) => hash.replace(/^#/, '').replace(/(\/review\/\d+)\/\d+$/, '$1')

for (const [level, reader, from, to] of [
  ['N5', 'chinese', 0, 40],
  ['N5', 'chinese', 40, 999],
  ['N5', 'other', 0, 40],
  ['N5', 'other', 40, 999],
  ['N4', 'chinese', 0, 14],
  ['N3', 'chinese', 0, 40],
  ['N1', 'other', 0, 14],
] as [Level, Reader, number, number][])
  test(`${level}, ${reader}: the links beside a step follow the study path (from step ${from + 1})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.addInitScript((reader) => {
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader }, version: 1 }))
      window.confirm = () => true
    }, reader)
    const steps = readerPath(PATHS[level], reader).stages.flatMap((s) => s.steps)
    const links = steps.map((s) => stepLink(s, level))
    const last = Math.min(to, steps.length - 1)
    await page.goto(`./#${links[from]}`)
    const prev = page.getByTestId('prev-lesson')
    const next = page.getByTestId('next-lesson')
    for (let i = from; i <= last; i++) {
      const where = `${i + 1}: ${links[i]}`
      await expect.poll(() => page.evaluate(() => location.hash).then(plain), where).toBe(links[i])
      if (i < steps.length - 1) await expect(next, where).toHaveAttribute('href', `#${links[i + 1]}`)
      if (i > 0) await expect(prev, where).toHaveAttribute('href', `#${links[i - 1]}`)
      expect(await next.count(), where).toBe(i < steps.length - 1 ? 1 : 0)
      expect(await prev.count(), where).toBe(i > 0 ? 1 : 0)
      // A name each, not only the word "next".
      for (const link of await page.locator('.lesson-nav a > span').all()) expect((await link.innerText()).trim().length, where).toBeGreaterThan(1)
      if (i < last) await next.click()
    }
  })

test('the only kanji step of N5 for a reader of Chinese has a step on both sides', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 })))
  const steps = readerPath(PATHS.N5, 'chinese').stages.flatMap((s) => s.steps)
  const kanji = steps.filter((s) => s.kind === 'kanji')
  expect(kanji).toHaveLength(1)
  await page.goto(`./#${stepLink(kanji[0], 'N5')}`)
  await expect(page.getByTestId('prev-lesson')).toBeVisible()
  await expect(page.getByTestId('next-lesson')).toBeVisible()
})
