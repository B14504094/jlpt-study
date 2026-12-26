/**
 * Merges the two judges' verdicts: an option stays only when both passed it.
 *
 *   npx tsx scripts/judge/apply.ts <set> …
 *
 * Writes the surviving option sets to src/data/checked/<level>.json, the id and content hash of every question that
 * passed to content/judged.json, and what failed (with the judges' reasons) to .judge/fails.json. Sets judged later
 * (`redo`) go on top of what is there. The judges' notes in .judge are not on main: see PROGRESS.md.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { LEVELS, type Drill, type ExtraFile, type Level, type Tag } from '../../src/data/schema.ts'
import { MIN_WRONG, spellingsFor, type CheckedFile, type FalseFriendTrap, type OwnSentence, type StoredGrammar, type StoredKanji, type StoredVocab } from '../../src/lib/checked.ts'
import { drillsText } from '../lib/drills.ts'
import { extraText } from '../lib/extra.ts'
import { batchProblem, lettersOf, load, readVerdicts, type Index, type Verdict } from './verdicts.ts'
import { ctxFor, neverInContext, sayable, taughtWords } from './candidates.ts'
import { authored, byId, controlRows, derived, files, forms, type Row } from './sets.ts'
import { CHECKED, LEDGER, checkedText, lines,  contentHash, formKey, groupEntry, isForm, ledgerProblem, readChecked, readJson, readLedger, storedAuthored, storedDerived, storedItems, type Ledger, type Stored } from './stored.ts'

/** How many of the passed options are kept: enough to vary, not more to download. */
const KEEP = { m: 3, cx: 4, sy: 3, kr: 4, kw: 4, km: 4, ko: 4, kf: 4, pattern: 4, in: 3, out: 2 }

export interface Fail {
  key: string
  type: string
  level: string
  line: string
  a: string
  b: string
}

const checked = readChecked()
const ledger = readLedger()
const fails: Fail[] = []
const readings: string[] = []
/**
 * Conjugation and verb-group rows, which are rules in code: the words that passed, and per judged conjugation
 * (`conj:<class>:<form>=<word>`) the question with the options that passed.
 */
const groupPassed: Ledger = {}
const conjPassed = new Map<string, Pick<Stored, 'q' | 'a' | 'w'>>()
/** The conjugations and group words the judges of this run read. */
const formsRead = new Set<string>()
/** Written questions and the ones made from them that passed, by key. */
const passed = new Map<string, Row>()

/** Options struck out by hand while reading samples of what the judges passed (.judge/mine.json). */
const mine = readJson<Record<string, string[]>>('.judge/mine.json', {})

const L = 'abcdefghij'
/** Is another word taught by the lesson of this one (an id in the same level)? */
const taughtFor = (level: Level, id: string) => {
  const lesson = byId.get(id)!.lesson
  const key = `${level} ${lesson}`
  const set = taughtSets.get(key) ?? new Set(taughtWords(ctxFor(files, level, 'vocab', lesson)).map((v) => v.id))
  taughtSets.set(key, set)
  return (other: string) => set.has(other)
}
const taughtSets = new Map<string, Set<string>>()
const vocabOf = (l: Level, id: string): Partial<StoredVocab> => ((checked.get(l)!.vocab as Record<string, Partial<StoredVocab>>)[id] ??= {})
const kanjiOf = (l: Level, id: string): Partial<StoredKanji> => ((checked.get(l)!.kanji as Record<string, Partial<StoredKanji>>)[id] ??= {})
const grammarOf = (l: Level, id: string): Partial<StoredGrammar> => ((checked.get(l)!.grammar as Record<string, Partial<StoredGrammar>>)[id] ??= {})

/** The base word each typed blank shows today: one judged with another (かかる for 書かれました) does not count. */
let bases: Map<string, string> | undefined
const baseNow = () => (bases ??= new Map(derived().filter((r) => r.type === 'typed' && r.key.startsWith('typed')).map((r) => [r.key, (r.data as { base: string }).base])))

