/** Debug helper: step through a flow and print what is on screen. */
import { chromium } from '@playwright/test'
import { BASE, Tracker, allVariants, newContext, settle } from './common.ts'

const browser = await chromium.launch()
const v = allVariants()[0]
const context = await newContext(browser, v, {})
const page = await context.newPage()
const tracker = new Tracker(page)
page.on('console', (m) => console.log('console', m.type(), m.text()))
page.on('pageerror', (e) => console.log('pageerror', String(e)))
await page.goto(`${BASE}#/about`)
await settle(page, tracker)
await page.evaluate(() => (window as unknown as { __resetRandom: (n: number) => void }).__resetRandom(11))
await page.evaluate(() => (location.hash = '/kana/drill'))
await settle(page, tracker)
await page.getByTestId('kana-drill-start').click()
await page.waitForTimeout(1000)
console.log(await page.locator('main').innerText())
console.log(await page.evaluate(() => [Math.random(), Date.now()]))
await page.screenshot({ path: process.argv[2] ?? 'debug.png' })
await browser.close()
