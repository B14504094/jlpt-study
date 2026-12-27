import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, type Page } from '@playwright/test'

export * from '@playwright/test'

/**
 * `test` for every spec. Locally it is Playwright's own: each test has a browser context with an empty cache.
 *
 * Against the deployed site (playwright.live.config.ts sets E2E_ONE_BROWSER) that asked GitHub Pages for the whole app
 * again in each of about sixty tests, and it answered 429. There all tests use one browser profile, one after the other:
 * a file is asked for once and then comes from the browser's cache. What the site itself keeps (progress, settings,
 * offline copies) is cleared before each test, so they still do not depend on each other.
 */
export const test = process.env.E2E_ONE_BROWSER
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

/** As if no text had a recording: the voice of the device says it. */
export const noRecordings = (page: Page) => page.route('**/audio/**', (r) => r.fulfill({ status: 404 }))
