import { useEffect, useMemo, useRef, useState } from 'react'
import { bind, unbind } from 'wanakana'
import { BLANK, type GrammarPoint, type VocabItem } from '../data/schema.ts'
import { useLang, useT, type Key, type T } from '../i18n/index.ts'
import { FORM_JA, type ConjForm } from '../lib/conjugate.ts'
import { hasKanji, stripFurigana } from '../lib/furigana.ts'
import { normalizeKana } from '../lib/kana.ts'
import { mulberry32, shuffle } from '../lib/rng.ts'
import { listeningView } from '../lib/reading.ts'
import { speak, useJapaneseVoice } from '../lib/speech.ts'
import type { Grade } from '../lib/srs.ts'
import { ENDING_JA, type BuildQuestion, type MatchQuestion, type McQuestion, type OrderQuestion, type PoliteEnding, type SpotQuestion, type TypeQuestion } from '../lib/types.ts'
import { Ja } from './Ja.tsx'
import { LangText, Loc, TxtView } from './Loc.tsx'
import { ListeningPlayer } from './listening.tsx'
import { PassageBlock } from './reading.tsx'
import { ExampleLine, WordHead, targetMark } from './items.tsx'
import { meaningText } from '../lib/questions.ts'
import { useSettings } from '../store/settings.ts'
import { Button, SpeakButton } from './ui.tsx'
import { CheckIcon, CrossIcon } from './icons.tsx'

/** Number keys 1–4 (and numpad) call `onKey(index)`. */
function useNumberKeys(enabled: boolean, count: number, onKey: (index: number) => void) {
  const handler = useRef(onKey)
  handler.current = onKey
  useEffect(() => {
    if (!enabled) return
    const listener = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= count) {
        e.preventDefault()
        handler.current(n - 1)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [enabled, count])
}

/** Right and wrong shown by an icon and screen-reader text, not by colour alone. */
function ResultMark({ i, answer, selected, revealed }: { i: number; answer: number; selected: number | null; revealed: boolean }) {
  const t = useT()
  if (!revealed) return null
  if (i === answer)
    return (
      <span className="ml-auto inline-flex shrink-0 items-center text-emerald-700 dark:text-emerald-400">
        <CheckIcon aria-hidden />
        <span className="sr-only">{t('practice.correct')}</span>
      </span>
    )
  if (i === selected)
    return (
      <span className="ml-auto inline-flex shrink-0 items-center text-rose-700 dark:text-rose-400">
        <CrossIcon aria-hidden />
        <span className="sr-only">{t('practice.wrong')}</span>
      </span>
    )
  return null
}

function optionClass(state: 'idle' | 'selected' | 'correct' | 'wrong' | 'dim'): string {
  const base =
    'flex w-full min-h-14 lg:min-h-16 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500'
  switch (state) {
    case 'selected':
      return `${base} border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950`
    case 'correct':
      return `${base} border-emerald-500 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950`
    case 'wrong':
      return `${base} border-rose-500 bg-rose-50 dark:border-rose-500 dark:bg-rose-950`
    case 'dim':
      // Muted by colour, not by opacity, so the other choices stay readable next to the right one.
      return `${base} border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400`
    default:
      return `${base} border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-600`
  }
}

function NumberBadge({ n, selected = false }: { n: number; selected?: boolean }) {
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        selected ? 'bg-indigo-600 text-white dark:bg-indigo-400 dark:text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      }`}
    >
      {n}
    </span>
  )
}

export function Instruction({ children }: { children: string }) {
  const lang = useLang()
  return (
    <p className="mb-3 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
      <LangText lang={lang}>{children}</LangText>
    </p>
  )
}

/** "Choose the て形 (te-form)": the instruction of a conjugation question. */
function formInstruction(t: T, key: 'q.conj' | 'q.conjType' | 'q.conjSpot', form: ConjForm, ending?: PoliteEnding): string {
  // The ます-form lesson asks for one polite ending: "the 〜ません (polite negative)".
  if (ending) return t(key, { form: `〜${ENDING_JA[ending]}`, name: t(`conj.ending.${ending}`) })
  return t(key, { form: FORM_JA[form], name: t(`conj.form.${form}` as Key) })
}

interface ChoiceProps {
  /** Index chosen by the learner, if any. */
  selected: number | null
  /** Show which option is right (practice feedback or test review). */
  revealed: boolean
  onSelect: (index: number) => void
  /** In a test the choice can be changed until the test is handed in. */
  locked?: boolean
}

function stateFor(i: number, answer: number, { selected, revealed }: ChoiceProps) {
  if (!revealed) return selected === i ? 'selected' : 'idle'
  if (i === answer) return 'correct'
  if (i === selected) return 'wrong'
  return 'dim'
}

