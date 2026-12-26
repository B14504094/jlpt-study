import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Kanji, Level, Localized, TopicBlock, TopicQuiz, TopicSection } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { kanjiMeaning } from '../lib/kanjiDrill.ts'
import { AheadNotes } from './Ahead.tsx'
import { Ja } from './Ja.tsx'
import { Loc, Name } from './Loc.tsx'
import { ChevronRight } from './icons.tsx'
import { SpeakButton } from './ui.tsx'

// ---------- stroke order ----------

/** Seconds to draw one stroke. */
const STROKE_SECONDS = 0.55

/** Where a stroke starts (its first move-to), for the stroke number. */
function strokeStart(d: string): [number, number] | undefined {
  const m = /^[Mm]\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/.exec(d)
  return m ? [Number(m[1]), Number(m[2])] : undefined
}

/**
 * Where to print each stroke number: beside the start of its stroke, and pushed away from any
 * number already placed close by, so two labels never sit on top of each other.
 */
function labelSpots(paths: readonly string[]): ({ x: number; y: number } | null)[] {
  const placed: { x: number; y: number }[] = []
  return paths.map((d) => {
    const at = strokeStart(d)
    if (!at) return null
    let x = at[0] - 5
    let y = at[1] - 3
    // Candidate offsets around the start, tried in turn until one is clear of earlier labels.
    const tries: [number, number][] = [[0, 0], [0, -6], [-6, 0], [6, -6], [-6, -6], [0, 6], [6, 0], [-6, 6]]
    for (const [dx, dy] of tries) {
      const cx = Math.min(104, Math.max(5, x + dx))
      const cy = Math.min(104, Math.max(9, y + dy))
      if (placed.every((p) => Math.hypot(p.x - cx, p.y - cy) >= 8)) {
        x = cx
        y = cy
        break
      }
    }
    placed.push({ x, y })
    return { x, y }
  })
}

/**
 * Animated stroke order from KanjiVG paths (109 × 109 units): the character in grey,
 * then each stroke drawn in turn, with stroke numbers at the start of each stroke.
 */
