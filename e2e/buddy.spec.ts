import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { greyPicture, png } from './greyPicture.ts'
import { Site } from './site.ts'
import { expect, test, type Locator, type Page } from './test.ts'

// The study buddy 「讀書小夥伴」, with plain grey figures instead of pictures. Off, it is as if it did not exist.

type Lang = 'zh-Hant' | 'en'
interface Start {
  lang?: Lang
  theme?: 'light' | 'dark'
  buddy?: Record<string, unknown>
  progress?: Record<string, unknown>
}
/** The first three steps of the path; with the fourth, the guide, the first stage is finished. */
const THREE = { kana: { at: 1 }, 'topic:pronunciation:N5': { at: 1 }, 'topic:sentence-basics:N5': { at: 1 } }
const STAGE = { ...THREE, 'guide:N5': { at: 1 } }

const start = (page: Page, { lang = 'zh-Hant', theme = 'light', buddy, progress }: Start = {}) =>
  page.addInitScript(
    ({ lang, theme, buddy, progress }) => {
      const put = (key: string, state: unknown, version: number) => localStorage.getItem(key) ?? localStorage.setItem(key, JSON.stringify({ state, version }))
      put('jlpt.settings.v1', { lang, theme, reader: 'chinese', unlockAll: true }, 1)
      if (buddy) put('jlpt.buddy.v1', buddy, 1)
      put('jlpt.progress.v1', { cards: {}, days: {}, mistakes: {}, checkpoints: {}, unlocked: ['N5'], done: {}, skipped: {}, ...progress }, 6)
    },
    { lang, theme, buddy, progress },
  )

const MOODS = ['hello', 'study', 'think', 'happy', 'cheer', 'comfort', 'sleep', 'celebrate', 'sticker']
interface Given {
  id: string
  moods: string[]
}
/** Put pictures where the app keeps them: one for each mood, named after it, or those of `pictures`. */
async function fill(page: Page, pictures: Given[] = MOODS.map((m) => ({ id: m, moods: [m] }))) {
  const files = pictures.map((p, i) => ({ ...p, w: 153, h: 234, opaque: false, added: i + 1, data: greyPicture({ arms: i % 2 ? 'up' : 'down', grey: 140 + i * 10, paper: 'clear', tight: true }).toString('base64') }))
  await page.evaluate(async (files) => {
    const db = await new Promise<IDBDatabase>((ok, fail) => {
      const r = indexedDB.open('jlpt-buddy', 1)
      r.onupgradeneeded = () => {
        r.result.createObjectStore('pictures', { keyPath: 'id' })
        r.result.createObjectStore('files')
      }
      r.onsuccess = () => ok(r.result)
      r.onerror = () => fail(r.error)
    })
    const tx = db.transaction(['pictures', 'files'], 'readwrite')
    for (const { data, ...p } of files) {
      tx.objectStore('pictures').put(p)
      tx.objectStore('files').put({ type: 'image/png', data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer }, p.id)
    }
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  }, files)
}
const on = (more: Record<string, unknown> = {}) => ({ on: true, lively: false, pictures: MOODS.length, seen: {}, rounds: { n: 0, at: 0 }, ...more })
/** The buddy is on, and there is a picture for each mood. */
async function withBuddy(page: Page, { buddy, ...rest }: Start = {}, base = './') {
  await start(page, { ...rest, buddy: on(buddy) })
  await page.goto(`${base}manifest.webmanifest`)
  await fill(page)
}
const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.buddy.v1') ?? '{}').state)
const buddy = (page: Page) => page.getByTestId('buddy')
const mood = (page: Page, m: string) => expect(buddy(page)).toHaveAttribute('data-mood', m)
const says = (page: Page, text: string) => expect(page.getByTestId('buddy-line')).toHaveText(text)

/** Everything a page asks for, from now on. */
function asked(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (r) => urls.push(r.url()))
  return urls
}
const ofBuddy = (urls: string[]) => urls.filter((u) => /buddy/i.test(u))

