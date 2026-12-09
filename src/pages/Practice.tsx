import { useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { loadLevel, loadVocabItems, parseLevelParam, useLoad, type LevelData } from '../data/index.ts'
import type { VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { buildKanjiSession } from '../lib/kanjiDrill.ts'
import { lessonCtx } from '../lib/practiceGen.ts'
import { buildGrammarPractice, buildVocabPractice } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { useSettings } from '../store/settings.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { isLearned } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

type Kind = 'vocab' | 'grammar' | 'kanji'

export function PracticePage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const kind = params.kind
  const lesson = Number(params.lesson)
  const state = useLoad(level ? `practice-${level}-${kind}` : undefined, async () => {
    const data = await loadLevel(level!)
    // The words under a kanji may be from an easier level: resolve them by id across levels.
    const words = new Map<string, VocabItem>(data.vocabById)
    if (kind === 'kanji') {
      const missing = [...new Set(data.kanji.flatMap((k) => k.compounds))].filter((id) => !words.has(id))
      for (const v of await loadVocabItems(missing)) words.set(v.id, v)
    }
    return { data, words }
  })
  if (!level || (kind !== 'vocab' && kind !== 'grammar' && kind !== 'kanji') || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return (
    <Loaded state={state}>
      {({ data, words }) => <PracticeRun key={`${level}-${kind}-${lesson}`} data={data} words={words} kind={kind} lesson={lesson} />}
    </Loaded>
  )
}

function PracticeRun({ data, words, kind, lesson }: { data: LevelData; words: ReadonlyMap<string, VocabItem>; kind: Kind; lesson: number }) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  const level = data.level
  const [seed, setSeed] = useState(randomSeed)
  // Read at build time only: a voice that loads mid-session must not rebuild the questions.
  const voice = useJapaneseVoice()
  const voiceNow = useRef(voice)
  voiceNow.current = voice

  const questions = useMemo(() => {
    const rng = mulberry32(seed)
    const { cards, mistakes } = useProgress.getState()
    // Kinds switched off in Settings stay out; the kinds the learner gets wrong come up more.
    const prefs = typePrefs(useSettings.getState().offTypes, mistakes, voiceNow.current)
    if (kind === 'vocab') {
      const items = data.vocab.filter((v) => v.lesson === lesson)
      const known = new Set(items.filter((v) => isLearned(cards[v.id])).map((v) => v.id))
      return buildVocabPractice(items, data.vocab, { known, prefs, ctx: lessonCtx(data, 'vocab', lesson) }, rng)
    }
    if (kind === 'kanji') return buildKanjiSession(data.kanji.filter((k) => k.lesson === lesson), data.kanji, words, rng)
    return buildGrammarPractice(
      data.grammar.filter((p) => p.lesson === lesson),
      data.grammar,
      { prefs, ctx: lessonCtx(data, 'grammar', lesson) },
      rng,
    )
  }, [data, words, kind, lesson, seed])

  const exitTo = `/level/${level}/${kind}/${lesson}`
  return (
    <div>
      <PageHeader
        title={kind === 'vocab' ? vocabLabel.title(level, lesson) : t(kind === 'kanji' ? 'lesson.kanjiTitle' : 'lesson.grammarTitle', { level, n: lesson })}
        back={exitTo}
      />
      <Session
        key={seed}
        questions={questions}
        vocab={data.vocabById}
        grammar={data.grammarById}
        mode="practice"
        exitTo={exitTo}
        onRestart={() => setSeed(randomSeed())}
        renderMissed={(id) => {
          const k = data.kanjiById.get(id)
          return k ? <KanjiRow kanji={k} /> : null
        }}
      />
    </div>
  )
}
