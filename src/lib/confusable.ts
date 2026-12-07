/**
 * Reviewed near-synonym pairs (M-050 … M-054) that the gloss rule in questions.ts does not catch:
 * a teacher would accept either word for the meaning shown, so they are never options of one question.
 */
export const NEVER_PAIRS: readonly (readonly [string, string])[] = [
  ['n3-v-1707', 'n3-v-0865'], // のち / 後
  ['n1-v-2596', 'n1-v-2594'], // 華やか / 華々しい
]
