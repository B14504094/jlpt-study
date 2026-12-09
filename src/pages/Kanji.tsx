import { Link, useParams } from 'react-router'
import { levelInfo, levelOfId, loadKanji, loadKanjiLesson, loadKanjiStrokes, loadOutline, loadVocabItems, parseLevelParam, useLoad, type LevelOutline } from '../data/index.ts'
import type { FalseFriend, Kanji, Level, StrokeFile, VocabItem } from '../data/schema.ts'
import { labelled, useLang, useT } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { kanjiMeaning } from '../lib/kanjiDrill.ts'
import { romaji } from '../lib/kana.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from '../components/Ja.tsx'
import { Loc } from '../components/Loc.tsx'
import { VocabCard } from '../components/items.tsx'
import { StrokeOrder } from '../components/study.tsx'
import { Card, Chip, PageHeader, ProgressBar, SpeakButton, btn } from '../components/ui.tsx'
import { Loaded, NotFound, SectionTitle, learnedCount } from './common.tsx'
import { SpeedLink } from './Speed.tsx'
import { LessonNav } from './VocabLesson.tsx'

/** Kana reading without the KANJIDIC2 marks (`.` before okurigana, `-` for affixes). */
const cleanReading = (r: string) => r.replace(/[.-]/g, '')

