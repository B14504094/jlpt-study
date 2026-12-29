import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { bind, unbind } from 'wanakana'
import { BLANK, type GrammarPoint, type VocabItem } from '../data/schema.ts'
import { useLang, useT, type Key, type T } from '../i18n/index.ts'
import { FORM_JA, type ConjForm } from '../lib/conjugate.ts'
import { hasKanji, stripFurigana, wordFurigana } from '../lib/furigana.ts'
import { normalizeKana } from '../lib/kana.ts'
import { isOtherReading } from '../lib/practiceGen.ts'
import { mulberry32, shuffle } from '../lib/rng.ts'
import { listeningView } from '../lib/reading.ts'
import { speak, useCanListen } from '../lib/speech.ts'
import { heard as heardText } from '../lib/spoken.ts'
import type { Grade } from '../lib/srs.ts'
import { ENDING_JA, type BuildQuestion, type Mark, type MatchQuestion, type McQuestion, type OrderQuestion, type PoliteEnding, type Question, type SpotQuestion, type TypeQuestion } from '../lib/types.ts'
import { Answer, Answers, ResultMark, answerSize } from './answers.tsx'
import { Ja, JaText, THE_BLANK, type Blanks } from './Ja.tsx'
import { LangText, Loc, TxtView } from './Loc.tsx'
import { ListeningPlayer } from './listening.tsx'
import { PassageBlock } from './reading.tsx'
import { ExampleLine, targetMark } from './items.tsx'
import { meaningText } from '../lib/questions.ts'
import { useSettings } from '../store/settings.ts'
import { Pattern, Squares, WordSquares, fitsSquares, useCols } from './Squares.tsx'
import { Under } from './Stage.tsx'
import { useTapGuard } from './tapGuard.ts'
import { Button, SpeakButton } from './ui.tsx'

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
export function Instruction({ children }: { children: string }) {
  const lang = useLang()
  return (
    <p className="q-do">
      <LangText lang={lang}>{children}</LangText>
    </p>
  )
}

