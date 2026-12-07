/** Shared helpers for the review scripts: variants, seeded storage, waiting, screenshots. */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContext, Page } from '@playwright/test'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const OUT = join(ROOT, 'scripts', 'review', 'out')
export const BASE = process.env.REVIEW_BASE ?? 'http://localhost:4319/jlpt-study/'

export type Lang = 'en' | 'zh-Hant'
export type Theme = 'light' | 'dark'
export interface Variant {
  lang: Lang
  theme: Theme
  width: 375 | 768 | 1280
  height: number
  name: string
}

export const HEIGHTS: Record<number, number> = { 375: 812, 768: 1024, 1280: 800 }

export function allVariants(): Variant[] {
  const out: Variant[] = []
  for (const lang of ['zh-Hant', 'en'] as const)
    for (const theme of ['light', 'dark'] as const)
      for (const width of [375, 768, 1280] as const) out.push({ lang, theme, width, height: HEIGHTS[width], name: `${lang}-${theme}-${width}` })
  return out
}

const json = <T>(rel: string): T => JSON.parse(readFileSync(join(ROOT, rel), 'utf8')) as T

export const I18N: Record<Lang, Record<string, string>> = {
  en: json('src/i18n/en.json'),
  'zh-Hant': json('src/i18n/zh-Hant.json'),
}
export function tr(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const template = I18N[lang][key] ?? I18N.en[key] ?? key
  return vars ? template.replace(/\{(\w+)\}/g, (_, n: string) => (n in vars ? String(vars[n]) : `{${n}}`)) : template
}

export interface VocabItem {
  id: string
  lesson: number
  word: string
  reading: string
  pos: string[]
  meanings: { en: string[]; zhHant: string[] }
  verbGroup?: number
  adjType?: string
}
export const vocab = (level: string): VocabItem[] => json(`src/data/vocab/${level.toLowerCase()}.json`)
export const data = <T>(rel: string): T => json(`src/data/${rel}`)
export const meaningText = (v: VocabItem, lang: Lang): string => (lang === 'en' ? v.meanings.en.join('; ') : v.meanings.zhHant.join('；'))

// ---------- storage seeds ----------

export interface Setup {
  /** `null` shows the language picker. Defaults to the variant's language. */
  lang?: Lang | null
  settings?: Record<string, unknown>
  /** Progress to seed: a function body evaluated in the page, given `today` (local day number) and `now`. */
  progress?: 'seeded' | 'none'
  drill?: Record<string, unknown>
  /** Japanese text-to-speech voice: a fake one (default) or none. */
  voice?: 'ja' | 'none'
  /** Levels are open by default; `false` shows the lock. */
  unlockAll?: boolean
}

/** Fixed clock for seeds (Date.now only; `new Date()` stays real so "today" is today). */
export const FIXED_NOW = Date.UTC(2026, 11, 6, 2, 0, 0)

