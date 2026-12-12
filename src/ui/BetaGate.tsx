/**
 * The beta is invite-only (0012_invite_only_editions.sql): the database serves its puzzles only to the accounts in
 * public.testers. Anyone else who signs in on the beta gets this card instead of an empty world, pointing them at
 * the real event. The real event's list is empty, so this never shows there.
 */
import { useEffect, useState } from 'react'
import { backend, kernel } from '../lib/backend'
import { EDITION } from '../lib/config'
import { useGame } from '../lib/store'

const REAL_SITE = 'https://codemas.aneeshiyer.com'

export function BetaGate() {
  const phase = useGame((s) => s.phase)
  const userId = useGame((s) => s.user?.id ?? null)
  const [invited, setInvited] = useState<boolean | null>(null)

  useEffect(() => {
    if (EDITION !== 'beta' || backend.mode === 'local' || !userId) return setInvited(null)
    let live = true
    kernel
      .rpc<boolean>('invited')
      .then((ok) => live && setInvited(ok))
      .catch(() => live && setInvited(null)) // can't tell: let the game's own errors speak
    return () => {
      live = false
    }
  }, [userId])

  if (invited !== false || (phase !== 'ready' && phase !== 'onboarding')) return null
  return (
    <div className="landing beta-gate">
      <main className="landing-card lg lg-thick lg-sheen lg-lens" role="alertdialog" aria-labelledby="beta-gate-title">
        <h1 id="beta-gate-title" className="beta-gate-title">This beta is invite-only</h1>
        <p className="landing-about">
          The test site is closed to everyone but its testers. Codemas itself runs at codemas.aneeshiyer.com, with a new
          cipher every day at noon ET from Dec 14.
        </p>
        <a className="btn primary" href={REAL_SITE}>
          Go to Codemas
        </a>
        <button className="btn" onClick={() => void backend.signOut()}>
          Sign out
        </button>
      </main>
    </div>
  )
}
