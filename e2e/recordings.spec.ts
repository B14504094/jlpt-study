import { readdirSync, readFileSync, statSync } from 'node:fs'
import type { Page, Request } from '@playwright/test'
import { expect, test } from './test.ts'

/** What happens to the sound of a page: each file that starts, each stop, and what the voice of the device is sent. */
interface Sound {
  played: { rate: number; pitchKept: boolean; element: number }[]
  paused: number
  said: string[]
  playing: () => boolean
  /** An iPhone: no sound before the first tap. */
  strict: boolean
}
declare global {
  interface Window {
    sound: Sound
  }
}

// A real recording of a third of a second, so that a conversation does not take a minute. Read when a test needs it: the
// live suite is checked out without the recordings.
const shortRecording = () => {
  const dir = 'audio/0'
  const { f } = readdirSync(dir)
    .map((f) => ({ f, size: statSync(`${dir}/${f}`).size }))
    .sort((a, b) => a.size - b.size)[0]
  return readFileSync(`${dir}/${f}`)
}

async function listenIn(page: Page, { voice = false, strict = false, quick = true, settings = {} }: { voice?: boolean; strict?: boolean; quick?: boolean; settings?: object } = {}) {
  if (quick) {
    const body = shortRecording()
    await page.route('**/audio/**', (r) => r.fulfill({ body, contentType: 'audio/mpeg' }))
  }
  await page.addInitScript(
    ({ voice, strict, settings }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', unlockAll: true, ...settings }, version: 1 }))
      const elements: HTMLMediaElement[] = []
      const s: Sound = { played: [], paused: 0, said: [], strict, playing: () => elements.some((e) => !e.paused) }
      window.sound = s
      let tapped = false
      addEventListener('pointerdown', () => (tapped = true), true)
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        if (!elements.includes(this)) elements.push(this)
        if (s.strict && !tapped) return Promise.reject(new DOMException('a tap first', 'NotAllowedError'))
        // What really starts, without the silent sample that unlocks the element. (WebKit on Windows cannot play from memory
        // and takes the address after that.)
        const silence = this.src.startsWith('data:')
        return play.call(this).then(() => void (!silence && s.played.push({ rate: this.playbackRate, pitchKept: this.preservesPitch, element: elements.indexOf(this) })))
      }
      const pause = HTMLMediaElement.prototype.pause
      HTMLMediaElement.prototype.pause = function () {
        if (!this.paused) s.paused++
        return pause.call(this)
      }
      if (!('speechSynthesis' in window)) return
      const list = voice ? [{ name: 'Test voice', voiceURI: 'test', lang: 'ja-JP', localService: true, default: true }] : []
      Object.defineProperty(speechSynthesis, 'getVoices', { value: () => list })
      Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', { set() {}, get: () => list[0] })
      Object.defineProperty(speechSynthesis, 'speak', {
        value: (u: SpeechSynthesisUtterance) => {
          s.said.push(u.text)
          setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 30)
        },
      })
    },
    { voice, strict, settings },
  )
}
const files = (page: Page) => {
  const asked: string[] = []
  page.on('request', (r: Request) => r.url().includes('/audio/') && asked.push(r.url().split('/audio/')[1]))
  return asked
}
const played = (page: Page) => page.evaluate(() => window.sound.played.length)
const said = (page: Page) => page.evaluate(() => window.sound.said)
const LISTEN = { name: '聆聽' }

test('a word with a recording: it plays, and the voice of the device says nothing @live', async ({ page }) => {
  await listenIn(page, { voice: true, quick: false })
  const asked = files(page)
  await page.goto('./#/word/n5-v-0040')
  await page.getByRole('button', LISTEN).first().click()
  await expect.poll(() => played(page)).toBe(1)
  await expect.poll(() => page.evaluate(() => window.sound.playing()), { timeout: 10_000 }).toBe(false)
  expect(await said(page)).toEqual([])
  expect(asked).toHaveLength(1)
  // A second tap needs no file.
  await page.getByRole('button', LISTEN).first().click()
  await expect.poll(() => played(page)).toBe(2)
  expect(asked).toHaveLength(1)
})

test('without a recording the voice of the device says it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit on Windows has no voices')
  await listenIn(page, { voice: true, quick: false })
  await page.route('**/audio/**', (r) => r.fulfill({ status: 404, body: '' }))
  await page.goto('./#/word/n5-v-0040')
  await page.getByRole('button', LISTEN).first().click()
  await expect.poll(async () => (await said(page)).length).toBe(1)
  expect(await played(page)).toBe(0)
})

test('no Japanese voice: listening plays to its end, line by line, and the next lines are there before they are needed', async ({ page, browserName }) => {
  // (WebKit on Windows plays the real files, some forty seconds.)
  test.setTimeout(150_000)
  await listenIn(page)
  const asked = files(page)
  await page.goto('./#/listening/n5-ls-001')
  await expect(page.getByTestId('player')).toContainText('VOICEVOX Nemo')
  await page.getByTestId('play').click()
  await expect.poll(() => played(page)).toBe(1)
  expect(asked.length).toBeGreaterThanOrEqual(3)
  await page.getByTestId('transcript-toggle').click()
  const lines = await page.getByTestId('transcript').locator('li').count()
  await expect.poll(() => played(page), { timeout: browserName === 'webkit' ? 100_000 : 40_000 }).toBe(lines)
  await expect(page.getByTestId('play')).toHaveText('播放')
  // One element for all lines: an iPhone lets only the one that a tap started go on.
  expect(await page.evaluate(() => new Set(window.sound.played.map((p) => p.element)).size)).toBe(1)
})

