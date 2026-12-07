/**
 * Performance and PWA checks on the production build (dist/, served by `npx vite preview --port 4319 --strictPort`).
 *
 *   npx tsx scripts/review/perf.ts bundle     < /dev/null   every asset with raw/gzip size, lazy-chunk map, precache list → out/perf/bundle.json
 *   npx tsx scripts/review/perf.ts firstload  < /dev/null   what a cold visit downloads, per route (service worker blocked) → out/perf/firstload.json
 *   npx tsx scripts/review/perf.ts offline    < /dev/null   service worker + precache, then offline navigation            → out/perf/offline.json (+ PNGs)
 *   npx tsx scripts/review/perf.ts update     < /dev/null   simulated new deployment while a practice session is open     → out/perf/update.json
 *   npx tsx scripts/review/perf.ts lighthouse < /dev/null   Lighthouse mobile (simulated throttling) on five URLs         → out/lighthouse/
 *        --seeded       second pass with the language already chosen (no first-visit dialog), cold cache
 *        --only=home    one URL only (home, level-N5, vocab-N1-1, grammar-point, kana)
 *
 * `update` rewrites one revision string in dist/sw.js for a few seconds and restores the file afterwards.
 */
import { chromium, type Browser, type Page } from '@playwright/test'
import { execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { BASE, OUT, ROOT, parseArgs } from './ui/common.ts'

const DIST = join(ROOT, 'dist')
const PERF = join(OUT, 'perf')
const LH = join(OUT, 'lighthouse')
const args = parseArgs(process.argv.slice(3))
const command = process.argv[2] ?? ''

const kb = (n: number): number => Math.round(n / 102.4) / 10
const save = (file: string, value: unknown): void => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, JSON.stringify(value, null, 1))
}

function walk(dir: string, rel = ''): string[] {
  const out: string[] = []
  for (const name of readdirSync(join(dir, rel))) {
    const r = rel ? `${rel}/${name}` : name
    if (statSync(join(dir, r)).isDirectory()) out.push(...walk(dir, r))
    else out.push(r)
  }
  return out
}

/** Minimal seed: only the settings store, nothing else is touched (no fake clock, no fake voice). */
const seedSource = (state: Record<string, unknown> | null): string =>
  state === null
    ? ''
    : `(() => { try { if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', ${JSON.stringify(JSON.stringify({ state, version: 1 }))}); } catch (e) {} })();`

// ---------------------------------------------------------------- bundle

interface ChunkInfo {
  /** Source file the chunk was built from, e.g. vocab/n1.json. */
  source: string
  module: string
  group: string
}

