/** What the buddy looks like and says at a moment. */
import type { Moment, Said } from '../components/Buddy.tsx'
import { homeLevel } from '../lib/homeLevel.ts'
import { useBuddy } from '../store/buddy.ts'
import { useProgress } from '../store/progress.ts'
import { hourOf, moodOfScore, type Mood } from './moods.ts'
import { newStage } from './stages.ts'

export interface Scene {
  mood: Mood
  says?: Said
  /** It is on the screen now. */
  shown?: () => void
}

/** Rounds one after the other: with a longer pause than this between two, the learner had a break. */
export const PAUSE = 30 * 60_000
/** After so many, the buddy suggests one. */
export const ROUNDS = 3
export function nextRounds(r: { n: number; at: number }, now: number): { n: number; at: number } {
  return { n: now - r.at < PAUSE && now >= r.at && r.n < ROUNDS ? r.n + 1 : 1, at: now }
}

export async function sceneOf(moment: Moment, now = new Date()): Promise<Scene> {
  if (moment.at === 'empty') return { mood: 'sleep' }
  if (moment.at === 'answer') return { mood: moment.outcome === 'skipped' ? 'study' : moment.outcome ? 'happy' : 'think' }

  // The page saves what was finished in the same moment as it shows it: look after that.
  await new Promise((ok) => setTimeout(ok))
  const level = moment.at === 'home' ? moment.level : homeLevel(useProgress.getState())
  // (Without the level's lists it is still a good hello.)
  const stage = level && (await newStage(level).catch(() => undefined))
  const celebrate = (says: Said): Scene => ({ mood: 'celebrate', says, shown: stage?.noted })

  const finished: Said = level && stage?.all ? ['buddy.level', { level }] : ['buddy.stage']

  if (moment.at === 'home') {
    if (moment.complete || stage?.is) return celebrate(finished)
    return { mood: 'hello', says: [`buddy.hello.${hourOf(now.getHours())}`] }
  }

  let rest = false
  if (moment.practice && useBuddy.getState().lively) {
    const rounds = nextRounds(useBuddy.getState().rounds, now.getTime())
    useBuddy.setState({ rounds })
    rest = rounds.n === ROUNDS
  }
  if (moment.passed === 'checkpoint') return celebrate(['buddy.passed'])
  // A mock exam is passed with less than 60%: that is nothing to be comforted for.
  const mood = moment.passed && moment.score < 60 ? 'happy' : moodOfScore(moment.score)
  // (After a round that went badly 「恭喜」 would sound like teasing: Home says it later.)
  if (stage?.is && mood !== 'comfort') return celebrate(finished)
  if (rest) return { mood, says: ['buddy.break'] }
  return { mood, says: moment.praised ? undefined : [`buddy.${mood as 'cheer' | 'happy' | 'comfort'}`] }
}
