import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const LOCAL = `http://localhost:${PORT}/jlpt-study/`
// The full suite runs locally (npm run e2e) before pushing. Against the deployed site run the live smoke suite,
// the tests tagged @live: npm run e2e:live (playwright.live.config.ts). E2E_BASE_URL still runs any test there.
const LIVE = process.env.E2E_BASE_URL

// E2E_BROWSERS=all runs every test in Chromium, WebKit (iPhone Safari) and Firefox at 375 and 1280 px
// (`npx playwright install webkit firefox` once). The default is one Android phone in Chromium.
const ALL = process.env.E2E_BROWSERS === 'all'
const phone = { viewport: { width: 375, height: 812 }, hasTouch: true }
const desktop = { viewport: { width: 1280, height: 800 } }

// One mobile smoke test against the production build (`npm run build` first).
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  // Against GitHub Pages too many parallel page loads time out; 2 workers and one retry
  // make a live run pass in one go. Local runs keep the defaults.
  workers: LIVE ? 2 : undefined,
  retries: LIVE ? 1 : 0,
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'],
    baseURL: LIVE ?? LOCAL,
    locale: 'zh-TW',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: ALL
    ? [
        { name: 'chromium-375', use: { ...devices['Pixel 7'], ...phone, isMobile: true } },
        { name: 'chromium-1280', use: { ...devices['Desktop Chrome'], ...desktop } },
        // iPhone SE (3rd gen) is 375 px wide ('iPhone SE' is the 320 px first model).
        { name: 'webkit-375', use: { ...devices['iPhone SE (3rd gen)'] } },
        { name: 'webkit-1280', use: { ...devices['Desktop Safari'], ...desktop } },
        // Firefox has no mobile emulation: a 375 px window with touch.
        { name: 'firefox-375', use: { ...devices['Desktop Firefox'], ...phone } },
        { name: 'firefox-1280', use: { ...devices['Desktop Firefox'], ...desktop } },
      ]
    : [{ name: 'chromium', use: {} }],
  webServer: LIVE
    ? undefined
    : {
        // --bypass-lock: Vite allows one preview per project otherwise (review scripts may run one too).
        command: `npm run preview -- --port ${PORT} --strictPort --bypass-lock`,
        url: LOCAL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