/** The lazy chunks of the entry script, mapped back to the JSON they hold. */
function chunkMap(): { entry: string; css: string[]; chunks: Map<string, ChunkInfo>; staticImports: string[] } {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8')
  const initial = [...html.matchAll(/(?:src|href)="\/jlpt-study\/(assets\/[^"]+)"/g)].map((m) => m[1])
  const entry = initial.find((f) => f.endsWith('.js'))!
  const src = readFileSync(join(DIST, entry), 'utf8')
  const chunks = new Map<string, ChunkInfo>()
  for (const m of src.matchAll(/"\.\/([\w-]+)\/([\w-]+)\.json":\(\)=>\w+\(\(\)=>import\(`\.\/([^`]+)`\)/g)) {
    const [, module, name, file] = m
    const group = /^n[1-5]$/.test(name) ? name.toUpperCase() : module === 'topics' ? 'topics' : name
    chunks.set(`assets/${file}`, { source: `${module}/${name}.json`, module, group })
  }
  for (const m of src.matchAll(/import\(`\.\/([^`]+)`\)/g)) {
    const file = `assets/${m[1]}`
    if (chunks.has(file)) continue
    const name = m[1].replace(/-[\w-]{8}\.js$/, '')
    chunks.set(file, { source: name.startsWith('workbox') ? 'workbox-window (service worker registration)' : `${name}.json`, module: name.startsWith('workbox') ? 'pwa' : name, group: 'shared' })
  }
  const staticImports = [...src.matchAll(/(?:from|import)\s*["'`]\.\/([^"'`]+\.js)["'`]/g)].map((m) => m[1])
  return { entry, css: initial.filter((f) => f.endsWith('.css')), chunks, staticImports }
}

function precacheList(): { url: string; revision: string | null }[] {
  const sw = readFileSync(join(DIST, 'sw.js'), 'utf8')
  return [...sw.matchAll(/\{url:"([^"]+)",revision:(null|"[^"]*")\}/g)].map((m) => ({ url: m[1], revision: m[2] === 'null' ? null : m[2].slice(1, -1) }))
}

function bundle(): void {
  const { entry, css, chunks, staticImports } = chunkMap()
  const precache = precacheList()
  const precached = new Set(precache.map((p) => p.url))
  const rows = walk(DIST).map((file) => {
    const buf = readFileSync(join(DIST, file))
    const ext = extname(file).slice(1)
    const text = /^(js|css|html|svg|json|webmanifest)$/.test(ext)
    const info = chunks.get(file)
    const role =
      file === 'index.html' || file === entry || css.includes(file)
        ? 'initial'
        : ext === 'woff2'
          ? 'font'
          : info
            ? 'lazy'
            : file === 'sw.js' || file.startsWith('workbox-')
              ? 'service worker'
              : 'static'
    return { file, ext, role, source: info?.source ?? '', module: info?.module ?? '', group: info?.group ?? '', raw: buf.length, gzip: text ? gzipSync(buf).length : buf.length, precached: precached.has(file) }
  })
  const sum = (list: typeof rows, key: 'raw' | 'gzip'): number => list.reduce((n, r) => n + r[key], 0)
  const pick = (fn: (r: (typeof rows)[number]) => boolean) => rows.filter(fn)
  const total = (list: typeof rows) => ({ files: list.length, rawKB: kb(sum(list, 'raw')), gzipKB: kb(sum(list, 'gzip')) })

  const lazy = pick((r) => r.role === 'lazy')
  const groups = [...new Set(lazy.map((r) => r.group))].sort()
  const cssText = css.map((f) => readFileSync(join(DIST, f), 'utf8')).join('')
  const fontFaces = cssText.match(/@font-face\{[^}]*\}/g) ?? []
  const fonts = pick((r) => r.role === 'font')
  const family = (f: string): string => (/noto-sans-jp/.test(f) ? 'Noto Sans JP' : /noto-sans-tc/.test(f) ? 'Noto Sans TC' : 'other')

  const pre = pick((r) => r.precached)
  const preBy = (label: string, fn: (r: (typeof rows)[number]) => boolean) => ({ label, ...total(pre.filter(fn)) })
  const result = {
    note: 'gzip sizes are zlib level 6 of the file on disk (vite preview and GitHub Pages both serve gzip); fonts are already compressed',
    totals: { all: total(rows), javascript: total(pick((r) => r.ext === 'js')), css: total(pick((r) => r.ext === 'css')), fonts: total(fonts) },
    initial: rows.filter((r) => r.role === 'initial').map((r) => ({ file: r.file, rawKB: kb(r.raw), gzipKB: kb(r.gzip) })),
    initialTotal: total(pick((r) => r.role === 'initial')),
    entryStaticImports: staticImports,
    css: {
      files: css,
      rawKB: kb(Buffer.byteLength(cssText)),
      fontFaceRules: fontFaces.length,
      fontFaceRawKB: kb(fontFaces.reduce((n, s) => n + Buffer.byteLength(s), 0)),
      fontFaceGzipKB: kb(gzipSync(Buffer.from(fontFaces.join(''))).length),
      restRawKB: kb(Buffer.byteLength(cssText) - fontFaces.reduce((n, s) => n + Buffer.byteLength(s), 0)),
    },
    lazyByGroup: groups.map((g) => ({
      group: g,
      ...total(lazy.filter((r) => r.group === g)),
      chunks: lazy
        .filter((r) => r.group === g)
        .sort((a, b) => b.raw - a.raw)
        .map((r) => ({ source: r.source, file: r.file, rawKB: kb(r.raw), gzipKB: kb(r.gzip), precached: r.precached })),
    })),
    fonts: {
      ...total(fonts),
      precached: fonts.filter((r) => r.precached).length,
      families: ['Noto Sans JP', 'Noto Sans TC', 'other'].map((f) => ({ family: f, ...total(fonts.filter((r) => family(r.file) === f)) })),
    },
    precache: {
      entries: precache.length,
      uniqueUrls: precached.size,
      listedTwice: precache.map((p) => p.url).filter((u, i, all) => all.indexOf(u) !== i),
      missingOnDisk: precache.filter((p) => !rows.some((r) => r.file === p.url)).map((p) => p.url),
      ...total(pre),
      byGroup: [
        preBy('app shell (index.html, entry JS, CSS, registration script)', (r) => r.role === 'initial' || r.module === 'pwa'),
        ...['N5', 'N4', 'N3', 'N2', 'N1'].map((l) => preBy(`${l} lesson data (all modules, incl. stroke paths)`, (r) => r.group === l)),
        preBy('topic pages', (r) => r.group === 'topics'),
        preBy('kana (strokes + notes), guide', (r) => r.role === 'lazy' && !/^N[1-5]$/.test(r.group) && r.group !== 'topics' && r.module !== 'pwa'),
        preBy('icons, manifest, favicon', (r) => r.role === 'static'),
      ],
      byModule: [...new Set(lazy.map((r) => r.module))].sort().map((m) => preBy(m, (r) => r.module === m)),
      top: [...pre].sort((a, b) => b.raw - a.raw).slice(0, 15).map((r) => ({ file: r.file, source: r.source, rawKB: kb(r.raw), gzipKB: kb(r.gzip) })),
      notPrecached: { ...total(pick((r) => !r.precached)), nonFont: pick((r) => !r.precached && r.role !== 'font').map((r) => r.file) },
    },
    assets: rows.filter((r) => r.role !== 'font').sort((a, b) => b.raw - a.raw).map((r) => ({ file: r.file, role: r.role, source: r.source, rawKB: kb(r.raw), gzipKB: kb(r.gzip), precached: r.precached })),
    fontFiles: fonts.sort((a, b) => b.raw - a.raw).map((r) => ({ file: r.file, rawKB: kb(r.raw) })),
  }
  save(join(PERF, 'bundle.json'), result)
  console.log(JSON.stringify({ totals: result.totals, initial: result.initial, css: result.css, entryStaticImports: result.entryStaticImports, lazyByGroup: result.lazyByGroup.map(({ chunks: c, ...g }) => ({ ...g, chunks: c.map((x) => `${x.source} ${x.rawKB}/${x.gzipKB}`) })), fonts: result.fonts, precache: { ...result.precache, top: result.precache.top.map((x) => `${x.source || x.file} ${x.rawKB}/${x.gzipKB}`) } }, null, 1))
}

// ---------------------------------------------------------------- first load

interface NetRow {
  url: string
  type: string
  status: number
  bytes: number
  fromCache: boolean
}

async function recordNetwork(page: Page): Promise<NetRow[]> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  const byId = new Map<string, NetRow>()
  const rows: NetRow[] = []
  cdp.on('Network.responseReceived', (e) => {
    const row: NetRow = { url: e.response.url, type: e.type, status: e.response.status, bytes: 0, fromCache: !!e.response.fromDiskCache || !!e.response.fromServiceWorker }
    byId.set(e.requestId, row)
    rows.push(row)
  })
  cdp.on('Network.loadingFinished', (e) => {
    const row = byId.get(e.requestId)
    if (row) row.bytes = e.encodedDataLength
  })
  return rows
}

async function firstLoad(browser: Browser): Promise<void> {
  const { chunks } = chunkMap()
  const routes: [string, string, Record<string, unknown> | null][] = [
    ['home, first visit (language not chosen yet)', '#/', null],
    ['home, zh-Hant', '#/', { lang: 'zh-Hant' }],
    ['home, English', '#/', { lang: 'en' }],
    ['level page N5', '#/level/N5', { lang: 'zh-Hant' }],
    ['N5 vocabulary lesson 1', '#/level/N5/vocab/1', { lang: 'zh-Hant' }],
    ['N1 vocabulary lesson 1', '#/level/N1/vocab/1', { lang: 'zh-Hant', unlockAll: true }],
    ['grammar point n5-g-010', '#/grammar/n5-g-010', { lang: 'zh-Hant' }],
    ['kanji page n1-k-010', '#/kanji/n1-k-010', { lang: 'zh-Hant', unlockAll: true }],
    ['kana chart', '#/kana', { lang: 'zh-Hant' }],
    ['topic: particles (N5)', '#/topic/particles?level=N5', { lang: 'zh-Hant' }],
    ['test guide N5', '#/guide/N5', { lang: 'zh-Hant' }],
    ['search for 食', `#/search?q=${encodeURIComponent('食')}`, { lang: 'zh-Hant' }],
    ['review', '#/review', { lang: 'zh-Hant' }],
    ['mistakes', '#/mistakes', { lang: 'zh-Hant' }],
    ['settings', '#/settings', { lang: 'zh-Hant' }],
  ]
  const out = []
  for (const [name, route, state] of routes) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'block' })
    const seed = seedSource(state)
    if (seed) await context.addInitScript({ content: seed })
    const page = await context.newPage()
    const rows = await recordNetwork(page)
    const t0 = Date.now()
    await page.goto(BASE + route, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => !document.querySelector('.animate-spin') && document.fonts.status === 'loaded', null, { timeout: 15_000 }).catch(() => {})
    await page.waitForTimeout(700)
    const ms = Date.now() - t0
    const kind = (r: NetRow): string => {
      const file = r.url.replace(BASE, '').split('?')[0]
      if (r.type === 'Document') return 'html'
      if (file.endsWith('.woff2')) return 'font'
      if (file.endsWith('.css')) return 'css'
      if (chunks.has(file)) return 'data'
      if (file.endsWith('.js')) return 'js'
      return 'other'
    }
    const kinds = ['html', 'js', 'css', 'data', 'font', 'other']
    const by = Object.fromEntries(kinds.map((k) => [k, { n: rows.filter((r) => kind(r) === k).length, kb: kb(rows.filter((r) => kind(r) === k).reduce((n, r) => n + r.bytes, 0)) }]))
    out.push({
      name,
      route,
      settings: state,
      requests: rows.length,
      transferKB: kb(rows.reduce((n, r) => n + r.bytes, 0)),
      loadMsLocal: ms,
      by,
      dataChunks: rows.filter((r) => kind(r) === 'data').map((r) => `${chunks.get(r.url.replace(BASE, '').split('?')[0])!.source} ${kb(r.bytes)} kB`),
      fonts: rows.filter((r) => kind(r) === 'font').map((r) => `${r.url.split('/').pop()!.replace(/-wght-normal-.*$/, '')} ${kb(r.bytes)} kB`),
      failed: rows.filter((r) => r.status >= 400).map((r) => `${r.status} ${r.url}`),
    })
    console.log(`${name}: ${rows.length} requests, ${kb(rows.reduce((n, r) => n + r.bytes, 0))} kB; data: ${out[out.length - 1].dataChunks.join(', ') || '-'}; fonts ${by.font.n} (${by.font.kb} kB)`)
    await context.close()
  }
  save(join(PERF, 'firstload.json'), { note: 'cold visit, cache disabled, service worker blocked; transfer sizes are gzip bytes on the wire (incl. headers) from vite preview', routes: out })
}

