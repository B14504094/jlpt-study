import { useSyncExternalStore } from 'react'
import type { Speaker } from '../data/schema.ts'
import { useSettings } from '../store/settings.ts'
import { pauseAudio, playFile, recording, setRate, unlock, type Recording } from './player.ts'
import { spokenText } from './spoken.ts'
import { cast, rankVoices, voiceLabel, type Part } from './voices.ts'

/**
 * Reading aloud: the recording of a text (player.ts), or the voice of the device (Web Speech API) where there is none or
 * the network is down. Which voice of the device: voices.ts; what it is sent: spoken.ts.
 */

function synth(): SpeechSynthesis | undefined {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined
}

/** All Japanese voices, for the list in Settings, and those that can speak now, the best first. */
let all: SpeechSynthesisVoice[] = []
let usable: SpeechSynthesisVoice[] = []
/** Online voices that failed: not asked again until the network comes back. */
const failed = new Set<string>()
const listeners = new Set<() => void>()

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false
let net = online()
const same = (a: readonly SpeechSynthesisVoice[], b: readonly SpeechSynthesisVoice[]) => a.length === b.length && a.every((v, i) => v === b[i])

function refresh() {
  const voices = synth()?.getVoices() ?? []
  const nextAll = rankVoices(voices)
  const next = rankVoices(voices, { online: online(), failed })
  if (same(all, nextAll) && same(usable, next) && net === online()) return
  net = online()
  if (!same(all, nextAll)) all = nextAll
  if (!same(usable, next)) usable = next
  listeners.forEach((l) => l())
}

