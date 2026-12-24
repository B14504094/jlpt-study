import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App.tsx'
import { setGlyphLift } from './lib/glyphLift.ts'
import { keepSavedLevels } from './lib/offline.ts'
import { startServiceWorker } from './lib/pwa.ts'

// Offline support: the service worker caches the app shell; a new version waits until the learner applies it.
startServiceWorker()
keepSavedLevels()
try {
  // (index.html counts the times this script did not come.)
  sessionStorage.removeItem('jlpt.starts')
} catch {
  // no session storage: nothing was counted
}
setGlyphLift()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
