/**
 * Screenshots of the most-used pages at phone, laptop and wide-screen sizes, in Chinese.
 *   npm run build; npm run preview -- --port 4173 --strictPort --bypass-lock
 *   npx tsx scripts/review/shots.ts screenshots/before
 * BASE overrides the site address (the live site, for example).
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Page } from '@playwright/test'

const out = process.argv[2] ?? 'screenshots/now'
const base = process.env.BASE ?? 'http://localhost:4173/jlpt-study/'
const WIDTHS = [375, 1280, 1920]

// A learner a few steps into N5: some finished steps, some cards learned.
const day = Math.floor(Date.now() / 86_400_000)
const cards = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [`n5-v-${String(i + 1).padStart(4, '0')}`, { ef: 2.5, iv: 6, reps: 3, due: day + 3, lapses: 0 }]),
)
const progress = {
  cards,
  mistakes: {},
  days: {},
  checkpoints: {},
  unlocked: ['N5'],
  conj: {},
  done: { kana: { at: 1 }, 'topic:pronunciation:N5': { at: 1 }, 'topic:sentence-basics:N5': { at: 1, score: 90 } },
  skipped: {},
}

interface Shot {
  name: string
  url: string
  /** Gets the page to the state worth showing (a question on screen). */
  then?: (page: Page) => Promise<void>
}

const SHOTS: Shot[] = [
  { name: '01-home', url: '#/' },
  { name: '02-path', url: '#/path/N5' },
  { name: '03-level', url: '#/level/N5' },
  { name: '04-learn', url: '#/learn' },
  { name: '05-vocab-lesson', url: '#/level/N5/vocab/1' },
  { name: '06-grammar-lesson', url: '#/level/N5/grammar/1' },
  { name: '07-grammar-point', url: '#/grammar/n5-g-001' },
  { name: '08-topic', url: '#/topic/particles?level=N5' },
  { name: '09-practice', url: '#/practice/N5/vocab/1' },
  {
    name: '10-checkpoint',
    url: '#/checkpoint/N5',
    then: async (page) => {
      const start = page.getByTestId('checkpoint-start')
      if (await start.count()) await start.click()
    },
  },
]

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'zh-TW', serviceWorkers: 'block', deviceScaleFactor: 1 })
  await context.addInitScript(
    ({ progress }) => {
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 }))
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: progress, version: 2 }))
    },
    { progress },
  )
  const page = await context.newPage()
  for (const s of SHOTS) {
    await page.goto(base + s.url)
    await page.waitForLoadState('networkidle')
    await s.then?.(page)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(out, `${s.name}-${width}.png`), fullPage: true })
  }
  await context.close()
}
await browser.close()
console.log(`${SHOTS.length * WIDTHS.length} screenshots in ${out}`)