test('no Japanese voice: a mock test does not warn, and a word heard is not written out', async ({ page }) => {
  await listenIn(page)
  await page.goto('./#/mock/N5')
  await expect(page.locator('main h1')).toBeVisible()
  await expect(page.getByTestId('mock-no-voice')).toHaveCount(0)
  await page.goto('./#/kana/drill')
  await page.getByRole('radio', { name: '聽' }).or(page.getByRole('button', { name: /^聽/ })).first().click()
  await expect(page.getByTestId('kana-drill-start')).toBeEnabled()
  await expect(page.locator('main')).not.toContainText('無法播放')
})

test('offline: what was heard once is heard again; the rest is said by the device, or the button shows that it cannot', async ({ page, context, browserName }) => {
  for (const voice of browserName === 'webkit' ? [false] : [true, false]) {
    const p = voice ? page : await context.newPage()
    await listenIn(p, { voice })
    await p.goto('./#/word/n5-v-0040')
    const buttons = p.getByRole('button', LISTEN)
    await buttons.first().click()
    await expect.poll(() => played(p)).toBe(1)
    await expect.poll(() => p.evaluate(async () => (await (await caches.open('jlpt-audio')).keys()).length)).toBeGreaterThan(0)
    await p.unroute('**/audio/**')
    await context.setOffline(true)
    await buttons.first().click()
    await expect.poll(() => played(p)).toBe(2)
    await buttons.last().click()
    if (voice) await expect.poll(async () => (await said(p)).length).toBe(1)
    else await expect(p.getByRole('button', { name: '現在沒有網路，無法播放。連上網路後再試一次。' })).toHaveCount(1)
    await context.setOffline(false)
    await p.evaluate(() => caches.delete('jlpt-audio'))
  }
})

test('a slow phone: the device speaks after a moment, and the file is there the next time; without a voice it waits', async ({ page, context, browserName }) => {
  for (const voice of browserName === 'webkit' ? [false] : [true, false]) {
    const p = voice ? page : await context.newPage()
    await listenIn(p, { voice, quick: false })
    await p.route('**/audio/**', async (r) => {
      await new Promise((ok) => setTimeout(ok, 3500))
      await r.fulfill({ body: shortRecording(), contentType: 'audio/mpeg' })
    })
    await p.goto('./#/word/n5-v-0040')
    const button = p.getByRole('button', LISTEN).first()
    await button.click()
    if (voice) {
      await expect.poll(async () => (await said(p)).length).toBe(1)
      await expect.poll(() => p.evaluate(async () => (await (await caches.open('jlpt-audio')).keys()).length)).toBe(1)
      // It does not start by itself after the device has said it.
      expect(await played(p)).toBe(0)
      await button.click()
    }
    await expect.poll(() => played(p), { timeout: 12_000 }).toBe(1)
    expect((await said(p)).length).toBe(voice ? 1 : 0)
    await p.evaluate(() => caches.delete('jlpt-audio'))
  }
})

test('leaving the page ends the sound, and nothing more is fetched', async ({ page }) => {
  await listenIn(page, { quick: false })
  const asked = files(page)
  await page.goto('./#/listening/n5-ls-001')
  await page.getByTestId('play').click()
  await expect.poll(() => page.evaluate(() => window.sound.playing())).toBe(true)
  await page.evaluate(() => (location.hash = '#/settings'))
  await expect(page.locator('main h1')).toHaveText('設定')
  expect(await page.evaluate(() => window.sound.playing())).toBe(false)
  const n = [asked.length, await played(page)]
  await page.waitForTimeout(1500)
  expect([asked.length, await played(page)]).toEqual(n)
})

test('an iPhone: no sound and no error before the first tap; from then on also by itself', async ({ page }) => {
  await listenIn(page, { strict: true })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./#/kana/drill')
  await page.getByRole('radio', { name: '聽' }).or(page.getByRole('button', { name: /^聽/ })).first().dispatchEvent('click')
  await page.getByTestId('kana-drill-start').dispatchEvent('click')
  const again = page.getByRole('button', LISTEN)
  await expect(again).toBeVisible()
  await page.waitForTimeout(400)
  expect(await played(page)).toBe(0)
  await again.click()
  await expect.poll(() => played(page)).toBe(1)
  // The next question reads its kana aloud by itself, with the element the tap has started.
  await page.getByTestId('option-0').click()
  await page.getByTestId('next').click()
  await expect.poll(() => played(page)).toBe(2)
  expect(await page.evaluate(() => window.sound.played.map((p) => p.element))).toEqual([0, 0])
  expect(errors).toEqual([])
})

test('the speed buttons change the speed at once and keep the pitch', async ({ page }) => {
  await listenIn(page, { quick: false })
  await page.goto('./#/listening/n5-ls-001')
  await page.getByTestId('play').click()
  await expect.poll(() => played(page)).toBe(1)
  expect(await page.evaluate(() => window.sound.played[0])).toEqual({ rate: 1, pitchKept: true, element: 0 })
  await page.getByTestId('player').getByRole('radio', { name: '0.7×' }).or(page.getByTestId('player').getByRole('button', { name: '0.7×' })).first().click()
  await expect.poll(() => played(page), { timeout: 20_000 }).toBe(2)
  expect(await page.evaluate(() => window.sound.played[1])).toEqual({ rate: 0.7, pitchKept: true, element: 0 })
})

test('the network goes away in the middle: the choices that were only heard are written', async ({ page, context }) => {
  await listenIn(page)
  await page.goto('./#/listening/n5-ls-001')
  await expect(page.getByTestId('play')).toBeVisible()
  await page.unroute('**/audio/**')
  await context.setOffline(true)
  await page.getByTestId('play').click()
  await expect(page.getByTestId('player')).toContainText('現在沒有網路')
  await expect(page.getByTestId('transcript-toggle')).toBeVisible()
})
