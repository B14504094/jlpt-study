import { useSyncExternalStore } from 'react'

/** Web Speech API helpers: find a Japanese voice and speak with it. */

function synth(): SpeechSynthesis | undefined {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined
}

export function findJapaneseVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const ja = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja'))
  return ja.find((v) => v.localService) ?? ja[0]
}

let voice: SpeechSynthesisVoice | undefined
const listeners = new Set<() => void>()

function refresh() {
  const next = findJapaneseVoice(synth()?.getVoices() ?? [])
  if (next !== voice) {
    voice = next
    listeners.forEach((l) => l())
  }
}

const s = synth()
if (s) {
  refresh()
  s.addEventListener?.('voiceschanged', refresh)
  // Some browsers fill the voice list late without firing the event.
  setTimeout(refresh, 500)
  setTimeout(refresh, 2000)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** True when the device can read Japanese aloud. */
export function useJapaneseVoice(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => voice !== undefined,
    () => false,
  )
}

export function speak(textIn: string, rate = 0.9): void {
  const engine = synth()
  if (!engine || !voice) return
  engine.cancel()
  const u = new SpeechSynthesisUtterance(textIn.replace(/[〜（）　]/g, ''))
  u.voice = voice
  u.lang = 'ja-JP'
  u.rate = rate
  engine.speak(u)
}

/** Chrome and Safari may collect an utterance that only the engine refers to, and then onend never fires. */
const active = new Set<SpeechSynthesisUtterance>()

export interface SpokenLine {
  text: string
  /** Voice pitch, 0–2 (1 = normal); used to tell speakers apart. */
  pitch?: number
  /** Silence after the line, in milliseconds. */
  pause?: number
}

/**
 * Speak lines one after another (a listening recording). `onLine` is called as each
 * line starts, `onEnd` after the last one. Returns a function that stops playback.
 */
export function speakSequence(lines: readonly SpokenLine[], rate: number, onLine?: (index: number) => void, onEnd?: () => void): () => void {
  const engine = synth()
  if (!engine || !voice) {
    onEnd?.()
    return () => {}
  }
  engine.cancel()
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const play = (i: number) => {
    if (stopped) return
    if (i >= lines.length) {
      onEnd?.()
      return
    }
    onLine?.(i)
    const u = new SpeechSynthesisUtterance(lines[i].text.replace(/[〜（）　]/g, ''))
    u.voice = voice!
    u.lang = 'ja-JP'
    u.rate = rate
    u.pitch = lines[i].pitch ?? 1
    let advanced = false
    const advance = () => {
      active.delete(u)
      if (advanced) return
      advanced = true
      timer = setTimeout(() => play(i + 1), lines[i].pause ?? 500)
    }
    u.onend = advance
    u.onerror = (e) => {
      // Cancelled from outside (a word button, another page) or blocked by the browser (iOS wants a tap first):
      // end the recording instead of running through the rest of it in silence.
      if (e.error === 'canceled' || e.error === 'interrupted' || e.error === 'not-allowed') {
        active.delete(u)
        if (!stopped) {
          stopped = true
          onEnd?.()
        }
        return
      }
      advance()
    }
    active.add(u)
    engine.speak(u)
  }
  play(0)
  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
    engine.cancel()
  }
}

export function stopSpeaking(): void {
  synth()?.cancel()
}
