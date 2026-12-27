import type { VocabItem } from '../data/schema.ts'

/** A word that can be conjugated: a verb with its group, or an adjective with its type. The conjugation drill picks from these. */
export const conjugates = (v: Pick<VocabItem, 'verbGroup' | 'adjType'>): boolean => v.verbGroup !== undefined || v.adjType !== undefined
