import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { levelInfo, levelOfId, loadKanji, loadKanjiLesson, loadKanjiStrokes, loadOutline, loadVocabItems, parseLevelParam, useLoad, type LevelOutline } from '../data/index.ts'
import type { FalseFriend, Kanji, Level, PathStep, StrokeFile, VocabItem } from '../data/schema.ts'
import { labelled, useLang, useT } from '../i18n/index.ts'
import { stripFurigana, wordFurigana } from '../lib/furigana.ts'
import { meaningText } from '../lib/meaning.ts'
import { kanjiMeaning } from '../lib/kanjiDrill.ts'
import { romaji } from '../lib/kana.ts'
import { stepLink } from '../lib/path.ts'
import { kanjiLessons, meaningKnown, readerPath, readingsOnly, stepKanji, wordsToWatch, type Reader } from '../lib/readerPath.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from '../components/Ja.tsx'
import { Loc } from '../components/Loc.tsx'
import { WordRow } from '../components/items.tsx'
import { LessonEnd, LessonHead, LessonNav, around } from '../components/lesson.tsx'
import { StrokeOrder } from '../components/study.tsx'
import { PageHeader, SpeakButton } from '../components/ui.tsx'
import { Loaded, NotFound, learnedCount } from './common.tsx'
import { SpeedLink } from './Speed.tsx'

type KanjiStep = Extract<PathStep, { kind: 'kanji' }>

/** Kana reading without the KANJIDIC2 marks (`.` before okurigana, `-` for affixes). */
const cleanReading = (r: string) => r.replace(/[.-]/g, '')

