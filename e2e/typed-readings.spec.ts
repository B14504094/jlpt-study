import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { expect, test, type Page } from './test.ts'

// 「輸入讀音」 in a kanji lesson showed 後 without its meaning and took only あと: ご and のち were mistakes.

type Q = { kind: string; qid: string; key?: string; itemIds: string[]; word?: string; reading?: string; accept?: string[]; others?: string[]; meaning?: { en: string; zhHant: string }; variant?: string }
type Saved = { questions: Q[]; index: number }
const start = (page: Page, settings: object = {}) =>
  page.addInitScript(
    (s) => localStorage.getItem('jlpt.settings.v1') ?? localStorage.setItem('jlpt.settings.v1', s),
    JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', unlockAll: true, ...settings }, version: 1 }),
  )
const ATO: Q = {
  kind: 'type', qid: 'ato', key: 'word:n5-v-0027', itemIds: ['n5-k-018'], word: '後', reading: 'あと', accept: ['のち'], others: ['ご', 'しり'],
  meaning: { en: 'after; later; remainder', zhHant: '之後；以後；剩下的' },
}
/** A practice session with these questions in it, as a reload finds it. */
async function sessionWith(page: Page, route: string, edit: (s: Saved) => Saved) {
  const key = `jlpt.resume:/${route}:session`
  await page.goto(`./#/${route}`)
  await expect(page.getByTestId('question')).toBeVisible()
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k) !== null, key)).toBe(true)
  const saved = JSON.parse((await page.evaluate((k) => sessionStorage.getItem(k), key))!) as Saved
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [key, JSON.stringify(edit(saved))])
  await page.reload()
  await expect(page.getByTestId('question')).toBeVisible()
}
const mistakes = (page: Page) => page.evaluate(() => Object.keys((JSON.parse(localStorage.getItem('jlpt.progress.v1') ?? '{"state":{"mistakes":{}}}') as { state: { mistakes: object } }).state.mistakes))

test('a word to type in a kanji lesson shows what it means', async ({ page }) => {
  await start(page)
  let found: Q | undefined
  for (const lesson of [2, 3, 1, 4]) {
    await sessionWith(page, `practice/N5/kanji/${lesson}`, (s) => {
      const i = s.questions.findIndex((q) => q.kind === 'type' && !q.variant && !!q.meaning)
      found = s.questions[i]
      return { ...s, index: Math.max(i, 0) }
    })
    if (found) break
  }
  expect(found, 'a typed word in the first kanji lessons').toBeTruthy()
  await expect(page.getByTestId('type-word')).toContainText(found!.meaning!.zhHant)
})

for (const [lang, words] of [['zh-Hant', zh], ['en', en]] as const)
  test(`the reading of another word with the same characters gets a second try, and no mistake (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await start(page, { lang })
    await sessionWith(page, 'practice/N5/kanji/1', (s) => ({ ...s, index: 0, questions: [ATO, { ...ATO, qid: 'ato2' }, ...s.questions] }))
    const input = page.getByTestId('reading-input')
    const note = page.getByTestId('other-reading')
    await expect(note).toBeEmpty()
    await input.pressSequentially('go')
    await expect(input).toHaveValue('ご')
    await page.getByTestId('type-check').click()
    await expect(note).toHaveText(words['q.type.other'].replace('{meaning}', lang === 'en' ? ATO.meaning!.en : ATO.meaning!.zhHant))
    await expect(input).toHaveValue('')
    await expect(input).toBeFocused()
    await expect(note).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    // Another reading of the same word is right.
    await input.pressSequentially('nochi')
    await input.press('Enter')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await expect(note).toBeEmpty()
    expect(await mistakes(page)).toEqual([])
    // The next question begins without the note; one that is no reading at all is wrong, as before.
    await page.getByTestId('next').click()
    await expect(note).toBeEmpty()
    await input.pressSequentially('mae')
    await input.press('Enter')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
  })

test('the cards of word parts: 〜沿い, 〜ごろ, 〜っぽい, and the sounds after numbers', async ({ page }) => {
  await start(page)
  for (const [id, word, reading] of [['n2-v-0065', '〜沿い', 'ぞ'], ['n5-v-0267', '〜ごろ', undefined], ['n2-v-0099', '〜っぽい', undefined]] as const) {
    await page.goto(`./#/word/${id}`)
    const entry = page.locator('main')
    await expect(entry).toContainText(word.slice(1))
    if (reading) await expect(entry.locator('rt').filter({ hasText: reading }).first()).toBeVisible()
  }
  await page.goto('./#/word/n2-v-0098')
  await expect(page.getByTestId('sound-change')).toContainText(zh['lesson.after.number'])
  await expect(page.getByTestId('sound-change').locator('rt').filter({ hasText: 'ぽ' }).first()).toBeVisible()
  await page.goto('./#/word/n3-v-1415')
  await expect(page.getByTestId('sound-change')).toContainText(zh['lesson.after.word'])
})
