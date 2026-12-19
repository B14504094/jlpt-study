import { useEffect, useRef, useState, type ReactNode } from 'react'
import { checkPersistence, usePersistence } from '../lib/persist.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { isJlptPractice, type TypeScope } from '../lib/jlptFormat.ts'
import { NEEDS_VOICE, SWITCHABLE, TYPE_LABEL, switchesFor } from '../lib/practiceTypes.ts'
import { downloadExport, downloadJson, parseExport } from '../lib/backup.ts'
import { reportsFile, useReports } from '../lib/reports.ts'
import { speak, useJapaneseVoice } from '../lib/speech.ts'
import { dayKey } from '../lib/srs.ts'
import { cleanDrill, useDrill, type DrillSettings } from '../store/drill.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { useStorageStatus } from '../store/safeStorage.ts'
import { pickSettings, useSettings, type FuriganaMode, type LangCode, type Theme } from '../store/settings.ts'
import { Button, Card, PageHeader, Segmented, Toggle } from '../components/ui.tsx'
import { BuildInfo } from '../components/BuildInfo.tsx'
import { OfflineCard } from '../components/OfflineCard.tsx'
import { SectionTitle } from './common.tsx'

function Row({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <div className="font-medium">{title}</div>
        {desc && <div className="text-sm text-slate-600 dark:text-slate-400">{desc}</div>}
      </div>
      {children}
    </div>
  )
}

