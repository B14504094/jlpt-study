import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
const isPureKatakana = (s: string) => /^[ァ-ヶー]+$/.test(s)

export const N5_KATA_IDS = [
  'n5-s-0187', 'n5-s-0188', 'n5-s-0197', 'n5-s-0198', 'n5-s-0233',
  'n5-s-0234', 'n5-s-0245', 'n5-s-0246', 'n5-s-0491', 'n5-s-0498',
  'n5-s-0499', 'n5-s-0502', 'n5-s-0509', 'n5-s-0510', 'n5-s-0511',
  'n5-s-0512', 'n5-s-0514', 'n5-s-0519', 'n5-s-0521', 'n5-s-0528',
  'n5-s-0529', 'n5-s-0530', 'n5-s-0713', 'n5-s-0724', 'n5-s-0739',
  'n5-s-0740', 'n5-s-0748', 'n5-s-0759', 'n5-s-0764', 'n5-s-0783',
  'n5-s-0798', 'n5-s-0815', 'n5-s-0826', 'n5-s-0855', 'n5-s-1017',
  'n5-s-1067', 'n5-s-1068', 'n5-s-1085', 'n5-s-1102', 'n5-s-1177',
  'n5-s-1178', 'n5-s-1288', 'n5-s-1289', 'n5-s-1319', 'n5-s-1320',
  'n5-s-1329', 'n5-s-1330', 'n5-s-1347', 'n5-s-1348', 'n5-s-1351',
  'n5-s-1360', 'n5-s-1361', 'n5-s-1368', 'n5-s-1412', 'n5-s-1468',
]

export const N4_KATA_IDS = [
  'n4-s-0001', 'n4-s-0002', 'n4-s-0006', 'n4-s-0009', 'n4-s-0010',
  'n4-s-0111', 'n4-s-0112', 'n4-s-0137', 'n4-s-0138', 'n4-s-0215',
  'n4-s-0216', 'n4-s-0221', 'n4-s-0222', 'n4-s-0266', 'n4-s-0267',
  'n4-s-0277', 'n4-s-0616', 'n4-s-0665', 'n4-s-0666', 'n4-s-0746',
  'n4-s-0747', 'n4-s-0852', 'n4-s-0853', 'n4-s-0872', 'n4-s-0873',
  'n4-s-1199', 'n4-s-1200', 'n4-s-1224', 'n4-s-1225', 'n4-s-1287',
  'n4-s-1288', 'n4-s-1297', 'n4-s-1349', 'n4-s-1516', 'n4-s-1517',
  'n4-s-1520', 'n4-s-1521', 'n4-s-1522', 'n4-s-1523', 'n4-s-1525',
]

describe('Group 5C: N5 (55) and N4 (40) pure-katakana extra sentences include katakana distractors', () => {
  test('no level (N5–N1) has an extra sentence whose pure-katakana right answer has 0 pure-katakana distractors', () => {
    for (const level of ['n5', 'n4', 'n3', 'n2', 'n1']) {
      const { sentences } = read(`src/data/extra/${level}.json`) as {
        sentences: { id: string; right: string; wrong: string[] }[]
      }
      const lonely = sentences.filter(
        (s) => isPureKatakana(s.right) && s.wrong.every((w) => !isPureKatakana(w)),
      )
      expect(lonely.map((s) => s.id), `${level} kata_only`).toEqual([])
    }
  })

  test('all 55 N5 and 40 N4 targeted extra sentences have at least 3 pure-katakana wrong options', () => {
    const n5 = read('src/data/extra/n5.json').sentences as { id: string; right: string; wrong: string[] }[]
    const n4 = read('src/data/extra/n4.json').sentences as { id: string; right: string; wrong: string[] }[]
    const byId = new Map([...n5, ...n4].map((s) => [s.id, s]))

    for (const id of [...N5_KATA_IDS, ...N4_KATA_IDS]) {
      const item = byId.get(id)
      expect(item, `missing ${id}`).toBeDefined()
      expect(isPureKatakana(item!.right), `${id} right`).toBe(true)
      expect(item!.wrong.filter(isPureKatakana).length, `${id} wrong=${JSON.stringify(item!.wrong)}`).toBeGreaterThanOrEqual(3)
    }
  })
})
