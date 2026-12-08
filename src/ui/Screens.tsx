import { useState } from 'react'
import { backend } from '../lib/backend'
import { formatCountdown, useClock } from '../lib/clock'
import { ABOUT_LINE, PREVIEW_LINE, SCHOOL_TIP, SIGNIN_LINE, nextRelease } from '../lib/config'
import { useGame } from '../lib/store'
import { Legal } from './Legal'
import { ProfileForm } from './ProfileForm'

/** The loader still covers the screen: what's under it can't be tabbed to, typed into or read out yet. */
const useCovered = () => !useGame((s) => s.worldReady)

/** Google's standard G, unchanged (Sign in with Google branding guidelines). */
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export function Landing() {
  const covered = useCovered()
  const date = useClock(1)
  const next = nextRelease(date)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <div className="landing" inert={covered}>
      <div className="landing-card">
        <h1>
          Codemas
          <em>Twelve Days of Codebusters</em>
        </h1>
        <p>{ABOUT_LINE}</p>
        {next && (
          <div className="landing-count">
            <span className="muted">Day {next.day} unwraps in</span>
            <span className="mono">{formatCountdown(next.at.getTime() - date.getTime())}</span>
          </div>
        )}
        <button
          className="btn google"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            try {
              await backend.signIn()
            } catch {
              setErr('Sign-in didn’t work. Try again.')
              setBusy(false)
            }
          }}
        >
          {backend.mode !== 'local' && <GoogleG />}{/* no Google mark on the demo's "Enter the demo" button */}
          {busy ? 'Opening Google…' : backend.mode === 'local' ? 'Enter the demo' : 'Sign in with Google'}
        </button>
        {err && <p className="error" role="alert">{err}</p>}
        <p className="landing-legal">{backend.mode === 'local' ? PREVIEW_LINE : `${SIGNIN_LINE} ${SCHOOL_TIP}`}</p>
        <Legal className="landing-legal" />
      </div>
    </div>
  )
}

export function Onboarding() {
  return (
    <div className="onboarding">
      <div className="onboarding-card">
        <div className="eyebrow">Before you head in</div>
        <h1>Make your codebuster</h1>
        <ProfileForm submitLabel="Enter the world" />
      </div>
    </div>
  )
}

export function DesktopOnly({ noWebGL = false }: { noWebGL?: boolean }) {
  return (
    <div className="desktop-only">
      <div className="landing-card">
        <h1>
          Codemas
          <em>Twelve Days of Codebusters</em>
        </h1>
        <p>{ABOUT_LINE}</p>
        <p>
          {noWebGL
            ? 'This browser can’t show Codemas’s 3D world. Turn on hardware acceleration in its settings, or try another browser.'
            : 'Codemas is a 3D world built for a keyboard and mouse. Open this page on a laptop or desktop to play.'}
        </p>
        <p className="landing-legal">{backend.mode === 'local' ? PREVIEW_LINE : SIGNIN_LINE}</p>
        <Legal className="landing-legal" />
      </div>
    </div>
  )
}
