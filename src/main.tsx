import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/noto-sans-jp/wght.css'
import '@fontsource-variable/noto-sans-tc/wght.css'
import './index.css'
import { App } from './App.tsx'
import { startServiceWorker } from './lib/pwa.ts'

// Offline support: the service worker caches the app shell; a new version waits until the learner applies it.
startServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
