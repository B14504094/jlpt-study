import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadTokenizer } from '../scripts/lib/particles.ts'
import { furi } from '../scripts/lib/furi.ts'
import {
  LEVELS,
  type Drill,
  type GrammarFile,
  type KanjiFile,
  type VocabItem,
} from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { findTarget } from '../src/lib/target.ts'

const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T

function listJsonFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...listJsonFiles(p))
    else if (name.endsWith('.json')) out.push(p)
  }
  return out
}

const INTERNAL_ID_RE = /\bn[1-5]-(?:g|v|k|d|s|p|u|r|l|x[rl])-\d+\b/i
const USER_TEXT_KEYS = new Set(['notes', 'explanation', 'note', 'why', 'mean', 'en', 'zhHant', 'body', 'what'])

function collectUserTextStrings(val: unknown, inUserText: boolean, path: string, hits: string[]): void {
  if (typeof val === 'string') {
    if (inUserText && INTERNAL_ID_RE.test(val)) hits.push(`${path}: ${val}`)
    return
  }
  if (Array.isArray(val)) {
    val.forEach((v, i) => collectUserTextStrings(v, inUserText, `${path}[${i}]`, hits))
    return
  }
  if (val && typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      collectUserTextStrings(v, inUserText || USER_TEXT_KEYS.has(k), `${path}.${k}`, hits)
    }
  }
}