/** What a question is that is not of this lesson or level: a due card, or 「N5」. */
export function QuestionLabel({ of: { label } }: { of: Pick<Question, 'label'> }) {
  const t = useT()
  if (!label) return null
  return (
    <span className="q-mark" data-testid="q-label">
      {label === 'review' ? t('q.label.review') : label}
    </span>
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

/** Variants whose prompt is a single word, or one character (kana or kanji). */
const WORD_PROMPT = new Set(['ja2m', 'conj', 'conjGroup', 'kanjiFill', 'usage', 'synonym'])
const ONE_CHAR = new Set(['kanaRead', 'kanaPick', 'kanjiMeaning', 'kanjiOwnReading'])
/** Variants whose prompt is a question about the text or recording above it. */
const ABOUT_TEXT = new Set(['reading', 'cloze', 'listening'])
/** No reading is anywhere near this long; a pasted essay is cut here instead of being checked. */
const MAX_TYPED = 60
/** A blank of at most this many squares; longer options get one wide box in plain text. */
const CLAUSE = 7
/** Room for a typed answer, in characters: always the same, so it says nothing about the answer. */
const TYPED_ROOM = 6

/** The Japanese options of a question: what may be written into its blank. */
const written = (q: McQuestion) => q.options.flatMap((o) => (o.t === 'ja' ? [o.furi] : []))

/** The numbered blanks of a passage (text grammar), by number: the answer is written into each once it is revealed. */
export function passageBlanks(questions: readonly McQuestion[], revealed: boolean): Blanks {
  return Object.fromEntries(
    questions.flatMap((q) => {
      const n = q.variant === 'cloze' && q.prompt?.t === 'ja' ? /[１-９]/.exec(q.prompt.furi)?.[0] : undefined
      const right = q.options[q.answer]
      return n ? [[n, { options: written(q), fill: revealed && right.t === 'ja' ? right.furi : undefined }]] : []
    }),
  )
}

/** The Japanese a question is about: in squares when it is short, else as large plain text. */
export function Prompt({
  text,
  mark,
  options,
  typed = false,
  fill,
  as,
}: {
  text: string
  mark?: Mark
  /** What may be written into the blank: it is as wide as the longest, so it never gives the answer away. */
  options?: readonly string[]
  /** The answer is typed: the blank has the same width in every question. */
  typed?: boolean
  /** The answer, once answered: its words stand in the blank (furigana markup). */
  fill?: string
  as: 'word' | 'one' | 'sentence'
}) {
  const max = useCols()
  const blank = text.includes(BLANK) ? Math.max(...(options?.length ? options.map((o) => [...stripFurigana(o)].length) : [2])) : 0
  if ((blank > 0 && (typed || blank > CLAUSE)) || !fitsSquares(text, blank, mark))
    return <Ja block text={text} mark={mark} blanks={{ [THE_BLANK]: { options, fill, ems: typed ? TYPED_ROOM : undefined } }} className="q-text" />
  return (
    <div className={as === 'sentence' ? 'q-sentence' : as === 'one' ? 'q-one' : 'q-word'}>
      {as === 'word' && !mark ? <WordSquares text={text} max={max} /> : <Squares text={text} mark={mark} blank={blank} fill={fill} max={max} tight={as === 'one'} />}
    </div>
  )
}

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
  compact = quiet,
  ...choice
}: {
  q: McQuestion
  exam?: boolean
  numberKeys?: boolean
  /** A review list: do not read the word aloud on mount. */
  quiet?: boolean
  /** Several questions on a page: smaller, with the translation of a passage in place. */
  compact?: boolean
} & ChoiceProps) {
  const t = useT()
  const { revealed, onSelect, locked } = choice
  useNumberKeys(numberKeys && !revealed && !locked, q.options.length, onSelect)
  // The question that could not be heard (the network went away in the middle): then it is written.
  const [silent, setSilent] = useState<string>()
  const onSilent = () => setSilent(q.qid)
  useEffect(() => {
    if (q.audio && !quiet) speak(heardText(q), { onSilent })
  }, [q.qid, q.audio, quiet]) // eslint-disable-line react-hooks/exhaustive-deps
  const spokenTexts = useMemo(() => q.options.map((o) => (o.t === 'ja' ? o.furi : '')), [q.options])
  // Choices that are only heard in the real test are shown as numbers until the answer is revealed.
  const canListen = useCanListen()
  const hasVoice = canListen && silent !== q.qid
  const { hideOptions, transcript } = listeningView(q.clip, { revealed, exam, hasVoice })

  const prompt = q.prompt
  const options = written(q)
  const longest = Math.max(0, ...options.map((o) => [...stripFurigana(o)].length))
  const right = q.options[q.answer]
  const fill = revealed && right?.t === 'ja' ? right.furi : undefined
  // The numbers of a passage's blanks stay with their question.
  const blanks = q.variant === 'cloze' ? passageBlanks([q], revealed) : undefined
  // Spellings are compared by eye: large, one square a character.
  const glyphs = q.variant === 'kanjiWrite'
  const size = q.variant === 'kanaRead' ? 'short' : glyphs && longest > 2 ? 'long' : answerSize(q.options)
  return (
    <div className={compact ? 'q q-compact' : q.passage ? 'q q-split' : 'q'}>
      <Instruction>
        {(q.variant === 'conj' || q.variant === 'conjSpot') && q.form
          ? formInstruction(t, q.variant === 'conj' ? 'q.conj' : 'q.conjSpot', q.form, q.ending)
          : t(`q.${q.variant}` as Key)}
      </Instruction>
      {q.passage && <PassageBlock key={q.passage.id} passage={q.passage} blanks={blanks} translation={revealed && compact} />}
      <div className={q.passage && 'q-side'}>
        {q.clip && <ListeningPlayer clip={q.clip} options={spokenTexts} transcript={transcript} onSilent={onSilent} />}
        {q.ask && <Loc text={q.ask} block className="mb-3 text-lg font-semibold leading-relaxed" />}
        {q.audio && <SpeakButton key={q.qid} text={heardText(q)} size="lg" onSilent={onSilent} />}
        {/* (Two words told apart by ear, met again among the mistakes where nothing can be heard: written.) */}
        {q.audio && (q.variant === 'topic' ? !hasVoice : silent === q.qid) && <Ja block text={q.audio} className="q-text" />}
        {prompt &&
          (prompt.t === 'loc' ? (
            <Loc text={prompt.text} block className={ONE_CHAR.has(q.variant) ? 'text-5xl font-semibold' : 'text-title font-semibold'} />
          ) : ABOUT_TEXT.has(q.variant) ? (
            <Ja block text={prompt.furi} mark={prompt.mark} blanks={blanks} className="text-ex font-semibold" />
          ) : q.variant === 'pattern' ? (
            <Pattern text={prompt.furi} />
          ) : (
            <Prompt
              // The missing kanji of a word (〇校) is written into it in the same way.
              text={q.variant === 'kanjiFill' && fill ? prompt.furi.replace(/〇/g, fill) : prompt.furi}
              mark={prompt.mark}
              options={options}
              fill={fill}
              as={ONE_CHAR.has(q.variant) ? 'one' : WORD_PROMPT.has(q.variant) ? 'word' : 'sentence'}
            />
          ))}
        {q.hint && <Loc text={q.hint} block className="mt-2 text-soft" />}
        {q.gloss && (
          <dl data-testid="gloss" aria-label={t('q.gloss')} className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
            {q.gloss.map((g) => (
              <div key={g.ja} className="flex items-baseline gap-2">
                <dt>
                  <Ja text={g.ja} tappable={false} />
                </dt>
                <dd className="text-soft">
                  <Loc text={g.meaning} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {hideOptions && <p className="mt-3 text-soft">{t('listen.spokenOnly')}</p>}
        <Answers size={size} count={q.options.length} look={glyphs ? 'glyphs' : undefined}>
          {q.options.map((o, i) => (
            <Answer
              key={i}
              i={i}
              state={stateFor(i, q.answer, choice)}
              correct={revealed ? i === q.answer : undefined}
              disabled={revealed || locked}
              pressed={choice.selected === i}
              label={hideOptions ? t('listen.choice', { n: i + 1 }) : undefined}
              onClick={() => onSelect(i)}
            >
              {glyphs && o.t === 'ja' && longest <= GLYPHS ? (
                <Squares text={o.furi} tight max={GLYPHS} tappable={false} />
              ) : (
                // A choice that is only heard keeps its place, so the text can appear without moving anything.
                <span className={hideOptions ? 'invisible' : undefined}>
                  <TxtView value={o} tappable={false} />
                </span>
              )}
            </Answer>
          ))}
        </Answers>
      </div>
    </div>
  )
}

/** What a game (pairs) tells the session. */
export interface GameProps {
  /** Skipped: the pairs are shown, nothing can be turned or matched any more. */
  revealed?: boolean
  /** The game has ended: it can no longer be skipped. */
  onOver?: () => void
  onDone: (missed: string[]) => void
}

/** Spellings of up to five characters fit in squares of 48 px beside each other on a phone. */
const GLYPHS = 5

/**
 * ★ questions: four empty places in a sentence. They stand in one box with room for all of the words, which are written
 * into it in their order once answered; the word at the ★ is marked.
 */
export function OrderView({ q, compact = false, ...choice }: { q: OrderQuestion; compact?: boolean } & ChoiceProps) {
  const t = useT()
  const { revealed, onSelect, locked } = choice
  useNumberKeys(!revealed && !locked, 4, onSelect)
  // A closing mark right after the places stays with the last.
  const mark = /^[。、？！」]+/.exec(q.suffix)?.[0] ?? ''
  const suffix = q.suffix.slice(mark.length)
  const pieces = (order: readonly number[], star?: number) =>
    order.map((i, k) => (
      <span key={i} className={k === order.length - 1 && mark ? 'whitespace-nowrap' : undefined}>
        <span className="piece" data-star={k === star || undefined}>
          <Ja text={q.pieces[i]} tappable={false} />
        </span>
        {k === order.length - 1 && mark}
      </span>
    ))
  // A short ending (です。) stays in one piece instead of leaving one character on a line of its own.
  const ending = [...stripFurigana(suffix)].length <= 8 ? 'whitespace-nowrap' : undefined
  return (
    <div className={compact ? 'q q-compact' : 'q'}>
      <Instruction>{t('q.order')}</Instruction>
      <div lang="ja" className="q-text">
        {q.prefix && <Ja text={q.prefix} />}
        <span className="blank-box order-box" data-testid="blank" data-done={revealed || undefined}>
          {[q.correct, [0, 1, 2, 3]].map((order, k) => (
            <span key={k} className="blank-room" aria-hidden="true">
              {pieces(order)}
            </span>
          ))}
          {revealed ? (
            <span className="blank-words">{pieces(q.correct, q.starSlot)}</span>
          ) : (
            <span className="slots">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className="slot" data-star={i === q.starSlot || undefined}>
                  {i === q.starSlot ? '★' : '　'}
                </span>
              ))}
              {mark && <span>{mark}</span>}
            </span>
          )}
        </span>
        {suffix && (
          <span className={ending}>
            <Ja text={suffix} />
          </span>
        )}
      </div>
      <Answers size={answerSize(q.pieces.map((furi) => ({ t: 'ja', furi })))} count={4}>
        {q.pieces.map((p, i) => (
          <Answer
            key={i}
            i={i}
            state={stateFor(i, q.answer, choice)}
            correct={revealed ? i === q.answer : undefined}
            disabled={revealed || locked}
            pressed={choice.selected === i}
            onClick={() => onSelect(i)}
          >
            <Ja text={p} tappable={false} />
          </Answer>
        ))}
      </Answers>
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
  correct,
  onSubmit,
  quiet = false,
  initial,
  onChange,
}: {
  q: TypeQuestion
  item: VocabItem | undefined
  revealed: boolean
  /** Once checked: was it right? (Not set for a question that was skipped.) */
  correct?: boolean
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
  const [silent, setSilent] = useState<string>()
  const onSilent = () => setSilent(q.qid)
  useEffect(() => {
    if (q.audio && !quiet) speak(heardText(q), { onSilent })
  }, [q.qid, q.audio, quiet]) // eslint-disable-line react-hooks/exhaustive-deps
  const instruction = typeInstruction(t, lang, q)
  // Heard questions keep the word hidden until the answer is checked.
  const heard = !!q.audio && silent !== q.qid && (q.variant === 'dictation' || q.variant === 'number')
  const formId = useId()
  // The answer as it is typed: the field itself is see-through, and its text is written into the squares.
  const [typed, setTyped] = useState(initial ?? '')
  // Where the next character goes (its cursor is see-through as well).
  const [caret, setCaret] = useState((initial ?? '').length)
  const place = (el: HTMLInputElement) => setCaret(el.selectionStart ?? el.value.length)
  const read = (el: HTMLInputElement) => {
    setTyped(el.value)
    place(el)
    onChange?.(el.value)
  }
  const instructionId = `${formId}-do`
  const meaning = q.meaning ?? (item && meaningText(item))
  // A reading that these characters have as another word was typed: it is not wrong, and the field is free for the next try.
  const [again, setAgain] = useState(false)
  const submit = (value: string) => {
    if (onChange || !isOtherReading(q, value)) return onSubmit(value)
    setAgain(true)
    if (input.current) input.current.value = ''
    setTyped('')
    setCaret(0)
    input.current?.focus()
  }
  return (
    <form
      id={formId}
      className="q"
      onSubmit={(e) => {
        e.preventDefault()
        const value = input.current?.value ?? ''
        // Blank, or only invisible zero-width characters: not an answer.
        if (!revealed && (digitInput ? /\d/.test(value.normalize('NFKC')) : normalizeKana(value))) submit(value)
      }}
      // The text and the blank are a way into the field too. (Without its sound a dictation shows the word, and the squares
      // move down: a tap on its way to them lands on the text.) Not at the end of marking some text.
      onClick={(e) => {
        if (!revealed && !(e.target as Element).closest('button, a, input') && getSelection()?.isCollapsed !== false) input.current?.focus()
      }}
    >
      <div id={instructionId}>
        <Instruction>{instruction}</Instruction>
      </div>
      {q.audio && <SpeakButton key={q.qid} text={heardText(q)} size="lg" onSilent={onSilent} />}
      {q.sentence && (
        <div
          data-testid="type-sentence"
          className={revealed ? undefined : 'type-sentence'}
        >
          {q.sentence.t === 'ja' ? <Prompt text={q.sentence.furi} mark={q.sentence.mark} typed fill={revealed ? (q.answer ?? q.reading) : undefined} as="sentence" /> : <TxtView value={q.sentence} className="text-title" />}
        </div>
      )}
      {(q.base || q.pattern) && (
        <p className="mt-2 flex flex-wrap items-baseline gap-x-6">
          {q.base && (
            <span className="inline-flex items-baseline gap-2" data-testid="type-base">
              <span className="text-soft">{t('q.cloze.base')}</span>
              <Ja text={q.base} className="text-ex font-semibold" />
            </span>
          )}
          {q.pattern && (
            <span className="inline-flex items-baseline gap-2" data-testid="type-pattern">
              <span className="text-soft">{t('q.cloze.pattern')}</span>
              <Ja text={q.pattern} className="text-ex font-semibold" />
            </span>
          )}
        </p>
      )}
      {q.hint && <Loc text={q.hint} block className="mt-1 text-soft" />}
      {!q.sentence && !heard && (
        <div data-testid="type-word">
          {romajiInput ? (
            <Prompt text={q.word} as="one" />
          ) : (
            <div className="q-word">
              {fitsSquares(q.word) ? <WordSquares text={q.word} furigana={q.form ? undefined : 'never'} /> : <Ja block text={q.word} furigana={q.form ? undefined : 'never'} className="q-text" />}
            </div>
          )}
          {meaning && (
            <div data-testid="type-meaning">
              <Loc text={meaning} block className="mt-1 text-soft" />
            </div>
          )}
        </div>
      )}
      <TypedSquares value={typed} caret={caret} state={!revealed || correct === undefined ? undefined : correct ? 'right' : 'wrong'} closed={revealed}>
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
          // Not onChange: wanakana writes the kana into the field itself, and React then sees no change. The input event comes
          // after wanakana's own listener, with every key and while an input method is composing.
          onInput={(e) => read(e.currentTarget)}
          onBlur={(e) => read(e.currentTarget)}
          onSelect={(e) => place(e.currentTarget)}
          onClick={(e) => {
            goToSquare(e.currentTarget, e.clientX, e.clientY)
            place(e.currentTarget)
          }}
          data-testid="reading-input"
          aria-labelledby={instructionId}
        />
      </TypedSquares>
      <div role="status" data-testid="other-reading">
        {again && !revealed && meaning && (
          <p className="measure mt-3 font-semibold text-act">
            <LangText lang={lang}>{t('q.type.other', { meaning: meaning[lang === 'en' ? 'en' : 'zhHant'] })}</LangText>
          </p>
        )}
      </div>
      {!revealed && (
        <Under>
          {!onChange && (
            <Button type="submit" form={formId} className="w-full sm:w-56" data-testid="type-check">
              {t('practice.check')}
            </Button>
          )}
          {(kanaInput || digitInput) && (
            <p className="mt-3 text-sm text-soft">
              <LangText lang={lang}>{t(digitInput ? 'q.number.hint' : 'q.type.hint')}</LangText>
            </p>
          )}
        </Under>
      )}
    </form>
  )
}

/** The text of the field is narrower than its squares: a tap on a square puts the cursor there, before or after its character. */
function goToSquare(el: HTMLInputElement, x: number, y: number) {
  if (el.selectionStart !== el.selectionEnd) return
  const chars = [...el.value]
  const squares = [...(el.parentElement?.querySelectorAll('.typed-squares .sq') ?? [])].map((s) => s.getBoundingClientRect())
  const hit = squares.findIndex((r) => x >= r.left && x < r.right && y >= r.top && y < r.bottom)
  const n = hit < 0 || hit >= chars.length ? chars.length : x > (squares[hit].left + squares[hit].right) / 2 ? hit + 1 : hit
  const at = chars.slice(0, n).join('').length
  el.setSelectionRange(at, at)
}

/** What is typed, one square a character, and one more to write in: how long the answer is stays unknown. */
function TypedSquares({ value, caret, state, closed, children }: { value: string; caret: number; state?: 'right' | 'wrong'; closed: boolean; children: ReactNode }) {
  const chars = [...value]
  const at = Math.min([...value.slice(0, caret)].length, chars.length)
  const cursor = (i: number) => (i === at && !closed ? 'sq-cursor' : '')
  return (
    <span className="typed" data-state={state}>
      <span className="typed-squares" aria-hidden="true" data-testid="typed-squares">
        {chars.map((c, i) => (
          <span key={i} className={`sq ${cursor(i)}`}>
            <span className="sq-ch">{c}</span>
          </span>
        ))}
        {/* (A new one after each character, so the cursor starts to blink again when typing stops.) */}
        <span key={`now${chars.length}`} className={`sq ${closed ? 'invisible' : 'sq-now'} ${cursor(chars.length)}`} />
      </span>
      {children}
    </span>
  )
}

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
  compact = false,
}: {
  q: BuildQuestion
  compact?: boolean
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
  // The answer has the height of the whole sentence from the start, so the tiles under it never move.
  // A comma right after the tiles stays on their line.
  const comma = /^[、。]/.exec(q.end)?.[0] ?? ''
  const end = q.end.slice(comma.length)
  const sheet = (tiles: ReactNode) => (
    <span className="flex flex-wrap items-center gap-2">
      {q.start && <Ja text={q.start} tappable={false} className="text-ex" />}
      {tiles}
      {comma && <Ja text={comma} className="-ml-1.5 text-ex" />}
      {end && <Ja text={end} tappable={false} className="text-ex" />}
    </span>
  )
  return (
    <div className={compact ? 'q q-compact' : 'q'}>
      <Instruction>{t('q.build')}</Instruction>
      <Loc text={q.translation} block className="text-title font-semibold" />
      <div data-testid="build-answer" data-answer={revealed ? q.orders[0].join(',') : undefined} className="mt-4 grid border border-edge bg-sheet p-3">
        <span className="invisible col-start-1 row-start-1" aria-hidden="true">
          {sheet(
            q.tiles.map((tile, i) => (
              <span key={i} className="tile">
                <Ja text={tile} tappable={false} />
              </span>
            )),
          )}
        </span>
        <span className="col-start-1 row-start-1">
          {sheet(
            <>
              {picked.length === 0 && <span className="text-soft">{t('q.build.empty')}</span>}
              {picked.map((i) => (
                <button
                  key={i}
                  type="button"
                  disabled={revealed}
                  data-testid={`placed-${i}`}
                  data-tile
                  onClick={() => remove(i)}
                  className="tile"
                  data-state={!revealed || correct === undefined ? 'on' : correct ? 'right' : 'wrong'}
                >
                  <Ja text={q.tiles[i]} tappable={false} />
                </button>
              ))}
            </>,
          )}
        </span>
      </div>
      {!revealed && (
        <Under>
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
                  className="tile"
                  data-state={used ? 'gone' : undefined}
                >
                  {/* A used tile keeps its place (the numbers stay put) but shows nothing, furigana included. */}
                  <span className={`inline-flex items-center gap-1.5 ${used ? 'invisible' : ''}`}>
                    <span className="answer-n">{i + 1}</span>
                    <Ja text={tile} tappable={false} />
                  </span>
                </button>
              )
            })}
          </div>
          <div className="flex gap-2">
            {!onChange && (
              <Button className="order-last flex-2 sm:order-first sm:w-56 sm:flex-none" disabled={!full} onClick={() => onSubmit(picked)} data-testid="build-check">
                {t('practice.check')}
              </Button>
            )}
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => setMine((p) => p.slice(0, -1))} disabled={!picked.length} data-testid="build-undo">
              {t('q.build.undo')}
            </Button>
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => setMine([])} disabled={!picked.length}>
              {t('q.build.clear')}
            </Button>
          </div>
        </Under>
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