export function Readings({ kanji, className = '' }: { kanji: Pick<Kanji, 'on' | 'kun'>; className?: string }) {
  const t = useT()
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm ${className}`}>
      {kanji.on.length > 0 && (
        <>
          <dt className="font-semibold text-soft">{t('kanji.on')}</dt>
          <dd lang="ja">{kanji.on.join('、')}</dd>
        </>
      )}
      {kanji.kun.length > 0 && (
        <>
          <dt className="font-semibold text-soft">{t('kanji.kun')}</dt>
          {/* The okurigana is set off with a middle dot (ひと・つ), not KANJIDIC2's "." and "-" marks. */}
          <dd lang="ja">{kanji.kun.map((r) => r.replace(/-/g, '').replace(/\./g, '・')).join('、')}</dd>
        </>
      )}
    </dl>
  )
}

/** A kanji in a square of its own. */
export function KanjiGlyph({ char }: { char: string }) {
  return (
    <span lang="ja" className="kanji-glyph">
      {char}
    </span>
  )
}

/** Every way the kanji differs from Chinese, in one line (only for a reader of Chinese). */
function TagLine({ kanji, reader }: { kanji: Kanji; reader: Reader }) {
  const t = useT()
  if (reader !== 'chinese' || kanji.tags.length === 0) return null
  return (
    <span className="block text-sm font-semibold text-act">
      {kanji.tags.map((tag, i) => (
        <span key={tag}>
          {i > 0 && ' ‧ '}
          <span data-testid="kanji-tag" data-tag={tag}>
            {t(`kanji.tag.${tag}`)}
          </span>
        </span>
      ))}
    </span>
  )
}

/** The last lesson of a kanji step of readers of Chinese (lib/readerPath.ts), from the address: ?to=5. */
export function kanjiStepEnd(lesson: number, param: string | null): number | undefined {
  const to = Number(param ?? NaN)
  return Number.isInteger(to) && to >= lesson && to - lesson < 10 ? to : undefined
}
/** "N1 kanji · Lesson 3", or "N1 other kanji · Lesson 2" for an optional lesson after the path's. */
export function kanjiLessonTitle(t: ReturnType<typeof useT>, level: Level, lesson: number): string {
  const last = levelInfo(level).kanjiLessons
  return lesson > last ? t('lesson.kanjiOtherTitle', { level, n: lesson - last }) : t('lesson.kanjiTitle', { level, n: lesson })
}
export const lessonRange = (lesson: number, to: number) => (to === lesson ? String(lesson) : `${lesson}–${to}`)

/** "N3 kanji that differ from Chinese · Lessons 1–4": the numbers stay on one line. */
function DiffersTitle({ level, lesson, to }: { level: Level; lesson: number; to: number }) {
  const t = useT()
  const [before, after = ''] = t('lesson.kanjiDiffersTitle', { level, n: '%N%' }).split('%N%')
  return (
    <>
      {before}
      <span className="whitespace-nowrap">
        {lessonRange(lesson, to)}
        {after}
      </span>
    </>
  )
}

/** 気 · 氣: the Japanese form beside the one used in Taiwan. */
function FormDifference({ kanji }: { kanji: Kanji }) {
  const t = useT()
  if (!kanji.tw) return null
  return (
    <span className="block font-medium" data-testid="kanji-form">
      {t('kanji.form', { ja: kanji.char, tw: kanji.tw })}
    </span>
  )
}

/** One kanji of a lesson. A reader of Chinese who knows it gets its readings and a few words, nothing more. */
function KanjiEntry({ kanji, reader, words }: { kanji: Kanji; reader: Reader; words: readonly VocabItem[] }) {
  const t = useT()
  const known = meaningKnown(kanji, reader)
  const formShown = reader === 'chinese' && kanji.tags.includes('formDiffers')
  const watch = reader === 'chinese' && !known ? wordsToWatch(words) : []
  return (
    <Link to={`/kanji/${kanji.id}`} className="kanji-row" data-testid={`kanji-${kanji.id}`} data-reading-only={readingsOnly(kanji, reader) || undefined}>
      <KanjiGlyph char={kanji.char} />
      <span className="grid min-w-0 content-start gap-1">
        {!known && <Loc text={kanjiMeaning(kanji)} block className="text-lg font-semibold leading-snug" />}
        <TagLine kanji={kanji} reader={reader} />
        {formShown && <FormDifference kanji={kanji} />}
        <Readings kanji={kanji} />
        {!known && (
          <span className="text-sm text-soft">
            {t('kanji.strokes', { n: kanji.strokes })}
            {kanji.tw && !formShown && (
              <>
                {' ‧ '}
                {t('kanji.tw', { char: '' })}
                <span lang="zh-Hant">{kanji.tw}</span>
              </>
            )}
          </span>
        )}
        {known && words.length > 0 && (
          <span className="text-sm" data-testid="key-words">
            <span className="text-soft">{t('kanji.keyWords')}：</span>
            {words.map((w, i) => (
              <span key={w.id}>
                {i > 0 && ' ‧ '}
                <Ja text={`{${stripFurigana(w.word)}|${w.reading}}`} tappable={false} />
              </span>
            ))}
          </span>
        )}
        {/* Its words that mislead a reader of Chinese. */}
        {watch.length > 0 && (
          <span className="text-sm" data-testid="words-to-watch">
            <span className="text-soft">{t('kanji.watch')}</span>
            {watch.map((w) => (
              <span key={w.id} className="block">
                <Ja text={wordFurigana(w.word, w.reading)} tappable={false} className="mr-2" />
                <Loc text={meaningText(w)} />
              </span>
            ))}
          </span>
        )}
      </span>
    </Link>
  )
}

export function KanjiLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  const to = kanjiStepEnd(lesson, useSearchParams()[0].get('to'))
  const reader = useSettings((s) => s.reader)
  // Only this step's kanji are loaded, not the whole level; for a reader of Chinese also the words under them.
  const state = useLoad(level && `${level}/${lesson}/${to ?? ''}/${reader}`, async () => {
    const all = (await Promise.all(kanjiLessons({ lesson, to }).map((l) => loadKanjiLesson(level!, l)))).flat()
    // A step of readers of Chinese has only the kanji that differ from Chinese.
    const items = stepKanji({ lesson, to, read: to !== undefined && reader === 'chinese' ? true : undefined }, all)
    const ids = reader === 'chinese' ? items.flatMap((k) => (meaningKnown(k, reader) ? k.compounds.slice(0, KEY_WORDS) : k.compounds)) : []
    const [words, outline] = await Promise.all([ids.length ? loadVocabItems(ids) : [], to === undefined ? undefined : loadOutline(level!)])
    // The kanji steps of their path, for the step before this one and the one after.
    const steps = outline?.path ? readerPath(outline.path, reader).stages.flatMap((s) => s.steps.filter((x) => x.kind === 'kanji')) : []
    return { items, words: new Map(words.map((v) => [v.id, v])), steps }
  })
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(data) => <KanjiLesson level={level} {...data} lesson={lesson} to={to} reader={reader} />}</Loaded>
}

/** Words shown under a kanji a reader of Chinese knows. */
const KEY_WORDS = 3

function KanjiLesson({
  level,
  items,
  words,
  steps,
  lesson,
  to,
  reader,
}: {
  level: Level
  items: Kanji[]
  words: ReadonlyMap<string, VocabItem>
  steps: readonly KanjiStep[]
  lesson: number
  to?: number
  reader: Reader
}) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  // Kanji they know first, then what is new to a reader of Chinese.
  const sorted = useMemo(
    () => (reader === 'chinese' ? [...items].sort((a, b) => Number(!meaningKnown(a, reader)) - Number(!meaningKnown(b, reader))) : items),
    [items, reader],
  )
  if (items.length === 0) return <NotFound />
  const done = learnedCount(
    cards,
    items.map((k) => k.id),
  )
  const other = !to && lesson > levelInfo(level).kanjiLessons
  // Kanji no word uses are only for reference to a reader of Chinese: nothing to practise.
  const practice = other && reader === 'chinese' ? undefined : `/practice/${level}/kanji/${lesson}${to ? `?to=${to}` : ''}`
  const info = levelInfo(level)
  const last = info.kanjiLessons
  const near = to
    ? around(steps, steps.findIndex((s) => s.lesson === lesson && s.to === to), (s) => ({
        to: stepLink(s, level),
        name: <DiffersTitle level={level} lesson={s.lesson} to={s.to ?? s.lesson} />,
      }))
    : around(
        Array.from({ length: last + info.extraKanjiLessons }, (_, i) => i + 1),
        lesson - 1,
        (n) => ({ to: `/level/${level}/kanji/${n}`, name: n > last ? kanjiLessonTitle(t, level, n) : t('common.lesson', { n }) }),
      )
  const about = other ? 'kanji.otherAbout' : reader !== 'chinese' ? undefined : to ? 'kanji.stepAbout' : 'kanji.readerAbout'
  return (
    <div>
      <LessonHead
        title={to ? <DiffersTitle level={level} lesson={lesson} to={to} /> : kanjiLessonTitle(t, level, lesson)}
        back={`/level/${level}?tab=kanji`}
        where={[t('common.kanji', { n: items.length }), done > 0 && t('lesson.learned', { n: done })]}
        practice={practice}
      />
      {about && (
        <p className="measure mb-5 text-soft" data-testid={other ? 'other-about' : 'reader-about'}>
          {t(about)}
        </p>
      )}
      <ul className="kanji-rows">
        {sorted.map((k) => (
          <li key={k.id}>
            <KanjiEntry kanji={k} reader={reader} words={(meaningKnown(k, reader) ? k.compounds.slice(0, KEY_WORDS) : k.compounds).flatMap((id) => words.get(id) ?? [])} />
          </li>
        ))}
      </ul>
      <LessonEnd practice={practice}>
        {/* The speed round asks meanings: not for readers of Chinese, who know them. */}
        {reader !== 'chinese' && <SpeedLink level={level} kind="kanji" lesson={lesson} />}
      </LessonEnd>
      <LessonNav {...near} />
    </div>
  )
}

export function KanjiPage() {
  const id = useParams().id ?? ''
  const valid = /^n[1-5]-k-\d+$/.test(id)
  const level = valid ? levelOfId(id) : undefined
  // The kanji, its lesson's strokes and its compounds only, not the whole level.
  const state = useLoad(valid ? id : undefined, async () => {
    const [outline, k] = await Promise.all([loadOutline(level!), loadKanji(id)])
    if (!k) return { outline, k }
    const [strokes, compounds] = await Promise.all([loadKanjiStrokes(level!, k.lesson), loadVocabItems(k.compounds)])
    return { outline, k, strokes, compounds }
  })
  if (!level) return <NotFound />
  return (
    <Loaded state={state}>
      {({ outline, k, strokes, compounds }) =>
        k && strokes && compounds ? <KanjiDetail key={id} outline={outline} k={k} strokes={strokes} compounds={compounds} /> : <NotFound />
      }
    </Loaded>
  )
}

function KanjiDetail({ outline, k, strokes, compounds }: { outline: LevelOutline; k: Kanji; strokes: StrokeFile; compounds: VocabItem[] }) {
  const t = useT()
  const lang = useLang()
  const showRomaji = useSettings((s) => s.romaji)
  const reader = useSettings((s) => s.reader)
  // A reader of Chinese and a kanji the same as in Chinese: readings and words only (no meaning, strokes or radical).
  const readOnly = readingsOnly(k, reader)
  const known = meaningKnown(k, reader)
  const index = outline.kanji.findIndex((x) => x.id === k.id)
  const prev = outline.kanji[index - 1]
  const next = outline.kanji[index + 1]
  const paths = readOnly ? undefined : strokes[k.char]
  const formShown = reader === 'chinese' && k.tags.includes('formDiffers')
  const near = (x: { id: string; char: string } | undefined) => x && { to: `/kanji/${x.id}`, name: <span lang="ja">{x.char}</span> }
  return (
    <div data-testid="kanji-detail" data-reader={reader}>
      {/* The kanji once: drawn stroke by stroke, or as the heading itself. */}
      <PageHeader
        name={t('kanji.title', { char: k.char })}
        title={
          paths ? (
            <KanjiTitle char={k.char} />
          ) : (
            <span className="page-word">
              <KanjiGlyph char={k.char} />
            </span>
          )
        }
        back={`/level/${outline.level}/kanji/${k.lesson}`}
      />
      <div className="kanji-page">
        {paths && <StrokeOrder paths={paths} label={t('stroke.label', { char: k.char })} />}
        <div className="grid min-w-0 content-start gap-2">
          {known ? (
            <p className="text-soft" data-testid="kanji-known">
              {t('kanji.readOnly')}
            </p>
          ) : (
            <Loc text={kanjiMeaning(k)} block className="text-2xl font-bold leading-snug" />
          )}
          <TagLine kanji={k} reader={reader} />
          {formShown && <FormDifference kanji={k} />}
          <Readings kanji={k} className="text-lg" />
          {showRomaji && (
            <p className="text-sm text-soft">{[...k.on.map((r) => romaji(cleanReading(r))), ...k.kun.map((r) => romaji(cleanReading(r)))].join(', ')}</p>
          )}
          {!readOnly && (
            <p className="text-sm text-soft">
              {t('kanji.strokes', { n: k.strokes })}
              {' ‧ '}
              {labelled(lang, t('kanji.radical'))}
              <span lang="ja">{k.radical.char}</span> (#{k.radical.number})
              {k.tw && !formShown && (
                <>
                  {' ‧ '}
                  {t('kanji.tw', { char: '' })}
                  <span lang="zh-Hant">{k.tw}</span>
                </>
              )}
            </p>
          )}
        </div>
      </div>
      {k.note && (
        <section className="page-part" data-testid="kanji-note">
          <h2>{t('kanji.note')}</h2>
          <Loc text={k.note} block className="measure leading-loose" />
        </section>
      )}
      {compounds.length > 0 && (
        <section className="page-part">
          <h2>{t('kanji.compounds')}</h2>
          <ul className="line-rows">
            {compounds.map((v) => (
              <WordRow key={v.id} item={v} />
            ))}
          </ul>
        </section>
      )}
      {paths && <p className="mt-6 text-xs text-soft">{t('stroke.credit')}</p>}
      <LessonNav prev={near(prev)} next={near(next)} labels={{ prev: t('kanji.prev'), next: t('kanji.next') }} />
    </div>
  )
}

/** Words written like Chinese words that mean something else. */
export function FalseFriends({ items }: { items: FalseFriend[] }) {
  const t = useT()
  if (items.length === 0) return null
  return (
    <details className="mt-4 rounded-sm surface" data-testid="false-friends">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{t('kanji.falseFriends', { n: items.length })}</summary>
      <p className="px-4 text-sm text-soft">{t('kanji.falseFriends.about')}</p>
      <ul className="divide-y divide-line">
        {items.map((f, i) => (
          <li key={i} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <Ja text={f.ja} className="text-xl font-semibold leading-loose" />
                <SpeakButton text={stripFurigana(f.ja)} />
              </div>
              <Loc text={f.meaning} block className="font-medium" />
              <Loc text={f.note} block className="mt-0.5 text-sm text-soft" />
            </div>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** "Kanji 直": the character itself in lang="ja" so it gets the Japanese glyph form. */
function KanjiTitle({ char }: { char: string }) {
  const t = useT()
  const [before, after = ''] = t('kanji.title', { char: '%CHAR%' }).split('%CHAR%')
  return (
    <>
      {before}
      <span lang="ja">{char}</span>
      {after}
    </>
  )
}
