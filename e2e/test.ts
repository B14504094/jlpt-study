import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'

export * from '@playwright/test'

/**
 * `test` for every spec. Locally it is Playwright's own: each test has a browser context with an empty cache.
 *
 * Against the deployed site (playwright.live.config.ts sets E2E_ONE_BROWSER) that asked GitHub Pages for the whole app
 * again in each of about sixty tests, and it answered 429. There all tests use one browser profile, one after the other:
 * a file is asked for once and then comes from the browser's cache. What the site itself keeps (progress, settings,
 * offline copies) is cleared before each test, so they still do not depend on each other.
 */
const plain = process.env.E2E_ONE_BROWSER
  ? base.extend<object, { profile: string }>({
      profile: [
        // eslint-disable-next-line no-empty-pattern
        async ({}, use) => {
          const dir = await mkdtemp(join(tmpdir(), 'jlpt-e2e-'))
          await use(dir)
          await rm(dir, { recursive: true, force: true, maxRetries: 5 })
        },
        { scope: 'worker' },
      ],
      context: async (
        { playwright, browserName, profile, headless, launchOptions, baseURL, locale, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, colorScheme, serviceWorkers, ignoreHTTPSErrors, acceptDownloads, permissions, contextOptions },
        use,
      ) => {
        const context = await playwright[browserName].launchPersistentContext(profile, {
          ...launchOptions,
          ...contextOptions,
          headless,
          baseURL,
          locale,
          viewport,
          userAgent,
          deviceScaleFactor,
          isMobile,
          hasTouch,
          colorScheme,
          serviceWorkers,
          ignoreHTTPSErrors,
          acceptDownloads,
          permissions,
        })
        const page = context.pages()[0] ?? (await context.newPage())
        const cdp = await context.newCDPSession(page)
        await cdp.send('Storage.clearDataForOrigin', { origin: new URL(baseURL!).origin, storageTypes: 'cookies,local_storage,indexeddb,cache_storage,service_workers' })
        await use(context)
        await context.close()
      },
    })
  : base

/**
 * The code of furigana, {漢字|かんじ}, is for the page alone. Every page of every test is watched: whatever comes into it, now or
 * after an answer, open or folded under 「更多」, and what is read out for a picture or a button. `seen` gets each text with code.
 */
export async function watchForCode(context: BrowserContext, seen: string[]) {
  await context.exposeFunction('__furiganaCode', (text: string) => void seen.push(text))
  await context.addInitScript(() => {
    const code = /\{[^{}|]*\||\|[^{}|]*\}/
    const tell = (text: string) => void (window as unknown as { __furiganaCode: (t: string) => Promise<void> }).__furiganaCode(text.slice(0, 200)).catch(() => {})
    const read = (node: Node) => {
      const inCode = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest('script, style')
      if (inCode(node)) return
      if (node instanceof Element)
        for (const e of [node, ...node.querySelectorAll('[aria-label], [title], [placeholder], [alt]')])
          for (const a of ['aria-label', 'title', 'placeholder', 'alt']) if (code.test(e.getAttribute(a) ?? '')) tell(`${a}: ${e.getAttribute(a)}`)
      if (!node.textContent?.includes('|') && !node.textContent?.includes('{')) return
      const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      for (let n: Node | null = node instanceof Text ? node : texts.nextNode(); n; n = texts.nextNode()) if (!inCode(n) && code.test(n.textContent!)) tell(n.textContent!)
    }
    new MutationObserver((changes) => {
      for (const c of changes) {
        if (c.type === 'childList') c.addedNodes.forEach(read)
        else if (c.type === 'attributes') {
          const value = (c.target as Element).getAttribute(c.attributeName!) ?? ''
          if (code.test(value)) tell(`${c.attributeName}: ${value}`)
        } else read(c.target)
      }
    }).observe(document, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder', 'alt'] })
  })
}

export const test = plain.extend<{ noCode: void }>({
  noCode: [
    async ({ context }, use) => {
      const seen: string[] = []
      await watchForCode(context, seen)
      await use()
      expect(seen, 'the code of furigana on the page').toEqual([])
    },
    { auto: true },
  ],
})

/** As if no text had a recording: the voice of the device says it. */
export const noRecordings = (page: Page) => page.route('**/audio/**', (r) => r.fulfill({ status: 404 }))
