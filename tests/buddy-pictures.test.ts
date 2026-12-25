import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { credits, csv, LARGEST, moodsOf } from '../scripts/buddy-pictures.ts'
import { BUILT_IN } from '../src/data/buddyPictures.ts'

const HEAD = 'file,artist,link,permission or licence,changed (yes/no)\n'

describe('the credits of the pictures that come with the site', () => {
  it('are read from a CSV file, also with commas and quotes in a field', () => {
    expect(csv('\uFEFFa,"b, ""c""",d\r\n\r\n1,,3\n')).toEqual([['a', 'b, "c"', 'd'], ['1', '', '3']])
  })
  it('complete: the picture is made, with the moods of its name', () => {
    const { good, problems } = credits(`${HEAD}happy+cheer-2.png,"An, Artist",https://example.com/1,CC BY-NC 3.0,Yes\n`, ['happy+cheer-2.png'])
    expect(problems).toEqual([])
    expect(good).toEqual([{ file: 'happy+cheer-2.png', moods: ['happy', 'cheer'], artist: 'An, Artist', link: 'https://example.com/1', licence: 'CC BY-NC 3.0', changed: true }])
    expect(moodsOf('photo.png')).toEqual([])
  })
  it('with anything missing the picture is left out, and the script says what', () => {
    const full = ['hello.png', 'A', 'https://example.com', 'CC0', 'no']
    const missing = ['the file', 'the artist', 'a link', 'a permission or licence', 'changed: yes or no']
    full.forEach((_, i) => {
      const row = full.map((x, k) => (k === i ? '' : x)).join(',')
      const { good, problems } = credits(HEAD + row, ['hello.png'])
      expect(good, row).toEqual([])
      expect(problems[0], row).toContain(missing[i])
    })
    expect(credits(HEAD, ['hello.png'])).toEqual({ good: [], problems: ['hello.png: not in credits.csv'] })
    expect(credits(`${HEAD}hello.png,A,example.com,CC0,no`, ['hello.png']).good).toEqual([])
  })
})

it('every built-in picture has complete credits and is at most 40 KB, and no other picture is in the site', () => {
  const files = existsSync('public/buddy') ? readdirSync('public/buddy') : []
  expect([...files].sort()).toEqual(BUILT_IN.map((p) => p.file).sort())
  for (const p of BUILT_IN) {
    expect(p.artist && p.licence && p.moods.length, p.file).toBeTruthy()
    expect(p.link, p.file).toMatch(/^https:\/\//)
    expect(typeof p.changed, p.file).toBe('boolean')
    expect(statSync(`public/buddy/${p.file}`).size, p.file).toBeLessThanOrEqual(LARGEST)
  }
  expect(readFileSync('.gitignore', 'utf8')).toMatch(/^buddy-source\/$/m)
})
