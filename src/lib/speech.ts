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
