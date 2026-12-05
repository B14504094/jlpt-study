import { HashRouter, Route, Routes } from 'react-router'
import { Layout } from './components/Layout.tsx'
import { AboutPage } from './pages/About.tsx'
import { CheckpointPage } from './pages/Checkpoint.tsx'
import { NotFound } from './pages/common.tsx'
import { ConjDrillPage, ConjDrillRunPage } from './pages/ConjDrill.tsx'
import { ConjugationPage } from './pages/Conjugation.tsx'
import { GrammarLessonPage, GrammarPointPage } from './pages/Grammar.tsx'
import { HomePage } from './pages/Home.tsx'
import { LevelPage } from './pages/Level.tsx'
import { MistakesPage, MistakesPracticePage } from './pages/Mistakes.tsx'
import { PlacementPage } from './pages/Placement.tsx'
import { PracticePage } from './pages/Practice.tsx'
import { ReviewPage } from './pages/Review.tsx'
import { SearchPage } from './pages/Search.tsx'
import { SettingsPage } from './pages/Settings.tsx'
import { VocabLessonPage } from './pages/VocabLesson.tsx'
import { WordPage } from './pages/Word.tsx'

// HashRouter: the site is served as static files from a sub-path, so routes live after the #.
export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="level/:level" element={<LevelPage />} />
          <Route path="level/:level/vocab/:lesson" element={<VocabLessonPage />} />
          <Route path="level/:level/grammar/:lesson" element={<GrammarLessonPage />} />
          <Route path="grammar/:id" element={<GrammarPointPage />} />
          <Route path="word/:id" element={<WordPage />} />
          <Route path="conjugation" element={<ConjugationPage />} />
          <Route path="conjugation/drill" element={<ConjDrillPage />} />
          <Route path="conjugation/drill/run" element={<ConjDrillRunPage />} />
          <Route path="practice/:level/:kind/:lesson" element={<PracticePage />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="mistakes" element={<MistakesPage />} />
          <Route path="mistakes/practice" element={<MistakesPracticePage />} />
          <Route path="checkpoint/:level" element={<CheckpointPage />} />
          <Route path="placement" element={<PlacementPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
