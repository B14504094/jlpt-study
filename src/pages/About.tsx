import type { ReactNode } from 'react'
import { REPO_URL } from '../config.ts'
import { availableLevels, manifest } from '../data/index.ts'
import { LEVELS } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { Card, PageHeader } from '../components/ui.tsx'
import { BuildInfo } from '../components/BuildInfo.tsx'
import { SectionTitle } from './common.tsx'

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
  ['jlpt.jp', 'https://www.jlpt.jp/'],
  ['tanos.co.uk (Jonathan Waller)', 'https://www.tanos.co.uk/jlpt/'],
  ['CC BY', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
] as const

function Para({ children }: { children: ReactNode }) {
  return <p className="leading-relaxed text-slate-700 dark:text-slate-200">{children}</p>
}

export function AboutPage() {
  const t = useT()
  const link = 'font-semibold text-indigo-600 underline underline-offset-2 dark:text-indigo-400'
  return (
    <div>
      <PageHeader title={t('about.title')} back="/" />
      <Para>{t('about.intro')}</Para>
      {availableLevels.length < LEVELS.length && (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('about.status', { levels: availableLevels.join(', ') })}</p>
      )}
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('about.version', { date: manifest.generatedAt })}</p>
      <BuildInfo className="mt-2" />

      <SectionTitle>{t('about.lists.title')}</SectionTitle>
      <Card className="space-y-2">
        <Para>{t('about.lists.body')}</Para>
        <Para>{t('about.order.body')}</Para>
      </Card>

      <SectionTitle>{t('about.sources.title')}</SectionTitle>
      <Card className="space-y-2">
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
        <Para>{t('about.sources.jlpt')}</Para>
        <Para>{t('about.sources.original')}</Para>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer" className={link} lang="en">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <SectionTitle>{t('about.licence.title')}</SectionTitle>
      <Card>
        <Para>{t('about.licence.body')}</Para>
      </Card>

      <SectionTitle>{t('about.privacy.title')}</SectionTitle>
      <Card>
        <Para>{t('about.privacy.body')}</Para>
      </Card>

      <SectionTitle>{t('about.offline.title')}</SectionTitle>
      <Card>
        <Para>{t('about.offline.body')}</Para>
      </Card>

      {REPO_URL && (
        <>
          <SectionTitle>{t('about.feedback.title')}</SectionTitle>
          <Card className="space-y-2">
            <Para>{t('about.feedback.body')}</Para>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className={link}>
              {t('about.link.repo')}
            </a>
          </Card>
        </>
      )}
    </div>
  )
}
