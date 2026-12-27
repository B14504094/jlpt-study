import { useSyncExternalStore } from 'react'
import type { Speaker } from '../data/schema.ts'
import { useSettings } from '../store/settings.ts'
import { spokenText } from './spoken.ts'
import { cast, rankVoices, voiceLabel, type Part } from './voices.ts'

/** Reading aloud with the voices of the device (Web Speech API). Which voice: voices.ts; what it is sent: spoken.ts. */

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
const same = (a: readonly SpeechSynthesisVoice[], b: readonly SpeechSynthesisVoice[]) => a.length === b.length && a.every((v, i) => v === b[i])

function refresh() {
  const voices = synth()?.getVoices() ?? []
  const nextAll = rankVoices(voices)
  const next = rankVoices(voices, { online: online(), failed })
  if (same(all, nextAll) && same(usable, next)) return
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

/** True when the device can read Japanese aloud. */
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

/** Stops whoever speaks now, and tells them. */
let interrupt = () => {}

/** Reads a word or a sentence (with furigana: what is read is what the furigana says). */
export function speak(markup: string, rate = 0.9): void {
  stopSpeaking()
  interrupt = utter(markup, 'N', rate, () => {})
}

export interface SpokenLine {
  /** With furigana. */
  text: string
  speaker?: Speaker
  /** Silence after the line, in milliseconds. */
  pause?: number
}

/**
 * Speak lines one after another (a listening recording). `onLine` is called as each
 * line starts, `onEnd` after the last one. Returns a function that stops playback.
 */
export function speakSequence(lines: readonly SpokenLine[], rate: number, onLine?: (index: number) => void, onEnd?: () => void): () => void {
  const engine = synth()
  if (!engine || all.length === 0) {
    onEnd?.()
    return () => {}
  }
  stopSpeaking()
  let stopped = false
  let giveUp = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  const play = (i: number) => {
    if (stopped) return
    if (i >= lines.length) {
      onEnd?.()
      return
    }
    onLine?.(i)
    giveUp = utter(lines[i].text, lines[i].speaker ?? 'N', rate, (silenced) => {
      if (stopped) return
      if (silenced) {
        // End the recording instead of running through the rest of it in silence.
        cut()
      } else timer = setTimeout(() => play(i + 1), lines[i].pause ?? 500)
    })
  }
  const halt = () => {
    stopped = true
    clearTimeout(timer)
    giveUp()
  }
  const cut = () => {
    if (stopped) return
    halt()
    onEnd?.()
  }
  interrupt = cut
  play(0)
  return () => {
    if (!stopped) engine.cancel()
    halt()
  }
}

export function stopSpeaking(): void {
  interrupt()
  interrupt = () => {}
  synth()?.cancel()
}