// ---------------------------------------------------------------- service worker helpers

async function cacheCounts(page: Page): Promise<Record<string, number>> {
  return page.evaluate(async () => {
    const out: Record<string, number> = {}
    for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).length
    return out
  })
}

/** Loads the app with service workers allowed and waits for the precache to fill. */
async function installed(page: Page, expected: number): Promise<{ swState: string; precacheMs: number; caches: Record<string, number>; controlled: boolean; complete: boolean; usageMB: number }> {
  const t0 = Date.now()
  await page.goto(BASE)
  const swState = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then((r) => r.active?.state ?? 'no active worker'), new Promise<string>((r) => setTimeout(() => r('not ready after 90 s'), 90_000))]))
  let counts: Record<string, number> = {}
  let complete = false
  while (Date.now() - t0 < 180_000) {
    counts = await cacheCounts(page)
    const pre = Object.entries(counts).find(([k]) => k.includes('precache'))
    if (pre && pre[1] >= expected) {
      complete = true
      break
    }
    await page.waitForTimeout(250)
  }
  const precacheMs = Date.now() - t0
  await page.waitForTimeout(500)
  const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller)
  const usageMB = await page.evaluate(async () => Math.round((((await navigator.storage.estimate()).usage ?? 0) / 1048576) * 10) / 10)
  return { swState, precacheMs, caches: await cacheCounts(page), controlled, complete, usageMB }
}

