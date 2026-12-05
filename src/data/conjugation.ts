import conjugationJson from './conjugation.json'
import type { ConjReference } from './schema.ts'

/**
 * Conjugation rules and explanations for the reference page, the drill
 * feedback and the checkpoint. Small, so it is bundled with the app shell.
 */
export const conjReference = conjugationJson as ConjReference