const QUIZ = (n: number) => `quiz/take/5?src=vocab:N5:2&types=meaning&n=${n}&order=lesson&mode=practice&v=3&rd=chinese&seed=5`
/** The same round of `n` questions, with `right` of them right. The first time it is only looked at which option is right. */
const keys = new Map<number, number[]>()
async function round(page: Page, n: number, right: number, during?: (i: number) => Promise<void>) {
  await page.goto('./#/about')
  await page.goto(`./#/${QUIZ(n)}`)
  await page.getByTestId('quiz-begin').click()
  for (let i = 0; i < n; i++) {
    const options = page.locator('[data-testid^="option-"]')
    await expect(options.first()).toBeEnabled()
    const known = keys.get(n)?.[i]
    await options.nth(known === undefined ? 0 : i < right ? known : (known + 1) % (await options.count())).click()
    if (known === undefined) {
      await expect(page.locator('[data-testid^="option-"][data-correct="true"]')).toHaveCount(1)
      keys.set(n, [...(keys.get(n) ?? []), await options.evaluateAll((els) => els.findIndex((e) => e.getAttribute('data-correct') === 'true'))])
    }
    await during?.(i)
    await page.getByTestId('next').click()
  }
  await expect(page.getByTestId('quiz-results')).toBeVisible()
}
/** Answer all of a test, right or wrong: the run kept for a reload has the answers. */
async function takeTest(page: Page, right: boolean) {
  await expect(page.getByTestId('question')).toBeVisible()
  const answers = await page.evaluate(() => {
    for (const k of Object.keys(sessionStorage)) {
      const v = JSON.parse(sessionStorage.getItem(k)!)
      if (Array.isArray(v?.questions)) return (v.questions as { answer: number }[]).map((q) => q.answer)
    }
    throw new Error('no run saved')
  })
  for (const [i, a] of answers.entries()) {
    const options = page.getByTestId('question').locator('[data-testid^="option-"]')
    await page.getByTestId(`option-${right ? a : (a + 1) % (await options.count())}`).click()
    if (i < answers.length - 1) await page.getByTestId('test-next').click()
  }
  await page.getByTestId('finish').click()
}