export function SettingsPage() {
  const t = useT()
  const lang = useLang()
  const s = useSettings()
  const voice = useJapaneseVoice()
  const fileInput = useRef<HTMLInputElement>(null)
  const persistence = usePersistence((x) => x.status)
  const reports = useReports((x) => x.reports)
  useEffect(() => {
    if (persistence === 'unknown') void checkPersistence()
  }, [persistence])
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const exportFile = () => downloadExport(pickProgress(useProgress.getState()), pickSettings(useSettings.getState()), dayKey())

  const importFile = async (file: File) => {
    try {
      const parsed = parseExport(await file.text())
      if (!parsed) {
        setMessage({ ok: false, text: t('settings.import.bad') })
        return
      }
      if (!window.confirm(t('settings.import.confirm'))) return
      useProgress.getState().replace({ ...parsed.progress, unlocked: [...new Set(['N5' as const, ...parsed.progress.unlocked])] })
      // Display preferences travel with the file; the language in use on this device stays.
      if (parsed.settings) s.set({ ...parsed.settings, lang: s.lang })
      if (parsed.drill) useDrill.getState().set(cleanDrill(parsed.drill as Partial<DrillSettings>))
      // The store saves synchronously; a refused write (storage full) leaves the import in memory only.
      if (useStorageStatus.getState().failing) setMessage({ ok: false, text: t('settings.import.unsaved') })
      else setMessage({ ok: true, text: t('settings.import.ok') })
    } catch {
      // e.g. the file cannot be read, or storage refused the write
      setMessage({ ok: false, text: t('settings.import.failed') })
    }
  }

  return (
    <div>
      <PageHeader title={t('settings.title')} />

      <SectionTitle>{t('settings.language')}</SectionTitle>
      <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">
        <Row title={t('settings.language')} desc={t('settings.language.desc')}>
          <Segmented<LangCode>
            label={t('settings.language')}
            value={lang}
            onChange={(v) => s.set({ lang: v })}
            options={[
              { value: 'zh-Hant', label: t('lang.zh-Hant'), lang: 'zh-Hant' },
              { value: 'en', label: t('lang.en'), lang: 'en' },
            ]}
          />
        </Row>
        <Row title={t('settings.showBoth')} desc={t('settings.showBoth.desc')}>
          <Toggle checked={s.showBoth} onChange={(v) => s.set({ showBoth: v })} label={t('settings.showBoth')} />
        </Row>
        <Row title={t('settings.reader')} desc={t('settings.reader.desc')}>
          <Toggle checked={s.reader === 'chinese'} onChange={(v) => s.set({ reader: v ? 'chinese' : 'other' })} label={t('settings.reader')} />
        </Row>
      </Card>

      <SectionTitle>{t('settings.display')}</SectionTitle>
      <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">
        <Row
          title={t('settings.furigana')}
          desc={s.furigana === 'unlearned' ? `${t('settings.furigana.desc')} ${t('settings.furigana.unlearnedDesc')}` : t('settings.furigana.desc')}
        >
          <Segmented<FuriganaMode>
            label={t('settings.furigana')}
            value={s.furigana}
            onChange={(v) => s.set({ furigana: v })}
            options={[
              { value: 'always', label: t('settings.furigana.always') },
              { value: 'tap', label: t('settings.furigana.tap') },
              { value: 'unlearned', label: t('settings.furigana.unlearned') },
              { value: 'hidden', label: t('settings.furigana.hidden') },
            ]}
          />
        </Row>
        <Row title={t('settings.romaji')} desc={t('settings.romaji.desc')}>
          <Toggle checked={s.romaji} onChange={(v) => s.set({ romaji: v })} label={t('settings.romaji')} />
        </Row>
        <Row title={t('settings.theme')}>
          <Segmented<Theme>
            label={t('settings.theme')}
            value={s.theme}
            onChange={(v) => s.set({ theme: v })}
            options={[
              { value: 'system', label: t('settings.theme.system') },
              { value: 'light', label: t('settings.theme.light') },
              { value: 'dark', label: t('settings.theme.dark') },
            ]}
          />
        </Row>
        <Row title={t('settings.speech')} desc={t(voice ? 'settings.speech.ok' : 'settings.speech.none')}>
          {voice && (
            <Button variant="secondary" onClick={() => speak('こんにちは。日本語の勉強を始めましょう。')}>
              {t('settings.speech.test')}
            </Button>
          )}
        </Row>
      </Card>

      <SectionTitle>{t('settings.types')}</SectionTitle>
      <Card className="py-1">
        <Row title={t('quiz.scope')} desc={t('settings.scope.desc')}>
          <Segmented<TypeScope>
            label={t('quiz.scope')}
            value={s.typeScope}
            onChange={(typeScope) => s.set({ typeScope, offTypes: switchesFor(typeScope) })}
            options={[
              { value: 'jlpt', label: t('quiz.scope.jlpt') },
              { value: 'all', label: t('quiz.scope.all') },
            ]}
          />
        </Row>
        <p className="pt-1 text-sm text-slate-600 dark:text-slate-400">{t('settings.types.desc')}</p>
        {([true, false] as const).map((jlpt) => (
          <div key={String(jlpt)} data-testid={jlpt ? 'switches-jlpt' : 'switches-other'}>
            <h3 className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t(jlpt ? 'quiz.types.jlpt' : 'quiz.types.other')}</h3>
            <div className="grid sm:grid-cols-2 sm:gap-x-6">
              {SWITCHABLE.filter((k) => isJlptPractice(k) === jlpt).map((k) => (
                <Row key={k} title={t(TYPE_LABEL[k] as Key)} desc={NEEDS_VOICE.has(k) ? t('settings.types.voice') : undefined}>
                  <Toggle
                    checked={!s.offTypes.includes(k)}
                    onChange={(on) => s.set({ offTypes: on ? s.offTypes.filter((x) => x !== k) : [...s.offTypes, k] })}
                    label={t(TYPE_LABEL[k] as Key)}
                  />
                </Row>
              ))}
            </div>
          </div>
        ))}
      </Card>

      <SectionTitle>{t('settings.levels')}</SectionTitle>
      <Card className="py-1">
        <Row title={t('settings.unlockAll')} desc={t('settings.unlockAll.desc')}>
          <Toggle checked={s.unlockAll} onChange={(v) => s.set({ unlockAll: v })} label={t('settings.unlockAll')} />
        </Row>
      </Card>

      <SectionTitle>{t('settings.data')}</SectionTitle>
      <Card>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('settings.data.desc')}</p>
        {persistence !== 'unknown' && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300" data-testid="persist-status">
            {t(persistence === 'persisted' ? 'persist.status.persisted' : 'persist.status.maybe')}
          </p>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Button variant="secondary" onClick={exportFile} data-testid="export">
            {t('settings.export')}
          </Button>
          <Button variant="secondary" onClick={() => fileInput.current?.click()}>
            {t('settings.import')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!window.confirm(t('settings.reset.confirm'))) return
              useProgress.getState().reset()
              setMessage({ ok: true, text: t('settings.reset.done') })
            }}
          >
            {t('settings.reset')}
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          data-testid="import-input"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void importFile(file)
          }}
        />
        {message && (
          <p role="status" className={`mt-3 text-sm font-medium ${message.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {message.text}
          </p>
        )}
      </Card>

      <SectionTitle>{t('offline.title')}</SectionTitle>
      <Card>
        <OfflineCard />
      </Card>

      <SectionTitle>{t('settings.reports')}</SectionTitle>
      <Card>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('settings.reports.desc')}</p>
        <p className="mt-1 text-sm font-medium" data-testid="reports-count">
          {reports.length ? t('settings.reports.count', { n: reports.length }) : t('settings.reports.none')}
        </p>
        <Button
          variant="secondary"
          className="mt-3"
          disabled={!reports.length}
          data-testid="export-reports"
          onClick={() => downloadJson(reportsFile(reports), `jlpt-study-reports-${dayKey()}.json`)}
        >
          {t('settings.reports.export')}
        </Button>
      </Card>

      <SectionTitle>{t('build.title')}</SectionTitle>
      <Card>
        <BuildInfo />
      </Card>
    </div>
  )
}
