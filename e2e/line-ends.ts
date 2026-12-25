import type { Page } from '@playwright/test'

/**
 * Reads where the lines of Japanese on the page really end. `wrong`: ends inside a word, at a place that lib/squares.ts
 * does not allow (お|待ちください, 〜|てくれる); `seen`: how many line ends were looked at.
 */
export const lineEnds = (page: Page) =>
  page.evaluate(() => {
    const wrong: string[] = []
    let seen = 0
    const range = document.createRange()
    for (const el of document.querySelectorAll<HTMLElement>('main [lang="ja"]')) {
      if (el.parentElement!.closest('[lang="ja"]') || el.closest('.sheet, .sr-only') || !el.checkVisibility()) continue
      let text = ''
      let last: DOMRect | undefined
      let free = false
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_ALL)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n instanceof HTMLElement) {
          // A box (a blank, a control) and a line of its own are no part of a word.
          if (n.tagName === 'WBR' || !/^(inline|ruby.*)$/.test(getComputedStyle(n).display)) free = true
          continue
        }
        if (!(n instanceof Text) || n.parentElement!.closest('rt, .sr-only, .blank-box, .slot')) continue
        for (let i = 0; i < n.data.length; i++) {
          if (/\s/.test(n.data[i])) {
            free = true
            continue
          }
          range.setStart(n, i)
          range.setEnd(n, i + 1)
          const r = range.getBoundingClientRect()
          if (!r.width) continue
          // The next line is lower and starts again at the left. (Kana beside a kanji with a reading may sit a little lower.)
          if (last && r.left <= last.left && r.bottom - last.bottom > 8) {
            seen++
            // After a 〜 that stands for a word (not in 9:00〜17:00 or 月〜金), or between two letters.
            const tilde = /(?:^|[^0-9０-９月火水木金土日])[〜～]$/.test(text) && /[\p{L}（]/u.test(n.data[i])
            if (!free && (tilde || (/[\p{L}\p{N}]$/u.test(text) && /[\p{L}\p{N}]/u.test(n.data[i])))) wrong.push(`${text.slice(-6)}|${n.data.slice(i, i + 5)}`)
          }
          last = r
          text += n.data[i]
          free = false
        }
      }
    }
    return { wrong, seen }
  })

/**
 * Readings that Chrome before 159 parts from the character before them, whatever browser this is: there is no <wbr>
 * between the two, and the character may wrap.
 */
export const looseReadings = (page: Page) =>
  page.evaluate(() => {
    const loose: string[] = []
    let seen = 0
    for (const el of document.querySelectorAll<HTMLElement>('main [lang="ja"]')) {
      if (el.parentElement!.closest('[lang="ja"]') || el.closest('.sheet, .sr-only') || !el.checkVisibility()) continue
      /** The text right before, as long as nothing but inline elements begin or end after it. */
      let before: Text | undefined
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_ALL)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n instanceof Text) {
          if (n.data && !n.parentElement!.closest('rt')) before = n
        } else if (n instanceof HTMLElement) {
          if (n.tagName === 'WBR' || !/^(inline|ruby.*)$/.test(getComputedStyle(n).display)) before = undefined
          else if (n.tagName === 'RUBY' && before && !before.parentElement!.closest('ruby, .blank-box') && /[\p{L}\p{N}]$/u.test(before.data)) {
            seen++
            if (!getComputedStyle(before.parentElement!).whiteSpace.includes('nowrap')) loose.push(`${before.data.slice(-4)}|${n.firstChild!.textContent}`)
          }
        }
      }
    }
    return { loose, seen }
  })

/** Readings that are written on two lines (Safari cut ゆうびんき|ょく when a rule let them wrap). */
export const cutReadings = (page: Page) =>
  page.evaluate(() => {
    const range = document.createRange()
    const top = (t: Text, i: number) => {
      range.setStart(t, i)
      range.setEnd(t, i + 1)
      return range.getBoundingClientRect().top
    }
    return [...document.querySelectorAll('main rt')].flatMap((rt) => {
      const t = rt.firstChild
      if (!(t instanceof Text) || !rt.checkVisibility() || rt.closest('.sr-only')) return []
      return Math.abs(top(t, 0) - top(t, t.data.length - 1)) > 4 ? [t.data] : []
    })
  })

/** Opens a page of the site afresh and waits until its text does not change any more. */
export async function openFresh(page: Page, url: string) {
  // (Only the part after the # changes: without this the page before may still be there.)
  await page.goto('about:blank')
  await page.goto(url)
  await page.locator('main h1').first().waitFor({ state: 'attached' })
  await page.waitForLoadState('networkidle')
  const length = () =>
    page.evaluate(async () => {
      document.querySelectorAll('main details').forEach((d) => d.setAttribute('open', ''))
      await document.fonts.ready
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
      return document.querySelector('main')!.innerHTML.length
    })
  for (let before = -1, now = await length(), i = 0; before !== now && i < 40; i++) {
    before = now
    await new Promise((ok) => setTimeout(ok, 60))
    now = await length()
  }
}
