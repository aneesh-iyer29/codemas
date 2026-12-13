import { useEffect, useState } from 'react'
import { backend } from '../lib/backend'
import { ABOUT_LINE, PREVIEW_LINE, SIGNIN_LINE } from '../lib/config'
import { useGame } from '../lib/store'
import { Legal } from './Legal'

const WORD = 'CODEMAS'
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The sunset photo (public/loading.jpg) with the title arriving as a cipher: each letter cycles through
 * random ones until it locks in. The last letter waits for the world, so the reveal ends when it's ready.
 */
export function Loading() {
  // ?holdload in dev keeps this screen up for design review
  const hold = import.meta.env.DEV && location.search.includes('holdload')
  const ready = useGame((s) => s.worldReady) && !hold
  const phase = useGame((s) => s.phase)
  const [locked, setLocked] = useState(reduced ? WORD.length : 0)
  const [noise, setNoise] = useState(() => WORD.split(''))
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (reduced) return
    const id = setInterval(() => setNoise(WORD.split('').map(() => ALPHA[Math.floor(Math.random() * 26)])), 60)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (locked >= WORD.length) return
    if (locked === WORD.length - 1 && !ready) return
    const id = setTimeout(() => setLocked((n) => n + 1), locked === 0 ? 420 : 190)
    return () => clearTimeout(id)
  }, [locked, ready])
  const done = locked >= WORD.length && ready
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setLeaving(true), 600)
    return () => clearTimeout(id)
  }, [done])
  // the fade ends with transitionend; should that never come, the loader goes once the fade's time is up
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => setGone(true), 1200)
    return () => clearTimeout(id)
  }, [leaving])
  // the HUD stays inert and hidden underneath until the loader is gone
  useEffect(() => {
    if (gone) useGame.setState({ loaderGone: true })
  }, [gone])

  // a computer still loading the world after a while is offered the plain page (/questions), the same game without 3D
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 10_000)
    return () => clearTimeout(id)
  }, [])

  if (gone) return null
  return (
    <div className={`loading ${leaving ? 'leaving' : ''}`} onTransitionEnd={(e) => leaving && e.target === e.currentTarget && setGone(true)}>
      <div className="loading-photo" />
      <div className="loading-center" role="status" aria-live="polite">
        <h1 className="decode" aria-label="Codemas">
          {WORD.split('').map((ch, i) => (
            <span key={i} className={`cell ${i < locked ? 'on' : ''}`} aria-hidden>
              {i < locked ? ch : noise[i]}
            </span>
          ))}
        </h1>
        <p className="loading-step">{done ? 'Ready' : 'Loading…'}</p>
      </div>
      <footer className="loading-about">
        <p>{ABOUT_LINE}</p>
        {slow && !done && (
          <p>
            Taking a while? <a href="/questions">Play the plain version</a>, with the same puzzles and leaderboard.
          </p>
        )}
        {phase === 'signed-out' && <p>{backend.mode === 'local' ? PREVIEW_LINE : SIGNIN_LINE}</p>}
        <Legal />
      </footer>
    </div>
  )
}