test.describe('off', () => {
  test('nothing of it is asked for, kept or shown, and its pages are not there', { tag: '@live' }, async ({ page }) => {
    const urls = asked(page)
    await start(page)
    for (const route of ['', 'mistakes', 'review', 'settings', 'level/N5/vocab/2']) {
      await page.goto(`./#/${route}`)
      await expect(page.locator('main h1').first()).toBeAttached()
      await page.waitForLoadState('networkidle')
      await expect(page.locator('main [class*="buddy"], [data-testid="stickers-link"]'), route).toHaveCount(0)
    }
    await expect(page.getByTestId('buddy-settings').getByRole('switch')).toHaveCount(0)
    await page.goto('./#/settings')
    await expect(page.getByTestId('buddy-settings').getByRole('switch')).not.toBeChecked()
    await expect(page.getByTestId('to-pictures')).toHaveCount(0)
    for (const route of ['stickers', 'settings/pictures']) {
      await page.goto(`./#/${route}`)
      await expect(page).toHaveURL(/#\/settings$/)
    }
    expect(ofBuddy(urls)).toEqual([])
    expect(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).toEqual([])
    expect(await page.evaluate(() => localStorage.getItem('jlpt.buddy.v1'))).toBeNull()
  })

  test('switched off again: the pages are the same, letter for letter, as when it was never on', async ({ page, browser }) => {
    const other = await browser.newPage()
    await start(other, { progress: { done: STAGE } })
    await start(page, { progress: { done: STAGE }, buddy: on({ on: false, lively: true }) })
    await page.goto('./manifest.webmanifest')
    await fill(page)
    const urls = asked(page)
    for (const route of ['', 'mistakes', 'review', QUIZ(1)]) {
      const html: string[] = []
      for (const p of [page, other]) {
        await p.goto(`./#/${route}`)
        await expect(p.locator('main h1').first()).toBeAttached()
        if (route.startsWith('quiz')) {
          await p.getByTestId('quiz-begin').click()
          await p.getByTestId('option-0').click()
          await expect(p.getByTestId('feedback').getByTestId('ahead-note')).toBeAttached()
          await p.waitForLoadState('networkidle')
          html.push(await p.getByTestId('feedback').evaluate((e) => e.outerHTML))
          await p.getByTestId('next').click()
          await expect(p.getByTestId('quiz-results')).toBeVisible()
        }
        await p.waitForLoadState('networkidle')
        html.push(await p.locator('main').evaluate((e) => e.innerHTML))
      }
      expect(html.slice(0, html.length / 2), route).toEqual(html.slice(html.length / 2))
    }
    expect(ofBuddy(urls)).toEqual([])
    await other.close()
  })
})

test.describe('「我的圖片」', () => {
  const add = async (page: Page, ...files: { name: string; mimeType: string; buffer: Buffer }[]) => {
    await page.getByTestId('pictures-input').setInputFiles(files)
  }
  const file = (buffer: Buffer, name = 'a.png', mimeType = 'image/png') => ({ name, mimeType, buffer })
  /** Colour and opacity at places of a shown picture (0 to 1 from its left and top). */
  const look = (img: Locator, at: [number, number][]) =>
    img.evaluate(async (el, at) => {
      const img = el as HTMLImageElement
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const g = canvas.getContext('2d')!
      g.drawImage(img, 0, 0)
      return at.map(([x, y]) => [...g.getImageData(Math.floor(x * (canvas.width - 1)), Math.floor(y * (canvas.height - 1)), 1, 1).data])
    }, at)
  const draft = (page: Page) => page.getByTestId('picture-draft')
  const HEAD: [number, number] = [0.5, 0.3]
  const MIDDLE: [number, number] = [0.5, 0.79]
  const CORNER: [number, number] = [0.01, 0.99]

  test('from the switch to the first hello: added, cropped, without its white, and never sent anywhere', async ({ page }) => {
    await start(page, { progress: { done: STAGE } })
    await page.goto('./#/settings')
    await page.getByTestId('buddy-settings').getByRole('switch').click()
    // No pictures yet: there they are added.
    await expect(page).toHaveURL(/#\/settings\/pictures$/)
    await expect(page.locator('main')).toContainText(zh['buddy.pictures.private'])
    await expect(page.getByTestId('pictures-export')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    const urls = asked(page)
    await add(page, file(greyPicture()), file(greyPicture({ arms: 'up', paper: 'clear' }), 'b.png'))

    // 300 x 300 with empty edges: only the drawing, as large as it was.
    await expect(draft(page)).toContainText('第 1 張，共 2 張')
    const [w, h] = (await draft(page).getAttribute('data-size'))!.split('x').map(Number)
    expect(w).toBeGreaterThan(140)
    expect(w).toBeLessThan(160)
    expect(h).toBeGreaterThan(225)
    expect(h).toBeLessThan(245)
    // On light and on dark paper, without the white around it; the white in the middle stays.
    await expect(draft(page).locator('img')).toHaveCount(2)
    const white = page.getByRole('switch', { name: zh['buddy.white'] })
    await expect(white).toBeChecked()
    const [corner, middle, head] = await look(draft(page).locator('img').first(), [CORNER, MIDDLE, HEAD])
    expect(corner[3]).toBe(0)
    expect(middle[3]).toBe(255)
    expect(Math.min(...middle)).toBeGreaterThan(245)
    expect(head[3]).toBe(255)
    // Switched off, the white is there again.
    await white.click()
    await expect.poll(async () => (await look(draft(page).locator('img').first(), [CORNER]))[0][3]).toBe(255)
    await white.click()

    // A picture needs a moment, and may have several.
    await expect(page.getByTestId('picture-save')).toBeDisabled()
    await page.getByTestId('mood-hello').click()
    await page.getByTestId('mood-sleep').click()
    await page.getByTestId('picture-save').click()
    // This one has no white around it: nothing to take away.
    await expect(draft(page)).toContainText('第 2 張，共 2 張')
    await expect(white).toHaveCount(0)
    await page.getByTestId('mood-cheer').click()
    await page.getByTestId('picture-save').click()
    await expect(page.getByTestId('picture')).toHaveCount(2)
    await expect(page.getByTestId('picture').first()).toContainText('打招呼、睡覺')
    expect(urls.filter((u) => !/^(blob|data):/.test(u))).toEqual([])
    expect((await state(page)).pictures).toBe(2)

    await page.goto('./#/')
    await mood(page, 'hello')
    // They are there after a reload too.
    await page.reload()
    await mood(page, 'hello')
    const [c, m] = await look(buddy(page).locator('img'), [CORNER, MIDDLE])
    expect(c[3]).toBe(0)
    expect(Math.min(...m)).toBeGreaterThan(245)
    // Nothing that left the page had a body, and nothing went to another place.
    const home = new URL(page.url()).origin
    expect(urls.filter((u) => !/^(blob|data):/.test(u) && new URL(u).origin !== home)).toEqual([])
  })

  test('a large picture gets smaller, a small one never larger; a photo stays whole; JPG and WebP work too', async ({ page }) => {
    await start(page, { buddy: on({ pictures: 0 }) })
    await page.goto('./#/settings/pictures')
    const photo = png(900, 600, (x, y) => [60 + (x % 90), 90 + (y % 60), 120, 255])
    await add(page, file(greyPicture({ size: 1600 })), file(png(40, 60, () => [90, 90, 90, 255]), 'small.png'), file(photo, 'photo.png'))
    const size = async () => (await draft(page).getAttribute('data-size'))!.split('x').map(Number)
    await expect(draft(page)).toContainText('第 1 張')
    const longest = Math.max(...(await size()))
    expect(longest).toBeLessThanOrEqual(512)
    expect(longest).toBeGreaterThan(500)
    await page.getByTestId('picture-leave').click()
    await expect(draft(page)).toContainText('第 2 張')
    expect(await size()).toEqual([40, 60])
    await page.getByTestId('picture-leave').click()
    await expect(draft(page)).toContainText('第 3 張')
    expect(await size()).toEqual([512, 341])
    await expect(page.getByRole('switch', { name: zh['buddy.white'] })).toHaveCount(0)
    await page.getByTestId('picture-leave').click()
    await expect(page.getByTestId('picture')).toHaveCount(0)

    const [jpg, webp] = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 120
      const g = canvas.getContext('2d')!
      g.fillStyle = '#fff'
      g.fillRect(0, 0, 120, 120)
      g.fillStyle = '#777'
      g.fillRect(30, 20, 60, 80)
      return ['image/jpeg', 'image/webp'].map((type) => canvas.toDataURL(type, 0.95).split(',')[1])
    })
    for (const [data, name, type] of [
      [jpg, 'a.jpg', 'image/jpeg'],
      [webp, 'a.webp', 'image/webp'],
    ]) {
      await add(page, file(Buffer.from(data, 'base64'), name, type))
      await expect(page.getByRole('switch', { name: zh['buddy.white'] })).toBeChecked()
      const [w, h] = await size()
      expect(Math.abs(w - 60) + Math.abs(h - 80), name).toBeLessThanOrEqual(4)
      await page.getByTestId('picture-leave').click()
    }
  })

  test('a badly compressed JPG: cut out in one clean piece, without loose dots beside its lines', async ({ page }) => {
    await start(page, { buddy: on({ pictures: 0 }) })
    await page.goto('./#/settings/pictures')
    const jpg = await page.evaluate(async (data) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      canvas.getContext('2d')!.drawImage(img, 0, 0)
      return canvas.toDataURL('image/jpeg', 0.6).split(',')[1]
    }, greyPicture({ arms: 'up' }).toString('base64'))
    await add(page, file(Buffer.from(jpg, 'base64'), 'a.jpg', 'image/jpeg'))
    const pieces = await draft(page)
      .locator('img')
      .first()
      .evaluate(async (el) => {
        const img = el as HTMLImageElement
        await img.decode()
        const canvas = document.createElement('canvas')
        const [w, h] = [(canvas.width = img.naturalWidth), (canvas.height = img.naturalHeight)]
        const g = canvas.getContext('2d')!
        g.drawImage(img, 0, 0)
        const { data } = g.getImageData(0, 0, w, h)
        const there = Array.from({ length: w * h }, (_, i) => data[i * 4 + 3] > 30)
        const sizes: number[] = []
        for (let s = 0; s < there.length; s++) {
          if (!there[s]) continue
          const stack = [s]
          there[s] = false
          let n = 0
          for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
            n++
            for (const [dx, dy] of [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b]))) {
              const [x, y] = [(i % w) + dx, Math.floor(i / w) + dy]
              if (x < 0 || y < 0 || x >= w || y >= h || !there[y * w + x]) continue
              there[y * w + x] = false
              stack.push(y * w + x)
            }
          }
          sizes.push(n)
        }
        return sizes
      })
    expect(pieces).toHaveLength(1)
    const [corner, middle] = await look(draft(page).locator('img').first(), [CORNER, MIDDLE])
    expect(corner[3]).toBe(0)
    expect(middle[3]).toBe(255)
  })

  test('what is not a picture, is broken or is empty: said by name, and the others go on', async ({ page }) => {
    await start(page, { lang: 'en', buddy: on({ pictures: 0 }) })
    await page.goto('./#/settings/pictures')
    await add(page, file(Buffer.from('<svg/>'), 'x.svg', 'image/svg+xml'), file(Buffer.concat([greyPicture().subarray(0, 12), Buffer.alloc(300, 7)]), 'half.png'), file(png(50, 50, () => [255, 255, 255, 255]), 'white.png'), file(greyPicture(), 'good.png'))
    await expect(draft(page)).toBeVisible()
    await expect(page.getByTestId('pictures-note').locator('p')).toHaveText([`x.svg · ${en['buddy.error.type']}`, `half.png · ${en['buddy.error.unreadable']}`, `white.png · ${en['buddy.error.empty']}`])
    await page.getByTestId('mood-happy').click()
    await page.getByTestId('picture-save').click()
    await expect(page.getByTestId('picture')).toHaveCount(1)
  })

  test('another moment, one deleted, all deleted; and a file takes them to another device', async ({ page, browser }) => {
    page.on('dialog', (d) => d.accept())
    await withBuddy(page, { lang: 'en' })
    await page.goto('./#/settings/pictures')
    const first = page.getByTestId('picture').first()
    await first.locator('summary').click()
    await first.getByTestId('mood-hello').click()
    // The last moment stays.
    await expect(first.getByTestId('mood-hello')).toHaveAttribute('aria-pressed', 'true')
    await first.getByTestId('mood-think').click()
    await expect(first.locator('summary')).toContainText('Hello, Think')

    const wait = page.waitForEvent('download')
    await page.getByTestId('pictures-export').click()
    const down = await wait
    expect(down.suggestedFilename()).toMatch(/^jlpt-study-pictures-\d{4}-\d\d-\d\d\.json$/)
    const box = readFileSync(await down.path())
    expect(JSON.parse(box.toString()).pictures).toHaveLength(9)

    await first.getByTestId('picture-delete').click()
    await expect(page.getByTestId('picture')).toHaveCount(8)
    await page.getByTestId('pictures-delete-all').click()
    await expect(page.getByTestId('picture')).toHaveCount(0)
    expect((await state(page)).pictures).toBe(0)

    // The progress has no pictures in it, and does not take the place of them.
    await page.goto('./#/settings')
    const progress = page.waitForEvent('download')
    await page.getByRole('button', { name: en['settings.export'], exact: true }).click()
    const saved = readFileSync(await (await progress).path(), 'utf8')
    expect(saved).not.toMatch(/buddy|image\/|pictures/i)

    const context = await browser.newContext()
    const other = await context.newPage()
    await start(other, { lang: 'en', buddy: on({ pictures: 0 }), progress: { done: STAGE } })
    await other.goto('./#/settings/pictures')
    await other.getByTestId('pictures-import-input').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(saved) })
    await expect(other.getByTestId('pictures-note')).toHaveText(en['buddy.import.bad'])
    await other.getByTestId('pictures-import-input').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: box })
    await expect(other.getByTestId('pictures-note')).toHaveText('9 pictures added.')
    // Twice is not twice as many.
    await other.getByTestId('pictures-import-input').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: box })
    await expect(other.getByTestId('picture')).toHaveCount(9)
    await expect(other.getByTestId('picture').first()).toContainText('Hello, Think')
    await other.goto('./#/')
    await mood(other, 'hello')
    await context.close()
  })

  test('no room, or a browser that keeps nothing: said clearly, and nothing breaks', async ({ page, browser }) => {
    await start(page, { buddy: on({ pictures: 0 }) })
    // (What a browser does when the disk is full.)
    await page.addInitScript(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('no room', 'QuotaExceededError')
      }
    })
    await page.goto('./#/settings/pictures')
    await add(page, file(greyPicture()))
    await page.getByTestId('mood-hello').click()
    await page.getByTestId('picture-save').click()
    await expect(page.getByTestId('pictures-note')).toHaveText(zh['buddy.error.full'])
    // The picture is still there to be saved later.
    await expect(draft(page)).toBeVisible()
    await expect(page.getByTestId('picture-save')).toBeEnabled()

    const context = await browser.newContext()
    const other = await context.newPage()
    await start(other, { buddy: on({ pictures: 3 }), progress: { done: STAGE } })
    await other.addInitScript(() =>
      Object.defineProperty(window, 'indexedDB', {
        get() {
          throw new DOMException('blocked', 'SecurityError')
        },
      }),
    )
    const errors: string[] = []
    other.on('pageerror', (e) => errors.push(String(e)))
    await other.goto('./#/settings/pictures')
    await expect(other.getByTestId('pictures-note')).toHaveText(zh['buddy.error.blocked'])
    await add(other, file(greyPicture()))
    await other.getByTestId('mood-hello').click()
    await other.getByTestId('picture-save').click()
    await expect(other.getByTestId('pictures-note')).toHaveText(zh['buddy.error.blocked'])
    await other.goto('./#/')
    await expect(other.getByTestId('next-step')).toBeVisible()
    await other.waitForLoadState('networkidle')
    await expect(buddy(other)).toHaveCount(0)
    expect(errors).toEqual([])
    await context.close()
  })
})

