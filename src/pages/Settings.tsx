import { useEffect, useRef, useState, type ReactNode } from 'react'
import { checkPersistence, usePersistence } from '../lib/persist.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { isJlptPractice, type TypeScope } from '../lib/jlptFormat.ts'
import { NEEDS_VOICE, SWITCHABLE, TYPE_LABEL, switchesFor } from '../lib/practiceTypes.ts'
import { downloadExport, downloadJson, parseExport } from '../lib/backup.ts'
import { reportsFile, useReports } from '../lib/reports.ts'
import { speak, useJapaneseVoices, voiceLabel } from '../lib/speech.ts'
import { ROUND_SIZES, dayKey, type RoundSize } from '../lib/srs.ts'
import { useAsked } from '../store/asked.ts'
import { useOpened } from '../store/opened.ts'
import { cleanDrill, useDrill, type DrillSettings } from '../store/drill.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { useStorageStatus } from '../store/safeStorage.ts'
import { pickSettings, useSettings, DEFAULT_SETTINGS, mergeSaved, type FuriganaMode, type LangCode, type Theme } from '../store/settings.ts'
import { Button, Fold, PageHeader, Part, Segmented, Toggle } from '../components/ui.tsx'
import { BuildInfo } from '../components/BuildInfo.tsx'
import { OfflineCard } from '../components/OfflineCard.tsx'
import { useBuddy } from '../store/buddy.ts'
import { BuddySettings } from './BuddySettings.tsx'

export function Row({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="min-w-0 flex-1 basis-48">
        <div>{title}</div>
        {desc && <div className="measure text-xs text-soft">{desc}</div>}
      </div>
      {children}
    </div>
  )
}

/** Said by the chosen voice. */
const VOICE_TEST = 'こんにちは。{今日|きょう}も{日本語|にほんご}を{勉強|べんきょう}しましょう。'

/** Another progress: the stages finished in it are not news for the study buddy. */
const forgetSeen = () => useBuddy.getState().on && useBuddy.setState({ seen: {} })

export function SettingsPage() {
  const t = useT()
  const lang = useLang()
  const s = useSettings()
  const voices = useJapaneseVoices()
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
      // Display preferences travel with the file; the language and voice in use on this device stay.
      if (parsed.settings) {
        const cur = useSettings.getState()
        cur.set({ ...mergeSaved(parsed.settings, DEFAULT_SETTINGS), lang: cur.lang, voice: cur.voice })
      }
      useAsked.getState().replace(parsed.asked, parsed.texts)
      forgetSeen()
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

      <Part title={t('settings.language')}>
        <Row title={t('settings.language.row')}>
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
      </Part>

      <Part title={t('settings.display')}>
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
        <Row title={t('settings.estimate')} desc={t('settings.estimate.desc')}>
          <Toggle checked={s.estimate} onChange={(v) => s.set({ estimate: v })} label={t('settings.estimate')} />
        </Row>
        <Row title={t('settings.speech')} desc={t(voices.length > 0 ? 'settings.speech.ok' : 'settings.speech.none')}>
          {voices.length > 0 && (
            <div className="set-voice">
              <select
                aria-label={t('settings.speech')}
                data-testid="voice-list"
                className="h-11 rounded-sm border border-edge bg-sheet px-3 text-base text-ink"
                value={voices.find((v) => v.voiceURI === s.voice)?.voiceURI ?? ''}
                onChange={(e) => s.set({ voice: e.target.value || undefined })}
              >
                <option value="">{t('settings.speech.auto')}</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {voiceLabel(v)}
                  </option>
                ))}
              </select>
              <Button variant="secondary" onClick={() => speak(VOICE_TEST, { recorded: false })}>
                {t('settings.speech.test')}
              </Button>
            </div>
          )}
        </Row>
      </Part>

      <BuddySettings />

      <Part title={t('review.title')}>
        <Row title={t('settings.round')} desc={t('settings.round.desc')}>
          <Segmented<RoundSize> label={t('settings.round')} value={s.roundSize} onChange={(v) => s.set({ roundSize: v })} options={ROUND_SIZES.map((n) => ({ value: n, label: n }))} />
        </Row>
      </Part>

      <Part title={t('settings.types')}>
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
        <Fold title={t('settings.types.each')} note={t('settings.types.on', { n: SWITCHABLE.filter((k) => !s.offTypes.includes(k)).length, m: SWITCHABLE.length })} testid="type-switches">
          <p className="measure text-soft">{t('settings.types.desc')}</p>
          {([true, false] as const).map((jlpt) => (
            <div key={String(jlpt)} data-testid={jlpt ? 'switches-jlpt' : 'switches-other'}>
              <h3 className="field-label mt-4">{t(jlpt ? 'quiz.types.jlpt' : 'quiz.types.other')}</h3>
              <div className="sm:grid sm:grid-cols-2 sm:gap-x-12">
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
        </Fold>
      </Part>

      <Part title={t('settings.levels')}>
        <Row title={t('settings.unlockAll')} desc={t('settings.unlockAll.desc')}>
          <Toggle checked={s.unlockAll} onChange={(v) => s.set({ unlockAll: v })} label={t('settings.unlockAll')} />
        </Row>
      </Part>

      <Part title={t('settings.data')}>
        <p className="measure text-soft">{t('settings.data.desc')}</p>
        {persistence !== 'unknown' && (
          <p className="measure text-soft" data-testid="persist-status">
            {t(persistence === 'persisted' ? 'persist.status.persisted' : 'persist.status.maybe')}
          </p>
        )}
        <div className="actions !mt-4">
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
              useAsked.getState().replace({})
              useOpened.getState().forget()
              forgetSeen()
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
          <p role="status" className={`mt-3 text-sm font-medium ${message.ok ? 'text-act' : 'text-ink'}`}>
            {message.text}
          </p>
        )}
      </Part>

      <Part title={t('offline.title')}>
        <OfflineCard />
      </Part>

      {/* Only once a question was reported: before that there is nothing to show or to export. */}
      {reports.length > 0 && (
        <Part title={t('settings.reports')} data-testid="reports">
          <p className="measure text-soft">{t('settings.reports.desc')}</p>
          <p className="mt-1 text-sm font-medium" data-testid="reports-count">
            {t('settings.reports.count', { n: reports.length })}
          </p>
          <Button
            variant="secondary"
            className="mt-3"
            data-testid="export-reports"
            onClick={() => downloadJson(reportsFile(reports), `jlpt-study-reports-${dayKey()}.json`)}
          >
            {t('settings.reports.export')}
          </Button>
        </Part>
      )}

      <Part title={t('build.title')}>
        <BuildInfo />
      </Part>
    </div>
  )
}