/** Lists that lost an option in this run and are otherwise as they were passed. */
const shortened = new Set<string>()
function applyRow(r: Row, A: Verdict, B: Verdict) {
  const flagged = new Set([...lettersOf(A.flags), ...lettersOf(B.flags)])
  const ans = flagged.has('ANS') || !!mine[r.key]?.includes('ANS')
  const bothOk = A.ok && B.ok
  const fail = () => fails.push({ key: r.key, type: r.type, level: r.level, line: r.line, a: `${A.flags.join(',')} | ${A.why}`, b: `${B.flags.join(',')} | ${B.why}` })
  const level = r.level as Level
  const [type, id] = r.key.split(':')
  const at = r.key.split(':')[2]
  const keep = <T,>(xs: readonly T[], letters: string, n: number): T[] => xs.filter((_, i) => !flagged.has(letters[i])).slice(0, n)
  for (const f of [...A.flags, ...B.flags]) if (f.startsWith('R:')) readings.push(`${r.key} ${r.q} ${f}`)
  switch (type) {
    case 'm': {
      // A practice question shows only words taught by then.
      const w = keep(r.data as string[], L, 9).filter(taughtFor(level, id)).slice(0, KEEP.m)
      if (!ans && w.length >= MIN_WRONG) vocabOf(level, id).m = w
      // A later round with too few taught words (the first lessons): the set that passed before stays.
      else if (!vocabOf(level, id).m) fail()
      return
    }
    case 'cx': {
      const all = keep(r.data as string[], L, 99).filter((o) => !neverInContext(byId.get(o)!) && !mine[r.key]?.includes(byId.get(o)!.word))
      const taught = all.filter(taughtFor(level, id))
      const w = (taught.length >= MIN_WRONG ? taught : all).slice(0, KEEP.cx)
      const v = vocabOf(level, id)
      delete v.cx
      delete v.late
      if (ans || w.length < MIN_WRONG) return fail()
      v.cx = w
      if (taught.length < MIN_WRONG) v.late = true
      return
    }
    case 'sy': {
      const d = r.data as { a: string; w: string[] }
      const w = keep(d.w, L, KEEP.sy)
      if (!ans && w.length >= MIN_WRONG) vocabOf(level, id).sy = { a: d.a, w }
      else fail()
      return
    }
    case 'ff': {
      // What the characters mean in Chinese has to be wrong in Japanese, or the question has no trap.
      const v = vocabOf(level, id)
      delete v.ff
      if (ans || flagged.has('a')) return fail()
      v.ff = r.data as FalseFriendTrap
      const m = keep(v.m ?? [], L.slice(1), 9)
      if (m.length >= MIN_WRONG) v.m = m
      return
    }
    case 'ax': {
      const v = vocabOf(level, id)
      delete v.ax
      const { s, kind } = r.data as { s?: OwnSentence; kind: 'fill' | 'read' }
      const w = r.w.filter((_, i) => !flagged.has(L[i]))
      if (ans || w.length < MIN_WRONG) return fail()
      v.ax = { [kind]: w, ...(s && { s }) }
      return
    }
    case 'kz': {
      const v = vocabOf(level, id)
      const { must, half } = r.data as { must: string[]; half?: string }
      delete v.kz
      const bad = r.w.filter((_, i) => flagged.has(L[i]))
      const good = must.filter((w) => !bad.includes(w))
      // A general wrong spelling that these judges flag is dropped everywhere.
      if (v.kw && bad.some((w) => v.kw!.includes(w))) {
        // (The rest of the list was passed before, and stays passed.)
        const was = storedItems(level, checked.get(level)!).find((x) => x.key === `kw:${id}`)
        if (was && !ledgerProblem(was, ledger)) shortened.add(was.key)
        const kw = v.kw.filter((w) => !bad.includes(w))
        if (kw.length >= MIN_WRONG) v.kw = kw
        else return fail()
      }
      const kz = { must: good, ...(half && !bad.includes(half) && { half }) }
      // Only options these judges read: more of the general ones are not added in the place of a flagged one.
      if (ans || !good.length || spellingsFor({ kz, kw: v.kw }).length < MIN_WRONG || spellingsFor({ kz, kw: v.kw }).some((w) => !r.w.includes(w))) return fail()
      v.kz = kz
      return
    }
    case 'odk':
    case 'odd': {
      const d = r.data as { tag: Tag; in: string[]; out: string[] }
      const members = keep(d.in, 'bcdefg', KEEP.in)
      const out = keep(d.out, 'vwxyz', KEEP.out)
      if (!ans && !flagged.has('a') && members.length >= 2 && out.length) vocabOf(level, id)[type] = { tag: d.tag, in: members, out }
      else fail()
      return
    }
    case 'kanjiword': {
      const d = r.data as { kr: string[]; kw: string[] }
      const kr = keep(d.kr, 'abcde', 9).filter(sayable).slice(0, KEEP.kr)
      const kw = keep(d.kw, 'pqrst', KEEP.kw)
      const v = vocabOf(level, id)
      if (!ans && kr.length >= MIN_WRONG) v.kr = kr
      if (!ans && kw.length >= MIN_WRONG) v.kw = kw
      if (ans || (d.kr.length >= MIN_WRONG && !v.kr) || (d.kw.length >= MIN_WRONG && !v.kw)) fail()
      return
    }
    case 'match': {
      const ids = r.data as string[]
      for (const x of ids) delete vocabOf(level, x).clash
      for (const p of [...A.flags, ...B.flags]) {
        const m = /^(\d+)-(\d+)$/.exec(p)
        const [x, y] = m ? [ids[Number(m[1]) - 1], ids[Number(m[2]) - 1]] : []
        if (!x || !y || x === y) continue
        for (const [u, w] of [[x, y], [y, x]]) vocabOf(level, u).clash = [...new Set([...(vocabOf(level, u).clash ?? []), w])].sort()
      }
      return
    }
    case 'mp':
      if (!bothOk) return fail()
      {
        const b = r.data as { itemId: string; word: string; reading: string }
        const v = vocabOf(level, id)
        v.mp = [...(v.mp ?? []).filter((x) => x.id !== b.itemId), { id: b.itemId, word: b.word, reading: b.reading }]
      }
      return
    case 'km': {
      const w = keep(r.data as string[], L, KEEP.km)
      if (!ans && w.length >= MIN_WRONG) kanjiOf(level, id).m = w
      else fail()
      return
    }
    case 'ko': {
      const w = keep(r.w, L, 9).filter(sayable).slice(0, KEEP.ko)
      // (No set is better than one with readings nobody would believe.)
      if (!ans && w.length >= MIN_WRONG) kanjiOf(level, id).own = { a: r.a, w }
      else {
        delete kanjiOf(level, id).own
        fail()
      }
      return
    }
    case 'kf': {
      const w = keep(r.w, L, KEEP.kf)
      if (!ans && w.length >= MIN_WRONG) kanjiOf(level, id).fill = { v: r.data as string, w }
      else fail()
      return
    }
    case 'parts': {
      const w = keep(r.w, L, 4)
      if (!ans && w.length >= MIN_WRONG) kanjiOf(level, id).parts = w
      else fail()
      return
    }
    case 'pattern': {
      const w = keep(r.data as string[], L, KEEP.pattern)
      if (!ans && w.length >= MIN_WRONG) grammarOf(level, id).pattern = w
      else fail()
      return
    }
    case 'group': {
      // Word by word: the judges name the words that are not in the group.
      const out = [...A.flags, ...B.flags]
      for (const w of r.w) formsRead.add(groupEntry(id, w)[0])
      for (const w of r.w) if (!ans && !out.includes(w)) {
        const [key, hash] = groupEntry(id, w)
        groupPassed[key] = hash
      }
      if (out.some((f) => !r.w.includes(f))) console.log(`${r.key}: unknown word in ${out.join(',')}`)
      if (!bothOk) fail()
      return
    }
    case 'conj': {
      formsRead.add(formKey(r))
      if (!ans) conjPassed.set(formKey(r), { q: r.q, a: r.a, w: r.w.filter((_, i) => !flagged.has(String(i + 1))) })
      if (!bothOk) fail()
      return
    }
    case 'order': {
      // Every order either judge found counts: a good order may never be marked wrong, and ★ must be the same in all.
      const also = ans ? [] : [...new Set([...A.flags, ...B.flags].filter((f) => /^[A-D]{4}$/.test(f) && new Set(f).size === 4 && f !== 'ABCD'))].sort()
      const orders = ['ABCD', ...also].map((o) => [...o].map((c) => 'ABCD'.indexOf(c)))
      const star = [0, 1, 2, 3].filter((s) => orders.every((o) => o[s] === s))
      const g = grammarOf(level, id)
      const list = [...(g.order ?? [])]
      while (list.length < Number(at)) list.push({ star: [] })
      list[Number(at)] = { star, ...(also.length && { also: orders.slice(1) }) }
      if (ans || !star.length) return fail()
      g.order = list
      passed.set(r.key, { ...r, w: also })
      return
    }
    case 'cz':
    case 'typed': {
      // Other answers count when both judges give them; one judge's alone leaves the question open to argument, so it
      // is read again (`typed2`) with every answer listed. There each judge may strike one out (NO:…) or add one.
      const [box, name] = type === 'cz' ? [vocabOf(level, id), 'cz' as const] : [(grammarOf(level, id).typed ??= {}), at]
      const data = r.data as { base: string; s: string; en: string; zhHant: string; accept?: string[] }
      const flags = [...new Set([...A.flags, ...B.flags])]
      const no = new Set(flags.filter((f) => f.startsWith('NO:')).map((f) => f.slice(3)))
      const extra = [...new Set([...(data.accept ?? []), ...flags.filter((f) => !f.startsWith('NO:'))])].filter((x) => !no.has(x))
      const shared = data.accept ? extra : extra.filter((x) => A.flags.includes(x) && B.flags.includes(x))
      const stale = type === 'typed' && baseNow().get(r.key) !== data.base
      // More than this many right answers is an open question.
      if (ans || stale || shared.length !== extra.length || shared.length > 6) {
        delete (box as Record<string, unknown>)[name]
        return fail()
      }
      const accept = shared.length ? { accept: shared } : {}
      if (type === 'typed') grammarOf(level, id).typed![at] = { base: data.base, ...accept }
      else vocabOf(level, id).cz = { s: data.s, en: data.en, zhHant: data.zhHant, ...accept }
      passed.set(r.key, { ...r, w: shared })
      return
    }
    case 'spot': {
      const box = (grammarOf(level, id).spot ??= {})
      delete box[at]
      if (!bothOk) return fail()
      box[at] = [r.data as number]
      passed.set(r.key, r)
      return
    }
    case 'rewrite': {
      const box = (grammarOf(level, id).rewrite ??= {})
      delete box[at]
      if (!bothOk) return fail()
      box[at] = r.data as { v: string; t: string }
      passed.set(r.key, r)
      return
    }
    case 'drill': {
      // Fewer options are still a question; anything else the judges say needs another text (scripts/drills.ts fails).
      const w = keep(r.w, L, 9)
      if ([...flagged].some((f) => !L.includes(f)) || w.length < DRILL_WRONG) return fail()
      if (!bothOk && w.length === r.w.length) return fail()
      if (w.length < r.w.length) shorter.set(id, r.w.map((_, i) => !flagged.has(L[i])))
      passed.set(r.key, { ...r, w })
      return
    }
    case 'sent':
    case 'talk': {
      // T: another word could be typed there, given the meaning. It is still a question with options.
      const more = [...flagged].filter((f) => !L.includes(f) && !(type === 'sent' && f === 'T'))
      const w = keep(r.w, L, 9)
      if (more.length || w.length < (type === 'sent' ? 3 : 2)) return fail()
      if (!bothOk && w.length === r.w.length && !flagged.has('T')) return fail()
      if (flagged.has('T')) untyped.add(id)
      if (w.length < r.w.length) shorterExtra.set(r.key, r.w.map((_, i) => !flagged.has(L[i])))
      passed.set(r.key, { ...r, w })
      return
    }
    default:
      if (!bothOk) return fail()
      passed.set(r.key, r)
  }
}