/** A seeded learner: a streak, due reviews, mistakes, a passed checkpoint and finished activities. */
export function seededProgressSource(): string {
  const n5 = vocab('N5')
  const lesson = (n: number) => n5.filter((v) => v.lesson === n).map((v) => v.id)
  const l1 = lesson(1)
  const l2 = lesson(2)
  const l3 = lesson(3)
  const l7 = lesson(7)
  const kanji = data<{ kanji: { id: string; lesson: number }[] }>('kanji/n5.json').kanji.filter((k) => k.lesson === 1).map((k) => k.id)
  const verb = n5.find((v) => v.word === '行く')!.id
  const payload = { l1, l2, l3, l7, kanji, verb }
  return `(() => {
    const d = new Date()
    const today = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000)
    const now = Date.now()
    const p = ${JSON.stringify(payload)}
    const cards = {}
    const learned = (id, due, reps) => { cards[id] = { ef: 2.5, iv: reps > 1 ? 6 : 1, reps, due, lapses: 0 } }
    p.l1.forEach((id, i) => learned(id, i < 9 ? today - 1 : today + 5, 2))
    p.l2.forEach((id, i) => learned(id, i < 4 ? today : today + 3, 1))
    p.l3.slice(0, 12).forEach((id) => learned(id, today + 2, 1))
    for (const g of ['n5-g-001', 'n5-g-002', 'n5-g-003', 'n5-g-004', 'n5-g-005', 'n5-g-006']) learned(g, g < 'n5-g-004' ? today - 2 : today + 4, 2)
    p.kanji.slice(0, 6).forEach((id, i) => learned(id, i < 2 ? today : today + 6, 2))
    cards[p.verb + '#te'] = { ef: 2.3, iv: 0, reps: 0, due: today, lapses: 1 }
    cards[p.l7[0]] = { ef: 2.3, iv: 0, reps: 0, due: today, lapses: 2 }
    const mistakes = {}
    p.l7.slice(0, 4).forEach((id, i) => { mistakes[id] = { n: i + 1, at: now - i * 60000 } })
    mistakes['n5-g-007'] = { n: 2, at: now - 300000 }
    mistakes['n5-g-012'] = { n: 1, at: now - 400000 }
    mistakes[p.verb + '#te'] = { n: 3, at: now - 500000 }
    const days = {}
    for (let i = 0; i < 5; i++) {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i, 12)
      days[x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0')] = 12 + i
    }
    const done = {
      kana: { at: now, score: 95 },
      'topic:pronunciation:N5': { at: now, score: 86 },
      'topic:particles:N5': { at: now, score: 90 },
      'guide:N5': { at: now },
      'mock:N5': { at: now, score: 71 },
      'conj:N5': { at: now, score: 80 },
      'n5-rd-001': { at: now, score: 100 },
      'n5-rd-002': { at: now, score: 50 },
      'n5-ls-001': { at: now, score: 100 },
      'n5-ls-002': { at: now, score: 0 },
    }
    const state = {
      cards, mistakes, days,
      checkpoints: { N5: { best: 86, passed: true, attempts: 2, at: now } },
      unlocked: ['N5', 'N4'],
      conj: { te: { right: 8, wrong: 2 }, nai: { right: 5, wrong: 5 }, ta: { right: 3, wrong: 0 }, group: { right: 6, wrong: 1 } },
      done,
    }
    localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state, version: 1 }))
  })()`
}

/** Runs before any page script: deterministic randomness, fixed Date.now, a fake (or absent) Japanese voice, seeded storage. */
export function initScriptSource(v: { lang: Lang; theme: Theme }, setup: Setup): string {
  const lang = setup.lang === undefined ? v.lang : setup.lang
  const settings = { state: { lang, theme: v.theme, unlockAll: setup.unlockAll ?? true, ...(setup.settings ?? {}) }, version: 1 }
  const voice = setup.voice ?? 'ja'
  return `(() => {
    window.__name = window.__name || ((f) => f)
    if (!window.__reviewInit) {
      window.__reviewInit = true
      let a = 0x9e3779b9
      Math.random = () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
      window.__resetRandom = (seed) => { a = seed >>> 0 }
      Date.now = () => ${FIXED_NOW}
      const synth = window.speechSynthesis
      if (synth) {
        const fake = { default: true, lang: 'ja-JP', localService: true, name: 'Review voice', voiceURI: 'review-ja' }
        const mode = ${JSON.stringify(voice)}
        synth.getVoices = () => (mode === 'ja' ? [fake] : [])
        window.__spoken = []
        window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.onend = null; this.onerror = null } }
        synth.speak = (u) => {
          window.__spoken.push(u.text)
          if (!window.__holdSpeech) setTimeout(() => u.onend && u.onend({}), 30)
        }
        synth.cancel = () => {}
      }
    }
    try {
      if (!sessionStorage.getItem('__seeded')) {
        sessionStorage.setItem('__seeded', '1')
        localStorage.setItem('jlpt.settings.v1', ${JSON.stringify(JSON.stringify(settings))});
        ${setup.drill ? `localStorage.setItem('jlpt.drill.v1', ${JSON.stringify(JSON.stringify({ state: setup.drill, version: 1 }))});` : ''}
        ;${setup.progress === 'seeded' ? seededProgressSource() : ''};
      }
    } catch (e) {}
  })()`
}

