import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const URL = `http://localhost:${PORT}/jlpt-study/`

// One mobile smoke test against the production build (`npm run build` first).
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: 'zh-TW',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