/** The fewest wrong options of a written question of a lesson (scripts/lib/drills.ts). */
const DRILL_WRONG = 2
/** Written questions of the lessons that lose an option: which of their wrong ones stay. */
const shorter = new Map<string, boolean[]>()
function shortenDrills() {
  if (!shorter.size) return
  for (const l of LEVELS) {
    const file = `content/drills/${l.toLowerCase()}.json`
    const drills = readJson<Drill[]>(file, [])
    if (!drills.some((d) => shorter.has(d.id))) continue
    // Only while the question still has all the options the judges read: applying a set twice takes nothing more away.
    for (const d of drills) if (shorter.get(d.id)?.length === d.wrong.length) d.wrong = (d.wrong as string[]).filter((_, i) => shorter.get(d.id)![i])
    for (const f of [file, `src/data/drills/${l.toLowerCase()}.json`]) writeFileSync(f, drillsText(drills))
  }
  console.log(`${shorter.size} written questions lost an option`)
}

/** The same for the further sentences and talks; `untyped`: sentences that are only asked with options. */
const shorterExtra = new Map<string, boolean[]>()
const untyped = new Set<string>()
function shortenExtra() {
  if (!shorterExtra.size && !untyped.size) return
  for (const l of LEVELS) {
    const file = `content/extra/${l.toLowerCase()}.json`
    const x = readJson<ExtraFile>(file, { sentences: [], dialogues: [] })
    const cut = <T,>(key: string, wrong: T[]) => (shorterExtra.get(key)?.length === wrong.length ? wrong.filter((_, i) => shorterExtra.get(key)![i]) : wrong)
    for (const s of x.sentences) {
      s.wrong = cut(`sent:${s.id}`, s.wrong)
      if (untyped.has(s.id)) s.typed = false
    }
    for (const d of x.dialogues) d.questions.forEach((q, i) => (q.wrong = cut(`talk:${d.id}:${i}`, q.wrong)))
    if (x.sentences.length || x.dialogues.length) for (const f of [file, `src/data/extra/${l.toLowerCase()}.json`]) writeFileSync(f, extraText(x))
  }
  console.log(`${shorterExtra.size} further questions lost an option; ${untyped.size} sentences are only asked with options`)
}