test.describe('its moods', () => {
  test('Home: a hello for the time of day, and once a finished stage', async ({ page }) => {
    await withBuddy(page, { progress: { done: THREE } })
    for (const [time, key] of [
      ['07:30', 'morning'],
      ['14:00', 'day'],
      ['20:00', 'evening'],
      ['01:00', 'night'],
    ] as const) {
      await page.clock.setFixedTime(new Date(`2026-12-25T${time}:00`))
      await page.goto('./#/about')
      await page.goto('./#/')
      await mood(page, 'hello')
      await says(page, zh[`buddy.hello.${key}`])
    }
    // The last step of the stage.
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('jlpt.progress.v1')!)
      p.state.done['guide:N5'] = { at: 2 }
      localStorage.setItem('jlpt.progress.v1', JSON.stringify(p))
    })
    await page.reload()
    await mood(page, 'celebrate')
    await says(page, zh['buddy.stage'])
    await page.reload()
    await mood(page, 'hello')
  })

  test('results: cheer from 90%, happy from 60%, comfort below; quiet says nothing after an answer', async ({ page }) => {
    await withBuddy(page)
    const none = () => expect(page.locator('[data-testid="question"] ~ * .buddy, .panel .buddy-place')).toHaveCount(0)
    await round(page, 10, 0, none)
    for (const [right, m] of [
      [10, 'cheer'],
      [9, 'cheer'],
      [6, 'happy'],
      [5, 'comfort'],
    ] as const) {
      await round(page, 10, right)
      await expect(page.getByTestId('quiz-percent')).toHaveText(`${right * 10}%`)
      await mood(page, m)
      // At 100% the page says it already.
      await says(page, right === 10 ? '' : zh[`buddy.${m}`])
    }
    // No break in quiet mode, however many rounds.
    expect((await state(page)).rounds.n).toBe(0)
  })

  test('a checkpoint: comfort when it was not passed, celebrate when it was', async ({ page }) => {
    await withBuddy(page, { lang: 'en' })
    await page.goto('./#/checkpoint/N3')
    await page.getByTestId('checkpoint-start').click()
    // Nothing during the test.
    await expect(page.getByTestId('question')).toBeVisible()
    await expect(page.locator('.buddy-place')).toHaveCount(0)
    await takeTest(page, false)
    await mood(page, 'comfort')
    page.once('dialog', (d) => d.accept())
    await page.getByTestId('checkpoint-retake').first().click()
    await takeTest(page, true)
    await expect(page.getByTestId('checkpoint-result')).toHaveAttribute('data-passed', 'true')
    await mood(page, 'celebrate')
    await says(page, en['buddy.passed'])
  })

  test('empty pages: asleep, without a word', async ({ page }) => {
    await withBuddy(page)
    for (const route of ['mistakes', 'review']) {
      await page.goto(`./#/${route}`)
      await mood(page, 'sleep')
      await expect(page.getByTestId('buddy-line')).toHaveCount(0)
    }
  })

  test('lively: a tiny one after the answer, never before; the third round in a row suggests a break', async ({ page }) => {
    await withBuddy(page, { lang: 'en', buddy: { lively: true } })
    keys.delete(2)
    await round(page, 2, 0)
    for (const n of [2, 3]) {
      await page.goto('./#/about')
      await page.goto(`./#/${QUIZ(2)}`)
      await page.getByTestId('quiz-begin').click()
      await expect(page.getByTestId('option-0')).toBeEnabled()
      await page.waitForLoadState('networkidle')
      await expect(page.locator('.buddy-place')).toHaveCount(0)
      await round(page, 2, 1, async (i) => {
        await mood(page, i === 0 ? 'happy' : 'think')
        await expect(page.getByTestId('panel').getByTestId('buddy')).toHaveCount(1)
        expect(await buddy(page).evaluate((e: HTMLElement) => Math.max(e.offsetWidth, e.offsetHeight))).toBeLessThanOrEqual(40)
      })
      await says(page, en[n === 3 ? 'buddy.break' : 'buddy.comfort'])
    }
    await round(page, 2, 1)
    await says(page, en['buddy.comfort'])
  })

  test('pictures that change in another tab show here, and the round still counts once', async ({ page }) => {
    await withBuddy(page, { buddy: { lively: true } })
    await round(page, 1, 0)
    await expect(buddy(page)).toBeVisible()
    expect((await state(page)).rounds.n).toBe(1)
    const other = await page.context().newPage()
    await other.goto('./manifest.webmanifest')
    await other.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('jlpt.buddy.v1')!)
      s.state.pictures = 8
      localStorage.setItem('jlpt.buddy.v1', JSON.stringify(s))
    })
    await page.waitForTimeout(800)
    await expect(buddy(page)).toBeVisible()
    expect((await state(page)).rounds.n).toBe(1)
    await other.close()
  })

  test('without a picture for a mood it takes the closest one', async ({ page }) => {
    await start(page, { buddy: on({ pictures: 2 }) })
    await page.goto('./manifest.webmanifest')
    await fill(page, [
      { id: 'one', moods: ['study'] },
      { id: 'two', moods: ['cheer', 'happy'] },
    ])
    await page.goto('./#/')
    await expect(buddy(page)).toHaveAttribute('data-picture', 'two')
    await page.goto('./#/mistakes')
    await expect(buddy(page)).toHaveAttribute('data-picture', 'one')
    await mood(page, 'sleep')
  })
})

