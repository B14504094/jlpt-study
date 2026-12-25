/**
 * Pictures of the study buddy that come with the site.
 *
 *   npx tsx scripts/buddy-pictures.ts           looks at buddy-source/ and says what is missing
 *   npx tsx scripts/buddy-pictures.ts --write   makes public/buddy/*.webp (at most 40 KB each) and src/data/buddyPictures.ts
 *
 * The originals are in buddy-source/, which is not in the repository, with credits.csv next to them:
 *
 *   file,artist,link,permission or licence,changed (yes/no)
 *   happy+cheer-1.png,"Name of the artist",https://…,"CC BY-NC 3.0",yes
 *
 * The name of a file says when it is shown: one mood or several, as in 「我的圖片」. A picture without complete credits is
 * never made. `changed` is what the artist would say: a crop or a removed background is a change too.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isMood, type Mood } from '../src/buddy/moods.ts'
import { drawnPart, fit, type Box } from '../src/buddy/pixels.ts'
import type { BuiltInPicture } from '../src/data/buddyPictures.ts'

export const LARGEST = 40 * 1024
const SOURCE = 'buddy-source'
const OUT = 'public/buddy'
const LIST = 'src/data/buddyPictures.ts'

/** The rows of a CSV file; a field in quotes may have commas, and "" for a quote. */
export function csv(text: string): string[][] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] !== undefined ? m[1].replaceAll('""', '"') : m[2]).trim()))
}

/** `happy+cheer-2.png`: its moods. */
export const moodsOf = (file: string): Mood[] => file.replace(/\.[^.]+$/, '').replace(/-\d+$/, '').split('+').filter(isMood)

export type Credit = Omit<BuiltInPicture, 'w' | 'h'>
/** The pictures with complete credits, and what is wrong with the others. */
export function credits(text: string, files: readonly string[]): { good: Credit[]; problems: string[] } {
  const [, ...rows] = csv(text)
  const good: Credit[] = []
  const problems: string[] = []
  for (const [file = '', artist = '', link = '', licence = '', changed = ''] of rows) {
    const missing = [
      !files.includes(file) && 'the file',
      !/\.(png|jpe?g|webp)$/i.test(file) && 'a PNG, JPG or WebP file',
      !moodsOf(file).length && 'a mood in its name',
      !artist && 'the artist',
      !/^https:\/\/\S+$/.test(link) && 'a link',
      !licence && 'a permission or licence',
      !/^(yes|no)$/i.test(changed) && 'changed: yes or no',
    ].filter(Boolean)
    if (missing.length) problems.push(`${file || '(no file)'}: missing ${missing.join(', ')}`)
    else good.push({ file, moods: moodsOf(file), artist, link, licence, changed: /^yes$/i.test(changed) })
  }
  for (const f of files) if (!rows.some((r) => r[0] === f)) problems.push(`${f}: not in credits.csv`)
  return { good, problems }
}

async function main() {
  const write = process.argv.includes('--write')
  const list = join(SOURCE, 'credits.csv')
  if (!existsSync(list)) return console.log(`no ${SOURCE}/credits.csv: there are no pictures to make`)
  const { good, problems } = credits(readFileSync(list, 'utf8'), readdirSync(SOURCE).filter((f) => f !== 'credits.csv'))
  for (const p of problems) console.log(`left out  ${p}`)
  console.log(`${good.length} pictures with complete credits`)
  if (!write) return
  // (The browser of the tests makes the WebP files; nothing is asked for on the network.)
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  const page = await browser.newPage()
  rmSync(OUT, { recursive: true, force: true })
  if (good.length) mkdirSync(OUT, { recursive: true })
  const made: BuiltInPicture[] = []
  for (const c of good) {
    const type = `image/${extname(c.file).slice(1).toLowerCase().replace('jpg', 'jpeg')}`
    const src = `data:${type};base64,${readFileSync(join(SOURCE, c.file)).toString('base64')}`
    const look = await page.evaluate(async (src) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const g = canvas.getContext('2d')!
      g.drawImage(img, 0, 0)
      return { width: canvas.width, height: canvas.height, data: [...g.getImageData(0, 0, canvas.width, canvas.height).data] }
    }, src)
    const part = drawnPart({ ...look, data: new Uint8ClampedArray(look.data) })
    if (!part) throw new Error(`${c.file} is empty`)
    const encode = (size: { w: number; h: number }, quality: number) =>
      page.evaluate(
        async ({ src, part, size, quality }: { src: string; part: Box; size: { w: number; h: number }; quality: number }) => {
          const img = new Image()
          img.src = src
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = size.w
          canvas.height = size.h
          const g = canvas.getContext('2d')!
          g.imageSmoothingQuality = 'high'
          g.drawImage(img, part.x, part.y, part.w, part.h, 0, 0, size.w, size.h)
          return canvas.toDataURL('image/webp', quality).split(',')[1]
        },
        { src, part, size, quality },
      )
    const file = c.file.replace(/\.[^.]+$/, '.webp')
    let best: { bytes: Buffer; size: { w: number; h: number } } | undefined
    // (Shown at 96 px at most: 288 is enough for a sharp screen.)
    for (const longest of [288, 240, 192])
      for (const quality of [0.9, 0.8, 0.7, 0.6]) {
        if (best) break
        const size = fit(part.w, part.h, longest)
        const bytes = Buffer.from(await encode(size, quality), 'base64')
        if (bytes.length <= LARGEST) best = { bytes, size }
      }
    if (!best) throw new Error(`${c.file} does not fit in ${LARGEST / 1024} KB`)
    writeFileSync(join(OUT, file), best.bytes)
    made.push({ ...c, file, w: best.size.w, h: best.size.h })
    console.log(`${file}: ${(best.bytes.length / 1024).toFixed(1)} KB`)
  }
  await browser.close()
  const text = readFileSync(LIST, 'utf8')
  writeFileSync(LIST, text.replace(/export const BUILT_IN: readonly BuiltInPicture\[\] = \[[\s\S]*\]\s*$/, `export const BUILT_IN: readonly BuiltInPicture[] = ${JSON.stringify(made, null, 2)}\n`))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
