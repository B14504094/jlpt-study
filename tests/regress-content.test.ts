import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GrammarFileSchema } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'

// Regression tests for the content criticals in REVIEW.md (C-001…C-011, C-027).
// They read the published data in src/data, so they also catch a fix that was
// made in content/ but never merged.

const dataDir = fileURLToPath(new URL('../src/data/', import.meta.url))
const read = (path: string): unknown => JSON.parse(readFileSync(join(dataDir, path), 'utf8'))

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs]
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]))
}

const orderOf = (level: string, id: string) => {
  const point = GrammarFileSchema.parse(read(`grammar/${level}.json`)).points.find((p) => p.id === id)
  if (!point) throw new Error(`no grammar point ${id}`)
  return point.order[0]
}

/**
 * Order exercises: [level, point, the sentence the stored order gives, other
 * correct sentences a learner could build]. Only the ★ slot (slot 1 or 2) is
 * scored, so a second correct order must not put a different piece there.
 */
const ORDER: [string, string, string, string[]][] = [
  ['n4', 'n4-g-087', '兄は休みの日、音楽を聞いてばかりいます。', ['兄は休みの日、音楽ばかりを聞いています。']],
  ['n3', 'n3-g-046', 'この古い建物は、今は町の図書館として使われています。', ['この古い建物は、町の図書館として今は使われています。']],
  ['n2', 'n2-g-015', 'この作家は、小説を五十年にわたって書き続けてきました。', ['この作家は、五十年にわたって小説を書き続けてきました。']],
  ['n2', 'n2-g-019', '個人情報は、本人の許可がない限りほかの人に教えません。', ['本人の個人情報は許可がない限りほかの人に教えません。']],
  ['n2', 'n2-g-040', '会議で意見を言おうと手を挙げたものの緊張して何も言えなかった。', ['会議で意見を言おうと緊張して手を挙げたものの何も言えなかった。']],
  // M-001, M-002, M-006, M-007, M-010, M-013: the movable phrase is now fixed text
  ['n3', 'n3-g-008', 'ちょうど晩ご飯を食べているところへ父が帰ってきました。', ['ちょうど晩ご飯を父が食べているところへ帰ってきました。']],
  [
    'n3',
    'n3-g-026',
    '一人では無理でも、みんなで協力するからこそできることがあります。',
    ['一人では無理でも、協力するからこそみんなでできることがあります。'],
  ],
  [
    'n2',
    'n2-g-044',
    '会議が終わってから文句を言ったところで決定は変わらない。',
    ['会議が終わってから決定は文句を言ったところで変わらない。'],
  ],
  ['n2', 'n2-g-063', '彼は返事の仕方からしてやる気が感じられません。', ['彼はやる気が返事の仕方からして感じられません。']],
  [
    'n1',
    'n1-g-004',
    'うちの新人は、同じミスを注意したそばから繰り返している。',
    ['うちの新人は、注意したそばから同じミスを繰り返している。'],
  ],
  [
    'n1',
    'n1-g-110',
    '皆様の研究の少しなりともお役に立てれば幸いです。',
    ['皆様の研究にお役に少しなりとも立てれば幸いです。', '皆様の研究に少しなりともお役に立てれば幸いです。'],
  ],
  [
    'n2',
    'n2-g-131',
    '部長は会議で一時間も話したあげく結論を出さずに帰ってしまった。',
    ['部長は会議で一時間も結論を出さず話したあげくに帰ってしまった。', '部長は会議で一時間も話したあげくに結論を出さず帰ってしまった。'],
  ],
]

describe('C-001…C-006 order exercises have one answer in the ★ slots', () => {
  for (const [level, id, sentence, others] of ORDER) {
    it(id, () => {
      const o = orderOf(level, id)
      const prefix = stripFurigana(o.prefix)
      const suffix = stripFurigana(o.suffix)
      const pieces = o.pieces.map(stripFurigana)
      expect(prefix + pieces.join('') + suffix).toBe(sentence)
      for (const other of others) {
        for (const p of permutations(pieces)) {
          if (prefix + p.join('') + suffix !== other) continue
          // the ★ is on slot 1 or 2: both must hold the stored piece
          expect([p[1], p[2]], `${other} can be built with ${p.join('｜')}`).toEqual([pieces[1], pieces[2]])
        }
      }
    })
  }
})

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.json') ? [p] : []
  })
}
const allText = walk(dataDir).map((p) => [p, readFileSync(p, 'utf8')] as const)

/** Wrong readings, as furigana markup. */
const WRONG: [string, RegExp][] = [
  // 気に入る, 立ち入る, 悦に入る and the classical 入るなかれ keep い
  ['C-007 入る is はいる', /(?<![にち])\{入\|い\}る(?!なかれ)/],
  ['C-009 歩み is あゆみ', /\{歩\|ある\}み/],
  ['C-010 他大学 is ただいがく', /\{他大学\|たいがく\}/],
  ['C-011 九十点 is きゅうじってん / きゅうじゅってん', /\{九十\|きゅうじゅう\}\{点\|てん\}/],
  ['C-027 遅らせる is おくらせる', /\{遅\|おそ\}らせ/],
]

describe('wrong readings are gone from the published data', () => {
  for (const [name, re] of WRONG) {
    it(name, () => {
      const hits = allText.filter(([, text]) => re.test(text)).map(([p]) => p)
      expect(hits).toEqual([])
    })
  }
})

describe('C-008 1.5 has one right reading among the options', () => {
  it('いちてんご is not offered as wrong', () => {
    const text = JSON.stringify(read('topics/numbers.json'))
    const at = text.indexOf('"n4-q-numbers-06"')
    expect(at).toBeGreaterThan(-1)
    const options = /"options":\[([^\]]*)\]/.exec(text.slice(at))?.[1] ?? ''
    expect(options).toContain('いってんご')
    expect(options).not.toContain('いちてんご')
  })
})

describe('grammar wording (second review)', () => {
  const grammar = allText.filter(([p]) => /grammar.n[1-5].json$/.test(p))
  it('no formation doubles ない after Vない形', () => {
    expect(grammar.length).toBe(5)
    for (const [p, text] of grammar) {
      for (const point of (JSON.parse(text) as { points: { id: string; formation: string }[] }).points) {
        expect(point.formation, `${p} ${point.id}`).not.toMatch(/Vない形 \+ ない/)
      }
    }
  })
  it('no mainland 做飯 or 來著 in grammar zhHant', () => {
    for (const [p, text] of grammar) {
      expect(text.includes('做飯'), `${p} 做飯`).toBe(false)
      expect(/(?<!將)來著/.test(text), `${p} 來著`).toBe(false)
    }
  })
})
