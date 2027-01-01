/**
 * Plays the recordings (public address: audio/, made by scripts/audio). A file is fetched when it is needed and kept from
 * then on, so what was heard once is there without a network too; it is not part of the offline copy.
 */
import type { Speaker } from '../data/schema.ts'
import { beQuiet, mayAsk, retryAfter } from './loadFile.ts'
import { packed } from 'virtual:retakes'
import { recordingFile, recordingKey, takeFinder } from './recordings.ts'

export const AUDIO_CACHE = 'jlpt-audio'
/** At 12 kB each, some 50 MB; then the oldest go. */
const KEEP = 4000

const takeOf = takeFinder(packed)
const address = (markup: string, speaker: Speaker) => new URL(`${import.meta.env.BASE_URL}audio/${recordingFile(markup, speaker, takeOf(recordingKey(markup, speaker)))}`, location.href).href

const store = async () => (typeof caches === 'undefined' ? undefined : await caches.open(AUDIO_CACHE).catch(() => undefined))

async function load(url: string): Promise<Blob> {
  const cache = await store()
  const kept = await cache?.match(url).catch(() => undefined)
  if (kept) return kept.blob()
  if (!mayAsk()) throw new Error('the site asked for a pause')
  const r = await fetch(url)
  if (r.status === 429) beQuiet(Date.now() + (retryAfter(r.headers.get('retry-after'), Date.now()) || 5000))
  // (A server that answers every address with the app's page has no recording either.)
  if (!r.ok || !/audio|octet/.test(r.headers.get('content-type') ?? '')) throw new Error(`no recording: ${r.status}`)
  void cache
    ?.put(url, r.clone())
    .then(async () => {
      if (Math.random() > 0.02) return
      const all = await cache.keys()
      await Promise.all(all.slice(0, Math.max(0, all.length - KEEP)).map((k) => cache.delete(k)))
    })
    .catch(() => {})
  return r.blob()
}

export interface Recording {
  url: string
  blob: Blob
}
/** What is on its way or was just used. */
const near = new Map<string, Promise<Recording>>()

/** Fetches a recording, or has it already: called ahead for the next lines of a conversation. */
export function recording(markup: string, speaker: Speaker): Promise<Recording> {
  const url = address(markup, speaker)
  let file = near.get(url)
  if (!file) {
    file = load(url).then((blob) => ({ url, blob }))
    near.set(url, file)
    // A failure is not kept: the next tap asks again.
    file.catch(() => near.delete(url))
    if (near.size > 24) near.delete(near.keys().next().value!)
  }
  return file
}

/** One element for everything: an iPhone lets it play later by itself once a tap has started it. */
let element: HTMLAudioElement | undefined
let ready = false
/** A few silent samples. */
const SILENCE = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA'

/** Called in the tap itself, before the file is there. */
export function unlock(): void {
  if (ready || typeof Audio === 'undefined') return
  element ??= new Audio()
  element.src = SILENCE
  element.play().then(
    () => (ready = true),
    () => {},
  )
}

/** Pauses the shared audio element immediately (for example if stopped before the recording finishes loading). */
export function pauseAudio(): void {
  element?.pause()
}

export function setRate(rate: number): void {
  if (!element) return
  // Slower or faster, but not deeper or higher.
  element.preservesPitch = true
  ;(element as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true
  element.defaultPlaybackRate = rate
  element.playbackRate = rate
}

export type Outcome = 'ended' | 'blocked' | 'broken'

/** Not every browser plays a file from memory (WebKit on Windows does not): then it is played from its address. */
let fromMemory = true

/** Plays a file to its end. `blocked`: the browser wants a tap first. Returns a function that stops it. */
export function playFile(file: Recording, rate: number, done: (how: Outcome) => void): () => void {
  if (!fromMemory) return playUrl(file.url, rate, done)
  const url = URL.createObjectURL(file.blob)
  let stop = playUrl(url, rate, (how) => {
    URL.revokeObjectURL(url)
    if (how !== 'broken') return done(how)
    stop = playUrl(file.url, rate, (again) => {
      if (again === 'ended') fromMemory = false
      done(again)
    })
  })
  return () => {
    stop()
    URL.revokeObjectURL(url)
  }
}

function playUrl(url: string, rate: number, done: (how: Outcome) => void): () => void {
  element ??= new Audio()
  const el = element
  let over = false
  const end = (how?: Outcome) => {
    if (over) return
    over = true
    el.onended = null
    el.onerror = null
    if (how !== 'ended') el.pause()
    if (how) done(how)
  }
  el.onended = () => end('ended')
  el.onerror = () => end('broken')
  el.src = url
  setRate(rate)
  el.play().then(
    () => (ready = true),
    (e: unknown) => {
      const name = (e as Error | undefined)?.name
      // (AbortError: something else plays now.)
      if (name !== 'AbortError') end(name === 'NotAllowedError' ? 'blocked' : 'broken')
    },
  )
  return () => end()
}
