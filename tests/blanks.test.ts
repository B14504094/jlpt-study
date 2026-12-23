import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { poolOf, quizContents } from '../scripts/lib/pool.ts'
import { McView, OrderView, TypeView } from '../src/components/questions.tsx'
import { BLANK, LEVELS } from '../src/data/schema.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'

// What stands in the blank of a question, taken from the page itself, for every question of the site that has one.
const nothing = () => {}
const text = (html: string) =>
  html
    .replace(/<rt[^>]*>.*?<\/rt>/g, '')
    .replace(/<[^>]+>/g, '')
    .trim()

/** The contents of the elements with a class (elements of the same name inside them included). */
function inside(html: string, cls: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(new RegExp(`<span class="(?:[^"]* )?${cls}(?: [^"]*)?"[^>]*>`, 'g'))) {
    let depth = 1
    let at = m.index + m[0].length
    const from = at
    while (depth) {
      const close = html.indexOf('</span>', at)
      const open = html.indexOf('<span', at)
      if (open >= 0 && open < close) {
        depth += 1
        at = open + 5
      } else {
        depth -= 1
        at = close + 7
      }
    }
    out.push(html.slice(from, at - 7))
  }
  return out
}

function blankOf(q: Question): { view: (revealed: boolean) => ReactElement; answer: string; options?: string[] } | undefined {
  const choice = (revealed: boolean) => ({ selected: null, revealed, onSelect: nothing })
  if (q.kind === 'order') {
    const mark = /^[。、？！」]+/.exec(q.suffix)?.[0] ?? ''
    return { view: (r) => createElement(OrderView, { q, ...choice(r) }), answer: q.correct.map((i) => stripFurigana(q.pieces[i])).join('') + mark }
  }
  if (q.kind === 'type' && q.sentence?.t === 'ja' && q.sentence.furi.includes(BLANK))
    return { view: (revealed) => createElement(TypeView, { q, item: undefined, revealed, correct: false, onSubmit: nothing }), answer: stripFurigana(q.answer ?? q.reading) }
  if (q.kind !== 'mc' || q.prompt?.t !== 'ja' || !/（(　|[１-９])）/.test(q.prompt.furi)) return undefined
  const options = q.options.map((o) => (o.t === 'ja' ? stripFurigana(o.furi) : ''))
  return { view: (r) => createElement(McView, { q, quiet: true, ...choice(r) }), answer: options[q.answer], options }
}

describe('the blank of a question', () => {
  const contents = quizContents()
  const seen = new Map<string, { q: Question; key: string }>()
  for (const reader of ['chinese', 'other'] as const)
    for (const level of LEVELS)
      for (const { unit, types } of poolOf(level, contents[reader]))
        for (const type of types) {
          const q = unit.make(type, mulberry32(7))
          if (q && blankOf(q)) seen.set(`${type} ${JSON.stringify(q.kind === 'mc' ? [q.prompt, q.options, q.passage?.id] : q.kind === 'order' ? [q.prefix, q.pieces] : q.kind === 'type' ? [q.sentence, q.answer] : q.qid)}`, { q, key: `${type} ${unit.key}` })
        }

  it('holds the words of the answer once answered, never the number of an option, in every question', () => {
    const wrong: string[] = []
    let long = 0
    for (const { q, key } of seen.values()) {
      const { view, answer, options } = blankOf(q)!
      const html = renderToStaticMarkup(view(true))
      const boxes = inside(html, 'blank-words')
      const shown = boxes.length ? boxes.map(text) : [inside(html, 'sq-answer').map((s) => inside(s, 'sq-ch').map(text).join('')).join('')]
      if (shown.some((s) => s !== answer)) wrong.push(`${key}: ${shown.join(' | ')} instead of ${answer}`)
      if (/^[0-9０-９]+$/.test(shown[0]) && !/^[0-9０-９]+$/.test(answer)) wrong.push(`${key}: a bare number`)
      if (options && Math.max(...options.map((o) => [...o].length)) > 7) long += 1
    }
    expect(wrong.slice(0, 20)).toEqual([])
    // Every kind of blank was there, long options (whole clauses) as well.
    expect(seen.size).toBeGreaterThan(5000)
    expect(long).toBeGreaterThan(80)
    for (const kind of ['grammarFill', 'context', 'order', 'typedCloze', 'topic', 'reading']) expect([...seen.values()].some((x) => x.key.startsWith(`${kind} `)), kind).toBe(true)
  })

  it('writes the missing kanji into its word (〇校 → 学校)', () => {
    let n = 0
    for (const level of LEVELS)
      for (const { unit, types } of poolOf(level, contents.other)) {
        // (Which question a kanji gets is drawn first: 0.7 is this one.)
        const rest = mulberry32(7)
        let drawn = false
        const rng = () => (drawn ? rest() : ((drawn = true), 0.7))
        const q = types.includes('kanji') ? unit.make('kanji', rng) : undefined
        if (q?.kind !== 'mc' || q.variant !== 'kanjiFill' || q.prompt?.t !== 'ja') continue
        n += 1
        const html = (revealed: boolean) => renderToStaticMarkup(createElement(McView, { q, quiet: true, selected: null, revealed, onSelect: nothing }))
        const right = q.options[q.answer]
        expect(html(false)).toContain('〇')
        expect(html(true)).not.toContain('〇')
        expect(html(true)).toContain(stripFurigana(q.prompt.furi).replace('〇', right.t === 'ja' ? right.furi : ''))
      }
    expect(n).toBeGreaterThan(100)
  })

  it('is empty before the answer, and as wide as the longest option', () => {
    const wrong: string[] = []
    for (const { q, key } of seen.values()) {
      const { view, options, answer } = blankOf(q)!
      const html = renderToStaticMarkup(view(false))
      if (inside(html, 'blank-words').length || html.includes('sq-answer')) wrong.push(`${key}: filled`)
      const squares = [...html.matchAll(/class="sq sq-blank/g)].length
      const rooms = inside(html, 'blank-room').map(text)
      if (options && squares) {
        if (squares !== Math.max(...options.map((o) => [...o].length))) wrong.push(`${key}: ${squares} squares`)
      } else if (options) {
        // (A passage and the line under it both have the box.)
        if (!options.every((o) => rooms.includes(o))) wrong.push(`${key}: no room for an option`)
      } else if (q.kind === 'type' && rooms.some((r) => r.includes(answer))) wrong.push(`${key}: the answer is in the page`)
    }
    expect(wrong.slice(0, 20)).toEqual([])
  })

  it('keeps the readings of the answer, in squares and in plain sentences', () => {
    const missing: string[] = []
    let plain = 0
    for (const { q, key } of seen.values()) {
      if (q.kind !== 'mc') continue
      const right = q.options[q.answer]
      const rt = right.t === 'ja' ? [...right.furi.matchAll(/\{[^|}]+\|([^}]+)\}/g)].map((m) => m[1]) : []
      if (!rt.length) continue
      const html = renderToStaticMarkup(blankOf(q)!.view(true))
      const words = inside(html, 'blank-words').join('')
      if (words) plain += 1
      const readings = words ? [...words.matchAll(/<rt[^>]*>(.*?)<\/rt>/g)].map((m) => m[1]) : inside(html, 'sq-answer').flatMap((s) => inside(s, 'sq-rt').map(text))
      if (!rt.every((r) => readings.includes(r))) missing.push(`${key}: ${rt.join('、')}`)
    }
    expect(missing.slice(0, 20)).toEqual([])
    expect(plain).toBeGreaterThan(1000)
  })
})