/** The rows read in these sets, by the question they decide on (`rowKey`). */
const readNow = new Map<string, Row[]>()
/** One row gives both kanji-word questions of a word, and the homophone pairs of a word are numbered in the rows. */
const rowKey = (key: string) => {
  const [type, id] = key.split(':')
  return type === 'kr' || type === 'kw' ? `kanjiword:${id}` : type === 'mp' ? `mp:${id}` : key
}
/** Whether a row showed the judges this question as it is now. */
const sameText = (r: Row, x: Stored) => (r.type === 'odd' ? r.q === x.q && r.line.includes(x.a) : r.type === 'match' ? r.line === x.q : r.q === x.q && r.a === x.a)

const sets = process.argv.slice(2)
for (const set of sets) {
  const index = load<Index>(set, 'index.json')
  const rows = new Map(load<Row[]>(set, 'rows.json').map((r) => [r.key, r]))
  const planted = controlRows([...new Set(index.map((b) => b.type))])
  const controls = new Map(planted.map((r) => [r.key, (r.data as { bad: string }).bad]))
  const answers = new Map([...planted, ...rows.values()].map((r) => [r.key, r.a]))
  for (const b of index) {
    const A = readVerdicts(set, 'A', b.batch)
    const B = readVerdicts(set, 'B', b.batch)
    const copied = ['drill', 'sent', 'talk', 'text'].includes(b.type) ? answers : undefined
    const [a, z] = [batchProblem(b.keys, A, controls, copied), batchProblem(b.keys, B, controls, copied)]
    const p = [a && `A: ${a}`, z && `B: ${z}`].filter(Boolean).join('; ')
    if (p) {
      console.log(`skipped ${set} ${b.batch}: ${p}`)
      continue
    }
    b.keys.forEach((k, i) => {
      if (k.startsWith('control:')) return
      const r = rows.get(k)!
      applyRow(r, A!.get(i + 1)!, B!.get(i + 1)!)
      readNow.set(rowKey(k), [...(readNow.get(rowKey(k)) ?? []), r])
    })
  }
}