const s = synth()
if (s) {
  refresh()
  s.addEventListener?.('voiceschanged', refresh)
  // Some browsers fill the voice list late without firing the event.
  setTimeout(refresh, 500)
  setTimeout(refresh, 2000)
}
if (typeof window !== 'undefined') {
  window.addEventListener('offline', refresh)
  window.addEventListener('online', () => {
    failed.clear()
    refresh()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Can Japanese be heard now: a recording from the network, or the voice of the device? */
export const useCanListen = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => net || all.length > 0,
    () => false,
  )

/** True when the device itself can read Japanese aloud. */
export function useJapaneseVoice(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => all.length > 0,
    () => false,
  )
}

const NONE: SpeechSynthesisVoice[] = []

/** The Japanese voices of the device, the best first. */
export const useJapaneseVoices = (): readonly SpeechSynthesisVoice[] =>
  useSyncExternalStore(
    subscribe,
    () => all,
    () => NONE,
  )

export { voiceLabel }

/** Who speaks now: the voice chosen in Settings first (when it can be used), then the best ones. */
function parts(): Record<Speaker, Part<SpeechSynthesisVoice>> | undefined {
  // Without any voice left that should work, one that failed before is tried again.
  const ranked = usable.length > 0 ? usable : all
  const chosen = ranked.find((v) => v.voiceURI === useSettings.getState().voice)
  if (!chosen) return cast(ranked)
  const p = cast([chosen, ...ranked.filter((v) => v !== chosen)])!
  return { ...p, N: { voice: chosen, pitch: 1 } }
}

/** Chrome and Safari may collect an utterance that only the engine refers to, and then onend never fires. */
const active = new Set<SpeechSynthesisUtterance>()

/** Cancelled from outside (a word button, another page) or blocked by the browser (iOS wants a tap first). */
const STOPPED = new Set(['canceled', 'interrupted', 'not-allowed'])
/** An online voice that has said nothing by then has no network. */
const PATIENCE = 4000

/** Says one text; an online voice that fails gives way to the next one. Returns a function that gives up on it. */
function utter(markup: string, speaker: Speaker, rate: number, done: (stopped: boolean) => void): () => void {
  const engine = synth()
  const part = parts()?.[speaker]
  if (!engine || !part) {
    done(false)
    return () => {}
  }
  const { voice, pitch } = part
  const u = new SpeechSynthesisUtterance(spokenText(markup))
  u.voice = voice
  u.lang = 'ja-JP'
  u.rate = rate
  u.pitch = pitch
  let over = false
  let wait: ReturnType<typeof setTimeout> | undefined
  let next = () => {}
  const end = () => {
    over = true
    clearTimeout(wait)
    active.delete(u)
  }
  const another = () => {
    end()
    failed.add(voice.voiceURI)
    refresh()
    engine.cancel()
    next = utter(markup, speaker, rate, done)
  }
  u.onstart = () => clearTimeout(wait)
  u.onend = () => {
    if (over) return
    end()
    done(false)
  }
  u.onerror = (e) => {
    if (over) return
    if (STOPPED.has(e.error)) {
      end()
      done(true)
    } else if (!voice.localService && usable.some((v) => v !== voice)) another()
    else {
      end()
      done(false)
    }
  }
  if (!voice.localService && usable.some((v) => v.localService)) wait = setTimeout(() => !over && another(), PATIENCE)
  active.add(u)
  engine.speak(u)
  return () => {
    end()
    next()
  }
}

/** How long a recording may take to come before the voice of the device says it; without one there is more time. */
const SOON = 2500
const LATEST = 15_000

export interface Rates {
  recording: number
  device: number
}
/** `silent`: there is no recording to be had and no voice. */
type Outcome = 'said' | 'stopped' | 'silent'

/** Says one text, with its recording if there is one. Returns a function that gives up on it. */
function say(markup: string, speaker: Speaker, rates: () => Rates, recorded: boolean, done: (how: Outcome) => void): () => void {
  let settled = false
  let stop = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  const hasVoice = !!synth() && all.length > 0
  const byDevice = () => {
    if (!hasVoice) done('silent')
    else stop = utter(markup, speaker, rates().device, (stopped) => done(stopped ? 'stopped' : 'said'))
  }
  const settle = (file?: Recording) => {
    if (settled) return
    settled = true
    clearTimeout(timer)
    if (!file) byDevice()
    else stop = playFile(file, rates().recording, (how) => (how === 'broken' ? byDevice() : done(how === 'ended' ? 'said' : 'stopped')))
  }
  if (recorded) {
    timer = setTimeout(settle, hasVoice ? SOON : LATEST)
    recording(markup, speaker).then(settle, () => settle())
  } else settle()
  return () => {
    settled = true
    clearTimeout(timer)
    stop()
  }
}

/** Stops whoever speaks now, and tells them. */
let interrupt = () => {}

const WORD_RATES: Rates = { recording: 1, device: 0.9 }

export interface SpeakOptions {
  /** False for a text made up on the spot: only the voice of the device can say it. */
  recorded?: boolean
  /** Nothing can be heard: no network, and no voice on the device. */
  onSilent?: () => void
}

/** Reads a word or a sentence (with furigana: what is read is what the furigana says). */
export function speak(markup: string, { recorded = true, onSilent }: SpeakOptions = {}): void {
  stopSpeaking()
  if (recorded) unlock()
  interrupt = say(markup, 'N', () => WORD_RATES, recorded, (how) => how === 'silent' && onSilent?.())
}

export interface SpokenLine {
  /** With furigana. */
  text: string
  speaker?: Speaker
  /** Silence after the line, in milliseconds. */
  pause?: number
}

export interface SequenceOptions {
  /** Asked before each line. */
  rates: () => Rates
  /** Called as each line starts. */
  onLine?: (index: number) => void
  /** After the last line, or when it was stopped from outside. */
  onEnd?: () => void
  /** Nothing can be heard (then `onEnd` as well). */
  onSilent?: () => void
}

/** How many lines of a conversation are fetched ahead, so that there is no gap between them. */
const AHEAD = 2

/** Speak lines one after another (a listening recording). Returns a function that stops it. */
export function speakSequence(lines: readonly SpokenLine[], { rates, onLine, onEnd, onSilent }: SequenceOptions): () => void {
  stopSpeaking()
  unlock()
  let stopped = false
  let giveUp = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  const who = (i: number) => lines[i].speaker ?? 'N'
  const play = (i: number) => {
    if (stopped) return
    if (i >= lines.length) {
      onEnd?.()
      return
    }
    onLine?.(i)
    giveUp = say(lines[i].text, who(i), rates, true, (how) => {
      if (stopped) return
      if (how === 'said') {
        timer = setTimeout(() => play(i + 1), lines[i].pause ?? 500)
        return
      }
      // Ends the recording instead of running through the rest of it in silence.
      cut()
      if (how === 'silent') onSilent?.()
    })
    for (let k = i + 1; k <= i + AHEAD && k < lines.length; k++) recording(lines[k].text, who(k)).catch(() => {})
  }
  const halt = () => {
    stopped = true
    clearTimeout(timer)
    giveUp()
    pauseAudio()
  }
  const cut = () => {
    if (stopped) return
    halt()
    onEnd?.()
  }
  interrupt = cut
  play(0)
  return () => {
    if (!stopped) synth()?.cancel()
    halt()
  }
}

/** The speed of the recording that plays now. */
export { setRate }

export function stopSpeaking(): void {
  interrupt()
  interrupt = () => {}
  pauseAudio()
  synth()?.cancel()
}
