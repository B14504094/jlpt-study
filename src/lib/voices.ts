import type { Speaker } from '../data/schema.ts'

/** Which of the device's Japanese voices speaks: the most natural first, and a man and a woman where the device has both. */

export type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI' | 'localService'>

export const isJapanese = (v: Pick<Voice, 'lang'>): boolean => v.lang.replace('_', '-').toLowerCase().startsWith('ja')

const NATURAL = /natural|online|google|siri|enhanced|premium|拡張|プレミアム|neural/i
/** Apple's small synthesisers, the same for every language: understandable, but far from natural. */
const ROBOT = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i

/** Higher is better: natural and online voices, then plain ones, robots last. */
export function voiceScore(v: Voice): number {
  if (ROBOT.test(v.name)) return 0
  return 1 + (NATURAL.test(v.name) ? 4 : 0) + (/natural|premium|siri|neural|プレミアム/i.test(v.name) ? 1 : 0) + (v.localService ? 0 : 1)
}

/** The Japanese voices, the best first. Without a network only those on the device. */
export function rankVoices<V extends Voice>(voices: readonly V[], { online = true, failed = new Set<string>() }: { online?: boolean; failed?: ReadonlySet<string> } = {}): V[] {
  return voices
    .filter((v) => isJapanese(v) && (online || v.localService) && !failed.has(v.voiceURI))
    .map((v, i) => ({ v, i, s: voiceScore(v) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.v)
}

const WOMAN = /ayumi|haruka|sayaka|nanami|aoi|mayu|shiori|kyoko|o-?ren|mizuki|kazuha|tomoko|flo|grandma|sandy|shelley|-(?:htm|jab)-|google 日本語|female|女/i
const MAN = /ichiro|keita|daichi|naoki|otoya|hattori|takumi|eddy|grandpa|reed|rocko|-(?:jac|jad)-|\bmale|男/i

export const voiceGender = (v: Pick<Voice, 'name' | 'voiceURI'>): 'F' | 'M' | undefined => {
  const name = `${v.name} ${v.voiceURI}`
  return WOMAN.test(name) ? 'F' : MAN.test(name) ? 'M' : undefined
}

export interface Part<V> {
  voice: V
  /** 1 = the voice's own; never far from it, or it stops sounding like a person. */
  pitch: number
}

/** With one voice for everybody: a small difference, enough to tell two people apart. */
const ONE_VOICE: Record<Speaker, number> = { N: 1, M: 0.85, F: 1.15, M2: 0.93, F2: 1.07 }

/** The voice of each speaker of a recording. `ranked`: the best first; the first one is also the narrator. */
export function cast<V extends Voice>(ranked: readonly V[]): Record<Speaker, Part<V>> | undefined {
  const main = ranked[0]
  if (!main) return undefined
  const women = ranked.filter((v) => voiceGender(v) === 'F')
  const men = ranked.filter((v) => voiceGender(v) === 'M')
  if (women.length === 0 || men.length === 0) {
    const part = (s: Speaker) => ({ voice: main, pitch: ONE_VOICE[s] })
    return { N: part('N'), M: part('M'), F: part('F'), M2: part('M2'), F2: part('F2') }
  }
  // A voice of the narrator's own, when there are enough good ones.
  const own = ranked.filter((v) => v !== women[0] && v !== men[0] && voiceScore(v) >= voiceScore(main))
  return {
    N: { voice: own[0] ?? main, pitch: 1 },
    F: { voice: women[0], pitch: 1 },
    M: { voice: men[0], pitch: 1 },
    F2: { voice: women[1] ?? women[0], pitch: women[1] ? 1 : 1.12 },
    M2: { voice: men[1] ?? men[0], pitch: men[1] ? 1 : 0.88 },
  }
}

/** 'Microsoft Nanami Online (Natural) - Japanese (Japan)' → 'Nanami Online (Natural)'. */
export const voiceLabel = (v: Pick<Voice, 'name'>): string => v.name.replace(/^(?:Microsoft|Apple)\s+/i, '').replace(/\s+-\s+(?:Japanese|日[本語文]).*$/i, '') || v.name
