import { useRef, type ComponentType } from 'react'
import { createHashRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router'
import { Layout } from './components/Layout.tsx'
import { BuddyPage } from './pages/BuddyPage.tsx'
import { useLoad } from './data/index.ts'
import { importFile } from './lib/loadFile.ts'
import { Loaded, NotFound } from './pages/common.tsx'
import { GrammarLessonPage, GrammarPointPage } from './pages/Grammar.tsx'
import { KanjiLessonPage, KanjiPage } from './pages/Kanji.tsx'
import { LearnPage } from './pages/Learn.tsx'
import { PathPage } from './pages/Path.tsx'
import { TopicDrillPage, TopicPage } from './pages/Topic.tsx'
import { HomePage } from './pages/Home.tsx'
import { LevelPage } from './pages/Level.tsx'
import { MistakesPage, MistakesPracticePage } from './pages/Mistakes.tsx'
import { PracticePage } from './pages/Practice.tsx'
import { ReviewPage } from './pages/Review.tsx'
import { SearchPage } from './pages/Search.tsx'
import { VocabLessonPage } from './pages/VocabLesson.tsx'
import { WordPage } from './pages/Word.tsx'

/**
 * A page whose code loads when it is opened, so that the first page a learner sees does not wait for it. When the file
 * does not load (no connection on the very first visit, or an old tab after an update) the page offers to try again.
 */
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => {
  return () =>
    load().then(
      (m) => ({ Component: m[name] }),
      (failed: unknown) => ({ Component: () => <PageLater code={(first) => importFile(load, first ? { failed } : {}).then((m) => m[name])} /> }),
    )
}

/** In the place of a page whose code did not load at once: the wait while it is asked for again, then the page or the message. */
function PageLater({ code }: { code: (first: boolean) => Promise<ComponentType> }) {
  const first = useRef(true)
  // (In an object: a component is a function, which the state would call.)
  const state = useLoad('page', () => {
    const p = code(first.current).then((Page) => ({ Page }))
    first.current = false
    return p
  })
  return <Loaded state={state}>{({ Page }) => <Page />}</Loaded>
}

// A hash router: the site is served as static files from a sub-path, so routes live after the #.
// It is a data router so that tests and practice sessions can ask before the learner leaves them
// (useBlocker, src/components/leaveGuard.ts).
const router = createHashRouter(
  createRoutesFromElements(
    <Route element={<Layout />}>
      <Route index element={<HomePage />} />
      <Route path="level/:level" element={<LevelPage />} />
      <Route path="level/:level/vocab/:lesson" element={<VocabLessonPage />} />
      <Route path="level/:level/old" lazy={page(() => import('./pages/OldWords.tsx'), 'OldWordsPage')} />
      <Route path="level/:level/grammar/:lesson" element={<GrammarLessonPage />} />
      <Route path="level/:level/kanji/:lesson" element={<KanjiLessonPage />} />
      <Route path="level/:level/reading/:format" lazy={page(() => import('./pages/Skills.tsx'), 'ReadingListPage')} />
      <Route path="level/:level/listening/:format" lazy={page(() => import('./pages/Skills.tsx'), 'ListeningListPage')} />
      <Route path="level/:level/reading/:format/more" lazy={page(() => import('./pages/Skills.tsx'), 'MoreReadingPage')} />
      <Route path="level/:level/listening/:format/more" lazy={page(() => import('./pages/Skills.tsx'), 'MoreListeningPage')} />
      <Route path="level/:level/conjugation/:lesson" lazy={page(() => import('./pages/ConjLesson.tsx'), 'ConjLessonPage')} />
      <Route path="level/:level/conjugation/:lesson/drill" lazy={page(() => import('./pages/ConjLesson.tsx'), 'ConjLessonDrillPage')} />
      <Route path="level/:level/review/:n" lazy={page(() => import('./pages/PathReview.tsx'), 'PathReviewPage')} />
      <Route path="level/:level/review/:n/:seed" lazy={page(() => import('./pages/PathReview.tsx'), 'PathReviewPage')} />
      <Route path="grammar/:id" element={<GrammarPointPage />} />
      <Route path="kanji/:id" element={<KanjiPage />} />
      <Route path="reading/:id" lazy={page(() => import('./pages/Skills.tsx'), 'ReadingPage')} />
      <Route path="listening/:id" lazy={page(() => import('./pages/Skills.tsx'), 'ListeningPage')} />
      <Route path="learn" element={<LearnPage />} />
      <Route path="list/:kind" lazy={page(() => import('./pages/WordList.tsx'), 'WordListPage')} />
      <Route path="kana" lazy={page(() => import('./pages/Kana.tsx'), 'KanaPage')} />
      <Route path="kana/drill" lazy={page(() => import('./pages/Kana.tsx'), 'KanaDrillPage')} />
      <Route path="kana/test" lazy={page(() => import('./pages/Kana.tsx'), 'KanaTestPage')} />
      <Route path="topic/:id" element={<TopicPage />} />
      <Route path="topic/:id/drill/:level" element={<TopicDrillPage />} />
      <Route path="guide/:level" lazy={page(() => import('./pages/Guide.tsx'), 'GuidePage')} />
      <Route path="mock/:level" lazy={page(() => import('./pages/Mock.tsx'), 'MockPage')} />
      <Route path="path/:level" element={<PathPage />} />
      <Route path="word/:id" element={<WordPage />} />
      <Route path="conjugation" lazy={page(() => import('./pages/Conjugation.tsx'), 'ConjugationPage')} />
      <Route path="conjugation/drill" lazy={page(() => import('./pages/ConjDrill.tsx'), 'ConjDrillPage')} />
      <Route path="conjugation/drill/run" lazy={page(() => import('./pages/ConjDrill.tsx'), 'ConjDrillRunPage')} />
      <Route path="practice/:level/:kind/:lesson" element={<PracticePage />} />
      <Route path="speed/:level/:kind/:lesson" lazy={page(() => import('./pages/Speed.tsx'), 'SpeedPage')} />
      <Route path="quiz" lazy={page(() => import('./pages/QuizBuilder.tsx'), 'QuizBuilderPage')} />
      <Route path="quiz/take/:seed" lazy={page(() => import('./pages/Quiz.tsx'), 'QuizRunPage')} />
      <Route path="review" element={<ReviewPage />} />
      <Route path="mistakes" element={<MistakesPage />} />
      <Route path="mistakes/practice" element={<MistakesPracticePage />} />
      <Route path="checkpoint/:level" lazy={page(() => import('./pages/Checkpoint.tsx'), 'CheckpointPage')} />
      <Route path="placement" lazy={page(() => import('./pages/Placement.tsx'), 'PlacementPage')} />
      <Route path="search" element={<SearchPage />} />
      <Route path="progress" lazy={page(() => import('./pages/Progress.tsx'), 'ProgressPage')} />
      <Route path="settings" lazy={page(() => import('./pages/Settings.tsx'), 'SettingsPage')} />
      <Route path="settings/pictures" element={<BuddyPage name="PicturesPage" />} />
      <Route path="stickers" element={<BuddyPage name="StickersPage" />} />
      <Route path="about" lazy={page(() => import('./pages/About.tsx'), 'AboutPage')} />
      <Route path="*" element={<NotFound />} />
    </Route>,
  ),
)

export function App() {
  return <RouterProvider router={router} />
}