test('a press turns it over; 「先收起來」 puts it away at once, and the pictures stay', async ({ page }) => {
  await withBuddy(page, { progress: { done: STAGE } })
  await page.goto('./#/')
  await buddy(page).getByRole('button', { name: zh['buddy.title'] }).click()
  const away = page.getByTestId('buddy-away')
  await expect(away).toHaveText('先收起來')
  // It is where the picture was, so nothing else is covered. Escape, or a press elsewhere, turns it back.
  await page.keyboard.press('Escape')
  await expect(away).toHaveCount(0)
  await buddy(page).getByRole('button').click()
  await page.locator('h2').first().click()
  await expect(away).toHaveCount(0)
  await buddy(page).getByRole('button').click()
  await page.waitForTimeout(400)
  await away.click()
  await expect(page.locator('main [class*="buddy"], [data-testid="stickers-link"]')).toHaveCount(0)
  await expect(page.getByTestId('next-step')).toBeVisible()
  expect(await state(page)).toMatchObject({ on: false, pictures: 9 })
  await page.reload()
  await expect(page.getByTestId('next-step')).toBeVisible()
  await expect(page.locator('main [class*="buddy"]')).toHaveCount(0)
  // On again: the same pictures.
  await page.goto('./#/settings')
  await page.getByTestId('buddy-settings').getByRole('switch').click()
  await expect(page.getByTestId('to-pictures')).toContainText('9 張')
  await expect(page).toHaveURL(/#\/settings$/)
  await page.goto('./#/')
  await mood(page, 'hello')
})

test('the sticker book: a square for each stage, stickers for stages finished before, and nothing is locked by it', async ({ page }) => {
  await start(page, { buddy: on({ pictures: 2 }), progress: { done: STAGE, skipped: { 'N5:vocab:1': 1 } } })
  await page.goto('./manifest.webmanifest')
  await fill(page, [
    { id: 'a', moods: ['sticker'] },
    { id: 'b', moods: ['sticker', 'happy'] },
  ])
  await page.goto('./#/')
  await page.getByTestId('stickers-link').click()
  const n5 = page.getByTestId('stickers-N5').locator('li')
  await expect(n5).toHaveCount(13)
  await expect(n5.first()).toHaveAttribute('data-done', 'true')
  await expect(page.locator('.sticker-sheet li[data-done]')).toHaveCount(1)
  await expect(page.locator('.sticker-sheet img')).toHaveCount(1)
  await expect(n5.nth(1)).toHaveText(new RegExp(zh['buddy.stickers.notYet']))
  // All squares are square, with a sticker and without.
  const sizes = await page.locator('.sticker-sheet li').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => Math.abs(r.width - r.height)))
  expect(sizes.length).toBeGreaterThan(60)
  expect(Math.max(...sizes)).toBeLessThan(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test.describe('nothing moves and nothing is covered', () => {
  for (const [width, height] of [
    [360, 640],
    [390, 664],
    [1280, 800],
  ])
    for (const lang of ['zh-Hant', 'en'] as const)
      test(`${width} x ${height}, ${lang}`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        const theme = lang === 'en' ? 'dark' : 'light'
        await withBuddy(page, { lang, theme, progress: { done: STAGE }, buddy: { lively: true } })
        // The buddy's code comes late: until then only its room is there.
        let go = () => {}
        const gate = new Promise<void>((ok) => (go = ok))
        await page.route(/\/assets\/buddy\//, async (r) => {
          await gate
          await r.continue()
        })
        /** Where everything in the page is, without the buddy itself. */
        const places = () =>
          page.evaluate(() =>
            [...document.querySelectorAll('main *')].filter((e) => !e.closest('.buddy, .buddy-line, .buddy-place')).map((e) => {
              const r = e.getBoundingClientRect()
              return [e.tagName, Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)].join(' ')
            }),
          )
        const check = async (what: string, m: string) => {
          await mood(page, m)
          await page.waitForTimeout(300)
          const faults = await page.evaluate(() => {
            const b = document.querySelector('.buddy-place')!.getBoundingClientRect()
            const over = (r: DOMRect) => r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5
            const bad: string[] = []
            const walk = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
            for (let n = walk.nextNode(); n; n = walk.nextNode()) {
              if (!n.textContent!.trim() || n.parentElement!.closest('.buddy-place, .sr-only')) continue
              const range = document.createRange()
              range.selectNodeContents(n)
              if ([...range.getClientRects()].some(over)) bad.push(`covers ${n.textContent}`)
            }
            for (const e of document.querySelectorAll('main :is(a, button)')) if (!e.closest('.buddy-place') && over(e.getBoundingClientRect())) bad.push(`covers ${e.textContent}`)
            const line = document.querySelector('.buddy-line')
            if (line && line.scrollWidth > line.clientWidth) bad.push(`its line is cut: ${line.textContent}`)
            if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways scroll')
            if (document.querySelectorAll('.buddy').length !== 1) bad.push('more than one')
            return bad
          })
          expect(faults, what).toEqual([])
        }
        const size = async () => Math.round((await page.locator('.buddy-place').boundingBox())!.width)

        await page.goto('./#/')
        await expect(page.getByTestId('next-step')).toBeVisible()
        await expect(page.locator('.buddy-place')).toHaveCount(1)
        await page.waitForTimeout(500)
        const before = await places()
        go()
        await check('Home', 'hello')
        expect(await places()).toEqual(before)
        expect(await size()).toBe(width < 1024 ? 80 : 96)
        // Turned over it takes the same room.
        await buddy(page).getByRole('button').click()
        await expect(page.getByTestId('buddy-away')).toBeVisible()
        expect(await places()).toEqual(before)

        // Every hello fits on its line.
        for (const time of ['07:30', '14:00', '20:00', '01:00']) {
          await page.clock.setFixedTime(new Date(`2026-12-25T${time}:00`))
          await page.goto('./#/about')
          await page.goto('./#/')
          await check(`Home at ${time}`, 'hello')
        }

        // The feedback with a reaction has the size it has without.
        await page.goto(`./#/${QUIZ(1)}`)
        await page.getByTestId('quiz-begin').click()
        await page.getByTestId('option-0').click()
        await expect(buddy(page)).toBeVisible()
        await check('an answer', (await page.getByTestId('feedback').getAttribute('data-correct')) === 'true' ? 'happy' : 'think')
        const tall = () => page.locator('.verdict').evaluate((e) => [e.getBoundingClientRect().top - e.closest('.feedback')!.getBoundingClientRect().top, (e.closest('.feedback')!.children[1] as HTMLElement).getBoundingClientRect().top - e.closest('.feedback')!.getBoundingClientRect().top].map(Math.round))
        const withIt = await tall()
        await page.evaluate(() => document.querySelector('.buddy-tiny')!.remove())
        expect(await tall()).toEqual(withIt)
        await page.getByTestId('next').click()
        await expect(page.getByTestId('quiz-results')).toBeVisible()
        await check('a result', /^(答對 1|1 of)/.test(await page.getByTestId('quiz-score').innerText()) ? 'cheer' : 'comfort')
        await page.goto('./#/mistakes')
        await check('an empty page', 'sleep')
      })
})

