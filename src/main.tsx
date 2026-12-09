import './world/toon' // patches three.js lighting before anything renders
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/courier-prime/latin-400.css'
import '@fontsource/courier-prime/latin-700.css'
import './index.css'
import App from './App.tsx'
import { isChunkError, noteNewVersion } from './lib/store'

// A lazy chunk that won't load: after a deploy the old chunks are gone (404), so an open tab says "A new version is
// ready" (at most once a minute) instead of a feature silently missing. Vite fires this for any failed dynamic import,
// a module that threw while it ran included, so only a fetch failure counts. The error still reaches the import's
// caller and its error boundary (no preventDefault), which end what needed it.
window.addEventListener('vite:preloadError', (e) => {
  if (isChunkError((e as Event & { payload?: unknown }).payload)) noteNewVersion()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
