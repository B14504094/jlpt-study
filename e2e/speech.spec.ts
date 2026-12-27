import type { Page } from '@playwright/test'
import { expect, noRecordings, test } from './test.ts'

/** The voices of a device, made up: what is said, by whom, is kept in window.said. */
interface Said {
  text: string
  voice: string
  pitch: number
}
declare global {
  interface Window {
    said: Said[]
  }
}
type Made = { name: string; localService?: boolean; fails?: boolean }

async function withVoices(page: Page, voices: Made[], { settings = {}, ms = 30 }: { settings?: object; ms?: number } = {}) {
  await noRecordings(page)
  await page.addInitScript(
    ({ voices, settings, ms }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', unlockAll: true, ...settings }, version: 1 }))
      window.said = []
      const list = voices.map((v) => ({ lang: 'ja-JP', localService: true, voiceURI: v.name, default: false, ...v }))
      let now: ReturnType<typeof setTimeout> | undefined
      let current: SpeechSynthesisUtterance | undefined
      Object.defineProperty(speechSynthesis, 'getVoices', { value: () => list })
      Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', {
        set(v) {
          ;(this as { v?: unknown }).v = v
        },
        get() {
          return (this as { v?: unknown }).v
        },
      })
      Object.defineProperty(speechSynthesis, 'speak', {
        value: (u: SpeechSynthesisUtterance) => {
          const v = u.voice as unknown as { name: string; fails?: boolean }
          window.said.push({ text: u.text, voice: v.name, pitch: u.pitch })
          current = u
          now = setTimeout(() => {
            current = undefined
            if (v.fails) u.onerror?.(Object.assign(new Event('error'), { error: 'network' }) as unknown as SpeechSynthesisErrorEvent)
            else {
              u.onstart?.(new Event('start') as SpeechSynthesisEvent)
              u.onend?.(new Event('end') as SpeechSynthesisEvent)
            }
          }, ms)
        },
      })
      Object.defineProperty(speechSynthesis, 'cancel', {
        value: () => {
          clearTimeout(now)
          const u = current
          current = undefined
          u?.onerror?.(Object.assign(new Event('error'), { error: 'interrupted' }) as unknown as SpeechSynthesisErrorEvent)
        },
      })
    },
    { voices, settings, ms },
  )
}

const HARUKA = { name: 'Microsoft Haruka - Japanese (Japan)' }
const ICHIRO = { name: 'Microsoft Ichiro - Japanese (Japan)' }
const NANAMI = { name: 'Microsoft Nanami Online (Natural) - Japanese (Japan)', localService: false }
const KEITA = { name: 'Microsoft Keita Online (Natural) - Japanese (Japan)', localService: false }
const said = (page: Page) => page.evaluate(() => window.said)

test('a sentence is read by the most natural voice, and its words with two readings are sent in kana', async ({ page }) => {
  await withVoices(page, [HARUKA, NANAMI])
  await page.goto('./#/grammar/n5-g-001')
  await page.getByRole('button', { name: '聆聽' }).first().click()
  await expect.poll(async () => (await said(page)).length).toBe(1)
  const [first] = await said(page)
  expect(first.voice).toContain('Nanami')
  expect(first.text).not.toMatch(/[{|}私]/)
})

test('an online voice that fails gives way to the one on the device, and is not asked again', async ({ page }) => {
  await withVoices(page, [HARUKA, { ...NANAMI, fails: true }])
  await page.goto('./#/word/n5-v-0040')
  const listen = page.getByRole('button', { name: '聆聽' })
  await listen.first().click()
  await expect.poll(async () => (await said(page)).map((s) => s.voice.split(' ')[1])).toEqual(['Nanami', 'Haruka'])
  await listen.last().click()
  await expect.poll(async () => (await said(page)).map((s) => s.voice.split(' ')[1])).toEqual(['Nanami', 'Haruka', 'Haruka'])
})

