import { useEffect, useState } from 'react'
import { useGame } from '../lib/store'

/** The loading screen: the sunset photo (public/loading.jpg) with the title over it. */
export function Loading() {
  // ?holdload in dev keeps this screen up for design review
  const hold = import.meta.env.DEV && location.search.includes('holdload')
  const ready = useGame((s) => s.worldReady) && !hold
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!ready) return
    const id = setTimeout(() => setLeaving(true), 400)
    return () => clearTimeout(id)
  }, [ready])

  if (gone) return null
  return (
    <div className={`loading ${leaving ? 'leaving' : ''}`} onTransitionEnd={(e) => leaving && e.target === e.currentTarget && setGone(true)} role="status" aria-live="polite">
      <div className="loading-photo" />
      <div className="loading-center">
        <h1 className="loading-title">Codemas</h1>
        <p className="loading-step">{ready ? 'Ready' : 'Loading…'}</p>
      </div>
    </div>
  )
}
