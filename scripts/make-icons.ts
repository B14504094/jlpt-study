/**
 * Render the PNG app icons into public/ with a headless browser.
 *
 *   npm run icons        (needs `npx playwright install chromium` once)
 *
 * The PNGs are committed, so this only has to run when the icon design changes.
 */
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { ROOT } from './lib/paths.ts'

const BG = '#4338ca'

/** `inset` is the share of the canvas kept clear on each side (maskable icons need a safe zone). */
function page(size: number, radius: number, inset: number): string {
  const glyph = Math.round(size * (0.62 - inset * 1.1))
  return `<!doctype html><html lang="ja"><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${BG};display:flex;align-items:center;justify-content:center;overflow:hidden">
<span style="font:700 ${glyph}px 'Noto Sans JP','Yu Gothic','Meiryo','Hiragino Sans',sans-serif;color:#fff;line-height:1;transform:translateY(-3%)">あ</span>
</div></body></html>`
}

const icons = [
  { file: 'pwa-192.png', size: 192, radius: 42, inset: 0 },
  { file: 'pwa-512.png', size: 512, radius: 112, inset: 0 },
  // Maskable and Apple icons are full-bleed squares: the platform applies its own mask.
  { file: 'pwa-512-maskable.png', size: 512, radius: 0, inset: 0.12 },
  { file: 'apple-touch-icon.png', size: 180, radius: 0, inset: 0.04 },
]

const browser = await chromium.launch()
try {
  for (const icon of icons) {
    const tab = await browser.newPage({ viewport: { width: icon.size, height: icon.size }, deviceScaleFactor: 1 })
    await tab.setContent(page(icon.size, icon.radius, icon.inset))
    await tab.screenshot({ path: join(ROOT, 'public', icon.file), omitBackground: true })
    await tab.close()
    console.log(`public/${icon.file}`)
  }
} finally {
  await browser.close()
}