/** Variants whose prompt is a single word or pattern, shown large and centred. */
const BIG_PROMPT = new Set(['ja2m', 'pattern', 'conj', 'conjGroup', 'kanjiFill', 'usage', 'synonym'])
/** Variants whose prompt is one character (kana or kanji), shown very large. */
/** No reading is anywhere near this long; a pasted essay is cut here instead of being checked. */
const MAX_TYPED = 60
const HUGE_PROMPT =new Set(['kanaRead', 'kanaPick', 'kanjiMeaning', 'kanjiOwnReading'])

/** True when a key press landed on something that handles Enter/Space itself (a button, link or field). */
export function onControl(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('button, a, input, textarea, select, [role=button], [role=radio]')
}

/** numberKeys=false when several questions share a page, so 1-4 does not answer all of them. */
export function McView({
  q,
  exam = false,
  numberKeys = true,
  quiet = false,
  ...choice
}: { q: McQuestion; exam?: boolean; numberKeys?: boolean; /** A review list: do not read the word aloud on mount. */ quiet?: boolean } & ChoiceProps) {
  const t = useT()
  const { revealed, onSelect, locked } = choice
  useNumberKeys(numberKeys && !revealed && !locked, q.options.length, onSelect)
  useEffect(() => {
    if (q.audio && !quiet) speak(q.audio)
  }, [q.qid, q.audio, quiet])
  const spokenTexts = useMemo(() => q.options.map((o) => (o.t === 'ja' ? o.furi : '')), [q.options])
  // Choices that are only heard in the real test are shown as numbers until the answer is revealed.
  const hasVoice = useJapaneseVoice()
  const { hideOptions, transcript } = listeningView(q.clip, { revealed, exam, hasVoice })

  // Once answered, the blank of a fill-in sentence shows the right answer instead of an empty line.
  const answerOption = q.options[q.answer]
  const filled =
    revealed && q.prompt?.t === 'ja' && q.prompt.furi.includes(BLANK) && answerOption?.t === 'ja' ? stripFurigana(answerOption.furi) : undefined
  const huge = HUGE_PROMPT.has(q.variant)
  const bigPrompt = huge || BIG_PROMPT.has(q.variant)
  return (
    <div>
      <Instruction>
        {(q.variant === 'conj' || q.variant === 'conjSpot') && q.form
          ? formInstruction(t, q.variant === 'conj' ? 'q.conj' : 'q.conjSpot', q.form, q.ending)
          : t(`q.${q.variant}` as Key)}
      </Instruction>
      {q.passage && <PassageBlock key={q.passage.id} passage={q.passage} translation={revealed} />}
      {q.clip && <ListeningPlayer clip={q.clip} options={spokenTexts} transcript={transcript} />}
      {q.ask && <Loc text={q.ask} block className="mb-3 text-lg font-semibold leading-relaxed" />}
      {q.audio && (
        <div className="mb-5 flex justify-center">
          <SpeakButton text={q.audio} size="lg" />
        </div>
      )}
      {q.prompt && (
        <div className={`mb-5 ${bigPrompt ? 'text-center' : ''}`}>
          <TxtView
            value={q.prompt}
            fill={filled}
            className={
              q.prompt.t === 'ja'
                ? huge
                  ? 'text-7xl font-semibold leading-normal'
                  : bigPrompt
                    ? 'text-balance text-3xl font-semibold leading-relaxed sm:text-4xl'
                    : 'text-xl leading-loose sm:text-2xl sm:leading-loose'
                : huge
                  ? 'text-5xl font-semibold'
                  : 'text-2xl font-semibold'
            }
          />
          {q.hint && <Loc text={q.hint} block className="mt-1 text-slate-600 dark:text-slate-300" />}
        </div>
      )}
      {q.gloss && (
        <dl data-testid="gloss" aria-label={t('q.gloss')} className="mb-5 flex flex-wrap gap-x-5 gap-y-1.5 rounded-xl bg-slate-100 px-4 py-2.5 dark:bg-slate-800/70">
          {q.gloss.map((g) => (
            <div key={g.ja} className="flex items-baseline gap-2">
              <dt>
                <Ja text={g.ja} tappable={false} />
              </dt>
              <dd className="text-slate-700 dark:text-slate-300">
                <Loc text={g.meaning} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {hideOptions && <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('listen.spokenOnly')}</p>}
      {/* Four answers make a 2 × 2 grid on a computer. */}
      <div className={`grid gap-2.5 ${q.options.length === 4 ? 'lg:grid-cols-2 lg:gap-3' : ''}`}>
        {q.options.map((o, i) => (
          <button
            key={i}
            type="button"
            disabled={revealed || locked}
            aria-pressed={choice.selected === i}
            data-testid={`option-${i}`}
            data-correct={revealed ? i === q.answer : undefined}
            onClick={() => onSelect(i)}
            aria-label={hideOptions ? t('listen.choice', { n: i + 1 }) : undefined}
            className={optionClass(stateFor(i, q.answer, choice))}
          >
            <NumberBadge n={i + 1} selected={stateFor(i, q.answer, choice) === 'selected'} />
            {hideOptions ? (
              <span className="text-lg tracking-widest text-slate-700 dark:text-slate-300" aria-hidden="true">
                ・・・
              </span>
            ) : (
              <TxtView value={o} className={o.t === 'ja' ? 'text-xl leading-loose' : 'text-base'} tappable={false} />
            )}
            <ResultMark i={i} answer={q.answer} selected={choice.selected} revealed={revealed} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function OrderView({ q, ...choice }: { q: OrderQuestion } & ChoiceProps) {
  const t = useT()
  const { revealed, onSelect, locked } = choice
  useNumberKeys(!revealed && !locked, 4, onSelect)
  const slot = (i: number) => {
    const star = i === q.starSlot
    if (revealed) {
      return (
        <span
          key={i}
          className={`mx-0.5 inline-block rounded-lg px-1.5 ${star ? 'bg-amber-100 ring-2 ring-amber-400 dark:bg-amber-400/20' : 'bg-slate-100 dark:bg-slate-800'}`}
        >
          <Ja text={q.pieces[q.correct[i]]} />
          {star && <sup className="ml-0.5 text-amber-600 dark:text-amber-300">★</sup>}
        </span>
      )
    }
    return (
      <span
        key={i}
        className={`mx-0.5 inline-flex h-9 min-w-10 items-center sm:min-w-12 justify-center rounded-lg border-b-2 align-middle ${
          star ? 'border-amber-500 bg-amber-50 text-amber-600 dark:bg-amber-400/10 dark:text-amber-300' : 'border-slate-400 bg-slate-100 dark:bg-slate-800'
        }`}
      >
        {star ? '★' : '　'}
      </span>
    )
  }
  return (
    <div>
      <Instruction>{t('q.order')}</Instruction>
      <div lang="ja" className={`text-xl leading-[2.8] sm:text-2xl sm:leading-[2.8] ${revealed ? 'mb-4' : 'mb-2'}`}>
        {q.prefix && <Ja text={q.prefix} />}
        {[0, 1, 2, 3].map(slot)}
        {/* A short ending (です。) stays in one piece instead of leaving one character on a line of its own. */}
        {q.suffix && (
          <span className={[...stripFurigana(q.suffix)].length <= 8 ? 'whitespace-nowrap' : undefined}>
            <Ja text={q.suffix} />
          </span>
        )}
      </div>
      {!revealed && <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{t('q.order.hint')}</p>}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {q.pieces.map((p, i) => (
          <button
            key={i}
            type="button"
            disabled={revealed || locked}
            aria-pressed={choice.selected === i}
            data-testid={`option-${i}`}
            data-correct={revealed ? i === q.answer : undefined}
            onClick={() => onSelect(i)}
            className={optionClass(stateFor(i, q.answer, choice))}
          >
            <NumberBadge n={i + 1} selected={stateFor(i, q.answer, choice) === 'selected'} />
            <Ja text={p} className="text-xl leading-loose" tappable={false} />
            <ResultMark i={i} answer={q.answer} selected={choice.selected} revealed={revealed} />
          </button>
        ))}
      </div>
    </div>
  )
}

/** The instruction of a typed question, by what it asks for. */
function typeInstruction(t: T, lang: 'en' | 'zh-Hant', q: TypeQuestion): string {
  if (q.form) return formInstruction(t, 'q.conjType', q.form, q.ending)
  switch (q.variant) {
    case 'dictation':
      return t('q.dictation')
    case 'cloze':
      return t('q.typedCloze')
    case 'transform':
      return t('q.transform', { target: q.target ? (lang === 'en' ? q.target.en : q.target.zhHant) : '' })
    case 'number':
      return t(q.numberKind && q.numberKind !== 'number' ? (`q.number.${q.numberKind}` as Key) : 'q.number')
    case 'kanjiReading':
      return t('q.kanjiType')
  }
  return t(q.input === 'romaji' ? 'q.kanaType' : 'q.type')
}

export function TypeView({
  q,
  item,
  revealed,
  onSubmit,
  quiet = false,
  initial,
  onChange,
}: {
  q: TypeQuestion
  item: VocabItem | undefined
  revealed: boolean
  onSubmit: (input: string) => void
  /** Do not play the audio on mount. */
  quiet?: boolean
  /** Test mode: the answer typed before (the question was left and opened again). */
  initial?: string
  /** Test mode: every change is the answer (nothing is checked, there is no Check button). */
  onChange?: (input: string) => void
}) {
  const t = useT()
  const lang = useLang()
  const input = useRef<HTMLInputElement>(null)
  const initialValue = useRef(initial ?? '')
  const romajiInput = q.input === 'romaji'
  const digitInput = q.input === 'digits'
  const kanaInput = !romajiInput && !digitInput
  useEffect(() => {
    const el = input.current
    if (!el) return
    el.value = initialValue.current
    el.focus()
    if (!kanaInput) return
    bind(el, { IMEMode: 'toHiragana' })
    return () => {
      try {
        unbind(el)
      } catch {
        // already unbound
      }
    }
  }, [q.qid, kanaInput])
  useEffect(() => {
    if (q.audio && !quiet) speak(q.audio)
  }, [q.qid, q.audio, quiet])
  const instruction = typeInstruction(t, lang, q)
  // Heard questions keep the word hidden until the answer is checked.
  const heard = !!q.audio && (q.variant === 'dictation' || q.variant === 'number')
  const placeholder = digitInput
    ? 'q.number.placeholder'
    : romajiInput
      ? 'q.kanaType.placeholder'
      : q.form || q.variant === 'transform' || q.variant === 'cloze'
        ? 'q.conjType.placeholder'
        : q.variant === 'dictation'
          ? 'q.dictation.placeholder'
          : 'q.type.placeholder'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const value = input.current?.value ?? ''
        // Blank, or only invisible zero-width characters: not an answer.
        if (!revealed && (digitInput ? /\d/.test(value.normalize('NFKC')) : normalizeKana(value))) onSubmit(value)
      }}
    >
      <Instruction>{instruction}</Instruction>
      {q.audio && (
        <div className="mb-4 flex justify-center">
          <SpeakButton text={q.audio} size="lg" />
        </div>
      )}
      {q.sentence && (
        <div className="mb-3" data-testid="type-sentence">
          <TxtView value={q.sentence} fill={revealed && q.variant === 'cloze' && q.answer ? stripFurigana(q.answer) : undefined} className="text-xl leading-loose sm:text-2xl sm:leading-loose" />
        </div>
      )}
      {q.base && (
        <p className="mb-2 flex flex-wrap items-baseline gap-2 text-sm text-slate-600 dark:text-slate-300" data-testid="type-base">
          {t('q.cloze.base')}
          <Ja text={q.base} className="text-lg font-semibold text-slate-900 dark:text-slate-100" />
        </p>
      )}
      {q.pattern && (
        <p className="mb-2 flex flex-wrap items-baseline gap-2 text-sm text-slate-600 dark:text-slate-300" data-testid="type-pattern">
          {t('q.cloze.pattern')}
          <Ja text={q.pattern} className="text-lg font-semibold text-slate-900 dark:text-slate-100" />
        </p>
      )}
      {q.hint && <Loc text={q.hint} block className="mb-2 text-slate-600 dark:text-slate-300" />}
      {!q.sentence && (!heard || revealed) && (
        <div className="mb-2 text-center" data-testid="type-word">
          <Ja
            text={q.word}
            furigana={q.form || heard ? undefined : 'never'}
            className={romajiInput ? 'text-7xl font-semibold leading-normal' : heard && [...stripFurigana(q.word)].length > 8 ? 'text-2xl font-semibold leading-loose' : 'text-5xl font-semibold leading-loose'}
          />
          {item && !heard && <Loc text={meaningText(item)} block className="text-slate-600 dark:text-slate-300" />}
        </div>
      )}
      <input
        ref={input}
        lang={kanaInput ? 'ja' : 'en'}
        type="text"
        inputMode={digitInput && (q.numberKind === 'number' || q.numberKind === 'price') ? 'numeric' : 'text'}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        maxLength={MAX_TYPED}
        readOnly={revealed}
        onChange={onChange && ((e) => onChange(e.currentTarget.value))}
        onBlur={onChange && ((e) => onChange(e.currentTarget.value))}
        data-testid="reading-input"
        aria-label={instruction}
        placeholder={t(placeholder)}
        className="mt-3 w-full rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-center text-2xl focus:border-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-900"
      />
      {kanaInput && <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400">{t('q.type.hint')}</p>}
      {digitInput && <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400">{t('q.number.hint')}</p>}
      {!revealed && !onChange && (
        <Button type="submit" className="mt-4 w-full">
          {t('practice.check')}
        </Button>
      )}
    </form>
  )
}

const tileClass = (state: 'idle' | 'used' | 'placed' | 'correct' | 'wrong') =>
  `inline-flex min-h-12 items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
    state === 'used'
      ? 'border-dashed border-slate-300 bg-transparent text-transparent dark:border-slate-700'
      : state === 'placed'
        ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950'
        : state === 'correct'
          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950'
          : state === 'wrong'
            ? 'border-rose-500 bg-rose-50 dark:bg-rose-950'
            : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-600'
  }`

/**
 * Sentence building: tap the tiles (or press their numbers) to build the Japanese of the sentence shown;
 * a placed tile goes back when tapped, Backspace takes the last one back, Enter checks.
 */
export function BuildView({
  q,
  picked: shown,
  revealed,
  correct,
  onSubmit,
  initial,
  onChange,
}: {
  q: BuildQuestion
  /** The order checked, once revealed. */
  picked?: number[]
  revealed: boolean
  correct?: boolean
  onSubmit: (picked: number[]) => void
  /** Test mode: the tiles placed before (the question was left and opened again). */
  initial?: readonly number[]
  /** Test mode: every change is the answer (nothing is checked, there is no Check button). */
  onChange?: (picked: number[]) => void
}) {
  const t = useT()
  const [mine, setMine] = useState<number[]>(() => (initial ? [...initial] : []))
  const changed = useRef(onChange)
  changed.current = onChange
  useEffect(() => changed.current?.(mine), [mine])
  const picked = revealed && shown ? shown : mine
  const full = picked.length === q.tiles.length
  const add = (i: number) => !revealed && !picked.includes(i) && setMine((p) => [...p, i])
  const remove = (i: number) => !revealed && setMine((p) => p.filter((x) => x !== i))
  const keys = useRef({ add, full, picked })
  keys.current = { add, full, picked }
  useEffect(() => {
    if (revealed) return
    const listener = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= q.tiles.length) {
        e.preventDefault()
        keys.current.add(n - 1)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        setMine((p) => p.slice(0, -1))
      } else if (e.key === 'Enter' && !changed.current && keys.current.full && (!onControl(e.target) || onTile(e.target))) {
        e.preventDefault()
        onSubmit(keys.current.picked)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [revealed, q.tiles.length, onSubmit])
  return (
    <div>
      <Instruction>{t('q.build')}</Instruction>
      <Loc text={q.translation} block className="mb-4 text-xl font-semibold leading-relaxed" />
      <div
        data-testid="build-answer"
        data-answer={revealed ? q.orders[0].join(',') : undefined}
        className={`mb-4 flex min-h-16 flex-wrap items-center gap-2 rounded-2xl border-2 p-2.5 ${
          revealed ? (correct ? 'border-emerald-500' : 'border-rose-500') : 'border-slate-300 dark:border-slate-600'
        }`}
      >
        {q.start && <Ja text={q.start} tappable={false} className="text-lg" />}
        {picked.length === 0 && <span className="px-1 text-sm text-slate-500 dark:text-slate-400">{t('q.build.empty')}</span>}
        {picked.map((i) => (
          <button
            key={i}
            type="button"
            disabled={revealed}
            data-testid={`placed-${i}`}
            data-tile
            onClick={() => remove(i)}
            className={tileClass(revealed ? (correct ? 'correct' : 'wrong') : 'placed')}
          >
            <Ja text={q.tiles[i]} tappable={false} />
          </button>
        ))}
        {q.end && <Ja text={q.end} tappable={false} className="text-lg" />}
      </div>
      {!revealed && (
        <>
          <div className="mb-4 flex flex-wrap gap-2" data-testid="build-tiles">
            {q.tiles.map((tile, i) => {
              const used = picked.includes(i)
              return (
                <button
                  key={i}
                  type="button"
                  disabled={used}
                  aria-hidden={used || undefined}
                  data-testid={`tile-${i}`}
                  data-tile
                  onClick={() => add(i)}
                  className={tileClass(used ? 'used' : 'idle')}
                >
                  {/* A used tile keeps its place (the numbers stay put) but shows nothing, furigana included. */}
                  <span className={`inline-flex items-center gap-1.5 ${used ? 'invisible' : ''}`}>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{i + 1}</span>
                    <Ja text={tile} tappable={false} />
                  </span>
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setMine((p) => p.slice(0, -1))} disabled={!picked.length} data-testid="build-undo">
              {t('q.build.undo')}
            </Button>
            <Button variant="secondary" onClick={() => setMine([])} disabled={!picked.length}>
              {t('q.build.clear')}
            </Button>
          </div>
          {!onChange && (
            <Button className="mt-3 w-full" disabled={!full} onClick={() => onSubmit(picked)} data-testid="build-check">
              {t('practice.check')}
            </Button>
          )}
          {!onChange && <p className="mt-2 hidden text-center text-xs text-slate-600 sm:block dark:text-slate-400">{t('q.build.keys')}</p>}
        </>
      )}
    </div>
  )
}

/** A tile has focus after it was tapped: Enter there checks the sentence, as anywhere else on the page. */
const onTile = (target: EventTarget | null) => target instanceof Element && !!target.closest('[data-tile]')

/** The sentence a build question accepts first (the one in the book), with its ending. */
export function builtSentence(q: BuildQuestion, order = q.orders[0]): string {
  return q.start + order.map((i) => q.tiles[i]).join('') + q.end
}

/** Error spotting: the sentence in tappable parts; after answering, the wrong part and its fix. */
export function SpotView({ q, ...choice }: { q: SpotQuestion } & ChoiceProps) {
  const t = useT()
  const { revealed, onSelect, locked } = choice
  useNumberKeys(!revealed && !locked, Math.min(q.parts.length, 9), onSelect)
  return (
    <div>
      <Instruction>{t('q.spot')}</Instruction>
      <Loc text={q.translation} block className="mb-4 text-slate-700 dark:text-slate-300" />
      <div lang="ja" className="flex flex-wrap items-end gap-x-1 gap-y-2" data-testid="spot-parts">
        {q.parts.map((p, i) => {
          const state = stateFor(i, q.answer, choice)
          return (
            <button
              key={i}
              type="button"
              disabled={revealed || locked}
              aria-pressed={choice.selected === i}
              aria-label={`${t('q.spot.part', { n: i + 1 })}: ${stripFurigana(p)}`}
              data-testid={`option-${i}`}
              data-correct={revealed ? i === q.answer : undefined}
              onClick={() => onSelect(i)}
              className={`relative rounded-lg border-2 px-1.5 pb-0.5 pt-3 text-xl leading-loose transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 sm:text-2xl ${
                state === 'correct'
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950'
                  : state === 'wrong'
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950'
                    : state === 'selected'
                      ? 'border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950'
                      : state === 'dim'
                        ? 'border-transparent text-slate-600 dark:text-slate-400'
                        : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-600'
              }`}
            >
              {i < 9 && !revealed && <span className="absolute left-1 top-0 font-sans text-[10px] font-semibold text-slate-500 dark:text-slate-400">{i + 1}</span>}
              <Ja text={p} tappable={false} className={revealed && i === q.answer ? 'line-through decoration-rose-500 decoration-2' : undefined} />
            </button>
          )
        })}
      </div>
      {revealed && (
        <p className="mt-4 flex flex-wrap items-baseline gap-2" data-testid="spot-fix">
          <span className="text-sm font-semibold text-rose-700 dark:text-rose-400">{t(`q.spot.kind.${q.mistake}`)}</span>
          <Ja text={q.parts[q.answer]} tappable={false} className="text-lg line-through" />
          <span aria-hidden>→</span>
          <Ja text={q.fix} tappable={false} className="text-lg font-semibold text-emerald-700 dark:text-emerald-400" />
        </p>
      )}
    </div>
  )
}

/** The sentence of a spot question with the mistake fixed. */
export function spotFixed(q: SpotQuestion): string {
  return q.parts.map((p, i) => (i === q.answer ? q.fix : p)).join('')
}

export function FlashView({
  vocab,
  grammar,
  onGrade,
}: {
  vocab?: VocabItem
  grammar?: GrammarPoint
  onGrade: (grade: Grade) => void
}) {
  const t = useT()
  const furiganaMode = useSettings((s) => s.furigana)
  const [flipped, setFlipped] = useState(false)
  const grades: { grade: Grade; key: Key; cls: string }[] = [
    { grade: 1, key: 'practice.grade.again', cls: 'border-rose-300 text-rose-700 dark:border-rose-500/50 dark:text-rose-300' },
    { grade: 3, key: 'practice.grade.hard', cls: 'border-amber-300 text-amber-700 dark:border-amber-500/50 dark:text-amber-300' },
    { grade: 4, key: 'practice.grade.good', cls: 'border-emerald-300 text-emerald-700 dark:border-emerald-500/50 dark:text-emerald-300' },
    { grade: 5, key: 'practice.grade.easy', cls: 'border-sky-300 text-sky-700 dark:border-sky-500/50 dark:text-sky-300' },
  ]
  useNumberKeys(flipped, 4, (i) => onGrade(grades[i].grade))
  // The flip button disappears when pressed: keyboard focus moves to the grades (the group, not a grade, so Enter cannot grade by accident).
  const gradeGroup = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!flipped) return
    gradeGroup.current?.focus({ preventScroll: true })
    // On a short phone screen the grades land below the fold or under the fixed bottom bar (scroll-mb-28 keeps them clear of it).
    gradeGroup.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [flipped])
  useEffect(() => {
    if (flipped) return
    const listener = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !onControl(e.target)) {
        e.preventDefault()
        setFlipped(true)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [flipped])

  return (
    <div>
      <Instruction>{t('q.flash')}</Instruction>
      <div className="rounded-3xl surface p-6 text-center">
        {vocab && (
          <>
            <WordHead item={vocab} size="lg" furigana={flipped ? undefined : 'never'} />
            {flipped && (
              <div className="mt-2">
                <div className="flex items-center justify-center gap-1">
                  {/* With the reading already over the word, a second copy of it is noise. */}
                  {!(furiganaMode === 'always' && hasKanji(vocab.word)) && (
                    <span lang="ja" className="text-lg text-slate-600 dark:text-slate-300">
                      {vocab.reading}
                    </span>
                  )}
                  <SpeakButton text={vocab.reading} />
                </div>
                <Loc text={meaningText(vocab)} block className="mt-1 text-xl font-semibold" />
                <ExampleLine
                  className="mt-4 border-t border-slate-100 pt-3 text-left dark:border-slate-800"
                  furigana={vocab.example.furigana}
                  translation={{ en: vocab.example.en, zhHant: vocab.example.zhHant }}
                  mark={targetMark(vocab.example.ja, vocab.example.target)}
                  level={vocab.level}
                />
              </div>
            )}
          </>
        )}
        {grammar && (
          <>
            <div lang="ja" className="text-3xl font-semibold leading-loose">
              {grammar.pattern}
            </div>
            {flipped && (
              <div className="mt-2">
                <Loc text={grammar.meaning} block className="text-xl font-semibold" />
                <p lang="ja" className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {grammar.formation}
                </p>
                <ExampleLine
                  className="mt-4 border-t border-slate-100 pt-3 text-left dark:border-slate-800"
                  furigana={grammar.examples[0].furigana}
                  translation={{ en: grammar.examples[0].en, zhHant: grammar.examples[0].zhHant }}
                  level={grammar.level}
                />
              </div>
            )}
          </>
        )}
      </div>
      {!flipped ? (
        <Button className="mt-4 w-full" onClick={() => setFlipped(true)} data-testid="flash-flip">
          {t('practice.flip')}
        </Button>
      ) : (
        <div ref={gradeGroup} tabIndex={-1} role="group" aria-label={t('q.flash')} className="mt-4 grid scroll-mb-28 grid-cols-4 gap-2 outline-none">
          {grades.map((g, i) => (
            <button
              key={g.grade}
              type="button"
              data-testid={`grade-${g.grade}`}
              onClick={() => onGrade(g.grade)}
              className={`min-h-14 rounded-2xl border-2 bg-white px-1 text-sm font-semibold dark:bg-slate-900 ${g.cls}`}
            >
              <span className="block text-xs opacity-60">{i + 1}</span>
              {t(g.key)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function MatchView({ q, onDone }: { q: MatchQuestion; onDone: (missed: string[]) => void }) {
  const t = useT()
  const order = useMemo(() => {
    const rng = mulberry32(q.pairs.length * 7919 + q.qid.length * 104729 + q.pairs[0].itemId.charCodeAt(q.pairs[0].itemId.length - 1))
    return { left: shuffle(q.pairs, rng), right: shuffle(q.pairs, rng) }
  }, [q])
  const [left, setLeft] = useState<string | null>(null)
  const [right, setRight] = useState<string | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const [missed, setMissed] = useState<string[]>([])
  const [wrongPair, setWrongPair] = useState<[string, string] | null>(null)
  const [seconds, setSeconds] = useState(q.seconds)
  const [over, setOver] = useState<'done' | 'timeout' | null>(null)

  useEffect(() => {
    if (over) return
    if (seconds <= 0) {
      setOver('timeout')
      return
    }
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [seconds, over])

  useEffect(() => {
    if (left === null || right === null) return
    if (left === right) {
      const next = [...matched, left]
      setMatched(next)
      if (next.length === q.pairs.length) setOver('done')
      setLeft(null)
      setRight(null)
      return
    }
    setMissed((m) => [...new Set([...m, left, right])])
    setWrongPair([left, right])
    const id = setTimeout(() => {
      setWrongPair(null)
      setLeft(null)
      setRight(null)
    }, 600)
    return () => clearTimeout(id)
  }, [left, right]) // eslint-disable-line react-hooks/exhaustive-deps

  const unmatched = q.pairs.map((p) => p.itemId).filter((id) => !matched.includes(id))
  const allMissed = [...new Set([...missed, ...(over === 'timeout' ? unmatched : [])])]

  const cell = (side: 'left' | 'right', id: string) => {
    const isMatched = matched.includes(id)
    const isSelected = (side === 'left' ? left : right) === id
    const isWrong = wrongPair !== null && wrongPair[side === 'left' ? 0 : 1] === id
    let cls = 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900'
    if (isMatched) cls = 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-600 dark:bg-emerald-950 dark:text-emerald-100'
    else if (isWrong) cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950'
    else if (isSelected) cls = 'border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950'
    return `flex min-h-16 w-full items-center justify-center rounded-2xl border-2 px-2 py-2 text-center transition-colors ${cls}`
  }

  // A matched tile carries a check, so the state is not only a colour.
  const matchedMark = (id: string) =>
    matched.includes(id) ? (
      <span className="ml-1 inline-flex shrink-0 text-emerald-700 dark:text-emerald-400">
        <CheckIcon aria-hidden />
        <span className="sr-only">{t('practice.correct')}</span>
      </span>
    ) : null

  const wrongMark = (side: 'left' | 'right', id: string) =>
    wrongPair !== null && wrongPair[side === 'left' ? 0 : 1] === id ? (
      <span className="ml-1 inline-flex shrink-0 text-rose-700 dark:text-rose-400">
        <CrossIcon aria-hidden />
        <span className="sr-only">{t('practice.wrong')}</span>
      </span>
    ) : null

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <Instruction>{t(q.pairs.some((p) => p.right.t === 'ja') ? 'q.match.reading' : 'q.match')}</Instruction>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${seconds <= 10 ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
        >
          {t('practice.match.left', { n: seconds })}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5" data-testid="match-grid">
        <div className="grid gap-2.5">
          {order.left.map((p) => (
            <button
              key={p.itemId}
              type="button"
              data-testid={`match-left-${p.itemId}`}
              disabled={matched.includes(p.itemId) || over !== null || wrongPair !== null}
              onClick={() => setLeft(p.itemId)}
              aria-pressed={left === p.itemId}
              className={cell('left', p.itemId)}
            >
              <TxtView value={p.left} className="text-xl leading-loose" tappable={false} />
              {matchedMark(p.itemId)}
              {wrongMark('left', p.itemId)}
            </button>
          ))}
        </div>
        <div className="grid gap-2.5">
          {order.right.map((p) => (
            <button
              key={p.itemId}
              type="button"
              data-testid={`match-right-${p.itemId}`}
              disabled={matched.includes(p.itemId) || over !== null || wrongPair !== null}
              onClick={() => setRight(p.itemId)}
              aria-pressed={right === p.itemId}
              className={cell('right', p.itemId)}
            >
              <TxtView value={p.right} className="text-sm" />
              {matchedMark(p.itemId)}
              {wrongMark('right', p.itemId)}
            </button>
          ))}
        </div>
      </div>
      {over && (
        <div className="mt-4 rounded-2xl bg-slate-100 p-4 text-center dark:bg-slate-800">
          <p className="text-lg font-semibold">{t(over === 'done' ? 'practice.match.done' : 'practice.match.timeout')}</p>
          {allMissed.length > 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('practice.match.missed', { n: allMissed.length })}</p>
          )}
          <Button className="mt-3 w-full" onClick={() => onDone(allMissed)} data-testid="next">
            {t('common.continue')}
          </Button>
        </div>
      )}
    </div>
  )
}

/** The complete sentence of a fill-in or ordering question, for feedback. */
export function completedSentence(q: McQuestion | OrderQuestion): string | undefined {
  if (q.kind === 'order') return q.prefix + q.correct.map((i) => q.pieces[i]).join('') + q.suffix
  if ((q.variant === 'fill' || q.variant === 'particle' || q.variant === 'context' || q.variant === 'topic') && q.prompt?.t === 'ja') {
    const answer = q.options[q.answer]
    if (answer.t === 'ja' && q.prompt.furi.includes('（　）')) return q.prompt.furi.replace('（　）', answer.furi)
  }
  return undefined
}

export function plainOption(q: McQuestion | OrderQuestion, index: number): string {
  if (q.kind === 'order') return stripFurigana(q.pieces[index])
  const o = q.options[index]
  return o.t === 'ja' ? stripFurigana(o.furi) : o.text.en
}
