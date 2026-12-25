import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { BuiltInPicture } from '../src/data/buddyPictures.ts'
import { translate } from '../src/i18n/index.ts'
import { BuddyCredits } from '../src/pages/BuddyCredits.tsx'

const picture = (more: Partial<BuiltInPicture> = {}): BuiltInPicture => ({ file: 'hello-1.webp', moods: ['hello'], artist: 'Somebody', link: 'https://example.com/1', licence: 'CC BY-NC 3.0', changed: false, w: 200, h: 280, ...more })
const page = (...pictures: BuiltInPicture[]) => renderToStaticMarkup(createElement(BuddyCredits, { pictures }))
const ORIGINAL = 'This site features Hatsune Miku, © Crypton Future Media, Inc. 2007, licensed under CC BY-NC 3.0'
const ADAPTED = 'This site features an adaptation of Hatsune Miku, © Crypton Future Media, Inc. 2007, licensed under CC BY-NC 3.0'

describe('credits on the About page', () => {
  it('without built-in pictures: nothing at all', () => expect(page()).toBe(''))
  it('every picture has its artist, link and licence, with the notice, both links and what this site is not', () => {
    const html = page(picture(), picture({ artist: 'Someone Else', link: 'https://example.com/2', licence: 'by permission' }))
    for (const x of ['Somebody', 'https://example.com/1', 'Someone Else', 'https://example.com/2', 'by permission', 'https://creativecommons.org/licenses/by-nc/3.0/', 'https://piapro.net/license']) expect(html).toContain(x)
    // (In the language of the browser.)
    expect((['en', 'zh-Hant'] as const).some((lang) => html.includes(translate(lang, 'buddy.credits.fan')))).toBe(true)
    expect(translate('en', 'buddy.credits.fan')).toMatch(/unofficial, free, non-commercial.*not connected with Crypton/)
  })
  it('a fan-made or changed picture is an adaptation; the company’s own, unchanged, is not', () => {
    expect(page(picture())).toContain(ADAPTED)
    expect(page(picture())).not.toContain(ORIGINAL)
    expect(page(picture({ artist: 'KEI', changed: true }))).toContain(ADAPTED)
    const own = page(picture({ artist: 'KEI' }))
    expect(own).toContain(ORIGINAL)
    expect(own).not.toContain(ADAPTED)
  })
})
