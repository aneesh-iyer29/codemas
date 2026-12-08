import { useState } from 'react'
import { backend } from '../lib/backend'
import { formatCountdown, useClock } from '../lib/clock'
import { nextRelease } from '../lib/config'
import { useGame } from '../lib/store'
import { ProfileForm } from './ProfileForm'

/** The loader still covers the screen: what's under it can't be tabbed to, typed into or read out yet. */
const useCovered = () => !useGame((s) => s.worldReady)

export function Landing() {
  const covered = useCovered()
  const date = useClock(1)
  const next = nextRelease(date)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [name, setName] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('codemas:lastName') ?? '"tester"') as string
    } catch {
      return 'tester'
    }
  })
  return (
    <div className="landing" inert={covered}>
      <main className="landing-card lg lg-thick lg-sheen lg-lens">
        <TitleBlock />
        {next && (
          <p className="landing-count">
            Day {next.day} unwraps in <span className="tnum">{formatCountdown(next.at.getTime() - date.getTime())}</span>
          </p>
        )}
        {backend.mode === 'local' ? (
          <form
            className="local-login"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setErr(null)
              try {
                await backend.signIn(name)
              } catch {
                setErr('Couldn’t log in. Try again.')
                setBusy(false)
              }
            }}
          >
            <label className="field">
              <span>Test player</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="off" spellCheck={false} placeholder="tester" />
            </label>
            <button className="btn primary" disabled={busy}>
              {busy ? 'Logging in…' : 'Log in'}
            </button>
            <p className="hint">Localhost login. Each name is its own player, with its own progress.</p>
          </form>
        ) : (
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
            <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            {busy ? 'Opening Google…' : 'Sign in with Google'}
          </button>
        )}
        {err && <p className="error">{err}</p>}
      </main>
    </div>
  )
}

function TitleBlock() {
  return (
    <div className="title-block">
      <h1 className="display">Codemas</h1>
      <p>Twelve Days of Codebusters</p>
    </div>
  )
}

export function Onboarding() {
  const covered = useCovered()
  return (
    <div className="onboarding" inert={covered}>
      <main className="onboarding-card lg lg-thick lg-sheen lg-lens lg-window" aria-labelledby="onboarding-title">
        <h1 id="onboarding-title" className="display">
          Make your codebuster
        </h1>
        <div className="onboarding-body">
          <ProfileForm submitLabel="Enter the world" />
        </div>
      </main>
    </div>
  )
}

/** For phones and tablets, and for a computer whose window is too narrow (zoomed in, say): each told what to do. */
export function DesktopOnly({ tooNarrow }: { tooNarrow: boolean }) {
  return (
    <div className="desktop-only">
      <main className="desktop-card lg lg-thick lg-sheen lg-lens">
        <TitleBlock />
        <p className="body">
          {tooNarrow
            ? 'This window is too narrow for Codemas. Make it wider or zoom out (⌘− or Ctrl−) to play.'
            : 'Codemas is a 3D world built for a keyboard and mouse. Open this page on a laptop or desktop to play.'}
        </p>
      </main>
    </div>
  )
}