for (const lang of ['zh-Hant', 'en'] as const)
  for (const theme of ['light', 'dark'] as const)
    test(`no accessibility faults, ${lang}, ${theme}; decoration for screen readers; no motion when asked`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await withBuddy(page, { lang, theme, progress: { done: STAGE }, buddy: { lively: true } })
      for (const route of ['', 'stickers', 'settings', 'settings/pictures', 'mistakes']) {
        await page.goto(`./#/${route}`)
        await expect(page.locator('main h1').first()).toBeAttached()
        if (route === 'stickers') await expect(page.getByTestId('stickers-N1')).toBeVisible()
        else if (route !== 'settings') await expect(page.locator('main .buddy-picture').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        if (route === 'settings/pictures') await page.getByTestId('picture').first().locator('summary').click()
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
        expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), route).toEqual([])
        expect(await page.locator('main img').evaluateAll((els) => els.filter((e) => e.getAttribute('alt') !== '').length), route).toBe(0)
        const moving = await page.locator('main .buddy').evaluateAll((els) => els.map((e) => getComputedStyle(e)).filter((s) => s.animationName !== 'none' && parseFloat(s.animationDuration) > 0.01).length)
        expect(moving, route).toBe(0)
      }
    })

test('few files: one more than without it on Home, and on a page with questions', async ({ page }) => {
  await withBuddy(page, { progress: { done: STAGE }, buddy: { lively: true } })
  for (const [route, limit] of [
    ['', 12],
    ['practice/N1/vocab/5', 13],
  ] as const) {
    await page.goto('./manifest.webmanifest')
    const urls = asked(page)
    await page.goto(`./#/${route}`)
    if (route) {
      await page.getByTestId('skip').click()
      await expect(page.getByTestId('feedback')).toBeVisible()
    }
    await expect(buddy(page)).toBeVisible()
    await page.waitForLoadState('networkidle')
    const files = urls.filter((u) => !/^(blob|data):/.test(u))
    expect(files.length, files.join('\n')).toBeLessThanOrEqual(limit)
    expect(ofBuddy(files)).toHaveLength(1)
    // After the page itself.
    expect(files.findIndex((u) => /buddy/.test(u)), files.join('\n')).toBeGreaterThan(files.findIndex((u) => /index-.*\.js/.test(u)))
  }
})