export async function newContext(browser: Browser, v: Variant, setup: Setup = {}, opts: { serviceWorkers?: 'allow' | 'block' } = {}): Promise<BrowserContext> {
  const mobile = v.width < 1000
  const context = await browser.newContext({
    viewport: { width: v.width, height: v.height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    locale: v.lang === 'zh-Hant' ? 'zh-TW' : 'en-US',
    colorScheme: v.theme,
    serviceWorkers: opts.serviceWorkers ?? 'block',
  })
  await context.addInitScript({ content: initScriptSource(v, setup) })
  return context
}

// ---------- waiting ----------

export interface Log {
  console: string[]
  failed: string[]
}

/** Tracks requests in flight and collects console errors / warnings and failed requests of a page. */
export class Tracker {
  private pending = new Set<unknown>()
  private last = performance.now()
  log: Log = { console: [], failed: [] }
  dialogs: string[] = []

  constructor(page: Page) {
    page.on('request', (r) => {
      this.pending.add(r)
      this.last = performance.now()
    })
    const done = (r: unknown) => {
      this.pending.delete(r)
      this.last = performance.now()
    }
    page.on('requestfinished', done)
    page.on('requestfailed', (r) => {
      done(r)
      this.log.failed.push(`${r.method()} ${r.url()} ${r.failure()?.errorText ?? ''}`)
    })
    page.on('response', (r) => {
      if (r.status() >= 400) this.log.failed.push(`${r.status()} ${r.url()}`)
    })
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') this.log.console.push(`${m.type()}: ${m.text().slice(0, 300)}`)
    })
    page.on('pageerror', (e) => this.log.console.push(`pageerror: ${String(e).slice(0, 300)}`))
    page.on('dialog', (d) => {
      this.dialogs.push(`${d.type()}: ${d.message()}`)
      void d.accept().catch(() => {})
    })
    this.last = performance.now()
  }

  take(): Log {
    const out = this.log
    this.log = { console: [], failed: [] }
    return out
  }

  async idle(page: Page, quiet = 200, timeout = 20_000): Promise<void> {
    const start = performance.now()
    for (;;) {
      if (this.pending.size === 0 && performance.now() - this.last >= quiet) return
      if (performance.now() - start > timeout) return
      await page.waitForTimeout(40)
    }
  }
}

/** Wait until the page has finished loading data and fonts and stopped changing. */
export async function settle(page: Page, tracker: Tracker): Promise<void> {
  await page.waitForFunction(() => !document.querySelector('.animate-spin') && !!document.querySelector('main'), null, { timeout: 12_000 }).catch(() => {})
  await tracker.idle(page)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          void document.fonts.ready.then(() => {
            let timer = setTimeout(done, 150)
            const obs = new MutationObserver(() => {
              clearTimeout(timer)
              timer = setTimeout(done, 150)
            })
            const cap = setTimeout(done, 2500)
            function done() {
              clearTimeout(cap)
              clearTimeout(timer)
              obs.disconnect()
              resolve()
            }
            obs.observe(document.body, { childList: true, subtree: true, characterData: true })
          })
        }),
    )
    await tracker.idle(page, 120)
    const ok = await page.evaluate(() => document.fonts.status === 'loaded' && !document.querySelector('.animate-spin'))
    if (ok) break
  }
}

export interface CaptureResult {
  pageHeight: number
  capturedHeight: number
  clippedTo4: boolean
}

/**
 * Screenshot of the whole page, at most four viewport heights tall. Tall pages are captured by
 * growing the viewport, so the sticky header and the fixed bottom bar sit where a learner sees them.
 */
export async function capture(page: Page, v: Variant, file: string, mode: 'page' | 'viewport' = 'page', scrollTo?: string): Promise<CaptureResult> {
  const frame = () => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const scroll = async () => {
    if (!scrollTo) return
    await page.evaluate((sel) => {
      const el = document.querySelector(sel)
      if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76), behavior: 'instant' })
    }, scrollTo)
    await frame()
  }
  const pageHeight = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight))
  if (mode === 'viewport' || pageHeight <= v.height + 1) {
    await scroll()
    await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' })
    return { pageHeight, capturedHeight: v.height, clippedTo4: false }
  }
  const top = scrollTo
    ? await page.evaluate((sel) => {
        const el = document.querySelector(sel)
        return el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76) : 0
      }, scrollTo)
    : 0
  const height = Math.max(v.height, Math.min(pageHeight - top, v.height * 4))
  await page.setViewportSize({ width: v.width, height })
  await frame()
  await scroll()
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' })
  await page.setViewportSize({ width: v.width, height: v.height })
  await frame()
  return { pageHeight, capturedHeight: height, clippedTo4: pageHeight - top > height }
}

export const pad = (n: number): string => String(n).padStart(3, '0')

export async function pool<T>(items: T[], jobs: number, fn: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(jobs, items.length) }, async () => {
      for (;;) {
        const i = next++
        if (i >= items.length) return
        await fn(items[i], i)
      }
    }),
  )
}

export function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const a of argv) {
    const m = /^--([\w-]+)(?:=(.*))?$/.exec(a)
    if (m) out[m[1]] = m[2] ?? 'true'
  }
  return out
}
