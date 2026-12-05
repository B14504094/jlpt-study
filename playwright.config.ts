import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const LOCAL = `http://localhost:${PORT}/jlpt-study/`
// Set E2E_BASE_URL to run the same test against the deployed site, e.g.
//   E2E_BASE_URL=https://b14504094.github.io/jlpt-study/ npm run e2e
const LIVE = process.env.E2E_BASE_URL

// One mobile smoke test against the production build (`npm run build` first).
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'],
    baseURL: LIVE ?? LOCAL,
    locale: 'zh-TW',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: LIVE
    ? undefined
    : {
        command: `npm run preview -- --port ${PORT} --strictPort`,
        url: LOCAL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
