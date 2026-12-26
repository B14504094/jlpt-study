import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GrammarFileSchema } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { isChineseQuote, wordingProblems } from '../scripts/lib/hanzi.ts'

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
    'うちの新入社員は、同じミスを注意したそばから繰り返している。',
    ['うちの新入社員は、注意したそばから同じミスを繰り返している。'],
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

// M-108 and M-042: Chinese quoting and one name for each grammar term.

/** Every Chinese string of the published data: values under zhHant, plus all of src/i18n/zh-Hant.json. */
function zhStrings(): { file: string; path: string; text: string }[] {
  const out: { file: string; path: string; text: string }[] = []
  const visit = (file: string, v: unknown, key: string, path: string, all: boolean) => {
    if (typeof v === 'string') {
      if (all || key === 'zhHant') out.push({ file, path, text: v })
    } else if (Array.isArray(v)) v.forEach((x, i) => visit(file, x, key, `${path}[${i}]`, all))
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(file, x, k, `${path}.${k}`, all)
  }
  for (const [p, text] of allText) {
    if (/strokes/.test(p)) continue
    visit(p.slice(dataDir.length - 1).replaceAll('\\', '/'), JSON.parse(text), '', '', false)
  }
  const i18n = fileURLToPath(new URL('../src/i18n/zh-Hant.json', import.meta.url))
  visit('i18n/zh-Hant.json', JSON.parse(readFileSync(i18n, 'utf8')), '', '', true)
  return out
}
const zh = zhStrings()
const sample = (hits: string[]) => hits.slice(0, 12).join('\n') + (hits.length > 12 ? `\n… and ${hits.length - 12} more` : '')

/** The Japanese 「…」 parts of a Chinese string, and what is left outside them. */
const quoted = (s: string) => [...s.matchAll(/「([^」]*)」/g)].map((m) => m[1])
const outsideJapanese = (s: string) => s.replace(/「[^」]*」/g, '')

describe('M-108 Chinese is not quoted as Japanese', () => {
  it('the check sees Chinese inside 「」 and leaves Japanese words alone', () => {
    for (const bad of ['「明天會去」', '「這是什麼」', '「你怎麼沒回我？」', '說「這個」']) {
      expect(quoted(bad).some(isChineseQuote), bad).toBe(true)
    }
    for (const good of ['「勉強」', '「先生」', '「日本語」', '「{価格|かかく}」', '「国際的な」', '「元気？」', '『明天會去』']) {
      expect(quoted(good).some(isChineseQuote), good).toBe(false)
    }
  })
  it('no zhHant 「」 segment without kana holds Chinese-only characters', () => {
    const hits = zh.flatMap((z) => quoted(z.text).filter(isChineseQuote).map((q) => `${z.file} ${z.path}: 「${q}」`))
    expect(hits, sample(hits)).toEqual([])
  })
  it('Japanese is not written in 『』 at the top level of Chinese text', () => {
    // 『…』 inside a Japanese 「…」 quote is the nested form and stays; so does Chinese 『…』 around a nested 「…」.
    const hits = zh.flatMap((z) =>
      [...outsideJapanese(z.text).matchAll(/『([^』]*)』/g)]
        .filter((m) => /[぀-ヿ]/.test(m[1]))
        .map((m) => `${z.file} ${z.path}: 『${m[1]}』`),
    )
    expect(hits, sample(hits)).toEqual([])
  })
})

/**
 * Variant grammar terms of M-042. Chinese prose only (text inside 「」 is Japanese and is skipped).
 * Left out on purpose: 詞彙 (ordinary "vocabulary", the UI already says 單字), 原形 in vocabulary
 * glosses (it means "original shape"), 讀解說 (讀 + 解說, "read the caption"), the bare label
 * 使役被動 beside 被動 and 使役, and 表示使役被動： (a meaning, not the form name).
 */
