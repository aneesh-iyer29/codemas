import { useEffect, useState } from 'react'
import { IS_LOCALHOST, backend } from '../lib/backend'
import { formatCountdown, useClock } from '../lib/clock'
import { ABOUT_LINE, PREVIEW_LINE, SCHOOL_TIP, SIGNIN_LINE, nextRelease } from '../lib/config'
import { serverNow } from '../lib/spawnLock'
import { useGame } from '../lib/store'
import { GoogleG } from './icons'
import { Legal } from './Legal'
import { ProfileForm } from './ProfileForm'

/** The loader still covers the screen: what's under it can't be tabbed to, typed into or read out yet. */
const useCovered = () => !useGame((s) => s.worldReady)

export function Landing() {
  const covered = useCovered()
  useClock(1)
  const date = new Date(serverNow()) // the server's time, as the spawn lock reads it, like the menu's countdown
  const next = nextRelease(date)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Back from Google without a session: the sign-in was cancelled or failed (an ?error=), or its ?code= couldn't be
  // exchanged (sign-in started in another browser, say). The library reports neither, so say so here. The card shows
  // a fixed message and the details go to the console, so a crafted link can't put its own words on the card.
  useEffect(() => {
    if (backend.mode === 'local') return
    const h = new URLSearchParams(location.hash.slice(1))
    const q = new URLSearchParams(location.search)
    const code = h.get('error') ?? q.get('error')
    // Supabase's own refusals (a banned account, sign-ups off) also say access_denied, but with an error_code;
    // a cancel at Google comes back without one
    const ec = h.get('error_code') ?? q.get('error_code')
    const desc = h.get('error_description') ?? q.get('error_description')
    if (!code && !desc && !q.has('code')) return
    console.warn('[codemas] sign-in didn’t finish:', code, ec, desc ?? 'the ?code= couldn’t be exchanged')
    setErr(
      code === 'access_denied' && !ec
        ? 'Google sign-in was cancelled. Press the button to try again.'
        : 'Sign-in didn’t finish. Try again, or use a personal Google account.',
    )
    history.replaceState(history.state, '', location.pathname)
  }, [])
  // Back from Google (its account chooser has no Cancel) can restore this page from the back/forward cache, where
  // nothing remounts and the button would still read 'Opening Google…', so a restored page gets its button back.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false)
    }
    addEventListener('pageshow', onShow)
    return () => removeEventListener('pageshow', onShow)
  }, [])
  /** Localhost gets named test players; the deployed demo gets one button. */
  const localLogin = backend.mode === 'local' && IS_LOCALHOST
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
        <p className="landing-about">{ABOUT_LINE}</p>
        {next && (
          <p className="landing-count">
            Day {next.day} unwraps in <span className="tnum">{formatCountdown(next.at.getTime() - date.getTime())}</span>
          </p>
        )}
        {localLogin ? (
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
                setErr(backend.mode === 'local' ? 'Couldn’t open the demo. Try again.' : 'Sign-in didn’t work. Try again.')
                setBusy(false)
              }
            }}
          >
            {backend.mode !== 'local' && <GoogleG />}
            {backend.mode === 'local' ? (busy ? 'Opening…' : 'Enter the demo') : busy ? 'Opening Google…' : 'Sign in with Google'}
          </button>
        )}
        {err && <p className="error" role="alert">{err}</p>}
        {!localLogin && (
          <p className="landing-legal">{backend.mode === 'local' ? PREVIEW_LINE : `${SIGNIN_LINE} ${SCHOOL_TIP}`}</p>
        )}
        <p className="landing-legal">
          Computer struggling with 3D? <a href="/questions">Play the plain version</a>, with the same puzzles and leaderboard.
        </p>
        <Legal className="landing-legal" />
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
          {/* the only way out before a profile exists: signing out of Codemas, with Google's chooser on the way back */}
          {backend.mode !== 'local' && (
            <p className="onboarding-switch">
              Signed in with the wrong account?{' '}
              <button type="button" onClick={() => void backend.signOut()}>
                Use a different Google account
              </button>
            </p>
          )}
        </div>
      </main>
    </div>
  )
}

/** For phones and tablets, for a computer whose window is too narrow (zoomed in, say), and for a browser that can't
 * show the 3D world: each told what to do. */
export function DesktopOnly({ tooNarrow = false, noWebGL = false }: { tooNarrow?: boolean; noWebGL?: boolean }) {
  return (
    <div className="desktop-only">
      <main className="desktop-card lg lg-thick lg-sheen lg-lens">
        <TitleBlock />
        <p className="body">{ABOUT_LINE}</p>
        <p className="body">
          {noWebGL
            ? 'This browser can’t show Codemas’s 3D world. Turn on hardware acceleration in its settings, or try another browser.'
            : tooNarrow
              ? 'This window is too narrow for Codemas. Make it wider or zoom out (⌘− or Ctrl−) to play.'
              : 'Codemas is a 3D world built for a keyboard and mouse. Open this page on a laptop or desktop to play.'}
        </p>
        <p className="body">Or play the plain version: the same puzzles, answers and leaderboard, without the 3D world.</p>
        <a className="btn primary plain-link" href="/questions">
          Play without the 3D world
        </a>
        <p className="landing-legal">{backend.mode === 'local' ? PREVIEW_LINE : SIGNIN_LINE}</p>
        <Legal className="landing-legal" />
      </main>
    </div>
  )
}
