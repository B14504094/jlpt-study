import { useEffect, useMemo, useRef, useState } from 'react'
import type { Level, Speaker } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { speakSequence, useJapaneseVoice, type SpokenLine } from '../lib/speech.ts'
import type { ListeningClip } from '../lib/types.ts'
import { LISTEN_RATES, useSettings } from '../store/settings.ts'
import { AheadNotes } from './Ahead.tsx'
import { PlayIcon, StopIcon } from './icons.tsx'
import { Ja } from './Ja.tsx'
import { LangText } from './Loc.tsx'
import { Button, Segmented } from './ui.tsx'

/** Voice pitch per speaker, so a man, a woman and the narrator sound different with one voice. */
const PITCH: Record<Speaker, number> = { N: 1, M: 0.75, F: 1.3, M2: 0.6, F2: 1.5 }

interface Line {
  speaker: Speaker
  ja: string
}

/**
 * Everything heard, in order: situation and question, the conversation, the question again, spoken choices.
 * In 概要理解 (summary) the test asks the question only after the talk.
 */
export function clipLines(clip: ListeningClip, options: readonly string[]): Line[] {
  const lines: Line[] = []
  if (clip.setup) lines.push({ speaker: 'N', ja: clip.setup })
  if (clip.question && clip.format !== 'summary') lines.push({ speaker: 'N', ja: clip.question })
  lines.push(...clip.script)
  if (clip.question) lines.push({ speaker: 'N', ja: clip.question })
  if (clip.spokenOptions) options.forEach((o, i) => lines.push({ speaker: 'N', ja: `${i + 1}、${o}` }))
  return lines
}

/**
 * Plays a listening item with the device's text-to-speech: adjustable speed,
 * transcript shown or hidden, and a note that the voice is synthetic.
 */
export function ListeningPlayer({
  clip,
  options,
  transcript = true,
  autoPlay = false,
}: {
  clip: ListeningClip
  /** The choices, read aloud after the recording when the format has spoken choices. */
  options: readonly string[]
  /** Offer the transcript (practice); hidden in tests. */
  transcript?: boolean
  autoPlay?: boolean
}) {
  const t = useT()
  const lang = useLang()
  const hasVoice = useJapaneseVoice()
  const rate = useSettings((s) => s.listenRate ?? '0.85')
  const setSettings = useSettings((s) => s.set)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(-1)
  const [show, setShow] = useState(false)
  const stop = useRef<() => void>(() => {})
  const lines = useMemo(() => clipLines(clip, options), [clip, options])

  const play = () => {
    stop.current()
    const spoken: SpokenLine[] = lines.map((l, i) => ({
      text: stripFurigana(l.ja),
      pitch: PITCH[l.speaker],
      // A longer pause after the narrator's question and between choices.
      pause: l.speaker === 'N' ? 900 : i === lines.length - 1 ? 0 : 450,
    }))
    setPlaying(true)
    stop.current = speakSequence(spoken, Number(rate), setCurrent, () => {
      setPlaying(false)
      setCurrent(-1)
    })
  }

  useEffect(() => {
    if (autoPlay && hasVoice) play()
    return () => stop.current()
  }, [clip.id, hasVoice]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mb-5 border-y border-line py-4" data-testid="player">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => {
            if (playing) {
              stop.current()
              setPlaying(false)
              setCurrent(-1)
            } else play()
          }}
          disabled={!hasVoice}
          data-testid="play"
        >
          {playing ? <StopIcon /> : <PlayIcon />}
          {t(playing ? 'listen.stop' : 'listen.play')}
        </Button>
        <Segmented
          label={t('listen.speed')}
          value={rate}
          onChange={(v) => setSettings({ listenRate: v })}
          options={LISTEN_RATES.map((r) => ({ value: r, label: `${r}×` }))}
        />
      </div>
      {!hasVoice && (
        <p className="mt-2 text-sm text-ink">
          <LangText lang={lang}>{t('listen.noVoice')}</LangText>
        </p>
      )}
      <p className="mt-2 text-xs text-soft">
        <LangText lang={lang}>{t('listen.device')}</LangText>
      </p>
      {transcript && (
        <div className="mt-3">
          <button
            type="button"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-act"
            onClick={() => setShow(!show)}
            aria-expanded={show}
            data-testid="transcript-toggle"
          >
            {t(show ? 'listen.hideTranscript' : 'listen.showTranscript')}
          </button>
          {show && (
            <ol className="mt-2 grid gap-1.5" data-testid="transcript">
              {lines.map((l, i) => (
                <li key={i} className={`-mx-2 flex flex-col rounded-sm px-2 py-1 sm:flex-row sm:items-baseline sm:gap-2 ${i === current ? 'bg-wash' : ''}`}>
                  <span className="shrink-0 text-xs font-semibold text-soft sm:w-16">{t(`listen.speaker.${l.speaker}` as Key)}</span>
                  <div className="min-w-0">
                    <Ja text={l.ja} className="leading-loose" />
                    <AheadNotes level={clip.id.slice(0, 2).toUpperCase() as Level} ja={l.ja} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  )
}
