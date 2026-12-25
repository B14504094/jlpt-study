import { Part } from '../components/ui.tsx'
import type { BuiltInPicture } from '../data/buddyPictures.ts'
import { useT } from '../i18n/index.ts'

const LINK = 'inline-flex min-h-11 items-center text-act underline underline-offset-2'
/** As the company drew it: by itself or by the artist of the original illustration. Everything else is somebody's own version. */
const original = (p: BuiltInPicture) => !p.changed && /^(crypton|kei\b)/i.test(p.artist)

/** Who made the pictures that come with the site. Nothing while there are none. */
export function BuddyCredits({ pictures }: { pictures: readonly BuiltInPicture[] }) {
  const t = useT()
  if (!pictures.length) return null
  const notice = (what: string) => (
    <p className="measure" lang="en">
      This site features {what}, © Crypton Future Media, Inc. 2007, licensed under CC BY-NC 3.0
    </p>
  )
  return (
    <Part title={t('buddy.credits')} data-testid="buddy-credits">
      {pictures.some(original) && notice('Hatsune Miku')}
      {pictures.some((p) => !original(p)) && notice('an adaptation of Hatsune Miku')}
      <p className="measure mt-2">{t('buddy.credits.fan')}</p>
      <ul className="mt-2">
        {pictures.map((p) => (
          <li key={p.file} className="flex flex-wrap items-center gap-x-2">
            <a href={p.link} target="_blank" rel="noreferrer" className={LINK}>
              {p.artist}
            </a>
            <span className="text-soft">
              {p.licence}
              {p.changed && t('quiz.sep') + t('buddy.credits.changed')}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap gap-x-5" lang="en">
        <a href="https://creativecommons.org/licenses/by-nc/3.0/" target="_blank" rel="noreferrer" className={LINK}>
          CC BY-NC 3.0
        </a>
        <a href="https://piapro.net/license" target="_blank" rel="noreferrer" className={LINK}>
          piapro.net/license
        </a>
      </p>
    </Part>
  )
}