shortenDrills()
shortenExtra()

// Drop entries with nothing in them, and orders past the point's exercises.
for (const f of checked.values())
  for (const box of [f.vocab, f.grammar, f.kanji] as Record<string, object>[])
    for (const [id, x] of Object.entries(box)) if (!Object.values(x).some((v) => v && (typeof v !== 'object' || Object.keys(v).length))) delete box[id]

/** The ledger line of a stored question: kept when it still holds, else written from what was passed now. */
const now = (x: Stored, ok: boolean) => {
  if (ok) ledger[x.key] = contentHash(x)
  else if (ledger[x.key] !== undefined && ledgerProblem(x, ledger)) delete ledger[x.key]
}
const written = authored()
const live = new Set<string>()
for (const x of [...storedAuthored(checked, written), ...storedDerived(checked)]) {
  live.add(x.key)
  const p = passed.get(x.key)
  // The text judged must be the text in the content now.
  now(x, !!p && p.q === x.q && p.a === x.a && p.w.length === x.w.length && p.w.every((w) => x.w.includes(w)))
}
for (const l of LEVELS)
  for (const x of storedItems(l, checked.get(l)!)) {
    live.add(x.key)
    // Passed only as the judges of these sets read it: a word or kanji edited since then has to be judged again.
    now(x, shortened.has(x.key) || (readNow.get(rowKey(x.key)) ?? []).some((r) => sameText(r, x)))
  }
