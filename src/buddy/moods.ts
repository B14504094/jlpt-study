/** What a picture of the study buddy can be used for, and which one stands in when there is none for a moment. */

export const MOODS = ['hello', 'study', 'think', 'happy', 'cheer', 'comfort', 'sleep', 'celebrate', 'sticker'] as const
export type Mood = (typeof MOODS)[number]
export const isMood = (x: unknown): x is Mood => MOODS.includes(x as Mood)

/** The closest moods first. A comforting moment comes to a laughing face last: that would look like teasing. */
const CLOSEST: Record<Mood, readonly Mood[]> = {
  hello: ['happy', 'cheer', 'study', 'sticker', 'think', 'celebrate', 'comfort', 'sleep'],
  study: ['think', 'hello', 'sticker', 'happy', 'comfort', 'cheer', 'sleep', 'celebrate'],
  think: ['study', 'hello', 'comfort', 'sticker', 'sleep', 'happy', 'cheer', 'celebrate'],
  happy: ['cheer', 'hello', 'celebrate', 'sticker', 'study', 'think', 'comfort', 'sleep'],
  cheer: ['celebrate', 'happy', 'hello', 'sticker', 'study', 'think', 'comfort', 'sleep'],
  comfort: ['hello', 'study', 'think', 'sticker', 'sleep', 'happy', 'cheer', 'celebrate'],
  sleep: ['think', 'comfort', 'study', 'hello', 'sticker', 'happy', 'cheer', 'celebrate'],
  celebrate: ['cheer', 'happy', 'hello', 'sticker', 'study', 'think', 'comfort', 'sleep'],
  sticker: ['happy', 'cheer', 'celebrate', 'hello', 'study', 'think', 'sleep', 'comfort'],
}

/** The pictures for a mood, or for the closest one that has any. */
export function picturesFor<P extends { moods: readonly Mood[] }>(mood: Mood, pictures: readonly P[]): P[] {
  for (const m of [mood, ...CLOSEST[mood]]) {
    const these = pictures.filter((p) => p.moods.includes(m))
    if (these.length) return these
  }
  return []
}

/** The mood of a result: always kind. */
export const moodOfScore = (percent: number): Mood => (percent >= 90 ? 'cheer' : percent >= 60 ? 'happy' : 'comfort')

/** Which hello: from 5 to 11, to 18, to 23, and late at night. */
export type Hour = 'morning' | 'day' | 'evening' | 'night'
export const hourOf = (hour: number): Hour => (hour < 5 || hour >= 23 ? 'night' : hour < 11 ? 'morning' : hour < 18 ? 'day' : 'evening')