test.describe('without a connection', () => {
  test.use({ serviceWorkers: 'allow' })
  test.setTimeout(120_000)
  const site = new Site()
  let base = ''
  test.beforeAll(async () => {
    base = await site.start()
  })
  test.afterAll(() => site.stop())
  const kept = (page: Page) => page.evaluate(async () => ((await caches.has('jlpt-buddy')) ? (await (await caches.open('jlpt-buddy')).keys()).map((r) => new URL(r.url).pathname.split('/').pop()) : null))

  /** The learner takes the update. (Before the first press on a page it is taken without asking.) */
  const update = async (page: Page) => {
    await page.mouse.click(4, 300)
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await page.getByTestId('update-apply').click({ timeout: 30_000 })
    await expect(page.getByTestId('update-apply')).toHaveCount(0, { timeout: 30_000 })
  }

  test('it works offline once it is on, also after an update; off, not even an update asks for it', async ({ page, context }) => {
    site.old = true
    await withBuddy(page, { lang: 'en', progress: { done: STAGE } }, base)
    await page.goto(`${base}#/`)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await mood(page, 'hello')
    await expect.poll(() => kept(page)).toHaveLength(1)
    site.down = true
    await page.reload()
    await mood(page, 'hello')
    await page.goto(`${base}#/stickers`)
    await expect(page.getByTestId('stickers-N5').locator('li[data-done]')).toHaveCount(1)
    site.down = false

    // An update: the pictures are still there, and the new version works offline too.
    site.old = false
    const at = Date.now()
    await update(page)
    await expect.poll(() => site.log.filter((x) => x.at >= at && x.file.startsWith('assets/buddy/')).length).toBeGreaterThan(0)
    await page.goto(`${base}#/`)
    await mood(page, 'hello')
    site.down = true
    await page.reload()
    await mood(page, 'hello')
    site.down = false

    // Put away: its file goes too.
    await buddy(page).getByRole('button').click()
    await page.waitForTimeout(400)
    await page.getByTestId('buddy-away').click()
    await expect.poll(() => kept(page)).toBeNull()
    const off = Date.now()
    site.old = true
    await update(page)
    await page.goto(`${base}#/`)
    await expect(page.getByTestId('next-step')).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(site.log.filter((x) => x.at >= off && /buddy/.test(x.file))).toEqual([])
    expect(await kept(page)).toBeNull()
    await context.close()
  })
})