/** A sentence of more characters than this is long (four rows of parts on a phone). */
const SPOT_LONG = 25

/**
 * Error spotting: the sentence in tappable parts. The meaning stands first and decides what is wrong: some of the
 * sentences are good Japanese that says something else.
 */
export function SpotView({ q, compact = false, ...choice }: { q: SpotQuestion; compact?: boolean } & ChoiceProps) {
  const t = useT()
  const { revealed, onSelect, locked } = choice
  useNumberKeys(!revealed && !locked, Math.min(q.parts.length, 9), onSelect)
  const long = [...stripFurigana(q.parts.join(''))].length > SPOT_LONG || undefined
  return (
    <div className={compact ? 'q q-compact' : 'q'}>
      <div data-testid="spot-meaning" data-long={long} className="spot-mean">
        <Loc text={q.translation} block />
      </div>
      <Instruction>{t('q.spot')}</Instruction>
      <div lang="ja" className="spot" data-long={long} data-testid="spot-parts">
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
              data-state={state}
              onClick={() => onSelect(i)}
              className="spot-part"
            >
              {/* Above the box, in the space between the rows: never over a reading. */}
              {i < 9 && !revealed && <span className="spot-n">{i + 1}</span>}
              <ResultMark state={state} className="spot-mark" />
              <Ja text={p} tappable={false} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** What was wrong in a spot question, and what it should be. */
export function SpotFix({ q }: { q: SpotQuestion }) {
  const t = useT()
  return (
    <p className="mt-1 flex flex-wrap items-baseline gap-x-2" data-testid="spot-fix" data-needed>
      {q.mistake && <span>{t(`q.spot.kind.${q.mistake}`)}</span>}
      <Ja text={q.parts[q.answer]} tappable={false} className="text-ex text-bad line-through" />
      <span aria-hidden>→</span>
      <Ja text={q.fix} tappable={false} className="text-ex font-semibold text-good" />
    </p>
  )
}

/** The sentence of a spot question with the mistake fixed. */
export function spotFixed(q: SpotQuestion): string {
  return q.parts.map((p, i) => (i === q.answer ? q.fix : p)).join('')
}

export function FlashView({
  vocab,
  grammar,
  revealed = false,
  onGrade,
}: {
  vocab?: VocabItem
  grammar?: GrammarPoint
  /** Skipped: the feedback shows the other side. */
  revealed?: boolean
  onGrade: (grade: Grade) => void
}) {
  const t = useT()
  const furiganaMode = useSettings((s) => s.furigana)
  const [flipped, setFlipped] = useState(false)
  const grades: { grade: Grade; key: Key }[] = [
    { grade: 1, key: 'practice.grade.again' },
    { grade: 3, key: 'practice.grade.hard' },
    { grade: 4, key: 'practice.grade.good' },
    { grade: 5, key: 'practice.grade.easy' },
  ]
  useNumberKeys(flipped && !revealed, 4, (i) => onGrade(grades[i].grade))
  // The flip button disappears when pressed: keyboard focus moves to the grades (the group, not a grade, so Enter cannot grade by accident).
  // (And for a moment they take no taps: the second tap on the flip button would land on one.)
  const gradeGroup = useTapGuard(flipped)
  useEffect(() => {
    if (!flipped) return
    gradeGroup.current?.focus({ preventScroll: true })
  }, [flipped])
  useEffect(() => {
    if (flipped || revealed) return
    const listener = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !onControl(e.target)) {
        e.preventDefault()
        setFlipped(true)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [flipped, revealed])

  const example = vocab
    ? { furigana: vocab.example.furigana, translation: { en: vocab.example.en, zhHant: vocab.example.zhHant }, mark: targetMark(vocab.example.ja, vocab.example.target), level: vocab.level }
    : grammar && { furigana: grammar.examples[0].furigana, translation: { en: grammar.examples[0].en, zhHant: grammar.examples[0].zhHant }, level: grammar.level }
  return (
    <div className="q">
      <Instruction>{t('q.flash')}</Instruction>
      {vocab && (
        <div className="q-word">
          {/* Room for the reading from the start: the word stays where it is when the card is turned. */}
          {fitsSquares(vocab.word) ? (
            <WordSquares text={wordFurigana(vocab.word, vocab.reading)} furigana={flipped ? undefined : 'never'} roomy={hasKanji(vocab.word) && furiganaMode !== 'hidden'} />
          ) : (
            <Ja block text={wordFurigana(vocab.word, vocab.reading)} furigana={flipped ? undefined : 'never'} className="q-text" />
          )}
        </div>
      )}
      {grammar && <Pattern text={grammar.pattern} />}
      {flipped && (
        <div className="feedback mt-4">
          {vocab && (
            <div className="flex items-center gap-1">
              {/* With the reading already over the word, or the word written in kana, a second copy of it is noise. */}
              {furiganaMode !== 'always' && hasKanji(vocab.word) && (
                <span lang="ja" className="text-ex text-soft">
                  {vocab.reading}
                </span>
              )}
              <SpeakButton text={wordFurigana(vocab.word, vocab.reading)} className="-ml-3" />
            </div>
          )}
          <Loc text={vocab ? meaningText(vocab) : grammar!.meaning} block className="text-title font-semibold" />
          {grammar && (
            <p className="mt-1 text-soft">
              <JaText text={grammar.formation} />
            </p>
          )}
          {example && <ExampleLine className="mt-4 border-t border-line pt-3" {...example} />}
        </div>
      )}
      <Under>
        <div className="stage-next" hidden={revealed}>
          {!flipped ? (
            <Button className="w-full lg:w-56" onClick={() => setFlipped(true)} data-testid="flash-flip">
              {t('practice.flip')}
            </Button>
          ) : (
            <div ref={gradeGroup} tabIndex={-1} role="group" aria-label={t('q.flash')} className="grid grid-cols-4 gap-2 outline-none lg:w-[32rem]">
              {grades.map((g, i) => (
                <Button key={g.grade} variant="secondary" className="px-1!" data-testid={`grade-${g.grade}`} onClick={() => onGrade(g.grade)}>
                  <span className="hidden text-sm font-normal text-soft lg:inline">{i + 1}</span>
                  {t(g.key)}
                </Button>
              ))}
            </div>
          )}
        </div>
      </Under>
    </div>
  )
}

export function MatchView({ q, revealed = false, onOver, onDone }: GameProps & { q: MatchQuestion }) {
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
    if (over) onOver?.()
  }, [over, onOver])
  useEffect(() => {
    if (over || revealed) return
    if (seconds <= 0) {
      setOver('timeout')
      return
    }
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [seconds, over, revealed])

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

  const stateOf = (side: 'left' | 'right', id: string) => {
    if (matched.includes(id)) return 'right'
    if (wrongPair !== null && wrongPair[side === 'left' ? 0 : 1] === id) return 'wrong'
    return (side === 'left' ? left : right) === id ? 'on' : undefined
  }
  const column = (side: 'left' | 'right') => (
    <div className="grid gap-2">
      {order[side].map((p) => {
        const state = stateOf(side, p.itemId)
        return (
          <button
            key={p.itemId}
            type="button"
            data-testid={`match-${side}-${p.itemId}`}
            disabled={matched.includes(p.itemId) || over !== null || revealed || wrongPair !== null}
            onClick={() => (side === 'left' ? setLeft : setRight)(p.itemId)}
            aria-pressed={(side === 'left' ? left : right) === p.itemId}
            className="tile pair w-full"
            data-state={state}
          >
            <TxtView value={p[side]} className={p[side].t === 'loc' ? 'text-base leading-snug' : undefined} tappable={false} />
            {/* A matched tile carries a check, a wrong one a cross: the state is not only a colour. */}
            {(state === 'right' || state === 'wrong') && <ResultMark state={state === 'right' ? 'correct' : 'wrong'} small className="corner-mark" />}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className="q">
      <div className="flex items-start justify-between gap-3">
        <Instruction>{t(q.pairs.some((p) => p.right.t === 'ja') ? 'q.match.reading' : 'q.match')}</Instruction>
        <span className={`shrink-0 tabular-nums ${seconds <= 10 ? 'font-bold text-bad' : 'text-soft'}`}>{t('practice.match.left', { n: seconds })}</span>
      </div>
      <div className="grid grid-cols-2 gap-2" data-testid="match-grid">
        {column('left')}
        {column('right')}
      </div>
      {over && (
        <Under>
          <div className="feedback">
            <p className="text-xl font-bold">{t(over === 'done' ? 'practice.match.done' : 'practice.match.timeout')}</p>
            {allMissed.length > 0 && <p className="text-soft">{t('practice.match.missed', { n: allMissed.length })}</p>}
          </div>
          <div className="stage-next">
            <Button className="w-full lg:w-56" onClick={() => onDone(allMissed)} data-testid="next">
              {t('common.continue')}
            </Button>
          </div>
        </Under>
      )}
    </div>
  )
}

export function plainOption(q: McQuestion | OrderQuestion, index: number): string {
  if (q.kind === 'order') return stripFurigana(q.pieces[index])
  const o = q.options[index]
  return o.t === 'ja' ? stripFurigana(o.furi) : o.text.en
}
