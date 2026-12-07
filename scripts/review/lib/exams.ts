/**
 * Review: mock exams, checkpoints and the placement test.
 * Builds many of each per level and checks counts, duplicates, answer keys and scoring.
 */
import { ITEM_TYPES, LEVELS, type Guide, type ItemType, type Level, type VocabItem } from '../../../src/data/schema.ts'
import {
  DEFAULT_COUNTS,
  PASS_MARK,
  PLACEMENT_PER_LEVEL,
  buildCheckpoint,
  buildPlacement,
  scoreCheckpoint,
  scorePlacement,
} from '../../../src/lib/checkpoint.ts'
import { conjugate, type ConjForm } from '../../../src/lib/conjugate.ts'
import { drillable } from '../../../src/lib/conjDrill.ts'
import { parseFurigana, segsReading, segsText, splitAt, stripFurigana, wordFurigana } from '../../../src/lib/furigana.ts'
import { LISTENING_FORMAT, PASSAGE_FORMAT, buildMock, mockSupply, scoreMock, scoringSectionOf, testSectionOf, type MockContent } from '../../../src/lib/mock.ts'
import { meaningText } from '../../../src/lib/questions.ts'
import { mulberry32 } from '../../../src/lib/rng.ts'
import { SECTIONS, type ChoiceQuestion, type McQuestion } from '../../../src/lib/types.ts'
import type { LevelData } from './data.ts'

interface Helpers {
  add: (key: string, level: string, item: Record<string, unknown>, cap?: number) => void
  count: (level: string, gen: string, n?: number) => void
  checkMc: (level: string, where: string, q: McQuestion, expect: number | [number, number]) => void
  stats: Record<string, unknown>
}

const MOCKS = 40
const CHECKPOINTS = 60
const PLACEMENTS = 40

function target(v: VocabItem) {
  const start = v.example.ja.indexOf(v.example.target)
  const end = start + v.example.target.length
  return splitAt(parseFurigana(v.example.furigana), start, end)
}

const opt = (q: McQuestion, i: number): string => {
  const o = q.options[i]
  return o.t === 'ja' ? o.furi : `${o.text.en} / ${o.text.zhHant}`
}

