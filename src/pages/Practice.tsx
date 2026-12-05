import { useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { parseLevelParam, useLevelData, type LevelData } from '../data/index.ts'
import { useT } from '../i18n/index.ts'
import { buildKanjiSession } from '../lib/kanjiDrill.ts'
import { buildGrammarSession, buildVocabSession } from '../lib/questions.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { isLearned } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'

type Kind = 'vocab' | 'grammar' | 'kanji'

export function PracticePage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const kind = params.kind
  const lesson = Number(params.lesson)
  const state = useLevelData(level)
  if (!level || (kind !== 'vocab' && kind !== 'grammar' && kind !== 'kanji') || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{(data) => <PracticeRun key={`${level}-${kind}-${lesson}`} data={data} kind={kind} lesson={lesson} />}</Loaded>
}

function PracticeRun({ data, kind, lesson }: { data: LevelData; kind: Kind; lesson: number }) {
  const t = useT()
  const level = data.level
  const [seed, setSeed] = useState(randomSeed)
  // Read at build time only: a voice that loads mid-session must not rebuild the questions.
  const voice = useJapaneseVoice()
  const voiceNow = useRef(voice)
  voiceNow.current = voice

  const questions = useMemo(() => {
    const rng = mulberry32(seed)
    if (kind === 'vocab') {
      const items = data.vocab.filter((v) => v.lesson === lesson)
      const cards = useProgress.getState().cards
      const known = new Set(items.filter((v) => isLearned(cards[v.id])).map((v) => v.id))
      return buildVocabSession(items, data.vocab, { listen: voiceNow.current, known }, rng)
    }
    if (kind === 'kanji') return buildKanjiSession(data.kanji.filter((k) => k.lesson === lesson), data.kanji, data.vocabById, rng)
    return buildGrammarSession(
      data.grammar.filter((p) => p.lesson === lesson),
      data.grammar,
      {},
      rng,
    )
  }, [data, kind, lesson, seed])

  const exitTo = `/level/${level}/${kind}/${lesson}`
  return (
    <div>
      <PageHeader title={t(kind === 'vocab' ? 'lesson.vocabTitle' : kind === 'kanji' ? 'lesson.kanjiTitle' : 'lesson.grammarTitle', { level, n: lesson })} back={exitTo} />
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
