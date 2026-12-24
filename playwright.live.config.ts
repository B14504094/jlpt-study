import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

// The live smoke suite: the tests tagged @live (about two dozen, covering every main page and flow), against the
// deployed site. It runs after each deploy (.github/workflows/deploy.yml) and by hand with `npm run e2e:live`.
// The full suite (`npm run e2e`) runs locally before pushing: run whole against GitHub Pages it made so many
// requests that Pages answered "Rate limit exceeded" near the end. Keep this suite light (a test here should not
// load whole levels it does not need): all its tests use one browser and its cache, one after the other (e2e/test.ts),
// and it runs once per deploy. To repeat a test, run it against a local build.
//
// E2E_BASE_URL picks another deployment; E2E_COMMIT checks that the site serves that commit.
process.env.E2E_ONE_BROWSER = '1'

export default defineConfig({
  ...base,
  grep: /@live/,
  workers: 1,
  retries: 1,
  use: { ...base.use, baseURL: process.env.E2E_BASE_URL ?? 'https://b14504094.github.io/jlpt-study/' },
  webServer: undefined,
})