// ---------------------------------------------------------------- offline

async function offline(browser: Browser): Promise<void> {
  const shots = join(PERF, 'offline')
  mkdirSync(shots, { recursive: true })
  const expected = new Set(precacheList().map((p) => p.url)).size
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'allow' })
  await context.addInitScript({ content: seedSource({ lang: 'zh-Hant', theme: 'light', unlockAll: true }) })
  const page = await context.newPage()
  let failed: string[] = []
  let errors: string[] = []
  page.on('requestfailed', (r) => failed.push(r.url().replace(BASE, '')))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 200)}`))

  const install = await installed(page, expected)
  const firstVisitFailed = failed
  console.log('installed', JSON.stringify(install))

  const errorText = '載入失敗'
  const i18n = JSON.parse(readFileSync(join(ROOT, 'src', 'i18n', 'zh-Hant.json'), 'utf8')) as Record<string, string>
  const loadError = i18n['common.error'] ?? errorText
  const notFound = i18n['common.notFound'] ?? ''

  type Step = [name: string, route: string, selector: string, after?: (p: Page) => Promise<string | undefined>]
  const steps: Step[] = [
    ['home', '#/', '[data-testid="learn-link"]'],
    ['level page N5', '#/level/N5', '[data-testid="lesson-1"]'],
    ['level page N1', '#/level/N1', '[data-testid="lesson-1"]'],
    ['N5 vocabulary lesson 1', '#/level/N5/vocab/1', '[data-testid="practice"]'],
    ['N1 vocabulary lesson 1', '#/level/N1/vocab/1', '[data-testid="practice"]'],
    ['N5 grammar point', '#/grammar/n5-g-010', 'main h1'],
    ['N5 kanji page (stroke order)', '#/kanji/n5-k-021', '[data-testid="stroke-order"] svg path.stroke-draw'],
    ['N1 kanji page (stroke order)', '#/kanji/n1-k-010', '[data-testid="stroke-order"] svg path.stroke-draw'],
    ['kana chart', '#/kana', '[data-testid="kana-あ"]'],
    [
      'kana detail (stroke data)',
      '#/kana',
      '[data-testid="kana-あ"]',
      async (p) => {
        await p.getByTestId('kana-あ').click()
        await p.locator('[data-testid="kana-detail"] [data-testid="stroke-order"] svg path.stroke-draw').first().waitFor({ timeout: 8000 })
        return undefined
      },
    ],
    ['topic: pronunciation', '#/topic/pronunciation?level=N5', '[data-testid="pitch"]'],
    ['topic: keigo N1', '#/topic/keigo?level=N1', 'main h2'],
    ['test guide N5', '#/guide/N5', 'main h2'],
    ['reading passage', '#/reading/n5-rd-001', '[data-testid="passage"]'],
    ['listening item', '#/listening/n5-ls-001', '[data-testid="player"]'],
    [
      'practice session N5 vocab 1',
      '#/practice/N5/vocab/1',
      '[data-testid="question"]',
    ],
    [
      'mock exam N5 (start, first question)',
      '#/mock/N5',
      '[data-testid="mock-start"]',
      async (p) => {
        await p.getByTestId('mock-start').click()
        await p.locator('[data-testid="test"]').waitFor({ timeout: 8000 })
        return undefined
      },
    ],
    [
      'mock exam N1 (start, first question)',
      '#/mock/N1',
      '[data-testid="mock-start"]',
      async (p) => {
        await p.getByTestId('mock-start').click()
        await p.locator('[data-testid="test"]').waitFor({ timeout: 8000 })
        return undefined
      },
    ],
    ['checkpoint N5 start', '#/checkpoint/N5', '[data-testid="checkpoint-start"]'],
    ['placement start', '#/placement', '[data-testid="placement-start"]'],
    ['search for 食 (loads every level)', `#/search?q=${encodeURIComponent('食')}`, 'main a[href*="#/word/"], main a[href*="#/kanji/"]'],
    ['conjugation reference', '#/conjugation', '[data-testid="irregular-table"]'],
    ['review', '#/review', 'main'],
    ['settings', '#/settings', 'main [role="radiogroup"]'],
    ['about', '#/about', 'main a[href^="http"]'],
  ]

  await context.setOffline(true)
  const results = []
  // 1. plain reload of the page that is open
  failed = []
  errors = []
  const reloadOk = await page
    .reload()
    .then(() => page.locator('[data-testid="learn-link"]').waitFor({ timeout: 10_000 }))
    .then(() => true)
    .catch(() => false)
  results.push({ name: 'reload of the open page (home)', route: '#/', ok: reloadOk, failedRequests: [...failed], errors: [...errors] })

  let i = 0
  for (const [name, route, selector, after] of steps) {
    i++
    let ok = true
    let detail = ''
    // Leave the previous page first: requests it still had open are aborted and must not count for this step.
    await page.goto('about:blank')
    await page.waitForTimeout(150)
    failed = []
    errors = []
    try {
      await page.goto(BASE + route)
      await page.locator(selector).first().waitFor({ timeout: 12_000 })
      if (after) await after(page)
    } catch (e) {
      ok = false
      detail = String(e).split('\n')[0].slice(0, 200)
    }
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(300)
    const state = await page
      .evaluate(() => ({ text: (document.querySelector('main')?.textContent ?? '').length, spinner: !!document.querySelector('.animate-spin'), fonts: document.fonts.status, body: (document.body.innerText ?? '').slice(0, 120) }))
      .catch(() => ({ text: 0, spinner: false, fonts: '?', body: '(page did not load)' }))
    const main = await page.locator('main').innerText().catch(() => '')
    if (main.includes(loadError)) {
      ok = false
      detail = `"${loadError}" card shown`
    }
    if (notFound && main.includes(notFound)) {
      ok = false
      detail = '404 view'
    }
    const file = `${String(i).padStart(2, '0')}-${name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-+$/, '').toLowerCase()}.png`
    await page.screenshot({ path: join(shots, file) }).catch(() => {})
    const fontsFailed = failed.filter((f) => f.endsWith('.woff2'))
    results.push({ name, route, ok, detail, mainTextLength: state.text, spinner: state.spinner, failedRequests: failed.filter((f) => !f.endsWith('.woff2')), failedFonts: fontsFailed.length, errors: [...errors], screenshot: `perf/offline/${file}` })
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}${fontsFailed.length ? ` (fonts not available offline: ${fontsFailed.length})` : ''}${failed.length - fontsFailed.length ? ` failed: ${failed.filter((f) => !f.endsWith('.woff2')).join(', ')}` : ''}`)
  }
  const cachesAfter = await cacheCounts(page).catch(() => ({}))
  await context.close()

  // Second (online) visit: are the fonts cached by the runtime rule then?
  const context2 = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'allow' })
  await context2.addInitScript({ content: seedSource({ lang: 'zh-Hant', theme: 'light', unlockAll: true }) })
  const p2 = await context2.newPage()
  const first = await installed(p2, expected)
  await p2.reload({ waitUntil: 'networkidle' })
  await p2.waitForTimeout(1500)
  const afterSecondLoad = await cacheCounts(p2)
  let fontFails = 0
  p2.on('requestfailed', (r) => {
    if (r.url().endsWith('.woff2')) fontFails++
  })
  await context2.setOffline(true)
  await p2.reload().catch(() => {})
  await p2.waitForTimeout(1500)
  const fontsOfflineAfterSecondVisit = { failedFontRequests: fontFails, fontsStatus: await p2.evaluate(() => document.fonts.status).catch(() => '?') }
  await context2.close()

  const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'))
  const sw = readFileSync(join(DIST, 'sw.js'), 'utf8')
  const entry = readFileSync(join(DIST, chunkMap().entry), 'utf8')
  save(join(PERF, 'offline.json'), {
    note: 'fresh profile, 375 px, zh-Hant; first visit online until the precache is complete, then context.setOffline(true); every route is loaded as a full navigation (about:blank in between)',
    precacheEntriesExpected: expected,
    install,
    firstVisitFailedRequests: firstVisitFailed,
    offline: results,
    cachesAfterOfflineRun: cachesAfter,
    fonts: { cachesAfterFirstVisit: first.caches, cachesAfterSecondOnlineLoad: afterSecondLoad, offlineAfterSecondVisit: fontsOfflineAfterSecondVisit },
    manifest,
    manifestChecks: {
      name: !!manifest.name,
      shortName: !!manifest.short_name,
      startUrl: manifest.start_url,
      scope: manifest.scope,
      startUrlUnderBase: manifest.start_url === '/jlpt-study/',
      scopeUnderBase: manifest.scope === '/jlpt-study/',
      display: manifest.display,
      themeColor: manifest.theme_color,
      backgroundColor: manifest.background_color,
      lang: manifest.lang,
      icons: (manifest.icons as { src: string; sizes: string; purpose?: string }[]).map((ic) => ({ ...ic, exists: existsSync(join(DIST, ic.src)), bytes: existsSync(join(DIST, ic.src)) ? statSync(join(DIST, ic.src)).size : 0 })),
      has192: manifest.icons.some((ic: { sizes: string }) => ic.sizes === '192x192'),
      has512: manifest.icons.some((ic: { sizes: string }) => ic.sizes === '512x512'),
      hasMaskable: manifest.icons.some((ic: { purpose?: string }) => (ic.purpose ?? '').includes('maskable')),
      manifestLinkInHtml: /rel="manifest"/.test(readFileSync(join(DIST, 'index.html'), 'utf8')),
      appleTouchIcon: existsSync(join(DIST, 'apple-touch-icon.png')),
    },
    updateFlow: {
      skipWaiting: /self\.skipWaiting\(\)/.test(sw),
      clientsClaim: /clientsClaim\(\)/.test(sw),
      cleanupOutdatedCaches: /cleanupOutdatedCaches\(\)/.test(sw),
      navigateFallback: /NavigationRoute/.test(sw),
      pageReloadsWhenNewWorkerActivates: /addEventListener\(`activated`,\w+=>\{\(\w+\.isUpdate\|\|\w+\.isExternal\)&&\(\w+\?\w+\(\):window\.location\.reload\(\)\)\}\)/.test(entry),
      registration: "registerSW({ immediate: true }) in src/main.tsx, registerType 'autoUpdate' in vite.config.ts",
    },
  })
}

// ---------------------------------------------------------------- update flow

async function update(browser: Browser): Promise<void> {
  const expected = new Set(precacheList().map((p) => p.url)).size
  const swFile = join(DIST, 'sw.js')
  const original = readFileSync(swFile, 'utf8')
  type Scenario = [name: string, open: (page: Page) => Promise<void>]
  const scenarios: Scenario[] = [
    [
      'practice session (N5 vocabulary 7), two questions answered',
      async (page) => {
        await page.evaluate(() => (location.hash = '/practice/N5/vocab/7'))
        await page.locator('[data-testid="question"]').waitFor({ timeout: 15_000 })
        for (let n = 0; n < 2; n++) {
          const kind = await page.locator('[data-testid="question"]').getAttribute('data-kind')
          if (kind !== 'mc') break
          await page.locator('[data-testid="option-0"]').click()
          await page.locator('[data-testid="next"]').click()
          await page.waitForTimeout(200)
        }
      },
    ],
    [
      'checkpoint test N5 in progress, five questions answered',
      async (page) => {
        await page.evaluate(() => (location.hash = '/checkpoint/N5'))
        await page.locator('[data-testid="checkpoint-start"]').click()
        const numbers = page.locator('[data-testid="test"] button[aria-current]')
        await numbers.first().waitFor({ timeout: 15_000 })
        for (let i = 0; i < 5; i++) {
          await numbers.nth(i).click()
          await page.locator('[data-testid="option-1"]').click()
        }
      },
    ],
    [
      'mock exam N5 in progress, five questions answered',
      async (page) => {
        await page.evaluate(() => (location.hash = '/mock/N5'))
        await page.locator('[data-testid="mock-start"]').click()
        const numbers = page.locator('[data-testid="test"] button[aria-current]')
        await numbers.first().waitFor({ timeout: 15_000 })
        for (let i = 0; i < 5; i++) {
          await numbers.nth(i).click()
          await page.locator('[data-testid="option-1"]').click()
        }
      },
    ],
  ]
  const results: Record<string, unknown>[] = []
  let n = 0
  for (const [name, open] of scenarios) {
    n++
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'allow' })
    await context.addInitScript({ content: seedSource({ lang: 'zh-Hant', theme: 'light', unlockAll: true }) })
    const page = await context.newPage()
    const result: Record<string, unknown> = { scenario: name }
    try {
      result.install = await installed(page, expected)
      await open(page)
      const snapshot = async () => ({
        hash: await page.evaluate(() => location.hash),
        answered: await page.locator('[data-testid="test"] button[aria-current][data-answered="true"], [data-testid="test"] button[aria-current].bg-indigo-100').count(),
        main: (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 160),
      })
      result.before = await snapshot()
      await page.screenshot({ path: join(PERF, `update-${n}-before.png`) })
      let navigations = 0
      page.on('load', () => navigations++)
      // a "new deployment": the precache list changes (new revision for index.html)
      writeFileSync(swFile, original.replace(/\{url:"index\.html",revision:"[^"]*"\}/, `{url:"index.html",revision:"review-update-test-${n}"}`))
      const t0 = Date.now()
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()))
      for (let k = 0; k < 80 && navigations === 0; k++) await page.waitForTimeout(250)
      result.reloadedByItself = navigations > 0
      result.msUntilReload = navigations > 0 ? Date.now() - t0 : null
      await page.waitForTimeout(1500)
      result.after = await snapshot().catch((e) => ({ error: String(e).slice(0, 200) }))
      result.promptShown = await page.locator('[role="alert"], [role="status"], [data-testid*="update"]').count()
      await page.screenshot({ path: join(PERF, `update-${n}-after.png`) })
      // Pressing Update applies the new version (one reload) and the test resumes.
      const apply = page.locator('[data-testid="update-apply"]')
      if (await apply.count()) {
        const before = navigations
        await apply.click()
        for (let k = 0; k < 40 && navigations === before; k++) await page.waitForTimeout(250)
        await page.waitForTimeout(1500)
        result.appliedReload = navigations > before
        result.afterApply = await snapshot().catch((e) => ({ error: String(e).slice(0, 200) }))
        result.newVersionActive = await page.evaluate(async () => {
          const r = await navigator.serviceWorker.getRegistration()
          return !r?.waiting && !!r?.active
        })
      }
    } finally {
      writeFileSync(swFile, original)
      await context.close()
    }
    results.push(result)
    console.log(JSON.stringify(result, null, 1))
  }
  save(join(PERF, 'update.json'), {
    note: 'dist/sw.js was changed (new revision for index.html) while the page was open, then registration.update() was called — what the browser does on the next page load after a deployment. sw.js was restored afterwards.',
    results,
  })
}

// ---------------------------------------------------------------- lighthouse

const LH_URLS: [string, string][] = [
  ['home', '#/'],
  ['level-N5', '#/level/N5'],
  ['vocab-N1-1', '#/level/N1/vocab/1'],
  ['grammar-point', '#/grammar/n5-g-010'],
  ['kana', '#/kana'],
]

interface Lhr {
  requestedUrl: string
  finalDisplayedUrl: string
  lighthouseVersion: string
  runWarnings: string[]
  categories: Record<string, { score: number | null; auditRefs: { id: string; group?: string }[] }>
  audits: Record<string, { id: string; title: string; score: number | null; scoreDisplayMode: string; displayValue?: string; numericValue?: number; details?: Record<string, unknown>; metricSavings?: Record<string, number> }>
  fullPageScreenshot?: { screenshot: { data: string } }
}

function summarise(name: string, mode: string, file: string): Record<string, unknown> {
  const lhr = JSON.parse(readFileSync(file, 'utf8')) as Lhr
  const { chunks } = chunkMap()
  const a = lhr.audits
  const num = (id: string): number | null => (a[id]?.numericValue === undefined ? null : Math.round(a[id].numericValue! * 1000) / 1000)
  const score = (id: string): number | null => (lhr.categories[id]?.score == null ? null : Math.round(lhr.categories[id].score! * 100))
  const requests = ((a['network-requests']?.details?.items as { url: string; transferSize: number; resourceSize: number; resourceType: string }[]) ?? []).filter((r) => r.url.startsWith('http'))
  const failing = (cat: string) =>
    (lhr.categories[cat]?.auditRefs ?? [])
      .map((r) => a[r.id])
      .filter((x) => x && x.score !== null && x.score < 0.9 && !['manual', 'notApplicable', 'informative'].includes(x.scoreDisplayMode))
      .map((x) => {
        const items = (x.details?.items as Record<string, unknown>[] | undefined) ?? []
        return {
          id: x.id,
          title: x.title,
          score: x.score,
          display: x.displayValue,
          savings: x.metricSavings,
          savingsMs: x.details?.overallSavingsMs,
          savingsKB: typeof x.details?.overallSavingsBytes === 'number' ? kb(x.details.overallSavingsBytes as number) : undefined,
          items: items.slice(0, 6).map((it) => {
            const node = it.node as { snippet?: string; selector?: string; nodeLabel?: string; explanation?: string } | undefined
            if (node) return { selector: node.selector, snippet: (node.snippet ?? '').slice(0, 160), label: (node.nodeLabel ?? '').slice(0, 80), why: (node.explanation ?? '').slice(0, 300) }
            const url = typeof it.url === 'string' ? it.url.replace(BASE, '') : undefined
            return { url, totalKB: typeof it.totalBytes === 'number' ? kb(it.totalBytes) : undefined, wastedKB: typeof it.wastedBytes === 'number' ? kb(it.wastedBytes) : undefined, wastedMs: it.wastedMs }
          }),
          itemCount: items.length,
        }
      })
  const lcpEl = (a['largest-contentful-paint-element']?.details?.items as { items?: { node?: { snippet?: string; nodeLabel?: string } }[] }[] | undefined)?.[0]?.items?.[0]?.node
  const shot = (a['final-screenshot']?.details?.data as string | undefined) ?? lhr.fullPageScreenshot?.screenshot?.data
  let screenshot = ''
  if (shot?.startsWith('data:image/')) {
    const ext = shot.startsWith('data:image/png') ? 'png' : shot.startsWith('data:image/webp') ? 'webp' : 'jpg'
    screenshot = `${name}.${mode}.final.${ext}`
    writeFileSync(join(LH, screenshot), Buffer.from(shot.slice(shot.indexOf(',') + 1), 'base64'))
  }
  if (lhr.fullPageScreenshot?.screenshot?.data?.startsWith('data:image/')) {
    const d = lhr.fullPageScreenshot.screenshot.data
    const ext = d.startsWith('data:image/png') ? 'png' : d.startsWith('data:image/webp') ? 'webp' : 'jpg'
    writeFileSync(join(LH, `${name}.${mode}.fullpage.${ext}`), Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'))
  }
  return {
    name,
    mode,
    requestedUrl: lhr.requestedUrl,
    finalDisplayedUrl: lhr.finalDisplayedUrl,
    lighthouse: lhr.lighthouseVersion,
    warnings: lhr.runWarnings,
    scores: { performance: score('performance'), accessibility: score('accessibility'), bestPractices: score('best-practices'), seo: score('seo') },
    metrics: { fcpMs: num('first-contentful-paint'), lcpMs: num('largest-contentful-paint'), tbtMs: num('total-blocking-time'), cls: num('cumulative-layout-shift'), speedIndexMs: num('speed-index'), ttiMs: num('interactive') },
    transfer: {
      totalKB: kb(requests.reduce((n, r) => n + (r.transferSize ?? 0), 0)),
      totalByteWeightKB: a['total-byte-weight']?.numericValue ? kb(a['total-byte-weight'].numericValue) : null,
      requests: requests.length,
      scriptsKB: kb(requests.filter((r) => r.resourceType === 'Script').reduce((n, r) => n + r.transferSize, 0)),
      cssKB: kb(requests.filter((r) => r.resourceType === 'Stylesheet').reduce((n, r) => n + r.transferSize, 0)),
      fontsKB: kb(requests.filter((r) => r.resourceType === 'Font').reduce((n, r) => n + r.transferSize, 0)),
      fonts: requests.filter((r) => r.resourceType === 'Font').length,
      dataChunks: requests.filter((r) => chunks.has(r.url.replace(BASE, ''))).map((r) => `${chunks.get(r.url.replace(BASE, ''))!.source} ${kb(r.transferSize)} kB`),
      largest: [...requests].sort((x, y) => y.transferSize - x.transferSize).slice(0, 8).map((r) => `${r.url.replace(BASE, '')} ${kb(r.transferSize)} kB`),
    },
    lcpElement: lcpEl ? { label: (lcpEl.nodeLabel ?? '').slice(0, 120), snippet: (lcpEl.snippet ?? '').slice(0, 200) } : null,
    performanceAudits: failing('performance').filter((x) => !['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index', 'interactive'].includes(x.id)),
    accessibilityFailures: failing('accessibility'),
    bestPracticesFailures: failing('best-practices'),
    seoFailures: failing('seo'),
    screenshot,
  }
}

async function waitForPort(port: number): Promise<void> {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (r.ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Chrome did not open port ${port}`)
}

