/**
 * Pictures of the study buddy that come with the site. Written by scripts/buddy-pictures.ts from buddy-source/ (which is not
 * in the repository), and only for pictures whose credits are complete. There are none.
 */
import type { Mood } from '../buddy/moods.ts'

export interface BuiltInPicture {
  /** In public/buddy/. */
  file: string
  moods: Mood[]
  w: number
  h: number
  artist: string
  link: string
  licence: string
  /** The picture is not as the artist made it. */
  changed: boolean
}

export const BUILT_IN: readonly BuiltInPicture[] = []