test('without a network the voice of the device speaks at once', async ({ page, context }) => {
  await withVoices(page, [HARUKA, NANAMI])
  await page.goto('./#/word/n5-v-0040')
  await expect(page.getByRole('button', { name: '聆聽' }).first()).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button', { name: '聆聽' }).first().click()
  await expect.poll(async () => (await said(page)).map((s) => s.voice)).toEqual([HARUKA.name])
})

test('in Settings a voice can be chosen and tried, and the choice stays', async ({ page }) => {
  await withVoices(page, [HARUKA, ICHIRO, NANAMI, KEITA])
  await page.goto('./#/settings')
  const list = page.getByTestId('voice-list')
  await expect(list.locator('option')).toHaveText(['自動選擇', 'Nanami Online (Natural)', 'Keita Online (Natural)', 'Haruka', 'Ichiro'])
  await page.getByRole('button', { name: '測試語音' }).click()
  await list.selectOption({ label: 'Ichiro' })
  await page.getByRole('button', { name: '測試語音' }).click()
  await expect.poll(async () => (await said(page)).map((s) => s.voice)).toEqual([NANAMI.name, ICHIRO.name])
  expect((await said(page))[0].text).toBe('こんにちは。きょうもにほんごを勉強しましょう。')
  await page.reload()
  await expect(list).toHaveValue(ICHIRO.name)
})

test('a conversation: the man is a man, the woman a woman; leaving the page ends it', async ({ page }) => {
  await withVoices(page, [HARUKA, ICHIRO])
  await page.goto('./#/listening/n5-ls-001')
  await page.getByTestId('play').click()
  await expect.poll(async () => (await said(page)).length, { timeout: 20_000 }).toBeGreaterThan(3)
  const lines = await said(page)
  // Narrator (setting, question), then the teacher (a woman) and the student (a man).
  expect(lines[2]).toEqual({ text: '皆さん、あしたは漢字のテストです。', voice: HARUKA.name, pitch: 1 })
  expect(lines[3].voice).toBe(ICHIRO.name)
  expect(lines[3].pitch).toBe(1)
  await page.evaluate(() => (location.hash = '#/settings'))
  await expect(page.getByTestId('voice-list')).toBeVisible()
  const n = (await said(page)).length
  await page.waitForTimeout(1200)
  expect((await said(page)).length).toBe(n)
})

test('one voice for everybody: the pitch stays near its own', async ({ page }) => {
  await withVoices(page, [HARUKA])
  await page.goto('./#/listening/n5-ls-001')
  await page.getByTestId('play').click()
  await expect.poll(async () => (await said(page)).length, { timeout: 20_000 }).toBeGreaterThan(3)
  expect((await said(page)).slice(0, 4).map((s) => s.pitch).map((p) => Math.round(p * 100) / 100)).toEqual([1, 1, 1.15, 0.85])
})

for (const [width, height, lang, theme] of [
  [360, 640, 'zh-Hant', 'light'],
  [360, 640, 'en', 'dark'],
  [1452, 900, 'zh-Hant', 'dark'],
  [1452, 900, 'en', 'light'],
] as const)
  test(`the list of voices at ${width}, ${lang}, ${theme}: a finger fits, nothing sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await withVoices(page, [HARUKA, NANAMI, { name: 'A voice with a name that is a good deal longer than the others are' }], { settings: { lang, theme } })
    await page.goto('./#/settings')
    const list = page.getByTestId('voice-list')
    await list.selectOption({ index: 3 })
    const [a, b] = [(await list.boundingBox())!, (await page.locator('.set-voice button').boundingBox())!]
    expect(a.height).toBeGreaterThanOrEqual(44)
    expect(b.height).toBeGreaterThanOrEqual(44)
    expect(Math.max(a.x + a.width, b.x + b.width)).toBeLessThanOrEqual(width - 12)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await list.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `../p5/shots/voices-${width}-${lang}.png` })
  })
