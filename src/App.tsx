import { createHashRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router'
import { Layout } from './components/Layout.tsx'
import { AboutPage } from './pages/About.tsx'
import { CheckpointPage } from './pages/Checkpoint.tsx'
import { NotFound } from './pages/common.tsx'
import { ConjDrillPage, ConjDrillRunPage } from './pages/ConjDrill.tsx'
import { ConjugationPage } from './pages/Conjugation.tsx'
import { GrammarLessonPage, GrammarPointPage } from './pages/Grammar.tsx'
import { GuidePage } from './pages/Guide.tsx'
import { KanaDrillPage, KanaPage, KanaTestPage } from './pages/Kana.tsx'
import { KanjiLessonPage, KanjiPage } from './pages/Kanji.tsx'
import { LearnPage } from './pages/Learn.tsx'
import { MockPage } from './pages/Mock.tsx'
import { PathPage } from './pages/Path.tsx'
import { ListeningPage, ReadingPage, SkillListPage } from './pages/Skills.tsx'
import { TopicDrillPage, TopicPage } from './pages/Topic.tsx'
import { HomePage } from './pages/Home.tsx'
import { LevelPage } from './pages/Level.tsx'
import { MistakesPage, MistakesPracticePage } from './pages/Mistakes.tsx'
import { PlacementPage } from './pages/Placement.tsx'
import { PracticePage } from './pages/Practice.tsx'
import { SpeedPage } from './pages/Speed.tsx'
import { ConjLessonDrillPage, ConjLessonPage } from './pages/ConjLesson.tsx'
import { PathReviewPage } from './pages/PathReview.tsx'
import { QuizBuilderPage, QuizRunPage } from './pages/Quiz.tsx'
import { ReviewPage } from './pages/Review.tsx'
import { SearchPage } from './pages/Search.tsx'
import { SettingsPage } from './pages/Settings.tsx'
import { VocabLessonPage } from './pages/VocabLesson.tsx'
import { WordPage } from './pages/Word.tsx'

// A hash router: the site is served as static files from a sub-path, so routes live after the #.
// It is a data router so that tests and practice sessions can ask before the learner leaves them
// (useBlocker, src/components/leaveGuard.ts).
const router = createHashRouter(
  createRoutesFromElements(
    <Route element={<Layout />}>
      <Route index element={<HomePage />} />
      <Route path="level/:level" element={<LevelPage />} />
      <Route path="level/:level/vocab/:lesson" element={<VocabLessonPage />} />
      <Route path="level/:level/grammar/:lesson" element={<GrammarLessonPage />} />
      <Route path="level/:level/kanji/:lesson" element={<KanjiLessonPage />} />
      <Route path="level/:level/reading/:format" element={<SkillListPage skill="reading" />} />
      <Route path="level/:level/listening/:format" element={<SkillListPage skill="listening" />} />
      <Route path="level/:level/conjugation/:lesson" element={<ConjLessonPage />} />
      <Route path="level/:level/conjugation/:lesson/drill" element={<ConjLessonDrillPage />} />
      <Route path="level/:level/review/:n" element={<PathReviewPage />} />
      <Route path="level/:level/review/:n/:seed" element={<PathReviewPage />} />
      <Route path="grammar/:id" element={<GrammarPointPage />} />
      <Route path="kanji/:id" element={<KanjiPage />} />
      <Route path="reading/:id" element={<ReadingPage />} />
      <Route path="listening/:id" element={<ListeningPage />} />
      <Route path="learn" element={<LearnPage />} />
      {/* Loaded when opened: the lists (and their print sheet) are not part of the app shell. */}
      <Route path="list/:kind" lazy={() => import('./pages/WordList.tsx').then((m) => ({ Component: m.WordListPage }))} />
      <Route path="kana" element={<KanaPage />} />
      <Route path="kana/drill" element={<KanaDrillPage />} />
      <Route path="kana/test" element={<KanaTestPage />} />
      <Route path="topic/:id" element={<TopicPage />} />
      <Route path="topic/:id/drill/:level" element={<TopicDrillPage />} />
      <Route path="guide/:level" element={<GuidePage />} />
      <Route path="mock/:level" element={<MockPage />} />
      <Route path="path/:level" element={<PathPage />} />
      <Route path="word/:id" element={<WordPage />} />
      <Route path="conjugation" element={<ConjugationPage />} />
      <Route path="conjugation/drill" element={<ConjDrillPage />} />
      <Route path="conjugation/drill/run" element={<ConjDrillRunPage />} />
      <Route path="practice/:level/:kind/:lesson" element={<PracticePage />} />
      <Route path="speed/:level/:kind/:lesson" element={<SpeedPage />} />
      <Route path="quiz" element={<QuizBuilderPage />} />
      <Route path="quiz/take/:seed" element={<QuizRunPage />} />
      <Route path="review" element={<ReviewPage />} />
      <Route path="mistakes" element={<MistakesPage />} />
      <Route path="mistakes/practice" element={<MistakesPracticePage />} />
      <Route path="checkpoint/:level" element={<CheckpointPage />} />
      <Route path="placement" element={<PlacementPage />} />
      <Route path="search" element={<SearchPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="about" element={<AboutPage />} />
      <Route path="*" element={<NotFound />} />
    </Route>,
  ),
)

export function App() {
  return <RouterProvider router={router} />
}
