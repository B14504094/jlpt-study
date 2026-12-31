import { beforeEach, describe, expect, it, vi } from 'vitest'
import { migrateMovedIds } from '../src/data/movedIds.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { DEFAULT_DRILL, cleanDrill, type DrillSettings } from '../src/store/drill.ts'
import { EMPTY_PROGRESS, PROGRESS_KEY, pickProgress } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS, mergeSaved, pickSettings } from '../src/store/settings.ts'

describe('Group 1 real bugs (backup, storage, progress, movedIds)', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllGlobals()
  })

  it('preserves drill.allVerbs across export and import, and defaults old backups to false', () => {
    const file = buildExport(EMPTY_PROGRESS, DEFAULT_SETTINGS, new Date('2026-12-31T00:00:00Z'), {
      ...DEFAULT_DRILL,
      allVerbs: true,
    })
    const parsed = parseExport(JSON.stringify(file))
    expect(parsed?.drill?.allVerbs).toBe(true)

    const old = JSON.parse(JSON.stringify(file))
    delete old.drill.allVerbs
    const parsedOld = parseExport(JSON.stringify(old))
    expect(parsedOld?.drill).toBeDefined()
    expect(cleanDrill(parsedOld!.drill as Partial<DrillSettings>).allVerbs).toBe(false)
  })

  it('keeps useStorageStatus().failing true when a large write fails even if a smaller write succeeds afterwards', async () => {
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (k === PROGRESS_KEY && v.length > 50) throw new DOMException('quota', 'QuotaExceededError')
        store.set(k, v)
      },
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size
      },
    }
    vi.stubGlobal('localStorage', fakeStorage)
    const { safeStorage, useStorageStatus } = await import('../src/store/safeStorage.ts')

    safeStorage.setItem(PROGRESS_KEY, 'x'.repeat(100))
    expect(useStorageStatus.getState().failing).toBe(true)
    expect(safeStorage.getItem(PROGRESS_KEY)).toBe('x'.repeat(100))

    // A smaller write succeeds, but progress is still unsaved so failing must remain true.
    safeStorage.setItem('jlpt.settings.v1', '{"state":{}}')
    expect(useStorageStatus.getState().failing).toBe(true)
    expect(safeStorage.getItem(PROGRESS_KEY)).toBe('x'.repeat(100))

    // Once the failing key succeeds again, failing clears.
    safeStorage.setItem(PROGRESS_KEY, 'ok')
    expect(useStorageStatus.getState().failing).toBe(false)
  })

  it('drops corrupt non-record fields (round, last) to undefined instead of {} so export/import stays valid', async () => {
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size
      },
    }
    vi.stubGlobal('localStorage', fakeStorage)
    store.set(
      PROGRESS_KEY,
      JSON.stringify({
        state: {
          cards: { 'n5-v-0001': { ef: 2.5, iv: 1, reps: 1, due: 20000, lapses: 0 } },
          round: { day: 'bad', n: -1 },
          last: { bad: 1 },
        },
        version: 10,
      }),
    )

    const { useProgress } = await import('../src/store/progress.ts')
    await useProgress.persist.rehydrate()
    const state = useProgress.getState()
    expect(state.cards['n5-v-0001']).toBeDefined()
    expect(state.round).toBeUndefined()
    expect(state.last).toBeUndefined()

    const exported = buildExport(pickProgress(state), DEFAULT_SETTINGS)
    expect(parseExport(JSON.stringify(exported))).toBeDefined()
  })

  it('preserves settings.kinds in exports and applies mergeSaved defaults when importing older/partial settings', () => {
    const exported = buildExport(
      EMPTY_PROGRESS,
      pickSettings({ ...DEFAULT_SETTINGS, typeScope: 'jlpt', offTypes: ['flash'] }),
    )
    const parsed = parseExport(JSON.stringify(exported))
    expect(parsed?.settings?.kinds).toBe(2)

    // Old backup with typeScope: 'jlpt' and no kinds should add ADDED_KINDS via mergeSaved.
    const oldFile = JSON.parse(JSON.stringify(exported))
    delete oldFile.settings.kinds
    delete oldFile.settings.examCity
    delete oldFile.settings.playRate
    const parsedOld = parseExport(JSON.stringify(oldFile))!
    const merged = mergeSaved(parsedOld.settings, DEFAULT_SETTINGS)
    expect(merged.kinds).toBe(2)
    expect(merged.offTypes).toEqual(expect.arrayContaining(['flash', 'mistake', 'similar', 'partner', 'sameKanji', 'life']))
    expect(merged.examCity).toBeUndefined()
    expect(merged.playRate).toBeUndefined()
  })

  it('preserves the last missed question type (t) when merging moved mistake ids', () => {
    const mergedBoth = migrateMovedIds({
      mistakes: {
        'n2-v-0284': { n: 1, at: 100, t: 'context' },
        'n5-v-0713': { n: 2, at: 200, t: 'typedReading' },
      },
    })
    expect(mergedBoth.mistakes?.['n5-v-0713']).toEqual({ n: 3, at: 200, t: 'typedReading' })

    const mergedOldTOnly = migrateMovedIds({
      mistakes: {
        'n2-v-0284': { n: 1, at: 100, t: 'context' },
        'n5-v-0713': { n: 2, at: 200 },
      },
    })
    expect(mergedOldTOnly.mistakes?.['n5-v-0713']).toEqual({ n: 3, at: 200, t: 'context' })
  })
})