for (const k of Object.keys(ledger)) if (!isForm(k) && !live.has(k)) delete ledger[k]
if (formsRead.size) {
  // As the rules make them now: every option has to be one that passed. A form these judges did not read stays as it was.
  const made = new Set<string>()
  const set = (key: string, hash: string | undefined) => {
    made.add(key)
    if (!formsRead.has(key)) return
    if (hash) ledger[key] = hash
    else delete ledger[key]
  }
  for (const r of forms()) {
    if (r.type === 'group') for (const [key, hash] of r.w.map((w) => groupEntry(r.key.split(':')[1], w))) set(key, groupPassed[key] && hash)
    if (r.type !== 'conj') continue
    const p = conjPassed.get(formKey(r))
    set(formKey(r), p && p.q === r.q && p.a === r.a && r.w.every((w) => p.w.includes(w)) ? contentHash(r) : undefined)
  }
  for (const k of Object.keys(ledger)) if (isForm(k) && !made.has(k)) delete ledger[k]
}

mkdirSync('src/data/checked', { recursive: true })
for (const l of LEVELS) {
  const f: CheckedFile = checked.get(l)!
  writeFileSync(CHECKED(l), checkedText(f))
}
writeFileSync(LEDGER, `${lines(ledger)}\n`)
mkdirSync('.judge', { recursive: true })
writeFileSync('.judge/fails.json', JSON.stringify(fails, null, 1))
if (readings.length) writeFileSync('.judge/readings.txt', `${[...new Set(readings)].join('\n')}\n`)
const tally: Record<string, number> = {}
for (const f of fails) tally[`${f.level} ${f.type}`] = (tally[`${f.level} ${f.type}`] ?? 0) + 1
console.log('failed:', fails.length, tally)
console.log('passed:', Object.keys(ledger).length)