/** Re-derive the right option from the source data. Returns a description of the problem, if any. */
function verifyKey(data: LevelData, q: ChoiceQuestion, source: 'checkpoint' | 'mock' | 'placement'): string | undefined {
  if (q.kind === 'order') {
    const p = data.grammarById.get(q.itemIds[0])
    if (!p) return `unknown grammar point ${q.itemIds[0]}`
    const o = p.order.find((x) => x.prefix === q.prefix && x.suffix === q.suffix && [...x.pieces].sort().join('|') === [...q.pieces].sort().join('|'))
    if (!o) return 'ordering item not found in the point'
    if (q.correct.map((i) => q.pieces[i]).join('|') !== o.pieces.join('|')) return 'slots do not rebuild the sentence'
    if (q.pieces[q.answer] !== o.pieces[q.starSlot]) return 'the starred piece is not the keyed one'
    return undefined
  }
  const answer = opt(q, q.answer)
  const bareQid = q.qid.replace(/^[A-Za-z]+-(?=n[1-5]-)/, '')
  const expectIs = (expected: string | undefined, what: string) => (expected === undefined ? `${what}: source not found` : answer === expected ? undefined : `${what}: keyed "${answer}" but the source says "${expected}"`)
  switch (q.variant) {
    case 'kanjiRead': {
      const v = data.vocabById.get(q.itemIds[0])
      return expectIs(v && segsReading(target(v).mid), 'kanji reading')
    }
    case 'kanjiWrite': {
      const v = data.vocabById.get(q.itemIds[0])
      return expectIs(v && segsText(target(v).mid), 'kanji writing')
    }
    case 'context': {
      const v = data.vocabById.get(q.itemIds[0])
      return expectIs(v && wordFurigana(v.word, v.reading), 'context')
    }
    case 'ja2m': {
      const v = data.vocabById.get(q.itemIds[0])
      return expectIs(v && `${meaningText(v).en} / ${meaningText(v).zhHant}`, 'meaning')
    }
    case 'paraphrase': {
      const p = data.checkpoint?.paraphrase.find((x) => x.id === bareQid)
      return expectIs(p && p.options[p.answer], 'paraphrase')
    }
    case 'usage': {
      const u = data.checkpoint?.usage?.find((x) => x.id === bareQid)
      return expectIs(u && u.options[u.answer], 'usage')
    }
    case 'wordFormation': {
      const w = data.checkpoint?.wordFormation?.find((x) => x.id === bareQid)
      return expectIs(w && w.options[w.answer], 'word formation')
    }
    case 'fill':
    case 'particle': {
      const p = data.grammarById.get(q.itemIds[0])
      const f = p?.fill.find((x) => x.furigana === (q.prompt as { furi: string }).furi)
      return expectIs(f && f.options[f.answer], 'grammar blank')
    }
    case 'reading': {
      const id = q.passage?.id
      const idx = Number(q.qid.slice(q.qid.lastIndexOf('-') + 1))
      const p = source === 'checkpoint' ? data.checkpoint?.passages.find((x) => x.id === id) : data.reading?.passages.find((x) => x.id === id)
      const pq = p?.questions[idx]
      if (pq && pq.q !== (q.prompt as { furi: string }).furi) return 'reading: question text does not match its index'
      return expectIs(pq && pq.options[pq.answer], 'reading')
    }
    case 'cloze': {
      const c = data.reading?.cloze.find((x) => x.id === q.passage?.id)
      const idx = Number(q.qid.slice(q.qid.lastIndexOf('-') + 1)) - 1
      const b = c?.blanks[idx]
      return expectIs(b && b.options[b.answer], 'text grammar')
    }
    case 'listening': {
      const it = data.listening.find((x) => x.id === q.clip?.id)
      if (it && it.options.join('|') !== q.options.map((_, i) => opt(q, i)).join('|')) return 'listening: options were reordered (the recording reads them as 1, 2, 3)'
      return expectIs(it && it.options[it.answer], 'listening')
    }
    case 'conj': {
      const m = q.itemIds[0].match(/^(.*)#(.*)$/)
      const v = m && data.vocabById.get(m[1])
      const form = m?.[2] as ConjForm | undefined
      if (!v || !form) return 'conjugation: source not found'
      // the checkpoint asks verbs in verb forms and adjectives in adjective forms
      const cands = [drillable(v, 'verb'), drillable(v, 'adj')].filter((x): x is NonNullable<typeof x> => !!x)
      const keys = cands
        .map((x) => conjugate(x.word, x.reading, x.group, form))
        .filter((r): r is NonNullable<typeof r> => !!r)
        .flatMap((r) => [wordFurigana(r.word, r.reading), r.reading])
      return keys.includes(answer) ? undefined : `conjugation: keyed "${answer}", expected one of ${keys.join(' / ')}`
    }
    default:
      return `no key check for variant ${q.variant}`
  }
}

function contentKey(q: ChoiceQuestion): string {
  if (q.kind === 'order') return `order|${q.prefix}|${[...q.pieces].sort().join('|')}|${q.suffix}`
  const prompt = q.prompt ? (q.prompt.t === 'ja' ? q.prompt.furi + JSON.stringify(q.prompt.mark ?? '') : q.prompt.text.en) : (q.clip?.id ?? q.audio ?? '')
  return `${q.variant}|${q.passage?.id ?? ''}|${prompt}|${q.options.map((_, i) => opt(q, i)).sort().join('|')}`
}

export function auditExams(levels: LevelData[], guide: Guide, h: Helpers): void {
  const { add, count, checkMc, stats } = h

  // ===== mock exams =====
  for (const data of levels) {
    if (data.vocab.length === 0) continue
    const level = data.level
    const g = guide.levels.find((l) => l.level === level)!
    const content: MockContent = { level, vocab: data.vocab, grammar: data.grammar, checkpoint: data.checkpoint, reading: data.reading, listening: data.listening }
    const supply = mockSupply(content, mulberry32(1))
    const planned = Object.entries(g.mock) as [ItemType, number][]
    for (const [t, n] of planned) {
      if (supply[t] < n) add('mock.supplyShort', level, { itemType: t, planned: n, supply: supply[t] })
      const official = guide.itemTypes.find((x) => x.id === t)!.levels.includes(level)
      if (!official) add('mock.typeNotInOfficialTable', level, { itemType: t })
    }
    for (const it of guide.itemTypes) {
      if (it.levels.includes(level) && !g.mock[it.id]) add('mock.officialTypeMissingFromMock', level, { itemType: it.id })
    }
    if (g.scoring.reduce((n, s) => n + s.max, 0) !== g.total.max) add('mock.scoringMaxSum', level, { scoring: g.scoring, total: g.total })

    const sizes: number[] = []
    const perSection: Record<string, number[]> = {}
    let reuse = 0
    for (let seed = 1; seed <= MOCKS; seed++) {
      const sections = buildMock(content, g, mulberry32(seed * 7919))
      if (sections.map((s) => `${s.id}:${s.minutes}`).join() !== g.sections.map((s) => `${s.id}:${s.minutes}`).join()) {
        add('mock.sections', level, { got: sections.map((s) => `${s.id}:${s.minutes}`), guide: g.sections })
      }
      const all = sections.flatMap((s) => s.parts.flatMap((p) => p.questions))
      count(level, 'mock', all.length)
      sizes.push(all.length)
      for (const s of sections) (perSection[s.id] ??= []).push(s.parts.reduce((n, p) => n + p.questions.length, 0))
      const parts = sections.flatMap((s) => s.parts.map((p) => ({ ...p, section: s.id })))
      for (const [t, n] of planned) {
        const part = parts.find((p) => p.itemType === t)
        if (!part) {
          add('mock.partMissing', level, { seed, itemType: t })
          continue
        }
        const units = PASSAGE_FORMAT[t] ? new Set(part.questions.map((q) => (q.kind === 'mc' ? q.passage?.id : undefined))).size : part.questions.length
        if (units !== n) add('mock.countMismatch', level, { seed, itemType: t, planned: n, got: units })
        if (part.section !== testSectionOf(level, t)) add('mock.partInWrongSection', level, { itemType: t, section: part.section })
        for (const q of part.questions) if (q.itemType !== t || q.section !== undefined) add('mock.questionTags', level, { qid: q.qid })
        if (LISTENING_FORMAT[t]) for (const q of part.questions) if (q.kind === 'mc' && q.clip?.format !== LISTENING_FORMAT[t]) add('mock.listeningFormat', level, { qid: q.qid })
      }
      for (const p of parts) if (!g.mock[p.itemType]) add('mock.unplannedPart', level, { itemType: p.itemType })
      // order of the parts inside each section follows the official order
      for (const s of sections) {
        const idx = s.parts.map((p) => ITEM_TYPES.indexOf(p.itemType))
        if (idx.some((x, i) => i > 0 && x < idx[i - 1])) add('mock.partOrder', level, { section: s.id })
      }
      const qids = all.map((q) => q.qid)
      if (new Set(qids).size !== qids.length) add('mock.dupQid', level, { seed, dup: qids.filter((x, i) => qids.indexOf(x) !== i) })
      const keys = all.map(contentKey)
      if (new Set(keys).size !== keys.length) add('mock.dupQuestion', level, { seed, dup: keys.filter((x, i) => keys.indexOf(x) !== i).map((k) => k.slice(0, 120)) })
      // the same word or grammar point behind two questions
      const seen = new Map<string, string>()
      for (const q of all) {
        if (!['kanjiReading', 'orthography', 'context', 'usage', 'grammarForm', 'sentenceOrder'].includes(q.itemType ?? '')) continue
        for (const id of q.itemIds) {
          if (seen.has(id) && seen.get(id) !== q.itemType) {
            reuse++
            add('mock.sameItemTwice', level, { seed, id, in: [seen.get(id), q.itemType] }, 30)
          }
          seen.set(id, q.itemType!)
        }
      }
      for (const q of all) {
        if (q.kind === 'mc') checkMc(level, `mock ${q.qid}`, q, q.variant === 'listening' ? [3, 4] : 4)
        const problem = verifyKey(data, q, 'mock')
        if (problem) add('mock.key', level, { seed, qid: q.qid, problem })
      }

      // ----- scoring -----
      const right = new Map(all.map((q) => [q.qid, q.answer] as const))
      const perfect = scoreMock(level, g, all, right)
      if (perfect.total.score !== g.total.max || !perfect.passed || perfect.sections.some((s) => s.score !== s.max)) add('mock.scorePerfect', level, { seed, total: perfect.total, sections: perfect.sections })
      if (perfect.weakIds.length) add('mock.scorePerfectWeak', level, { seed })
      const zero = scoreMock(level, g, all, new Map())
      if (zero.total.score !== 0 || zero.passed) add('mock.scoreEmpty', level, { seed, total: zero.total })
      // random answers: recompute by hand
      const rng = mulberry32(seed)
      const ans = new Map<string, number | null>()
      for (const q of all) ans.set(q.qid, rng() < 0.6 ? q.answer : rng() < 0.2 ? null : (q.answer + 1) % 3)
      const sc = scoreMock(level, g, all, ans)
      let sum = 0
      for (const s of g.scoring) {
        const qs = all.filter((q) => scoringSectionOf(level, q.itemType!) === s.id)
        const correct = qs.filter((q) => ans.get(q.qid) === q.answer).length
        const score = qs.length ? Math.round((s.max * correct) / qs.length) : 0
        sum += score
        const got = sc.sections.find((x) => x.id === s.id)!
        if (got.correct !== correct || got.total !== qs.length || got.score !== score || got.passed !== score >= s.pass) add('mock.scoreSection', level, { seed, section: s.id, got, correct, total: qs.length, score })
        if (qs.length === 0) add('mock.scoringSectionEmpty', level, { section: s.id })
      }
      if (sc.total.score !== sum || sc.passed !== (sum >= g.total.pass && sc.sections.every((s) => s.passed))) add('mock.scoreTotal', level, { seed, total: sc.total, sum })
      const partSum = sc.parts.reduce((n, p) => n + p.total, 0)
      if (partSum !== all.length) add('mock.scoreParts', level, { seed, partSum, n: all.length })
      for (const q of all) if (!scoringSectionOfOk(level, q.itemType!, g)) add('mock.scoringSectionUnknown', level, { itemType: q.itemType })
    }
    stats[`mock.${level}`] = {
      mocksBuilt: MOCKS,
      questions: { min: Math.min(...sizes), max: Math.max(...sizes) },
      perSection: Object.fromEntries(Object.entries(perSection).map(([k, v]) => [k, `${Math.min(...v)}–${Math.max(...v)} questions in ${g.sections.find((s) => s.id === k)!.minutes} min`])),
      sameItemBehindTwoQuestions: reuse,
      supply: Object.fromEntries(planned.map(([t, n]) => [t, `${n}/${supply[t]}`])),
    }
  }

  // ===== checkpoints =====
  for (const data of levels) {
    if (data.vocab.length === 0) continue
    const level = data.level
    const sizes: number[] = []
    const sectionCounts: Record<string, Set<number>> = {}
    let sameWordTwice = 0
    for (let seed = 1; seed <= CHECKPOINTS; seed++) {
      const qs = buildCheckpoint(data, mulberry32(seed * 104729))
      count(level, 'checkpoint', qs.length)
      sizes.push(qs.length)
      const bySection = new Map<string, ChoiceQuestion[]>()
      for (const q of qs) {
        if (!q.section) add('checkpoint.noSection', level, { qid: q.qid })
        bySection.set(q.section ?? '?', [...(bySection.get(q.section ?? '?') ?? []), q])
      }
      for (const id of SECTIONS) {
        const n = bySection.get(id)?.length ?? 0
        ;(sectionCounts[id] ??= new Set()).add(n)
        let expected: number
        if (id === 'reading') {
          const passageId = (bySection.get('reading')?.[0] as McQuestion | undefined)?.passage?.id
          expected = data.checkpoint?.passages.find((p) => p.id === passageId)?.questions.length ?? 0
        } else if (id === 'usage') expected = Math.min(DEFAULT_COUNTS.usage, data.checkpoint?.usage?.length ?? 0)
        else if (id === 'wordFormation') expected = Math.min(DEFAULT_COUNTS.wordFormation, data.checkpoint?.wordFormation?.length ?? 0)
        else expected = DEFAULT_COUNTS[id]
        if (n !== expected) add('checkpoint.sectionCount', level, { seed, section: id, got: n, expected })
      }
      // questions come out in section order
      const order = qs.map((q) => SECTIONS.indexOf(q.section!))
      if (order.some((x, i) => i > 0 && x < order[i - 1])) add('checkpoint.sectionOrder', level, { seed })
      const qids = qs.map((q) => q.qid)
      if (new Set(qids).size !== qids.length) add('checkpoint.dupQid', level, { seed, dup: qids.filter((x, i) => qids.indexOf(x) !== i) })
      const keys = qs.map(contentKey)
      if (new Set(keys).size !== keys.length) add('checkpoint.dupQuestion', level, { seed })
      const seen = new Map<string, string>()
      for (const q of qs) {
        if (!['kanjiReading', 'kanjiWriting', 'context', 'usage', 'grammar', 'order', 'conjugation'].includes(q.section ?? '')) continue
        for (const raw of q.itemIds) {
          const id = raw.split('#')[0]
          if (seen.has(id) && seen.get(id) !== q.section) {
            sameWordTwice++
            add('checkpoint.sameItemTwice', level, { seed, id, in: [seen.get(id), q.section] }, 30)
          } else if (seen.has(id)) add('checkpoint.sameItemTwiceInSection', level, { seed, id, section: q.section })
          seen.set(id, q.section!)
        }
      }
      for (const q of qs) {
        if (q.kind === 'mc') checkMc(level, `checkpoint ${q.qid}`, q, 4)
        const problem = verifyKey(data, q, 'checkpoint')
        if (problem) add('checkpoint.key', level, { seed, qid: q.qid, problem })
      }
      // scoring
      const total = qs.length
      const all = scoreCheckpoint(qs, qs.map((q) => q.answer))
      if (all.percent !== 100 || !all.passed || all.correct !== total || all.weakIds.length) add('checkpoint.scorePerfect', level, { seed })
      const none = scoreCheckpoint(qs, qs.map(() => null))
      if (none.percent !== 0 || none.passed) add('checkpoint.scoreEmpty', level, { seed })
      for (const k of [Math.ceil(total * 0.7), Math.ceil(total * 0.7) - 1]) {
        const a = qs.map((q, i) => (i < k ? q.answer : (q.answer + 1) % 2))
        const r = scoreCheckpoint(qs, a)
        const pct = Math.floor((k / total) * 100)
        if (r.correct !== k || r.percent !== pct || r.passed !== pct >= PASS_MARK) add('checkpoint.scorePass', level, { seed, k, total, r: { percent: r.percent, passed: r.passed } })
        if (r.sections.reduce((n, s) => n + s.total, 0) !== total || r.sections.reduce((n, s) => n + s.correct, 0) !== k) add('checkpoint.scoreSections', level, { seed })
      }
    }
    const reading = data.checkpoint?.passages[0]?.questions.length ?? 0
    const pageSections = SECTIONS.filter((id) => (id !== 'usage' || (data.checkpoint?.usage?.length ?? 0) > 0) && (id !== 'wordFormation' || (data.checkpoint?.wordFormation?.length ?? 0) > 0))
    const approx = pageSections.reduce((n, id) => n + (id === 'reading' ? DEFAULT_COUNTS.reading * reading : DEFAULT_COUNTS[id]), 0)
    if (approx < Math.min(...sizes) || approx > Math.max(...sizes)) add('checkpoint.announcedCount', level, { announced: approx, built: [Math.min(...sizes), Math.max(...sizes)] })
    const min = Math.min(...sizes)
    stats[`checkpoint.${level}`] = {
      built: CHECKPOINTS,
      questions: { min, max: Math.max(...sizes), announcedOnPage: approx },
      perSection: Object.fromEntries(Object.entries(sectionCounts).map(([k, v]) => [k, [...v].join('/')])),
      correctNeededToPass: `${Math.ceil(min * 0.7)} of ${min}`,
      sameWordInTwoSections: sameWordTwice,
    }
  }

  // ===== placement =====
  {
    const contents = levels.filter((l) => l.vocab.length > 0)
    for (let seed = 1; seed <= PLACEMENTS; seed++) {
      const qs = buildPlacement(contents, mulberry32(seed * 31337))
      count('placement', 'placement', qs.length)
      if (qs.length !== contents.length * PLACEMENT_PER_LEVEL) add('placement.size', 'all', { seed, n: qs.length })
      const lvOrder = qs.map((q) => LEVELS.indexOf(q.level!))
      if (lvOrder.some((x, i) => i > 0 && x < lvOrder[i - 1])) add('placement.levelOrder', 'all', { seed })
      for (const data of contents) {
        const mine = qs.filter((q) => q.level === data.level)
        const kinds = mine.map((q) => (q.kind === 'mc' ? q.variant : q.kind))
        const n = (k: string) => kinds.filter((x) => x === k).length
        if (mine.length !== PLACEMENT_PER_LEVEL || n('kanjiRead') !== 2 || n('ja2m') !== 4 || n('fill') + n('particle') !== 4) add('placement.mix', data.level, { seed, kinds })
        const ids = mine.flatMap((q) => q.itemIds)
        if (new Set(ids).size !== ids.length) add('placement.sameItemTwice', data.level, { seed })
        for (const q of mine) {
          if (q.section !== undefined) add('placement.sectionSet', data.level, { qid: q.qid })
          if (q.kind === 'mc') checkMc(data.level, `placement ${q.qid}`, q, 4)
          const problem = verifyKey(data, q, 'placement')
          if (problem) add('placement.key', data.level, { seed, qid: q.qid, problem })
        }
      }
      const qids = qs.map((q) => q.qid)
      if (new Set(qids).size !== qids.length) add('placement.dupQid', 'all', { seed })
      // scoring: pass the first k levels exactly at 7/10, fail the next at 6/10
      for (let k = 0; k <= contents.length; k++) {
        const seenPer = new Map<Level, number>()
        const answers = qs.map((q) => {
          const i = seenPer.get(q.level!) ?? 0
          seenPer.set(q.level!, i + 1)
          const li = contents.findIndex((c) => c.level === q.level)
          const need = li < k ? 7 : 6
          return i < need ? q.answer : null
        })
        const r = scorePlacement(qs, answers)
        const expectRecommended = k >= contents.length ? contents[contents.length - 1].level : contents[k].level
        if (r.recommended !== expectRecommended || r.clearedAll !== (k >= contents.length)) add('placement.score', 'all', { seed, k, r })
        for (const l of r.levels) if (l.total !== 10 || l.percent !== Math.floor((l.correct / l.total) * 100) || l.passed !== l.percent >= PASS_MARK) add('placement.scoreLevel', 'all', { seed, l })
      }
    }
    // a level failed below a level passed: where does the learner start?
    const qs = buildPlacement(contents, mulberry32(1))
    const answers = qs.map((q) => (q.level === 'N5' ? null : q.answer))
    const r = scorePlacement(qs, answers)
    stats['placement'] = {
      built: PLACEMENTS,
      questions: qs.length,
      perLevel: '2 kanji reading + 4 meaning + 4 grammar',
      passPerLevel: '7 of 10',
      failN5PassRest: { recommended: r.recommended, clearedAll: r.clearedAll },
    }
  }
}

function scoringSectionOfOk(level: Level, t: ItemType, g: Guide['levels'][number]): boolean {
  return g.scoring.some((s) => s.id === scoringSectionOf(level, t))
}

export { stripFurigana }