const VARIANTS: [string, RegExp][] = [
  ['第一/二/三類 (use 第Ⅰ/Ⅱ/Ⅲ類)', /第[一二三]類/],
  ['一/二/三類動詞 (use 第Ⅰ/Ⅱ/Ⅲ類動詞)', /(?<!第)[一二三]類動詞/],
  ['五段動詞 / 一段動詞 outside brackets', /(?<![（下])[五一]段動詞/],
  ['字典形 or 的原形「 for the dictionary form (use 辭書形)', /字典形|的原形「/],
  ['常體 (use 普通體)', /常體/],
  ['禮貌形 / 丁寧形 (use 禮貌體)', /禮貌形(?!式)|丁寧形/],
  ['受身形 / 使役受身 (use 被動形 / 使役被動形)', /受身形|使役受身/],
  ['及物動詞 (use 他動詞 / 自動詞)', /及物動詞/],
  ['讀解 (use 閱讀)', /讀解(?!說)/],
  ['聽解 (use 聽力)', /聽解/],
  ['て形 / た形 / ない形 / ます形 as one 「」 (write 「て」形)', /「[てたない]*ます?形」|「[てた]形」|「ない形」/],
  ['辞書形 (use 辭書形)', /辞書形/],
  ['使役被動 without 形 (use 使役被動形)', /(?<!表示)使役被動(?!形)/],
]

describe('M-042 one name for each grammar term in Chinese', () => {
  it('the variant list matches the old wording and not the new', () => {
    const old = ['第一類動詞', '一類動詞（五段）', '字典形', '的原形「ござる」', '常體', '禮貌形', '受身形', '及物動詞', '讀解', '聽解', '「て形」', '「ます形」', '使役受身形']
    for (const s of old) expect(VARIANTS.some(([, re]) => re.test(s)), s).toBe(true)
    const fine = ['第Ⅰ類動詞', '辭書形', '普通體', '禮貌體', '被動形', '使役被動形', '「て」形', '他動詞', '閱讀', '聽力', '單字', '禮貌形式', '讀解說']
    for (const s of fine) expect(VARIANTS.some(([, re]) => re.test(s)), s).toBe(false)
  })
  it('the dictionary-form label in the interface is 辭書形, not 原形', () => {
    expect(zh.find((z) => z.file === 'i18n/zh-Hant.json' && z.path === '.conj.form.dict')?.text).toBe('辭書形')
  })
  for (const [name, re] of VARIANTS) {
    it(`no ${name}`, () => {
      const hits = zh
        .filter((z) => z.text !== '使役被動')
        .filter((z) => (name.startsWith('て形') ? re.test(z.text) : re.test(name.startsWith('辞書形') ? z.text : outsideJapanese(z.text))))
        .map((z) => `${z.file} ${z.path}: ${z.text.slice(0, 60)}`)
      expect(hits, sample(hits)).toEqual([])
    })
  }
})

// Second review, part 2: the confirmed majors in the topic pages.
describe('topic pages (second review, part 2)', () => {
  it('CONTENT2-017: a fare is not called the price of a train, and a Chinese idiom has no Japanese reading', () => {
    expect(JSON.stringify(read('topics/transitivity.json'))).not.toContain('{電車|でんしゃ}の{値段|ねだん}')
    expect(JSON.stringify(read('topics/yojijukugo.json'))).not.toContain('{光明正大|')
  })
  it('CONTENT2-023: the N2 particle page points at the N5 page that does teach dropping particles', () => {
    const particles = JSON.stringify(read('topics/particles.json'))
    expect(particles).not.toContain('the N5 page showed は, を and が')
    expect(particles).toContain('the N5 Casual speech page showed は, を and が')
    const casual = read('topics/casual.json') as { levels: { level: string; sections: { title: { en: string } }[] }[] }
    const n5 = casual.levels.find((l) => l.level === 'N5')
    expect(n5?.sections.map((s) => s.title.en)).toContain('Dropping particles and か')
    // the particle page of N5 itself still has no such section (if one is added, the reference may point there again)
    const own = (read('topics/particles.json') as typeof casual).levels.find((l) => l.level === 'N5')
    expect(own?.sections.some((s) => /dropp|omit/i.test(s.title.en))).toBe(false)
  })
})