describe('Group 3: wrong Japanese, readings, labels, and notes', () => {
  it('keeps the 3 AUDIT.md Group 3 items that were already right on main valid', () => {
    const n1Vocab = readJson<VocabItem[]>('src/data/vocab/n1.json')
    const tousotsu = n1Vocab.find((v) => v.id === 'n1-v-1145')!
    expect(tousotsu.reading).toBe('とうそつ')
    expect(tousotsu.example.furigana).toContain('{統率|とうそつ}')

    const n3Vocab = readJson<VocabItem[]>('src/data/vocab/n3.json')
    const heru = n3Vocab.find((v) => v.id === 'n3-v-1902')!
    expect(heru.pos).toContain('vi')
    expect(heru.pos).not.toContain('vt')

    const n2Vocab = readJson<VocabItem[]>('src/data/vocab/n2.json')
    const oufuku = n2Vocab.find((v) => v.id === 'n2-v-0248')!
    expect(oufuku.example.en).toContain('three hours to get to work and back')
    expect(oufuku.example.en).not.toContain('each way')
    expect(oufuku.example.zhHant).toContain('來回要三個小時')
  })

  it('n3-v-0312 (明ける) and n3-d-0240 read 夜が明ける as {夜|よ}が{明|あ}ける across all site data', () => {
    const n3Vocab = readJson<VocabItem[]>('src/data/vocab/n3.json')
    const akeru = n3Vocab.find((v) => v.id === 'n3-v-0312')!
    expect(akeru.example.furigana).toBe('{夜|よ}が{明|あ}けると、{鳥|とり}が{鳴|な}き{始|はじ}めました。')

    const n3Drills = readJson<Drill[]>('src/data/drills/n3.json')
    const d0240 = n3Drills.find((d) => d.id === 'n3-d-0240')!
    expect(d0240.ja).toBe('もう{五時|ごじ}です。もうすぐ{夜|よ}が（　）。')
    expect(d0240.why.en).toContain('{夜|よ}が{明|あ}ける')
    expect(d0240.why.zhHant).toContain('{夜|よ}が{明|あ}ける')

    for (const file of listJsonFiles('src/data')) {
      const raw = readFileSync(file, 'utf8')
      expect(raw, `${file} still has {夜|よる}が{明|あ}け`).not.toContain('{夜|よる}が{明|あ}け')
    }
  })

  it('n1-xl-014 and scripts/lib/furi read 一件 as {一件|いっけん} and handle 件 counters cleanly', async () => {
    const mockN1 = readJson<{ sets: Array<{ items: Array<{ id: string; script: Array<{ ja: string }> }> }> }>('src/data/mock/n1.json')
    const xl014 = mockN1.sets.flatMap((s) => s.items).find((x) => x.id === 'n1-xl-014')!
    expect(xl014.script[3].ja).toContain('{一件|いっけん}')
    expect(xl014.script[3].ja).not.toContain('{一|いち}{件|けん}')

    const tok = await loadTokenizer()
    expect(furi('苦情は一件もなくなりました。', tok)).toContain('{一件|いっけん}')
    expect(furi('六件', tok)).toBe('{六件|ろっけん}')
    expect(furi('三件', tok)).toBe('{三件|さんけん}')
  })

  it('n2-d-0287 explanation writes 一通り as {一通|ひととお}り (not {一|いち}{通|とお}り)', () => {
    const n2Drills = readJson<Drill[]>('src/data/drills/n2.json')
    const d0287 = n2Drills.find((d) => d.id === 'n2-d-0287')!
    expect(d0287.why.en).toContain('{一通|ひととお}り')
    expect(d0287.why.en).not.toContain('{一|いち}{通|とお}り')
    expect(d0287.why.zhHant).toContain('{一通|ひととお}り')
    expect(d0287.why.zhHant).not.toContain('{一|いち}{通|とお}り')
  })

  it('n1-v-1057 (区画) reads 一区画 as {一|ひと}{区画|くかく} and keeps target boundary intact', () => {
    const n1Vocab = readJson<VocabItem[]>('src/data/vocab/n1.json')
    const kukaku = n1Vocab.find((v) => v.id === 'n1-v-1057')!
    expect(kukaku.example.furigana).toBe('この{住宅地|じゅうたくち}は、{一|ひと}{区画|くかく}ごとに{広|ひろ}い{庭|にわ}が{付|つ}いている。')
    expect(findTarget(kukaku)).toBeDefined()
  })

  it('n3-k-182 (観) and n2-k-229 (快) notes have accurate kanji shape and meaning facts', () => {
    const kan = readJson<KanjiFile>('src/data/kanji/n3.json').kanji.find((k) => k.id === 'n3-k-182')!
    expect(kan.note?.en).toContain('a few short strokes')
    expect(kan.note?.en).not.toContain('{又|また}')
    expect(kan.note?.zhHant).toContain('幾個短筆畫')
    expect(kan.note?.zhHant).not.toContain('『又』')

    const kai = readJson<KanjiFile>('src/data/kanji/n2.json').kanji.find((k) => k.id === 'n2-k-229')!
    expect(kai.note?.en).toContain('{快速|かいそく}')
    expect(kai.note?.en).not.toContain("never means 'fast'")
    expect(kai.note?.zhHant).toContain('{快速|かいそく}')
    expect(kai.note?.zhHant).not.toContain('沒有中文『快（速度快）』的意思')
  })

  it('n2-d-0480 splits after を without duplicating 守る, and all mistake drills avoid adjacent stem duplication', () => {
    const n2Drills = readJson<Drill[]>('src/data/drills/n2.json')
    const d0480 = n2Drills.find((d) => d.id === 'n2-d-0480')!
    if (d0480.kind !== 'mistake') throw new Error('expected mistake drill')
    expect(d0480.parts).toEqual(['みんなで{力|ちから}を{合|あ}わせて、', 'この{町|まち}を', '{守|まも}るようではないか。'])
    expect(d0480.why.zhHant).toContain('意向形')

    for (const lv of LEVELS) {
      const drills = readJson<Drill[]>(`src/data/drills/${lv.toLowerCase()}.json`)
      for (const d of drills) {
        if (d.kind !== 'mistake') continue
        expect(Boolean(d.parts && d.bad !== undefined && typeof d.right === 'string'), `${d.id} missing mistake fields`).toBe(true)
        if (!d.parts || d.bad === undefined || typeof d.right !== 'string') continue
        const before = stripFurigana(d.parts[d.bad - 1] ?? '')
        const fixed = stripFurigana(d.right)
        const overlap = /^([\u4e00-\u9faf]{1,3})/.exec(fixed)?.[1]
        if (overlap && before.endsWith(overlap)) {
          throw new Error(`${d.id}: replacement "${fixed}" duplicates trailing kanji "${overlap}" in previous part "${before}"`)
        }
      }
    }
  })

  it('n1-g-076, 077, 091, 093 and all non-checked data/i18n JSON files leak no internal IDs in user text', () => {
    const n1Grammar = readJson<GrammarFile>('src/data/grammar/n1.json').points
    for (const id of ['n1-g-076', 'n1-g-077', 'n1-g-091', 'n1-g-093']) {
      const p = n1Grammar.find((g) => g.id === id)!
      expect(p.notes.en, `${id} notes.en`).not.toMatch(INTERNAL_ID_RE)
      expect(p.notes.zhHant, `${id} notes.zhHant`).not.toMatch(INTERNAL_ID_RE)
    }

    const files = [...listJsonFiles('src/data'), ...listJsonFiles('src/i18n')].filter((f) => !f.includes(`${join('src', 'data', 'checked')}`))
    const hits: string[] = []
    for (const f of files) {
      collectUserTextStrings(readJson<unknown>(f), false, f, hits)
    }
    expect(hits).toEqual([])
  })

  it('src/data/guide.json states accurate paraphrase level (from N3 up) and built-in synthesised recordings', () => {
    const guide = readJson<{
      itemTypes: Array<{ id: string; what: { en: string; zhHant: string } }>
      general: Array<{ title: { en: string }; body: { en: string; zhHant: string } }>
    }>('src/data/guide.json')

    const paraphrase = guide.itemTypes.find((t) => t.id === 'paraphrase')!
    expect(paraphrase.what.en).toContain('from N3 up')
    expect(paraphrase.what.en).not.toContain('from N4 up')
    expect(paraphrase.what.zhHant).toContain('N3 以上')
    expect(paraphrase.what.zhHant).not.toContain('N4 以上')

    const earTip = guide.general[3]
    expect(earTip.body.en).toContain('synthesised voices')
    expect(earTip.body.en).not.toContain("device's text-to-speech")
    expect(earTip.body.zhHant).toContain('內建音檔仍是合成語音')
    expect(earTip.body.zhHant).not.toContain('裝置內建的語音合成')
  })
})