export function Readings({ kanji, className = '' }: { kanji: Kanji; className?: string }) {
  const t = useT()
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm ${className}`}>
      {kanji.on.length > 0 && (
        <>
          <dt className="font-semibold text-slate-600 dark:text-slate-400">{t('kanji.on')}</dt>
          <dd lang="ja">{kanji.on.join('、')}</dd>
        </>
      )}
      {kanji.kun.length > 0 && (
        <>
          <dt className="font-semibold text-slate-600 dark:text-slate-400">{t('kanji.kun')}</dt>
          {/* The okurigana is set off with a middle dot (ひと・つ), not KANJIDIC2's "." and "-" marks. */}
          <dd lang="ja">{kanji.kun.map((r) => r.replace(/-/g, '').replace(/\./g, '・')).join('、')}</dd>
        </>
      )}
    </dl>
  )
}

function KanjiCard({ kanji }: { kanji: Kanji }) {
  const t = useT()
  return (
    <Link
      to={`/kanji/${kanji.id}`}
      className="flex gap-4 rounded-2xl surface p-4 hover:border-indigo-300 dark:hover:border-indigo-700"
      data-testid={`kanji-${kanji.id}`}
    >
      <span lang="ja" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-5xl font-semibold dark:bg-indigo-950">
        {kanji.char}
      </span>
      <div className="min-w-0 flex-1">
        <Loc text={kanjiMeaning(kanji)} block className="text-lg font-semibold" />
        <Readings kanji={kanji} className="mt-1" />
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {t('kanji.strokes', { n: kanji.strokes })}
          {kanji.tw && (
            <>
              {' · '}
              {t('kanji.tw', { char: '' })}
              <span lang="zh-Hant">{kanji.tw}</span>
            </>
          )}
        </p>
      </div>
    </Link>
  )
}

export function KanjiLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  // Only this lesson's kanji are loaded, not the whole level.
  const state = useLoad(level && `${level}/${lesson}`, () => loadKanjiLesson(level!, lesson))
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(items) => <KanjiLesson level={level} items={items} lesson={lesson} />}</Loaded>
}

function KanjiLesson({ level, items, lesson }: { level: Level; items: Kanji[]; lesson: number }) {
  const t = useT()
  const cards = useProgress((s) => s.cards)
  if (items.length === 0) return <NotFound />
  const done = learnedCount(
    cards,
    items.map((k) => k.id),
  )
  const practice = (extra: string) => (
    <Link to={`/practice/${level}/kanji/${lesson}`} className={btn('primary', extra)} data-testid="practice">
      {t('lesson.practice')}
    </Link>
  )
  return (
    <div>
      <PageHeader title={t('lesson.kanjiTitle', { level, n: lesson })} back={`/level/${level}?tab=kanji`} />
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar value={done} max={items.length} />
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('lesson.learned', { n: done, m: items.length })}</p>
        </div>
        {practice('shrink-0')}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {items.map((k) => (
          <KanjiCard key={k.id} kanji={k} />
        ))}
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {practice('w-full')}
        <SpeedLink level={level} kind="kanji" lesson={lesson} className="w-full" />
      </div>
      <LessonNav base={`/level/${level}/kanji`} lesson={lesson} count={levelInfo(level).kanjiLessons} />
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
  const index = outline.kanji.findIndex((x) => x.id === k.id)
  const prev = outline.kanji[index - 1]
  const next = outline.kanji[index + 1]
  const paths = strokes[k.char]
  return (
    <div data-testid="kanji-detail">
      <PageHeader title={<KanjiTitle char={k.char} />} back={`/level/${outline.level}/kanji/${k.lesson}`} />
      <Card>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          {paths ? (
            <StrokeOrder paths={paths} label={t('stroke.label', { char: k.char })} />
          ) : (
            <span lang="ja" className="text-8xl font-semibold">
              {k.char}
            </span>
          )}
          <div className="w-full min-w-0 flex-1">
            <Loc text={kanjiMeaning(k)} block className="text-2xl font-bold" />
            <Readings kanji={k} className="mt-2 text-base" />
            {showRomaji && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {[...k.on.map((r) => romaji(cleanReading(r))), ...k.kun.map((r) => romaji(cleanReading(r)))].join(', ')}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Chip>{t('kanji.strokes', { n: k.strokes })}</Chip>
              <Chip>
                {labelled(lang, t('kanji.radical'))}<span lang="ja">{k.radical.char}</span>
                <span className="ml-1">(#{k.radical.number})</span>
              </Chip>
              <Chip>{k.level}</Chip>
              {k.tw && (
                <Chip className="bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
                  {t('kanji.tw', { char: '' })}
                  <span lang="zh-Hant" className="ml-1 text-base">
                    {k.tw}
                  </span>
                </Chip>
              )}
            </div>
          </div>
        </div>
        {k.note && (
          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm leading-loose dark:bg-amber-950/40" data-testid="kanji-note">
            <p className="mb-1 font-semibold">{t('kanji.note')}</p>
            <Loc text={k.note} block />
          </div>
        )}
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{t('stroke.credit')}</p>
      </Card>

      {compounds.length > 0 && (
        <>
          <SectionTitle>{t('kanji.compounds')}</SectionTitle>
          <div className="grid gap-2.5">
            {compounds.map((v) => (
              <VocabCard key={v.id} item={v} showExample={false} />
            ))}
          </div>
        </>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2">
        {prev ? (
          <Link to={`/kanji/${prev.id}`} className={btn('ghost')}>
            ← <span lang="ja">{prev.char}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to={`/kanji/${next.id}`} className={btn('ghost')} data-testid="next-kanji">
            <span lang="ja">{next.char}</span> →
          </Link>
        )}
      </div>
    </div>
  )
}

/** Words written like Chinese words that mean something else. */
export function FalseFriends({ items }: { items: FalseFriend[] }) {
  const t = useT()
  if (items.length === 0) return null
  return (
    <details className="mt-4 rounded-2xl surface" data-testid="false-friends">
      <summary className="cursor-pointer px-4 py-3 font-semibold">{t('kanji.falseFriends', { n: items.length })}</summary>
      <p className="px-4 text-sm text-slate-600 dark:text-slate-300">{t('kanji.falseFriends.about')}</p>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {items.map((f, i) => (
          <li key={i} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <Ja text={f.ja} className="text-xl font-semibold leading-loose" />
                <SpeakButton text={stripFurigana(f.ja)} />
              </div>
              <Loc text={f.meaning} block className="font-medium" />
              <Loc text={f.note} block className="mt-0.5 text-sm text-slate-600 dark:text-slate-300" />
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