async function lighthouse(): Promise<void> {
  mkdirSync(LH, { recursive: true })
  const chrome = process.env.CHROME_PATH ?? chromium.executablePath()
  const env = { ...process.env, CHROME_PATH: chrome }
  const seeded = 'seeded' in args
  const mode = seeded ? 'seeded-zh-Hant' : 'first-visit'
  const only = args.only
  const rows: Record<string, unknown>[] = []
  let n = 0
  for (const [name, route] of LH_URLS) {
    n++
    if (only && only !== name) continue
    const base = join(LH, `${name}.${mode}`)
    const common = `--output=json --output=html --output-path="${base}" --only-categories=performance,accessibility,best-practices,seo --quiet`
    console.log(`lighthouse ${mode} ${name} ${BASE}${route}`)
    if (!seeded) {
      execSync(`npx --yes lighthouse "${BASE}${route}" ${common} --chrome-flags="--headless=new"`, { cwd: ROOT, env, stdio: ['ignore', 'inherit', 'inherit'], timeout: 300_000 })
    } else {
      // Returning visitor who has chosen the language, with a cold cache: a fresh profile gets only the
      // settings entry (scripts are blocked while it is written, so nothing is cached and no worker registers).
      const profile = mkdtempSync(join(tmpdir(), 'lh-profile-'))
      const port = 9340 + n
      const child = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' })
      try {
        await waitForPort(port)
        const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
        const page = await browser.contexts()[0].newPage()
        await page.route('**/*', (r) => (r.request().resourceType() === 'document' ? r.continue() : r.abort()))
        await page.goto(BASE)
        await page.evaluate(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', unlockAll: true }, version: 1 })))
        await page.close()
        await browser.close()
        execSync(`npx --yes lighthouse "${BASE}${route}" ${common} --port=${port} --disable-storage-reset`, { cwd: ROOT, env, stdio: ['ignore', 'inherit', 'inherit'], timeout: 300_000 })
      } finally {
        child.kill()
        await new Promise((r) => setTimeout(r, 800))
        try {
          rmSync(profile, { recursive: true, force: true })
        } catch {
          /* Chrome may still hold a file for a moment */
        }
      }
    }
    const row = summarise(name, mode, `${base}.report.json`)
    rows.push(row)
    console.log(JSON.stringify({ scores: row.scores, metrics: row.metrics, transfer: (row.transfer as { totalKB: number }).totalKB, final: row.finalDisplayedUrl, lcp: row.lcpElement }))
  }
  const file = join(LH, `summary.${mode}.json`)
  const previous: Record<string, unknown>[] = only && existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>[]).filter((r) => r.name !== only) : []
  save(file, [...previous, ...rows])
}

// ---------------------------------------------------------------- main

if (command === 'bundle') bundle()
else if (command === 'lighthouse') await lighthouse()
else if (['firstload', 'offline', 'update'].includes(command)) {
  mkdirSync(PERF, { recursive: true })
  const browser = await chromium.launch()
  try {
    if (command === 'firstload') await firstLoad(browser)
    if (command === 'offline') await offline(browser)
    if (command === 'update') await update(browser)
  } finally {
    await browser.close()
  }
} else {
  console.log('usage: npx tsx scripts/review/perf.ts bundle|firstload|offline|update|lighthouse [--seeded] [--only=name] < /dev/null')
}
