import type { ReactNode } from 'react'
import { REPO_URL } from '../config.ts'
import { availableLevels, manifest } from '../data/index.ts'
import { LEVELS } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { PageHeader, Part } from '../components/ui.tsx'
import { BuildInfo } from '../components/BuildInfo.tsx'
import { BUILT_IN } from '../data/buddyPictures.ts'
import { BuddyCredits } from './BuddyCredits.tsx'

const LINKS = [
  ['Open Anki JLPT Decks', 'https://github.com/jamsinclair/open-anki-jlpt-decks'],
  ['JMdict (EDRDG)', 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project'],
  ['EDRDG licence', 'https://www.edrdg.org/edrdg/licence.html'],
  ['jmdict-simplified', 'https://github.com/scriptin/jmdict-simplified'],
  ['KANJIDIC2 (EDRDG)', 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project'],
  ['KanjiVG', 'https://kanjivg.tagaini.net/'],
  ['OpenCC', 'https://github.com/BYVoid/OpenCC'],
  ['Apache-2.0', 'https://www.apache.org/licenses/LICENSE-2.0'],
  ['kanji-data', 'https://github.com/davidluzgouveia/kanji-data'],
  ['VOICEVOX Nemo', 'https://voicevox.hiroshiba.jp/nemo/'],
  ['VOICEVOX Nemo terms', 'https://voicevox.hiroshiba.jp/nemo/term/'],
  ['UniDic (NINJAL)', 'https://clrd.ninjal.ac.jp/unidic/'],
  ['jlpt.jp', 'https://www.jlpt.jp/'],
  ['tanos.co.uk (Jonathan Waller)', 'https://www.tanos.co.uk/jlpt/'],
  ['CC BY', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
] as const

function Para({ children }: { children: ReactNode }) {
  return <p className="measure [&+&]:mt-2">{children}</p>
}

export function AboutPage() {
  const t = useT()
  const link = 'inline-flex min-h-11 items-center text-act underline underline-offset-2'
  return (
    <div>
      <PageHeader title={t('about.title')} back="/" />
      <Para>{t('about.intro')}</Para>
      {availableLevels.length < LEVELS.length && (
        <p className="mt-2 text-soft">{t('about.status', { levels: availableLevels.join(', ') })}</p>
      )}
      <p className="mt-2 text-soft">{t('about.version', { date: manifest.generatedAt })}</p>
      <BuildInfo className="mt-2" />

      <Part title={t('about.lists.title')}>
        <Para>{t('about.lists.body')}</Para>
        <Para>{t('about.order.body')}</Para>
      </Part>

      <Part title={t('about.sources.title')}>
        <Para>{t('about.sources.words')}</Para>
        <Para>{t('about.sources.jmdict')}</Para>
        <Para>{t('about.sources.jmdictVersion', { version: manifest.sources.jmdictVersion, date: manifest.sources.jmdictDate })}</Para>
        {manifest.sources.kanjidicVersion && (
          <>
            <Para>{t('about.sources.kanjidic')}</Para>
            <Para>{t('about.sources.kanjidicVersion', { version: manifest.sources.kanjidicVersion, date: manifest.sources.kanjidicDate ?? '' })}</Para>
            <Para>{t('about.sources.kanjiLevels')}</Para>
          </>
        )}
        {manifest.sources.kanjivgRelease && <Para>{t('about.sources.kanjivg', { release: manifest.sources.kanjivgRelease })}</Para>}
        <Para>{t('about.sources.opencc')}</Para>
        <Para>{t('about.sources.voices')}</Para>
        <Para>{t('about.sources.jlpt')}</Para>
        <Para>{t('about.sources.original')}</Para>
        <ul className="mt-2 flex flex-wrap gap-x-5">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer" className={link} lang="en">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </Part>

      <BuddyCredits pictures={BUILT_IN} />

      <Part title={t('about.licence.title')}>
        <Para>{t('about.licence.body')}</Para>
      </Part>

      <Part title={t('about.privacy.title')}>
        <Para>{t('about.privacy.body')}</Para>
      </Part>

      <Part title={t('about.offline.title')}>
        <Para>{t('about.offline.body')}</Para>
      </Part>

      {REPO_URL && (
        <>
          <Part title={t('about.feedback.title')}>
            <Para>{t('about.feedback.body')}</Para>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className={link}>
              {t('about.link.repo')}
            </a>
          </Part>
        </>
      )}
    </div>
  )
}
