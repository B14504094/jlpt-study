import type { Page } from './test.ts'
import { expect, test } from './test.ts'

/** What a word page says about な and の before a noun: content/vocab/labels.json, judged. */
const open = async (page: Page, lang: 'zh-Hant' | 'en', id: string) => {
  await page.addInitScript((l) => {
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: l, reader: l === 'en' ? 'other' : 'chinese', unlockAll: true, theme: l === 'en' ? 'dark' : 'light' }, version: 1 }))
  }, lang)
  await page.goto(`./#/word/${id}`)
  await expect(page.getByTestId('word-page')).toBeVisible()
  return page.getByTestId('word-page').locator('.word-notes')
}

for (const [lang, na, only, also, direct] of [
  ['zh-Hant', '「な」形容詞', '後面接「の」', '後面也可以接「の」', '後面直接接名詞，不加「な」：'],
  ['en', 'な-adjective', 'takes の before a noun', 'also takes の before a noun', 'goes straight before a noun, without な: '],
] as const) {
  test(`${lang}: 本当 and 永遠 take の, without a table of な forms`, async ({ page }) => {
    for (const id of ['n5-v-0608', 'n3-v-0463']) {
      const notes = await open(page, lang, id)
      await expect(notes).toContainText(only)
      await expect(notes).not.toContainText(na)
      await expect(notes).not.toContainText(also)
      await expect(page.getByTestId('conj-table')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  })

  test(`${lang}: 別 and 特別 keep な and its table, and mention の`, async ({ page }) => {
    for (const [id, form] of [['n4-v-0038', '別べつだ'], ['n4-v-0598', '特別とくべつだ']] as const) {
      const notes = await open(page, lang, id)
      await expect(notes).toContainText(na)
      await expect(notes).toContainText(also)
      await expect(page.getByTestId('conj-table')).toContainText(form)
    }
  })

  test(`${lang}: 確か is a な-adjective, 冒険 only a する verb, 同じ goes without な`, async ({ page }) => {
    await expect(await open(page, lang, 'n4-v-0252')).toContainText(na)
    await expect(page.getByTestId('conj-table')).toContainText('確たしかだ')
    const adventure = await open(page, lang, 'n3-v-1912')
    await expect(adventure).not.toContainText(na)
    await expect(adventure).not.toContainText('の')
    await expect(page.getByTestId('conj-table')).toContainText('します')
    const same = await open(page, lang, 'n5-v-0124')
    await expect(same).not.toContainText(only)
    // The note stands right after the label.
    await expect(same).toContainText(`${na} ‧ ${direct}同おなじ日ひ ‧ `)
    await expect(same.getByTestId('no-na').locator('[lang=ja]').last()).toContainText('日')
    await expect(page.getByTestId('word-page')).not.toContainText('じな')
  })
}

test('同じ on its card in the lesson says the same, on a narrow phone too; no other word does', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await open(page, 'zh-Hant', 'n5-v-0124')
  await page.goto('./#/level/N5/vocab/29')
  const note = page.getByTestId('no-na')
  await expect(note).toHaveCount(1)
  await expect(note).toContainText('後面直接接名詞，不加「な」：')
  await expect(page.locator('.word-notes', { has: note })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goto('./#/word/n4-v-0598')
  await expect(page.getByTestId('word-page')).toBeVisible()
  await expect(note).toHaveCount(0)
})