export function StrokeOrder({ paths, size = 168, label, showCount = false }: { paths: readonly string[]; size?: number; label: string; showCount?: boolean }) {
  const t = useT()
  const [run, setRun] = useState(0)
  const [numbers, setNumbers] = useState(true)
  return (
    <figure className="inline-flex flex-col items-center gap-2" data-testid="stroke-order">
      <svg
        key={run}
        viewBox="0 0 109 109"
        width={size}
        height={size}
        role="img"
        aria-label={label}
        className="border border-grid text-ink"
      >
        <path d="M54.5 2v105M2 54.5h105" className="stroke-line" strokeWidth={0.6} strokeDasharray="2 2" fill="none" />
        {paths.map((d, i) => (
          <path key={`g${i}`} d={d} fill="none" className="stroke-line" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {paths.map((d, i) => (
          <path
            key={`s${i}`}
            d={d}
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-draw"
            style={{ animationDelay: `${i * STROKE_SECONDS}s`, animationDuration: `${STROKE_SECONDS}s` }}
          />
        ))}
        {numbers &&
          labelSpots(paths).map((at, i) =>
            at ? (
              <text
                key={`n${i}`}
                x={at.x}
                y={at.y}
                fontSize={9}
                fontWeight={700}
                strokeWidth={2.4}
                paintOrder="stroke"
                strokeLinejoin="round"
                className="fill-act stroke-sheet font-sans"
                aria-hidden="true"
              >
                {i + 1}
              </text>
            ) : null,
          )}
      </svg>
      <figcaption className="flex flex-wrap items-center justify-center gap-x-2 text-sm">
        <button
          type="button"
          className="inline-flex min-h-11 items-center px-2 font-semibold text-act"
          onClick={() => setRun((r) => r + 1)}
          data-testid="stroke-replay"
        >
          {t('stroke.replay')}
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 items-center px-2 text-soft"
          onClick={() => setNumbers(!numbers)}
          aria-pressed={numbers}
        >
          {t(numbers ? 'stroke.hideNumbers' : 'stroke.showNumbers')}
        </button>
        {showCount && <span className="basis-full text-center text-soft">{t('stroke.count', { n: paths.length })}</span>}
      </figcaption>
    </figure>
  )
}

// ---------- pitch accent ----------

const SMALL = 'ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ'

/** Split kana into morae: small ゃ etc. join the kana before them; っ, ん and ー count on their own. */
export function morae(reading: string): string[] {
  const out: string[] = []
  for (const ch of reading) {
    if (SMALL.includes(ch) && out.length > 0) out[out.length - 1] += ch
    else out.push(ch)
  }
  return out
}

/** High (true) or low for each mora, plus the particle after the word. `accent` = mora after which the pitch falls. */
export function pitchPattern(count: number, accent: number): boolean[] {
  const out: boolean[] = []
  for (let i = 1; i <= count + 1; i++) {
    if (accent === 0) out.push(i > 1)
    else if (accent === 1) out.push(i === 1)
    else out.push(i > 1 && i <= accent)
  }
  return out
}

/** A word with its pitch drawn as a line over (high) or under (low) each mora; the last box is a particle. */
export function PitchWord({ reading, accent }: { reading: string; accent: number }) {
  const t = useT()
  const m = morae(reading)
  const highs = pitchPattern(m.length, accent)
  return (
    <span className="inline-flex items-end" role="img" aria-label={t('pitch.label', { reading, n: accent })} data-testid="pitch">
      {[...m, 'が'].map((mora, i) => {
        const high = highs[i]
        const drop = i < m.length && high && !highs[i + 1]
        const particle = i === m.length
        return (
          <span
            key={i}
            lang="ja"
            aria-hidden="true"
            className={`relative inline-block min-w-7 px-0.5 pb-0.5 pt-1 text-center text-lg leading-tight ${
              high ? 'border-t-2 border-act' : 'border-b-2 border-edge'
            } ${drop ? 'border-r-2 border-r-act' : ''} ${particle ? 'text-soft' : ''}`}
          >
            {mora}
          </span>
        )
      })}
    </span>
  )
}

// ---------- topic page blocks ----------

/**
 * One block of a topic page: text, examples, table, word list, dialogue or pitch accent. `level` is the
 * page's level, for notes on grammar a sentence uses before that level's study path teaches it.
 */
export function TopicBlockView({ block, level }: { block: TopicBlock; level?: Level }) {
  const lang = useLang()
  const pick = (x: Localized) => (lang === 'en' ? x.en : x.zhHant)
  switch (block.type) {
    case 'text':
      // Readings above the characters need more room between the lines.
      return <Loc text={block.text} block className={`whitespace-pre-line ${/\{[^{}|]+\|/.test(block.text.en + block.text.zhHant) ? 'leading-loose' : 'leading-relaxed'}`} />
    case 'examples':
      return (
        <ul className="grid gap-2">
          {block.items.map((ex, i) => (
            <li key={i} className="flex items-start gap-1 py-1">
              <div className="min-w-0 flex-1">
                <Ja text={ex.ja} block className="text-lg leading-loose" />
                <Loc text={{ en: ex.en, zhHant: ex.zhHant }} block className="text-sm text-soft" />
                {ex.note && <Loc text={ex.note} block className="mt-1 text-sm text-act" />}
                <AheadNotes level={level} ja={ex.ja} className="mt-1" />
              </div>
              <SpeakButton text={stripFurigana(ex.ja)} />
            </li>
          ))}
        </ul>
      )
    case 'table':
      return <TableBlock block={block} level={level} label={block.caption ? pick(block.caption) : block.head.map(pick).join(' / ')} />
    case 'terms':
      return (
        <dl className="grid gap-1.5">
          {block.items.map((it, i) => (
            <div key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1">
              <dt className="flex items-center gap-1">
                {/* (Safari makes the box of a word with a long reading too narrow, and cuts the word.) */}
                <Ja text={it.ja} narrow className={`text-lg font-semibold leading-loose ${stripFurigana(it.ja).length <= 8 ? 'whitespace-nowrap' : ''}`} />
                <SpeakButton text={stripFurigana(it.ja)} />
              </dt>
              <dd className="min-w-0 flex-1 basis-40 break-words [overflow-wrap:anywhere]">
                <Loc text={it.meaning} narrow />
                {it.note && <Loc text={it.note} narrow block className="text-sm text-soft" />}
              </dd>
            </div>
          ))}
        </dl>
      )
    case 'pairs':
      return (
        <ul className="pairs">
          {block.items.map((it, i) => (
            <li key={i}>
              {[it.a, it.b].map((w) => (
                <div key={w.ja}>
                  <Ja text={w.ja} narrow className="text-lg font-semibold leading-loose" />
                  <SpeakButton text={stripFurigana(w.ja)} />
                  <Loc text={w.meaning} narrow block className="text-sm text-soft" />
                </div>
              ))}
            </li>
          ))}
        </ul>
      )
    case 'dialogue':
      return (
        <div className="grid gap-2 rounded-sm border border-line p-3">
          {block.lines.map((l, i) => (
            <div key={i} className="flex items-start gap-2">
              <Ja text={l.speaker} className="w-10 shrink-0 pt-1 sm:w-14 text-sm font-semibold text-soft" />
              <div className="min-w-0 flex-1">
                <Ja text={l.ja} block className="text-lg leading-loose" />
                <Loc text={{ en: l.en, zhHant: l.zhHant }} block className="text-sm text-soft" />
                <AheadNotes level={level} ja={l.ja} className="mt-1" />
              </div>
              <SpeakButton text={stripFurigana(l.ja)} />
            </div>
          ))}
        </div>
      )
    case 'pitch':
      return (
        <ul className="grid gap-2">
          {block.items.map((it, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 py-1">
              <Ja text={it.word} className="w-16 text-lg font-semibold leading-loose" />
              <PitchWord reading={it.reading} accent={it.accent} />
              <Loc text={it.meaning} className="text-sm text-soft" />
              <SpeakButton text={stripFurigana(it.word)} />
            </li>
          ))}
        </ul>
      )
  }
}

/** Something that may be wider than the screen: it scrolls sideways, and fades out at the side where there is more of it. */
function SideScroll({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState('')
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    // (A pixel of room: the widths are rounded.)
    const look = () => setMore([el.scrollLeft > 1 && 'before', el.scrollLeft + el.clientWidth < el.scrollWidth - 1 && 'after'].filter(Boolean).join(' '))
    look()
    el.addEventListener('scroll', look, { passive: true })
    const size = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(look)
    size?.observe(el)
    if (el.firstElementChild) size?.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', look)
      size?.disconnect()
    }
  }, [])
  return (
    <div className="side-scroll" data-more={more}>
      <div ref={box} className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
        {children}
      </div>
    </div>
  )
}

/** Rows a long table shows before "Show all". */
const TABLE_KEY_ROWS = 4

/** A table; one longer than six rows shows its first rows and a "Show all" button. */
function TableBlock({ block, level, label }: { block: Extract<TopicBlock, { type: 'table' }>; level?: Level; label: string }) {
  const t = useT()
  const long = block.rows.length > 6
  const [all, setAll] = useState(!long)
  return (
    <div>
      <SideScroll label={label}>
        <table className="topic-table">
          {block.caption && (
            <caption className="mb-1 text-left text-sm font-semibold text-soft">
              <Name text={block.caption} />
            </caption>
          )}
          <thead>
            <tr>
              {block.head.map((h, i) => (
                <th key={i}>
                  <Name text={h} narrow />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, i) => (
              <tr key={i} hidden={!all && i >= TABLE_KEY_ROWS}>
                {row.map((c, j) => (
                  <td key={j} className={typeof c === 'string' ? undefined : 'is-text'}>
                    {typeof c === 'string' ? (
                      // Short words stay whole; a sentence gets a minimum width instead of breaking after four characters.
                      <Ja text={c} narrow className={`text-lg leading-loose ${stripFurigana(c).length <= 8 ? 'whitespace-nowrap' : 'is-sentence'}`} />
                    ) : (
                      <Loc text={c} narrow />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </SideScroll>
      {long && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-1 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-act"
          data-testid="table-all"
        >
          {all ? t('common.showLess') : t('common.showAll', { n: block.rows.length })}
        </button>
      )}
      <AheadNotes level={level} ja={block.rows.flatMap((row) => row.filter((c): c is string => typeof c === 'string'))} className="mt-1" />
    </div>
  )
}

/** Extra material folded under "More": open it to read on. */
export function More({ children, count }: { children: ReactNode; count?: number }) {
  const t = useT()
  return (
    <details className="group mt-3" data-testid="more">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm px-1 font-semibold text-act marker:hidden [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" />
        {count ? t('common.moreCount', { n: count }) : t('common.more')}
      </summary>
      <div className="mt-2 grid grid-cols-1 gap-3">{children}</div>
    </details>
  )
}

const KEY_EXAMPLES = 2
const isText = (b: TopicBlock) => b.type === 'text'

/**
 * The key point of a section first: its first paragraph and its first table, list or two examples. The
 * rest folds under "More". On a computer the paragraph and the examples sit side by side; prose keeps a
 * comfortable line length and tables use the full width.
 */
export function SectionBody({ section, level }: { section: TopicSection; level?: Level }) {
  const blocks = section.blocks
  const textAt = blocks.findIndex(isText)
  const otherAt = blocks.findIndex((b) => !isText(b))
  const keyText = textAt >= 0 ? blocks[textAt] : undefined
  let keyOther = otherAt >= 0 ? blocks[otherAt] : undefined
  const rest: TopicBlock[] = []
  if (keyOther?.type === 'examples' && keyOther.items.length > KEY_EXAMPLES) {
    rest.push({ ...keyOther, items: keyOther.items.slice(KEY_EXAMPLES) })
    keyOther = { ...keyOther, items: keyOther.items.slice(0, KEY_EXAMPLES) }
  }
  blocks.forEach((b, i) => {
    if (i !== textAt && i !== otherAt) rest.push(b)
  })
  // Examples beside the text on a computer; a table or a lone block takes the full width.
  const side = keyText && keyOther && keyOther.type !== 'table'
  return (
    <>
      <div className={`grid grid-cols-1 gap-3 ${side ? 'lg:grid-cols-2 lg:items-start lg:gap-8' : ''}`}>
        {keyText && (
          <div className="measure">
            <TopicBlockView block={keyText} level={level} />
          </div>
        )}
        {keyOther && <TopicBlockView block={keyOther} level={level} />}
      </div>
      {rest.length > 0 && (
        <More>
          {rest.map((b, j) =>
            isText(b) ? (
              <div key={j} className="measure">
                <TopicBlockView block={b} level={level} />
              </div>
            ) : (
              <TopicBlockView key={j} block={b} level={level} />
            ),
          )}
        </More>
      )}
    </>
  )
}

// ---------- rows for kanji and topic questions (missed lists, mistakes) ----------

export function KanjiRow({ kanji }: { kanji: Kanji }) {
  const readings = [...kanji.on, ...kanji.kun].slice(0, 4).join('・')
  return (
    <Link
      to={`/kanji/${kanji.id}`}
      className="item-row"
      data-testid={`kanji-row-${kanji.id}`}
    >
      <span lang="ja" className="kanji-glyph is-small">
        {kanji.char}
      </span>
      <div className="min-w-0 flex-1">
        <Loc text={kanjiMeaning(kanji)} block className="font-semibold" />
        <div lang="ja" className="truncate text-sm text-soft">
          {readings}
        </div>
      </div>
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}

export function QuizRow({ quiz, to, title }: { quiz: TopicQuiz; to: string; title: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="item-row !block"
    >
      <div className="text-xs font-semibold text-soft">{title}</div>
      {quiz.ask && <Loc text={quiz.ask} block className="mt-1 font-medium" />}
      {quiz.ja && <Ja text={quiz.ja} block className="mt-1 text-lg leading-loose" />}
      <Loc text={quiz.explain} block className="mt-1 text-sm text-soft" />
    </Link>
  )
}