// Second review, part 2 (ZH2-001, 004, 007, 010, 011, 014): mainland wording, and one written form
// for the characters Taiwan writes two ways (台 / 秘 / 污, not 臺 / 祕 / 汙).
describe('Taiwan wording in every Chinese string', () => {
  it('the check sees the wording the review found and leaves the Taiwan wording alone', () => {
    const bad = [
      '會議是幾點開始來著？',
      '我好累，懶得做飯。',
      '偶然發生的一次性事情',
      '性價比、CP值',
      '這台困難的手術',
      '不知道該排哪個窗口',
      '請到3號窗口',
      '在窗口排三次隊',
      '臺灣',
      '祕密',
      '油汙',
      '飯店櫃台',
      '《後漢書·班超傳》',
    ]
    for (const s of bad) expect(wordingProblems(s), s).not.toEqual([])
    const fine = [
      '替你的將來著想',
      '煮飯',
      'CP值',
      '這場困難的手術',
      '排哪個櫃檯',
      '聯絡的對象或窗口',
      '車站售票窗口',
      '台灣的標準字體是『臺』，日常也常寫『台』',
      '秘密',
      '油污',
      '《後漢書‧班超傳》',
      '今天早上好像下雨了',
      '出租車位',
    ]
    for (const s of fine) expect(wordingProblems(s), s).toEqual([])
  })
  it('no Chinese string has mainland wording or a variant form', () => {
    const hits = zh.flatMap((z) => wordingProblems(z.text).map((p) => `${z.file} ${z.path}: ${p}`))
    expect(hits, sample(hits)).toEqual([])
  })
})

// BUGS.md T-10: a content review respelled three grammar patterns in the lesson
// files but not in outline.json, so `npm run data:check -- grammar <file>` failed.
describe('grammar outline matches the lesson files', () => {
  const grammarRoot = fileURLToPath(new URL('../content/grammar/', import.meta.url))
  for (const level of readdirSync(grammarRoot).filter((l) => statSync(join(grammarRoot, l)).isDirectory())) {
    it(`${level}: every pattern in outline.json is the lesson file's pattern`, () => {
      const dir = join(grammarRoot, level)
      const outline = JSON.parse(readFileSync(join(dir, 'outline.json'), 'utf8')) as { id: string; pattern: string }[]
      const written = new Map<string, string>()
      for (const f of readdirSync(dir).filter((f) => /^lesson-\d+\.json$/.test(f))) {
        for (const p of JSON.parse(readFileSync(join(dir, f), 'utf8')) as { id: string; pattern: string }[]) written.set(p.id, p.pattern)
      }
      const mismatched = outline
        .filter((o) => written.has(o.id) && written.get(o.id) !== o.pattern)
        .map((o) => `${o.id}: outline ${o.pattern} / lesson ${written.get(o.id)}`)
      expect(mismatched).toEqual([])
    })
  }
})

describe('a doctor who examines someone: 診る, not 見る', () => {
  it('nowhere on the site does a doctor or a hospital 見る a patient', () => {
    const wrong = /(?:医者|医師|病院|医院|内科|外科|眼科|歯科|皮膚科|クリニック)(?:さん)?[にで](?:見て(?!い)|見させ|見られ)/
    // (What someone shows the doctor, 医者に見せる, and a teacher who reads a composition stay 見.)
    for (const ok of ['痛い足を医者に見せました。', '先生に作文を見てもらいました。', '医者に診てもらいました。']) expect(ok).not.toMatch(wrong)
    expect('医者に見てもらいました。').toMatch(wrong)
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith('.json') ? [join(dir, f)] : []))
    const all = files(dataDir)
    expect(all.length).toBeGreaterThan(50)
    expect(all.flatMap((f) => [...stripFurigana(readFileSync(f, 'utf8')).matchAll(new RegExp(`.{0,12}${wrong.source}.{0,8}`, 'g'))].map((m) => `${f.slice(dataDir.length)}: ${m[0]}`))).toEqual([])
  })
})
