import { readFileSync } from 'node:fs'
import type { Drill, ExtraFile } from '../src/data/schema.ts'
import { expect, test, watchForCode, type Page } from './test.ts'

// The code of furigana was on the screen: 「山田先去{二階|にかい}，那裡是旅遊書。」. (e2e/test.ts looks for it in every test.)

type Text = { en: string; zhHant: string }
type Q = { kind: string; qid: string; variant?: string }
const read = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T
const talks = read<ExtraFile>('src/data/extra/n5.json').dialogues
const drills = read<Drill[]>('src/data/drills/n3.json')
const question = (page: Page) => page.getByTestId('question')
const code = (page: Page) => page.evaluate(() => /[{}|]/.test(document.getElementById('root')!.innerText))
const start = (page: Page, settings: object = {}) =>
  page.addInitScript(
    (s) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', s)
      Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
    },
    JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true, ...settings }, version: 1 }),
  )

/** A practice session that asks one choice again and again, each time with another explanation, as a reload finds it. */
async function session(page: Page, route: string, reasons: Text[]) {
  const key = `jlpt.resume:/${route}:session`
  await page.goto(`./#/${route}`)
  await expect(question(page)).toBeVisible()
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k), key)).not.toBeNull()
  const saved = JSON.parse((await page.evaluate((k) => sessionStorage.getItem(k), key))!) as { questions: Q[] }
  const one = saved.questions.find((q) => q.kind === 'mc')!
  const questions = reasons.map((explain, i) => ({ ...one, qid: `reason-${i}`, explain }))
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [key, JSON.stringify({ ...saved, questions, index: 0 })])
  await page.reload()
  await expect(question(page)).toBeVisible()
}

/** Skip the question, open everything that is folded, and give what can be read. */
async function answered(page: Page) {
  await page.getByTestId('skip').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  for (const more of await page.locator('#root details:not([open]) > summary').all()) if (await more.isVisible()) await more.click()
  // (Without the readings, which stand between the words in the text of the page.)
  const text = await page.evaluate(() => {
    const copy = document.getElementById('root')!.cloneNode(true) as HTMLElement
    copy.querySelectorAll('rt').forEach((e) => e.remove())
    return copy.textContent!
  })
  expect(await code(page)).toBe(false)
  return text
}

test('the five explanations that showed the code', async ({ page }) => {
  await start(page)
  const talk = (id: string, n: number) => talks.find((d) => d.id === id)!.questions[n].why
  const drill = (id: string) => drills.find((d) => d.id === id)!.why!
  const wanted: [Text, string][] = [
    [talk('n5-t-013', 1), '林改休佐藤原本的「金曜日」。'],
    [talk('n5-t-022', 0), '「二階から」是『從二樓開始』的意思。'],
    [drill('n3-d-0352'), '「てからでないと」接否定句，表示不先做就不能。'],
    [drill('n3-d-0365'), '用「ます」形＋「さえすれば」，不說「だけあれば」。'],
    [drill('n3-d-0384'), '「ます」形＋「ながら」可表示『雖然…卻』。'],
  ]
  await session(page, 'practice/N3/grammar/1', wanted.map(([why]) => why))
  for (const [, text] of wanted) {
    expect(await answered(page)).toContain(text)
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
})

test('a text like that that gets through is shown without the code', async ({ page }) => {
  await start(page, { showBoth: true })
  const broken = { en: 'Yamada starts from {二階|にかい}.', zhHant: '山田先去{二階|にかい}，那裡是「{旅行|りょこう}」書。' }
  await session(page, 'practice/N3/grammar/1', [broken])
  const text = await answered(page)
  expect(text).toContain('山田先去二階，那裡是「旅行」書。')
  expect(text).toContain('Yamada starts from 二階.')
})

for (const lang of ['zh-Hant', 'en'] as const)
  test(`no code in lessons, exercises and tests, before and after an answer and under 「更多」 (${lang})`, async ({ page }) => {
    await start(page, { lang, showBoth: true })
    for (const route of ['practice/N5/vocab/8', 'practice/N3/grammar/6', 'practice/N2/kanji/3', 'practice/N1/grammar/4']) {
      await page.goto('about:blank')
      await page.goto(`./#/${route}`)
      await expect(question(page)).toBeVisible()
      for (let i = 0; i < 5; i++) {
        expect(await code(page), route).toBe(false)
        await answered(page)
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
    }
    await page.goto('about:blank')
    for (const route of ['level/N3/grammar/6', 'level/N5/vocab/8', 'topic/particles', 'conjugation', 'guide/N3', 'search?q=二階']) {
      await page.goto(`./#/${route}`)
      await expect(page.locator('main h1, main h2').first()).toBeVisible()
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
      expect(await code(page), route).toBe(false)
    }
  })

test('the watch in every test notices code', async ({ browser }) => {
  const context = await browser.newContext()
  const seen: string[] = []
  await watchForCode(context, seen)
  const page = await context.newPage()
  await page.goto('./#/about')
  await expect(page.locator('main h1')).toBeVisible()
  expect(seen).toEqual([])
  await page.evaluate(() => {
    const p = document.createElement('p')
    p.innerHTML = '先去<b>{二階|にかい}</b>'
    document.querySelector('main')!.append(p)
    p.setAttribute('aria-label', '{本|ほん}')
  })
  await expect.poll(() => new Set(seen)).toEqual(new Set(['{二階|にかい}', 'aria-label: {本|ほん}']))
  await context.close()
})
